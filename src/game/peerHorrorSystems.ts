import type {
  AdaptiveStalkerState,
  BioScanVaultHud,
  CareerUpgradeId,
  CctvCameraFeedHud,
  DetectorState,
  DetectorTier,
  DifficultyId,
  EncumbranceState,
  EncumbranceTier,
  GearWearState,
  OperatorClassId,
  OperatorRigState,
  PsySanityState,
  SectorLayoutVariantId,
  SideContractId,
  SideContractState,
  SleeperNestSummary,
  WeatherType,
} from './types';

// ============================================================================
// 1. Adaptive Stalker Learning AI (Alien: Isolation)
// ============================================================================

export function createInitialAdaptiveStalkerState(): AdaptiveStalkerState {
  return {
    lockerHides: 0,
    flaresThrown: 0,
    doorsWelded: 0,
    lockerSuspicion: 0,
    flareResistance: 0,
    breachAggression: 0,
    activeAdaptationLabel: null,
  };
}

export function recordPlayerHabit(
  state: AdaptiveStalkerState,
  habit: 'locker_hide' | 'flare_throw' | 'door_weld',
): AdaptiveStalkerState {
  const next: AdaptiveStalkerState = { ...state };
  if (habit === 'locker_hide') {
    next.lockerHides += 1;
    next.lockerSuspicion = Math.min(100, next.lockerHides * 24);
  } else if (habit === 'flare_throw') {
    next.flaresThrown += 1;
    next.flareResistance = Math.min(100, next.flaresThrown * 26);
  } else if (habit === 'door_weld') {
    next.doorsWelded += 1;
    next.breachAggression = Math.min(100, next.doorsWelded * 26);
  }

  const dominant: Array<{ score: number; label: string }> = [
    { score: next.lockerSuspicion, label: 'LOCKER SWEEPS ACTIVE' },
    { score: next.flareResistance, label: 'FLARE FLANKING ADAPTED' },
    { score: next.breachAggression, label: 'HEAVY BREACH ADAPTED' },
  ].sort((a, b) => b.score - a.score);

  next.activeAdaptationLabel = dominant[0].score >= 45 ? dominant[0].label : null;
  return next;
}

export function computeAdaptiveModifiers(state: AdaptiveStalkerState): {
  checksLockers: boolean;
  lockerRipThresholdMeters: number;
  flareDurationMult: number;
  flankOnFlare: boolean;
  weldBreachDamage: number;
} {
  return {
    checksLockers: state.lockerSuspicion >= 45,
    lockerRipThresholdMeters: state.lockerSuspicion >= 72 ? 5.2 : 3.6,
    flareDurationMult: state.flareResistance >= 50 ? 0.55 : 1.0,
    flankOnFlare: state.flareResistance >= 50,
    weldBreachDamage: state.breachAggression >= 50 ? 2 : 1,
  };
}

// ============================================================================
// 2. Psy-Emission Sanity & Phantom Hallucinations (S.T.A.L.K.E.R. 2 / Chernobylite)
// ============================================================================

export function createInitialPsySanityState(extraPills = 1): PsySanityState {
  return {
    stability: 100,
    psyBlockPills: Math.max(0, extraPills),
    hallucinationIntensity: 0,
    activePhantomDist: null,
  };
}

export function stepPsySanity(
  state: PsySanityState,
  opts: {
    dt: number;
    blowoutActive: boolean;
    blowoutSheltered: boolean;
    mimicAlertActive: boolean;
    deepReactorZone: boolean;
    nearAwakeSleeper: boolean;
    indoorLitSafe: boolean;
    creatureDist: number;
  },
): PsySanityState {
  let deltaPerSec = 0;
  if (opts.blowoutActive && !opts.blowoutSheltered) deltaPerSec -= 9.5;
  else if (opts.blowoutActive) deltaPerSec -= 2.4;

  if (opts.mimicAlertActive) deltaPerSec -= 3.8;
  if (opts.deepReactorZone) deltaPerSec -= 1.35;
  if (opts.nearAwakeSleeper) deltaPerSec -= 4.2;
  if (opts.creatureDist < 14) deltaPerSec -= 1.8;

  if (deltaPerSec === 0 && opts.indoorLitSafe) {
    deltaPerSec += 2.6;
  } else if (deltaPerSec === 0) {
    deltaPerSec += 0.45;
  }

  const nextStability = Math.max(0, Math.min(100, state.stability + deltaPerSec * opts.dt));
  const hallucinationIntensity =
    nextStability < 50 ? Math.max(0, Math.min(1, (50 - nextStability) / 50)) : 0;

  return {
    ...state,
    stability: Math.round(nextStability * 10) / 10,
    hallucinationIntensity: Math.round(hallucinationIntensity * 100) / 100,
  };
}

export function consumePsyBlockPill(state: PsySanityState): {
  used: boolean;
  next: PsySanityState;
  message: string;
} {
  if (state.psyBlockPills <= 0) {
    return {
      used: false,
      next: state,
      message: 'No Psy-Block pills remaining. Craft at Workshop or breach Bio-Scan Vaults.',
    };
  }
  if (state.stability >= 98) {
    return {
      used: false,
      next: state,
      message: 'Psy-Stability is already steady.',
    };
  }
  const nextStability = Math.min(100, state.stability + 55);
  return {
    used: true,
    next: {
      ...state,
      stability: nextStability,
      psyBlockPills: state.psyBlockPills - 1,
      hallucinationIntensity: nextStability < 50 ? (50 - nextStability) / 50 : 0,
      activePhantomDist: null,
    },
    message: `Psy-Block ingested (${Math.round(nextStability)}% Psy-Stability · Hallucinations cleared).`,
  };
}

// ============================================================================
// 3. Dormant "Sleeper" Nests (GTFO)
// ============================================================================

export interface SleeperNestSpec {
  id: string;
  label: string;
  x: number;
  z: number;
}

export const SLEEPER_NEST_SPECS: SleeperNestSpec[] = [
  { id: 'sleeper_north_hall', label: 'North Turbine Sleeper', x: -16.5, z: -20.5 },
  { id: 'sleeper_substation', label: 'Substation Relay Sleeper', x: 20.5, z: -8.5 },
  { id: 'sleeper_motorpool', label: 'Motor Pool Sleeper', x: -24.5, z: 4.5 },
  { id: 'sleeper_reactor_gate', label: 'Reactor Gate Sleeper', x: 5.5, z: -29.0 },
];

export function evaluateSleeperWake(opts: {
  distMeters: number;
  noiseLevel: number;
  flashlightOn: boolean;
  facingAlignmentDot: number; // dot(playerForward, dirToSleeper) in -1..1
  alreadyAwake: boolean;
}): { shouldWake: boolean; reason: 'flashlight' | 'noise' | 'proximity' | null } {
  if (opts.alreadyAwake) return { shouldWake: false, reason: null };
  if (opts.distMeters <= 2.4) {
    return { shouldWake: true, reason: 'proximity' };
  }
  if (opts.flashlightOn && opts.distMeters <= 10.5 && opts.facingAlignmentDot >= 0.82) {
    return { shouldWake: true, reason: 'flashlight' };
  }
  if (opts.noiseLevel >= 55 && opts.distMeters <= 12.5) {
    return { shouldWake: true, reason: 'noise' };
  }
  return { shouldWake: false, reason: null };
}

export function createInitialSleeperSummary(): SleeperNestSummary {
  return {
    total: SLEEPER_NEST_SPECS.length,
    awake: 0,
    wokenThisRun: 0,
  };
}

// ============================================================================
// 4. CCTV Security Desk / "Man in the Chair" Terminal (Lethal Company / GTFO)
// ============================================================================

export interface CctvCameraSpec {
  id: string;
  label: string;
  sector: string;
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  coverageRadius: number;
}

export const CCTV_CAMERAS: CctvCameraSpec[] = [
  {
    id: 'cam_courtyard',
    label: 'CAM-01 · Central Courtyard',
    sector: 'Central Plaza & Workshop Approach',
    x: -2,
    y: 11.5,
    z: 24,
    lookX: -2,
    lookY: 1.2,
    lookZ: 4,
    coverageRadius: 24,
  },
  {
    id: 'cam_reactor',
    label: 'CAM-02 · Reactor No. 4 North',
    sector: 'North Rail Tunnel & Sarcophagus Apron',
    x: 4,
    y: 12.0,
    z: -18,
    lookX: 0,
    lookY: 1.5,
    lookZ: -38,
    coverageRadius: 26,
  },
  {
    id: 'cam_motorpool',
    label: 'CAM-03 · West Motor Pool',
    sector: 'KAMAZ-4310 Truck & Convoy Road',
    x: -22,
    y: 10.5,
    z: 6,
    lookX: -34,
    lookY: 1.5,
    lookZ: -6,
    coverageRadius: 24,
  },
  {
    id: 'cam_helipad',
    label: 'CAM-04 · East Concrete Helipad',
    sector: 'Mi-8 Airlift & Transformer Yard',
    x: 20,
    y: 11.0,
    z: -4,
    lookX: 34,
    lookY: 1.5,
    lookZ: -12,
    coverageRadius: 26,
  },
  {
    id: 'cam_substation',
    label: 'CAM-05 · Substation Corridor',
    sector: 'Crafting Workshop & Vault Alpha',
    x: -18,
    y: 9.5,
    z: 22,
    lookX: -8,
    lookY: 1.2,
    lookZ: 14,
    coverageRadius: 22,
  },
];

export const CCTV_SECURITY_DESK_POS = {
  x: -9.2,
  z: 19.6,
  interactRadius: 3.4,
} as const;

export function createInitialCctvFeeds(): CctvCameraFeedHud[] {
  return CCTV_CAMERAS.map((cam) => ({
    id: cam.id,
    label: cam.label,
    sector: cam.sector,
    x: cam.x,
    z: cam.z,
    anomaliesInRange: 0,
    nearestAnomalyPos: null,
    sleepersInRange: 0,
    floodlightPulseCooldownSec: 0,
    magLockCooldownSec: 0,
  }));
}

// ============================================================================
// 5. Signature Operator "Rigs" & Career Armory Upgrades (The Outlast Trials)
// ============================================================================

export interface OperatorRigSpec {
  classId: OperatorClassId;
  name: string;
  shortLabel: string;
  baseCooldownSec: number;
  upgradedCooldownSec: number;
  upgradeId: CareerUpgradeId;
  description: string;
  upgradedBonus: string;
  accentHex: string;
}

export const OPERATOR_RIG_SPECS: Record<OperatorClassId, OperatorRigSpec> = {
  engineer: {
    classId: 'engineer',
    name: 'Arc-Shock Tripwire',
    shortLabel: 'TRIPWIRE',
    baseCooldownSec: 36,
    upgradedCooldownSec: 24,
    upgradeId: 'rig_arc_capacitor',
    description: 'Deploys a 3D copper arc-mine ahead of you that electro-stuns crossing stalkers for 5.5s.',
    upgradedBonus: 'Overcharged Capacitor: -12s cooldown & 8.0s stun duration.',
    accentHex: '#f59e0b',
  },
  medic: {
    classId: 'medic',
    name: 'Aerosol Stim-Mist',
    shortLabel: 'STIM-MIST',
    baseCooldownSec: 40,
    upgradedCooldownSec: 26,
    upgradeId: 'rig_stim_canister',
    description: 'Releases regenerative aerosol restoring +28 HP, +35% Psy-Stability, and +40 Stamina.',
    upgradedBonus: 'Rapid Stim Canister: -14s cooldown, +42 HP & clears active bleeding.',
    accentHex: '#4ade80',
  },
  scout: {
    classId: 'scout',
    name: 'Thermal Wall-Pulse',
    shortLabel: 'THERMAL',
    baseCooldownSec: 30,
    upgradedCooldownSec: 20,
    upgradeId: 'rig_thermal_optics',
    description: '6-second thermal visor scan revealing all stalkers, sleepers, artifacts, and contraband.',
    upgradedBonus: 'Deep-Scan Optics: -10s cooldown & 10s scan duration + auto-pings nearest stalker.',
    accentHex: '#38bdf8',
  },
};

export interface CareerUpgradeSpec {
  id: CareerUpgradeId;
  name: string;
  category: 'rig' | 'field';
  operatorClass?: OperatorClassId;
  costCredits: number;
  description: string;
}

export const CAREER_UPGRADE_LIST: CareerUpgradeId[] = [
  'rig_arc_capacitor',
  'rig_stim_canister',
  'rig_thermal_optics',
  'gear_heavy_harness',
  'gear_veles_blueprint',
  'gear_reinforced_seals',
];

export const CAREER_UPGRADES: Record<CareerUpgradeId, CareerUpgradeSpec> = {
  rig_arc_capacitor: {
    id: 'rig_arc_capacitor',
    name: 'Overcharged Arc Capacitor',
    category: 'rig',
    operatorClass: 'engineer',
    costCredits: 180,
    description: 'Field Engineer Rig: Cuts Arc-Shock Tripwire cooldown to 24s and extends creature stun to 8.0s.',
  },
  rig_stim_canister: {
    id: 'rig_stim_canister',
    name: 'Pressurized Stim Canister',
    category: 'rig',
    operatorClass: 'medic',
    costCredits: 180,
    description: 'Zone Medic Rig: Cuts Stim-Mist cooldown to 26s, boosts heal to +42 HP, and stops bleeding.',
  },
  rig_thermal_optics: {
    id: 'rig_thermal_optics',
    name: 'Deep-Scan Thermal Optics',
    category: 'rig',
    operatorClass: 'scout',
    costCredits: 180,
    description: 'Pripyat Scout Rig: Cuts Thermal Pulse cooldown to 20s and extends wall-reveal scan to 10s.',
  },
  gear_heavy_harness: {
    id: 'gear_heavy_harness',
    name: 'Exoskeleton Load Harness',
    category: 'field',
    costCredits: 160,
    description: 'Increases carry weight capacity from 28 kg to 40 kg so Contraband & Assemblies slow you less.',
  },
  gear_veles_blueprint: {
    id: 'gear_veles_blueprint',
    name: 'Veles Detector Issue',
    category: 'field',
    costCredits: 220,
    description: 'Start every run with the Tier-2 Veles Handheld Radar Scope already equipped.',
  },
  gear_reinforced_seals: {
    id: 'gear_reinforced_seals',
    name: 'Reinforced Soviet Seals',
    category: 'field',
    costCredits: 140,
    description: 'Reduces storm/tool durability wear by 40% and starts each run with +1 Field Maintenance Kit.',
  },
};

export function createInitialOperatorRigState(
  classId: OperatorClassId,
  unlockedUpgrades: CareerUpgradeId[] = [],
): OperatorRigState {
  const spec = OPERATOR_RIG_SPECS[classId] ?? OPERATOR_RIG_SPECS.engineer;
  const upgraded = unlockedUpgrades.includes(spec.upgradeId);
  return {
    classId,
    name: spec.name,
    cooldownSec: 0,
    maxCooldownSec: upgraded ? spec.upgradedCooldownSec : spec.baseCooldownSec,
    activeEffectSec: 0,
    chargesUsed: 0,
    upgraded,
  };
}

export function triggerOperatorRig(state: OperatorRigState): {
  fired: boolean;
  next: OperatorRigState;
} {
  if (state.cooldownSec > 0.05) {
    return { fired: false, next: state };
  }
  const activeSec =
    state.classId === 'scout'
      ? state.upgraded
        ? 10.0
        : 6.0
      : state.classId === 'medic'
        ? 3.5
        : 2.0;
  return {
    fired: true,
    next: {
      ...state,
      cooldownSec: state.maxCooldownSec,
      activeEffectSec: activeSec,
      chargesUsed: state.chargesUsed + 1,
    },
  };
}

export function stepOperatorRig(state: OperatorRigState, dt: number): OperatorRigState {
  if (state.cooldownSec <= 0 && state.activeEffectSec <= 0) return state;
  return {
    ...state,
    cooldownSec: Math.max(0, state.cooldownSec - dt),
    activeEffectSec: Math.max(0, state.activeEffectSec - dt),
  };
}

// ============================================================================
// 6. Synchronized Bio-Scan Security Vaults (GTFO)
// ============================================================================

export interface BioScanVaultSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  requiredSec: number;
}

export const BIOSCAN_VAULT_SPECS: BioScanVaultSpec[] = [
  {
    id: 'bioscan_substation_alpha',
    label: 'Substation Bio-Vault Alpha',
    x: -14.5,
    z: 8.5,
    radius: 2.5,
    requiredSec: 6.0,
  },
  {
    id: 'bioscan_reactor_telemetry',
    label: 'Reactor Telemetry Vault',
    x: 11.0,
    z: -24.0,
    radius: 2.5,
    requiredSec: 6.5,
  },
];

export function createInitialBioScanVaults(): BioScanVaultHud[] {
  return BIOSCAN_VAULT_SPECS.map((s) => ({
    id: s.id,
    label: s.label,
    x: s.x,
    z: s.z,
    progressSec: 0,
    requiredSec: s.requiredSec,
    completed: false,
    scanningNow: false,
  }));
}

export function stepBioScanVault(
  vault: BioScanVaultHud,
  playerInRing: boolean,
  squadmateInRing: boolean,
  dt: number,
): { next: BioScanVaultHud; justCompleted: boolean } {
  if (vault.completed) {
    return { next: { ...vault, scanningNow: false }, justCompleted: false };
  }
  if (!playerInRing) {
    const decayed = Math.max(0, vault.progressSec - dt * 0.45);
    return {
      next: { ...vault, progressSec: decayed, scanningNow: false },
      justCompleted: false,
    };
  }
  const speedMult = squadmateInRing ? 1.55 : 1.0;
  const nextProg = vault.progressSec + dt * speedMult;
  if (nextProg >= vault.requiredSec) {
    return {
      next: {
        ...vault,
        progressSec: vault.requiredSec,
        completed: true,
        scanningNow: false,
      },
      justCompleted: true,
    };
  }
  return {
    next: {
      ...vault,
      progressSec: nextProg,
      scanningNow: true,
    },
    justCompleted: false,
  };
}

// ============================================================================
// 7. Tiered Anomaly & Artifact Detector (Echo -> Veles) (S.T.A.L.K.E.R. 2 / Into the Radius)
// ============================================================================

export const DETECTOR_MAX_RANGE_ECHO = 26;
export const DETECTOR_MAX_RANGE_VELES = 42;
export const ARTIFACT_DECLOAK_RANGE_METERS = 11.5;

export function createInitialDetectorState(tier: DetectorTier = 'echo'): DetectorState {
  return {
    active: false,
    tier,
    nearestTargetDist: null,
    nearestTargetKind: null,
    nearestTargetRelAngle: 0,
    signalStrength: 0,
    targets: [],
  };
}

export function computeDetectorReading(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  active: boolean,
  tier: DetectorTier,
  worldTargets: Array<{
    id: string;
    kind: 'artifact' | 'sleeper' | 'contraband' | 'hazard';
    x: number;
    z: number;
  }>,
): DetectorState {
  if (!active) {
    return {
      active: false,
      tier,
      nearestTargetDist: null,
      nearestTargetKind: null,
      nearestTargetRelAngle: 0,
      signalStrength: 0,
      targets: [],
    };
  }

  const maxRange = tier === 'veles' ? DETECTOR_MAX_RANGE_VELES : DETECTOR_MAX_RANGE_ECHO;
  const sinY = Math.sin(playerYaw);
  const cosY = Math.cos(playerYaw);
  // Forward in Three.js yaw convention is (-sinY, -cosY), right is (cosY, -sinY)
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let nearestDist = Infinity;
  let nearestKind: 'artifact' | 'sleeper' | 'contraband' | 'hazard' | null = null;
  let nearestAngle = 0;

  const detected: DetectorState['targets'] = [];

  for (const t of worldTargets) {
    const dx = t.x - playerX;
    const dz = t.z - playerZ;
    const dist = Math.hypot(dx, dz);
    if (dist > maxRange) continue;

    // Echo only reliably locks onto artifacts & hazards; Veles maps everything
    if (tier === 'echo' && t.kind === 'sleeper' && dist > 14) continue;

    const localForward = dx * fwdX + dz * fwdZ;
    const localRight = dx * rightX + dz * rightZ;
    const relAngle = Math.atan2(localRight, localForward);

    if (dist < nearestDist) {
      nearestDist = dist;
      nearestKind = t.kind;
      nearestAngle = relAngle;
    }

    detected.push({
      id: t.id,
      kind: t.kind,
      relX: Math.max(-1, Math.min(1, localRight / maxRange)),
      relZ: Math.max(-1, Math.min(1, -localForward / maxRange)),
      distMeters: Math.round(dist),
    });
  }

  const signalStrength =
    Number.isFinite(nearestDist) ? Math.max(0.08, Math.min(1, 1 - nearestDist / maxRange)) : 0;

  return {
    active: true,
    tier,
    nearestTargetDist: Number.isFinite(nearestDist) ? Math.round(nearestDist * 10) / 10 : null,
    nearestTargetKind: nearestKind,
    nearestTargetRelAngle: Math.round(nearestAngle * 100) / 100,
    signalStrength: Math.round(signalStrength * 100) / 100,
    targets: detected.slice(0, 14),
  };
}

// ============================================================================
// 8. Weight Encumbrance & Optional "Greed" Contraband (Lethal Company)
// ============================================================================

export interface ContrabandCoreSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  weightKg: number;
  creditValue: number;
}

export const CONTRABAND_CORE_SPECS: ContrabandCoreSpec[] = [
  { id: 'core_reactor_blackbox', label: 'Reactor No. 4 Black-Box Core', x: -5.5, z: -33.0, weightKg: 6.5, creditValue: 120 },
  { id: 'core_helipad_telemetry', label: 'Mi-8 Telemetry Data Core', x: 30.5, z: -22.5, weightKg: 6.0, creditValue: 120 },
  { id: 'core_motorpool_cipher', label: 'KGB Convoy Cipher Drive', x: -31.5, z: 7.5, weightKg: 6.0, creditValue: 120 },
  { id: 'core_substation_tape', label: 'Substation Isotope Ledger', x: 22.0, z: 12.0, weightKg: 5.5, creditValue: 120 },
];

export function computeEncumbranceState(opts: {
  craftedPartsCount: number;
  contrabandCount: number;
  salvageCount: number;
  hasHeavyHarness: boolean;
}): EncumbranceState {
  const maxWeightKg = opts.hasHeavyHarness ? 40 : 28;
  const carryWeightKg =
    Math.round(
      (4.0 + opts.craftedPartsCount * 5.5 + opts.contrabandCount * 6.0 + opts.salvageCount * 0.45) * 10,
    ) / 10;
  const ratio = carryWeightKg / maxWeightKg;
  const tier: EncumbranceTier = ratio >= 0.85 ? 'overburdened' : ratio >= 0.6 ? 'heavy' : 'light';
  const greedMultiplier = Math.round((1 + opts.contrabandCount * 0.35) * 100) / 100;

  return {
    carryWeightKg,
    maxWeightKg,
    tier,
    contrabandCount: opts.contrabandCount,
    totalContrabandInSector: CONTRABAND_CORE_SPECS.length,
    greedMultiplier,
  };
}

export function getEncumbranceMovementModifiers(tier: EncumbranceTier): {
  speedMult: number;
  staminaDrainMult: number;
} {
  if (tier === 'overburdened') return { speedMult: 0.78, staminaDrainMult: 1.55 };
  if (tier === 'heavy') return { speedMult: 0.9, staminaDrainMult: 1.24 };
  return { speedMult: 1.0, staminaDrainMult: 1.0 };
}

// ============================================================================
// 9. Randomized Sector Layouts & Bonus Contracts (GTFO / The Outlast Trials)
// ============================================================================

export interface SectorLayoutVariantSpec {
  id: SectorLayoutVariantId;
  label: string;
  shortDesc: string;
  barricades: Array<{ x: number; z: number; rotY: number; length: number }>;
  breakerOffsetIndex: number;
}

export const SECTOR_LAYOUT_VARIANTS: Record<SectorLayoutVariantId, SectorLayoutVariantSpec> = {
  standard_grid: {
    id: 'standard_grid',
    label: 'Layout A · Standard Sector Grid',
    shortDesc: 'Open central avenue · Baseline barricade perimeter',
    barricades: [
      { x: -7.5, z: 3.5, rotY: 0.25, length: 4.4 },
      { x: 13.5, z: -4.0, rotY: -0.4, length: 4.4 },
    ],
    breakerOffsetIndex: 0,
  },
  north_lockdown: {
    id: 'north_lockdown',
    label: 'Layout B · North Containment Lockdown',
    shortDesc: 'Reinforced concrete roadblocks along northern Reactor plaza',
    barricades: [
      { x: -3.5, z: -12.5, rotY: 0.08, length: 5.2 },
      { x: 9.5, z: -14.0, rotY: -0.22, length: 4.8 },
      { x: -18.5, z: -4.0, rotY: 1.4, length: 4.2 },
    ],
    breakerOffsetIndex: 1,
  },
  east_surge: {
    id: 'east_surge',
    label: 'Layout C · East Substation Cordons',
    shortDesc: 'Shifted blast barriers guarding transformer & helipad approaches',
    barricades: [
      { x: 14.5, z: 5.0, rotY: 1.25, length: 5.0 },
      { x: 20.5, z: -15.5, rotY: 0.35, length: 4.6 },
      { x: -13.5, z: -16.0, rotY: -0.5, length: 4.4 },
    ],
    breakerOffsetIndex: 2,
  },
};

export const SECTOR_LAYOUT_LIST: SectorLayoutVariantId[] = [
  'standard_grid',
  'north_lockdown',
  'east_surge',
];

const ALL_SIDE_CONTRACTS: Array<Omit<SideContractState, 'completed' | 'failed'>> = [
  {
    id: 'zero_lockers',
    title: 'No Lockers Used',
    description: 'Extract without hiding inside any metal locker.',
    rewardCredits: 110,
  },
  {
    id: 'hauler_two_cores',
    title: 'Greed Protocol',
    description: 'Haul at least 2 Black-Box Contraband Cores out of Sector 4.',
    rewardCredits: 140,
  },
  {
    id: 'bioscan_breach',
    title: 'Vault Biometrics',
    description: 'Complete at least 1 synchronized Bio-Scan Security Vault.',
    rewardCredits: 120,
  },
  {
    id: 'iron_mind',
    title: 'Iron Mind',
    description: 'Maintain 65%+ Psy-Stability through extraction.',
    rewardCredits: 100,
  },
  {
    id: 'silent_sleepers',
    title: 'Don’t Wake the Nest',
    description: 'Complete the run without waking any Dormant Sleeper.',
    rewardCredits: 130,
  },
  {
    id: 'artifact_hunter',
    title: 'Zone Collector',
    description: 'Recover at least 2 Radioactive Zone Artifacts.',
    rewardCredits: 125,
  },
];

export function selectRunLayoutAndContracts(seed: number): {
  layoutVariant: SectorLayoutVariantId;
  contracts: SideContractState[];
} {
  const safeSeed = Math.abs(Math.floor(seed)) || 1986;
  const layoutVariant = SECTOR_LAYOUT_LIST[safeSeed % SECTOR_LAYOUT_LIST.length];

  const pool = [...ALL_SIDE_CONTRACTS];
  const picked: SideContractState[] = [];
  let s = safeSeed * 7 + 31;
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const idx = s % pool.length;
    const chosen = pool.splice(idx, 1)[0];
    picked.push({ ...chosen, completed: false, failed: false });
  }
  return { layoutVariant, contracts: picked };
}

export function evaluateSideContracts(
  contracts: SideContractState[],
  telemetry: {
    lockerHides: number;
    contrabandCount: number;
    bioScansCompleted: number;
    psyStability: number;
    sleepersWoken: number;
    ownedArtifactsCount: number;
    victory: boolean;
  },
): SideContractState[] {
  return contracts.map((c) => {
    switch (c.id) {
      case 'zero_lockers':
        return {
          ...c,
          failed: telemetry.lockerHides > 0,
          completed: telemetry.victory && telemetry.lockerHides === 0,
        };
      case 'hauler_two_cores':
        return {
          ...c,
          failed: false,
          completed: telemetry.contrabandCount >= 2,
        };
      case 'bioscan_breach':
        return {
          ...c,
          failed: false,
          completed: telemetry.bioScansCompleted >= 1,
        };
      case 'iron_mind':
        return {
          ...c,
          failed: telemetry.psyStability < 65,
          completed: telemetry.victory && telemetry.psyStability >= 65,
        };
      case 'silent_sleepers':
        return {
          ...c,
          failed: telemetry.sleepersWoken > 0,
          completed: telemetry.victory && telemetry.sleepersWoken === 0,
        };
      case 'artifact_hunter':
        return {
          ...c,
          failed: false,
          completed: telemetry.ownedArtifactsCount >= 2,
        };
      default:
        return c;
    }
  });
}

export function computeRunCreditsEarned(opts: {
  victory: boolean;
  difficulty: DifficultyId;
  breakersRepaired: number;
  contrabandCount: number;
  completedContracts: SideContractState[];
}): number {
  const diffMult = opts.difficulty === 'nightmare' ? 1.6 : opts.difficulty === 'hardcore' ? 1.3 : 1.0;
  const base = opts.victory ? 160 : 35 + opts.breakersRepaired * 20;
  const contrabandBonus = opts.contrabandCount * (opts.victory ? 120 : 35);
  const contractBonus = opts.completedContracts
    .filter((c) => c.completed)
    .reduce((acc, c) => acc + c.rewardCredits, 0);
  return Math.round((base + contrabandBonus + contractBonus) * diffMult);
}

// ============================================================================
// 10. Field Equipment Wear & Quick Maintenance (Into the Radius)
// ============================================================================

export function createInitialGearWearState(hasReinforcedSeals = false): GearWearState {
  return {
    flashlightCondition: 100,
    gasMaskSeal: 100,
    breachToolsCondition: 100,
    repairKits: hasReinforcedSeals ? 2 : 1,
    needsMaintenance: false,
  };
}

export function stepGearWear(
  state: GearWearState,
  opts: {
    dt: number;
    weather: WeatherType;
    blowoutActive: boolean;
    flashlightOn: boolean;
    gasMaskEquipped: boolean;
    hasReinforcedSeals: boolean;
  },
): GearWearState {
  const sealFactor = opts.hasReinforcedSeals ? 0.6 : 1.0;
  const stormMult =
    opts.weather === 'fallout_storm'
      ? 2.2
      : opts.weather === 'acid_rain'
        ? 1.7
        : opts.weather === 'ash_blizzard'
          ? 1.45
          : 0.7;
  const blowoutAdd = opts.blowoutActive ? 1.6 : 0;

  const flashLoss = opts.flashlightOn ? (0.14 * stormMult + blowoutAdd * 0.5) * sealFactor * opts.dt : 0;
  const maskLoss = opts.gasMaskEquipped ? (0.18 * stormMult + blowoutAdd * 0.8) * sealFactor * opts.dt : 0;

  const nextFlash = Math.max(12, state.flashlightCondition - flashLoss);
  const nextMask = Math.max(15, state.gasMaskSeal - maskLoss);
  const needsMaintenance = nextFlash < 45 || nextMask < 45 || state.breachToolsCondition < 45;

  return {
    ...state,
    flashlightCondition: Math.round(nextFlash * 10) / 10,
    gasMaskSeal: Math.round(nextMask * 10) / 10,
    needsMaintenance,
  };
}

export function applyToolBreachWear(state: GearWearState, hasReinforcedSeals: boolean, amount = 18): GearWearState {
  const loss = Math.round(amount * (hasReinforcedSeals ? 0.6 : 1.0));
  const nextTools = Math.max(15, state.breachToolsCondition - loss);
  return {
    ...state,
    breachToolsCondition: nextTools,
    needsMaintenance: state.flashlightCondition < 45 || state.gasMaskSeal < 45 || nextTools < 45,
  };
}

export function performFieldMaintenance(
  state: GearWearState,
  freeWorkshopBench = false,
): { repaired: boolean; next: GearWearState; message: string } {
  const alreadyFull =
    state.flashlightCondition >= 98 && state.gasMaskSeal >= 98 && state.breachToolsCondition >= 98;
  if (alreadyFull) {
    return {
      repaired: false,
      next: state,
      message: 'All field equipment is already in peak condition.',
    };
  }
  if (!freeWorkshopBench && state.repairKits <= 0) {
    return {
      repaired: false,
      next: state,
      message: 'No Field Maintenance Kits left. Use the Crafting Workshop bench or craft a kit.',
    };
  }
  return {
    repaired: true,
    next: {
      flashlightCondition: 100,
      gasMaskSeal: 100,
      breachToolsCondition: 100,
      repairKits: freeWorkshopBench ? state.repairKits : state.repairKits - 1,
      needsMaintenance: false,
    },
    message: freeWorkshopBench
      ? 'Workshop Bench Tune-Up complete: Flashlight, GP-5 Seals & Breaching Tools restored to 100%.'
      : 'Field Maintenance Kit applied: All gear restored to 100% condition.',
  };
}

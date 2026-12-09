import type {
  BandageChannelState,
  FieldRadioState,
  GridPowerMode,
  ZoneArtifactId,
} from './types';

export interface ZoneArtifactSpec {
  id: ZoneArtifactId;
  name: string;
  shortLabel: string;
  perkText: string;
  drawbackText: string;
  accentHex: string;
  colorInt: number;
  spawnPos: { x: number; z: number };
  locationHint: string;
  staminaRegenMult: number;
  noiseMult: number;
  electroDamageMult: number;
  radSicknessPerSec: number; // positive increases radiation sickness, negative reduces
}

export const MAX_EQUIPPED_ARTIFACTS = 2;

export const ZONE_ARTIFACTS: Record<ZoneArtifactId, ZoneArtifactSpec> = {
  cherenkov_shard: {
    id: 'cherenkov_shard',
    name: 'Cherenkov Shard',
    shortLabel: 'SHARD',
    perkText: '+55% stamina recovery & sprint endurance',
    drawbackText: '+0.85%/s radiation buildup while belted',
    accentHex: '#38bdf8',
    colorInt: 0x38bdf8,
    spawnPos: { x: -16, z: -22 },
    locationHint: 'North-West Electro Pocket',
    staminaRegenMult: 1.55,
    noiseMult: 1.0,
    electroDamageMult: 1.0,
    radSicknessPerSec: 0.85,
  },
  lead_sponge: {
    id: 'lead_sponge',
    name: 'Lead Sponge',
    shortLabel: 'SPONGE',
    perkText: '-40% footstep acoustic noise & -0.4%/s ambient rad purge',
    drawbackText: '-12% stamina regeneration (heavy lead mass)',
    accentHex: '#4ade80',
    colorInt: 0x4ade80,
    spawnPos: { x: 25, z: -12 },
    locationHint: 'East Substation Trench',
    staminaRegenMult: 0.88,
    noiseMult: 0.6,
    electroDamageMult: 1.0,
    radSicknessPerSec: -0.4,
  },
  static_core: {
    id: 'static_core',
    name: 'Static Core',
    shortLabel: 'STATIC',
    perkText: '-65% Electro-Arc & Vortex shock damage',
    drawbackText: '+0.65%/s radiation buildup while belted',
    accentHex: '#c084fc',
    colorInt: 0xc084fc,
    spawnPos: { x: 14, z: 18 },
    locationHint: 'South-East Transformer Pit',
    staminaRegenMult: 1.08,
    noiseMult: 0.92,
    electroDamageMult: 0.35,
    radSicknessPerSec: 0.65,
  },
};

export const ZONE_ARTIFACT_LIST: ZoneArtifactId[] = [
  'cherenkov_shard',
  'lead_sponge',
  'static_core',
];

export interface ArtifactModifierTotals {
  staminaRegenMult: number;
  noiseMult: number;
  electroDamageMult: number;
  radSicknessPerSec: number;
}

export function computeArtifactModifiers(equipped: ZoneArtifactId[]): ArtifactModifierTotals {
  let staminaRegenMult = 1.0;
  let noiseMult = 1.0;
  let electroDamageMult = 1.0;
  let radSicknessPerSec = 0;

  for (const id of equipped.slice(0, MAX_EQUIPPED_ARTIFACTS)) {
    const spec = ZONE_ARTIFACTS[id];
    if (!spec) continue;
    staminaRegenMult *= spec.staminaRegenMult;
    noiseMult *= spec.noiseMult;
    electroDamageMult *= spec.electroDamageMult;
    radSicknessPerSec += spec.radSicknessPerSec;
  }

  return {
    staminaRegenMult: Math.round(staminaRegenMult * 100) / 100,
    noiseMult: Math.round(noiseMult * 100) / 100,
    electroDamageMult: Math.round(electroDamageMult * 100) / 100,
    radSicknessPerSec: Math.round(radSicknessPerSec * 100) / 100,
  };
}

export function toggleArtifactOnBelt(
  owned: ZoneArtifactId[],
  equipped: ZoneArtifactId[],
  artifactId: ZoneArtifactId,
): ZoneArtifactId[] {
  if (!owned.includes(artifactId)) return equipped;
  if (equipped.includes(artifactId)) {
    return equipped.filter((id) => id !== artifactId);
  }
  if (equipped.length >= MAX_EQUIPPED_ARTIFACTS) {
    return [...equipped.slice(1), artifactId];
  }
  return [...equipped, artifactId];
}

// ============================================================================
// Soviet R-105 Handheld Field Radio Tuner & Mi-8 Emergency Supply Drop
// ============================================================================

export type RadioChannelId = 'safe_codes' | 'patrol_intel' | 'mi8_drop';

export interface RadioChannelSpec {
  id: RadioChannelId;
  frequencyMhz: number;
  bandLabel: string;
  callsign: string;
  description: string;
}

export const RADIO_MIN_MHZ = 100.0;
export const RADIO_MAX_MHZ = 125.0;

export const RADIO_CHANNELS: RadioChannelSpec[] = [
  {
    id: 'safe_codes',
    frequencyMhz: 104.2,
    bandLabel: '104.2 MHz',
    callsign: 'PRIPYAT VAULT TELEMETRY',
    description: 'Encrypted number station broadcasting Sector 4 armored safe dial codes.',
  },
  {
    id: 'patrol_intel',
    frequencyMhz: 114.8,
    bandLabel: '114.8 MHz',
    callsign: 'OBSERVATION POST KROKODIL',
    description: 'Live perimeter motion scanner bearing for the nearest stalking anomaly.',
  },
  {
    id: 'mi8_drop',
    frequencyMhz: 121.5,
    bandLabel: '121.5 MHz',
    callsign: 'MI-8 LIQUIDATOR AIRLIFT',
    description: 'One-time emergency parachute crate (Meds, Filters, Welding Rods) — smoke flare lures anomalies.',
  },
];

export function createInitialFieldRadioState(): FieldRadioState {
  return {
    frequencyMhz: 108.0,
    supplyDropCalled: false,
    supplyDropActive: false,
    supplyDropLooted: false,
    supplyDropPos: null,
    interceptedSafeCodes: [],
    lastPatrolIntel: null,
  };
}

export function evaluateRadioSignal(frequencyMhz: number): {
  channel: RadioChannelSpec | null;
  signalStrength: number; // 0..1
  locked: boolean;
} {
  let best: RadioChannelSpec | null = null;
  let bestDelta = Infinity;
  for (const ch of RADIO_CHANNELS) {
    const d = Math.abs(ch.frequencyMhz - frequencyMhz);
    if (d < bestDelta) {
      bestDelta = d;
      best = ch;
    }
  }
  if (!best || bestDelta > 2.2) {
    return { channel: null, signalStrength: 0.08, locked: false };
  }
  const strength = Math.max(0.1, Math.min(1, 1 - bestDelta / 2.2));
  const locked = bestDelta <= 0.45;
  return {
    channel: locked || strength > 0.45 ? best : null,
    signalStrength: Math.round(strength * 100) / 100,
    locked,
  };
}

// ============================================================================
// Substation Power Routing (Workshop Relay Bus)
// ============================================================================

export interface GridPowerModeSpec {
  id: GridPowerMode;
  label: string;
  shortLabel: string;
  accentHex: string;
  description: string;
}

export const GRID_POWER_MODES: Record<GridPowerMode, GridPowerModeSpec> = {
  floodlights: {
    id: 'floodlights',
    label: 'Courtyard Floodlights',
    shortLabel: 'FLOODLIGHTS',
    accentHex: '#f59e0b',
    description: 'Overdrives sodium yard pylons, slowing stalking anomalies by 22% in lit courtyards.',
  },
  mag_locks: {
    id: 'mag_locks',
    label: 'Door Mag-Locks',
    shortLabel: 'MAG-LOCKS',
    accentHex: '#38bdf8',
    description: 'Remotely seals open refuge doors and engages electromagnetic bolts against breaches.',
  },
  evac_overcharge: {
    id: 'evac_overcharge',
    label: 'Extraction Overcharge',
    shortLabel: 'EVAC +30%',
    accentHex: '#4ade80',
    description: 'Diverts high-voltage relay current to your escape vehicle, cutting final Holdout time by 30%.',
  },
};

export function computeGridPowerEffects(
  mode: GridPowerMode,
  breakersPowered: number,
): {
  active: boolean;
  floodlightBoost: number;
  stalkerFloodlightSpeedMult: number;
  magLocksEngaged: boolean;
  holdoutDurationMult: number;
} {
  if (breakersPowered <= 0) {
    return {
      active: false,
      floodlightBoost: 1.0,
      stalkerFloodlightSpeedMult: 1.0,
      magLocksEngaged: false,
      holdoutDurationMult: 1.0,
    };
  }
  if (mode === 'floodlights') {
    return {
      active: true,
      floodlightBoost: 1.45,
      stalkerFloodlightSpeedMult: 0.78,
      magLocksEngaged: false,
      holdoutDurationMult: 1.0,
    };
  }
  if (mode === 'mag_locks') {
    return {
      active: true,
      floodlightBoost: 0.72,
      stalkerFloodlightSpeedMult: 1.0,
      magLocksEngaged: true,
      holdoutDurationMult: 1.0,
    };
  }
  return {
    active: true,
    floodlightBoost: 0.82,
    stalkerFloodlightSpeedMult: 1.0,
    magLocksEngaged: false,
    holdoutDurationMult: 0.7,
  };
}

// ============================================================================
// Channeled Field Bandaging (2.5s) & Blood-Scent Tracking
// ============================================================================

export const BANDAGE_CHANNEL_SEC = 2.5;

export function createInitialBandageState(): BandageChannelState {
  return {
    active: false,
    progressSec: 0,
    totalSec: BANDAGE_CHANNEL_SEC,
    bleeding: false,
  };
}

export function stepBandageChannel(
  state: BandageChannelState,
  dt: number,
  sprinting: boolean,
): {
  next: BandageChannelState;
  completed: boolean;
  cancelled: boolean;
} {
  if (!state.active) {
    return { next: state, completed: false, cancelled: false };
  }
  if (sprinting) {
    return {
      next: { ...state, active: false, progressSec: 0 },
      completed: false,
      cancelled: true,
    };
  }
  const nextProgress = state.progressSec + dt;
  if (nextProgress >= state.totalSec) {
    return {
      next: { active: false, progressSec: 0, totalSec: state.totalSec, bleeding: false },
      completed: true,
      cancelled: false,
    };
  }
  return {
    next: { ...state, progressSec: nextProgress },
    completed: false,
    cancelled: false,
  };
}

export function computeBloodScentBonus(bleeding: boolean): {
  noiseBoost: number;
  stalkerDetectionBonusMeters: number;
} {
  return bleeding
    ? { noiseBoost: 18, stalkerDetectionBonusMeters: 11 }
    : { noiseBoost: 0, stalkerDetectionBonusMeters: 0 };
}

// ============================================================================
// Acoustic "Mimic" Horror Variant — Distorted Fake Squadmate Radio Lures
// ============================================================================

export const MIMIC_LURE_LINES = [
  'O-over here... door is jammed... help me...',
  'Need revive... corner bunker... don’t leave me...',
  'Breaker is right here... open the door... please...',
  'Squad lead... I’m bleeding out in the dark... come quick...',
  'Found the safe parts... right behind this wall... hurry...',
];

export function buildMimicRadioTransmission(
  squadNames: string[],
  creatureDistMeters: number,
  seedIndex: number,
): {
  fakeSenderName: string;
  text: string;
  claimedDistanceMeters: number;
} {
  const pool = squadNames.length > 0 ? squadNames : ['Sgt. Volkov', 'Dr. Kovalenko', 'Eng. Petrenko'];
  const chosen = pool[Math.abs(seedIndex) % pool.length];
  const line = MIMIC_LURE_LINES[Math.abs(seedIndex * 3 + 1) % MIMIC_LURE_LINES.length];
  return {
    fakeSenderName: `${chosen} [STATIC]`,
    text: line,
    claimedDistanceMeters: Math.max(8, Math.round(creatureDistMeters)),
  };
}

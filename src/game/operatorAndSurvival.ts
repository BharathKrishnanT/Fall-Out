import type {
  ActiveMinigame,
  GasMaskState,
  OperatorClassId,
  StealthState,
  WeatherType,
} from './types';

export interface OperatorClassConfig {
  id: OperatorClassId;
  label: string;
  perkSummary: string;
  breakerSteps: number;
  radarRange: number;
  footstepNoiseMult: number;
  firstAidHealBonus: number;
  extraDoorWelders: number;
  extraFirstAid: number;
  extraAntiRad: number;
  extraFlares: number;
  startingSpareFilters: number;
}

export const OPERATOR_CLASS_LIST: OperatorClassId[] = ['engineer', 'medic', 'scout'];

export const OPERATOR_CLASSES: Record<OperatorClassId, OperatorClassConfig> = {
  engineer: {
    id: 'engineer',
    label: 'Field Engineer',
    perkSummary: '3-Step Fast Breakers · +1 Door Welder · 2 GP-5 Filters',
    breakerSteps: 3,
    radarRange: 74,
    footstepNoiseMult: 1.0,
    firstAidHealBonus: 0,
    extraDoorWelders: 1,
    extraFirstAid: 0,
    extraAntiRad: 0,
    extraFlares: 0,
    startingSpareFilters: 2,
  },
  medic: {
    id: 'medic',
    label: 'Zone Medic',
    perkSummary: '+20 HP Medkits · +1 First-Aid & +1 Anti-Rad',
    breakerSteps: 4,
    radarRange: 72,
    footstepNoiseMult: 1.0,
    firstAidHealBonus: 20,
    extraDoorWelders: 0,
    extraFirstAid: 1,
    extraAntiRad: 1,
    extraFlares: 0,
    startingSpareFilters: 1,
  },
  scout: {
    id: 'scout',
    label: 'Pripyat Scout',
    perkSummary: '108m CRT Radar · -38% Footstep Noise · +2 Flares',
    breakerSteps: 4,
    radarRange: 108,
    footstepNoiseMult: 0.62,
    firstAidHealBonus: 0,
    extraDoorWelders: 0,
    extraFirstAid: 0,
    extraAntiRad: 0,
    extraFlares: 2,
    startingSpareFilters: 1,
  },
};

export const BOLT_COOLDOWN_SEC = 1.2;
export const HAZARD_DISCHARGE_DURATION_SEC = 8.0;
export const ELECTRO_CREATURE_STUN_SEC = 3.2;

export function createInitialGasMask(opClass: OperatorClassId = 'engineer'): GasMaskState {
  const cfg = OPERATOR_CLASSES[opClass] ?? OPERATOR_CLASSES.engineer;
  return {
    equipped: false,
    filterPct: 100,
    spareFilters: cfg.startingSpareFilters,
    crackLevel: 0,
    condensation: 0,
  };
}

export function stepGasMask(
  mask: GasMaskState,
  weather: WeatherType,
  inHotZone: boolean,
  dt: number,
): { mask: GasMaskState; radiationProtectionMult: number } {
  if (!mask.equipped) {
    return {
      mask: {
        ...mask,
        condensation: Math.max(0, mask.condensation - dt * 0.25),
      },
      radiationProtectionMult: 1.0,
    };
  }

  const weatherDrain = weather === 'fallout_storm' ? 1.55 : weather === 'acid_rain' || weather === 'ash_blizzard' ? 1.28 : 1.0;
  const zoneDrain = inHotZone ? 1.45 : 1.0;
  const drainRate = 0.85 * weatherDrain * zoneDrain;
  const nextFilter = Math.max(0, mask.filterPct - drainRate * dt);
  const targetCond =
    weather === 'acid_rain'
      ? 0.85
      : weather === 'ash_blizzard'
        ? 0.72
        : inHotZone
          ? 0.55
          : 0.22;
  const nextCond = mask.condensation + (targetCond - mask.condensation) * Math.min(1, dt * 0.5);

  return {
    mask: {
      ...mask,
      filterPct: nextFilter,
      condensation: Math.max(0, Math.min(1, nextCond)),
    },
    radiationProtectionMult: nextFilter > 0 ? 0.58 : 1.0,
  };
}

export function swapGasMaskFilter(mask: GasMaskState): { mask: GasMaskState; swapped: boolean } {
  if (mask.spareFilters <= 0) {
    return { mask, swapped: false };
  }
  return {
    mask: {
      ...mask,
      filterPct: 100,
      spareFilters: mask.spareFilters - 1,
      condensation: Math.min(mask.condensation, 0.2),
    },
    swapped: true,
  };
}

export function crackGasMaskVisor(mask: GasMaskState): GasMaskState {
  if (!mask.equipped) return mask;
  const nextCrack = Math.min(3, mask.crackLevel + 1) as 0 | 1 | 2 | 3;
  return { ...mask, crackLevel: nextCrack };
}

export interface ZoneHazardSpec {
  id: string;
  kind: 'electro' | 'vortex';
  label: string;
  x: number;
  z: number;
  radius: number;
  damage: number;
  geigerPeak: number;
}

export interface ZoneHazardRuntime extends ZoneHazardSpec {
  dischargedTimer: number;
}

export const ZONE_HAZARDS: ZoneHazardSpec[] = [
  {
    id: 'hazard_electro_courtyard',
    kind: 'electro',
    label: 'Electro-Arc Field (North Plaza)',
    x: -11,
    z: -4,
    radius: 3.1,
    damage: 18,
    geigerPeak: 310,
  },
  {
    id: 'hazard_vortex_road',
    kind: 'vortex',
    label: 'Gravity Vortex (West Convoy Lane)',
    x: -29,
    z: 14,
    radius: 3.4,
    damage: 14,
    geigerPeak: 280,
  },
  {
    id: 'hazard_electro_substation',
    kind: 'electro',
    label: 'Electro-Arc Field (East Substation)',
    x: 24,
    z: -16,
    radius: 3.2,
    damage: 20,
    geigerPeak: 340,
  },
  {
    id: 'hazard_vortex_helipad',
    kind: 'vortex',
    label: 'Gravity Vortex (Helipad Apron)',
    x: 34,
    z: -42,
    radius: 3.5,
    damage: 16,
    geigerPeak: 320,
  },
  {
    id: 'hazard_electro_metro',
    kind: 'electro',
    label: 'Electro-Arc Field (Subway Approach)',
    x: -30,
    z: -38,
    radius: 3.1,
    damage: 18,
    geigerPeak: 330,
  },
];

export function evaluateHazardContact(
  px: number,
  pz: number,
  hazards: ZoneHazardRuntime[],
): {
  triggered: ZoneHazardRuntime | null;
  geigerBoost: number;
  pullX: number;
  pullZ: number;
  damage: number;
} {
  let triggered: ZoneHazardRuntime | null = null;
  let geigerBoost = 0;
  let pullX = 0;
  let pullZ = 0;
  let damage = 0;

  for (const h of hazards) {
    if (h.dischargedTimer > 0) continue;
    const dx = h.x - px;
    const dz = h.z - pz;
    const dist = Math.hypot(dx, dz);
    const senseRange = h.radius * 3.1;
    if (dist < senseRange) {
      const proximity01 = 1 - dist / senseRange;
      geigerBoost = Math.max(geigerBoost, Math.round(h.geigerPeak * proximity01));
    }
    if (dist <= h.radius) {
      triggered = h;
      damage = Math.max(damage, h.damage);
      if (h.kind === 'vortex' && dist > 0.15) {
        pullX += (dx / dist) * 4.2;
        pullZ += (dz / dist) * 4.2;
      }
    }
  }

  return { triggered, geigerBoost, pullX, pullZ, damage };
}

export function checkBoltDischargesHazard(
  bx: number,
  bz: number,
  hazards: ZoneHazardRuntime[],
): ZoneHazardRuntime | null {
  for (const h of hazards) {
    if (h.dischargedTimer > 0) continue;
    if (Math.hypot(h.x - bx, h.z - bz) <= h.radius + 1.1) {
      h.dischargedTimer = HAZARD_DISCHARGE_DURATION_SEC;
      return h;
    }
  }
  return null;
}

export interface HidingLockerSpec {
  id: string;
  buildingName: string;
  x: number;
  z: number;
  exitX: number;
  exitZ: number;
  facingYaw: number;
}

export const HIDING_LOCKERS: HidingLockerSpec[] = [
  {
    id: 'locker_checkpoint',
    buildingName: 'Checkpoint Guardhouse',
    x: -16.2,
    z: 16.4,
    exitX: -16.2,
    exitZ: 17.8,
    facingYaw: 0,
  },
  {
    id: 'locker_workshop',
    buildingName: 'Crafting Workshop',
    x: 15.8,
    z: 14.2,
    exitX: 14.4,
    exitZ: 14.2,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'locker_turbine',
    buildingName: 'Turbine Control Hall',
    x: -24.5,
    z: -13.2,
    exitX: -23.1,
    exitZ: -13.2,
    facingYaw: Math.PI / 2,
  },
  {
    id: 'locker_relay',
    buildingName: 'East Relay Bunker',
    x: 28.4,
    z: -10.5,
    exitX: 27.0,
    exitZ: -10.5,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'locker_motorpool',
    buildingName: 'Motor Pool Garage',
    x: 4.8,
    z: -24.5,
    exitX: 4.8,
    exitZ: -23.1,
    facingYaw: 0,
  },
];

export function createInitialStealthState(): StealthState {
  return {
    crouched: false,
    hidingLockerId: null,
    holdingBreath: false,
    breathPct: 100,
    noiseLevel: 10,
  };
}

export function computePlayerNoiseLevel(opts: {
  horizontalSpeed: number;
  sprinting: boolean;
  crouched: boolean;
  hidingInLocker: boolean;
  holdingBreath: boolean;
  flashlightOn: boolean;
  operatorClass: OperatorClassId;
  weather: WeatherType;
  recentImpulseNoise: number;
}): number {
  const cls = OPERATOR_CLASSES[opts.operatorClass] ?? OPERATOR_CLASSES.engineer;
  const weatherMask =
    opts.weather === 'ash_blizzard' ? 0.78 : opts.weather === 'fallout_storm' ? 0.84 : opts.weather === 'acid_rain' ? 0.88 : 1.0;

  let base = 10;
  if (opts.hidingInLocker) {
    base = opts.holdingBreath ? 2 : 12;
  } else if (opts.sprinting && opts.horizontalSpeed > 1.0) {
    base = 84 * cls.footstepNoiseMult;
  } else if (opts.crouched && opts.horizontalSpeed > 0.25) {
    base = 22 * cls.footstepNoiseMult;
  } else if (opts.horizontalSpeed > 0.35) {
    base = 48 * cls.footstepNoiseMult;
  } else if (opts.crouched) {
    base = 8;
  }

  if (opts.flashlightOn && !opts.hidingInLocker) {
    base += 8;
  }

  const combined = Math.max(base * weatherMask, opts.recentImpulseNoise);
  return Math.max(0, Math.min(100, Math.round(combined)));
}

export function stepBreathHold(
  stealth: StealthState,
  wantsHoldBreath: boolean,
  dt: number,
): { stealth: StealthState; gasped: boolean } {
  if (!stealth.hidingLockerId) {
    return {
      stealth: {
        ...stealth,
        holdingBreath: false,
        breathPct: Math.min(100, stealth.breathPct + dt * 28),
      },
      gasped: false,
    };
  }

  if (wantsHoldBreath && stealth.breathPct > 0) {
    const nextBreath = Math.max(0, stealth.breathPct - dt * 16.5);
    const gasped = nextBreath === 0 && stealth.breathPct > 0;
    return {
      stealth: {
        ...stealth,
        holdingBreath: !gasped,
        breathPct: nextBreath,
      },
      gasped,
    };
  }

  return {
    stealth: {
      ...stealth,
      holdingBreath: false,
      breathPct: Math.min(100, stealth.breathPct + dt * 22),
    },
    gasped: false,
  };
}

export function createBreakerMinigame(
  breakerIndex: 0 | 1 | 2,
  operatorClass: OperatorClassId,
  seed: number,
): NonNullable<ActiveMinigame> {
  const steps = OPERATOR_CLASSES[operatorClass]?.breakerSteps ?? 4;
  const sequence: number[] = [];
  let s = Math.abs(Math.floor(seed)) + 17;
  for (let i = 0; i < steps; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    let pick = (s % 4) + 1;
    if (i > 0 && pick === sequence[i - 1]) {
      pick = (pick % 4) + 1;
    }
    sequence.push(pick);
  }
  return {
    kind: 'breaker',
    breakerIndex,
    sequence,
  };
}

export function advanceBreakerRelay(
  sequence: number[],
  currentIndex: number,
  pressedSwitch: number,
): { nextIndex: number; completed: boolean; reset: boolean } {
  if (sequence[currentIndex] === pressedSwitch) {
    const nextIndex = currentIndex + 1;
    return {
      nextIndex,
      completed: nextIndex >= sequence.length,
      reset: false,
    };
  }
  return {
    nextIndex: 0,
    completed: false,
    reset: true,
  };
}

export function createSafeMinigame(
  safeId: string,
  safeLabel: string,
  seed: number,
): NonNullable<ActiveMinigame> {
  let s = Math.abs(Math.floor(seed)) + 97;
  const pickNum = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return 4 + (s % 52);
  };
  return {
    kind: 'safe',
    safeId,
    safeLabel,
    combination: [pickNum(), pickNum(), pickNum()],
  };
}

export function evaluateSafeDialAttempt(
  combination: [number, number, number],
  currentStep: number,
  dialValue: number,
  tolerance = 2,
): { matched: boolean; nextIndex: number; completed: boolean; distance: number } {
  const target = combination[currentStep] ?? 0;
  const rawDiff = Math.abs(((dialValue % 60) + 60) % 60 - target);
  const distance = Math.min(rawDiff, 60 - rawDiff);
  if (distance <= tolerance) {
    const nextIndex = currentStep + 1;
    return {
      matched: true,
      nextIndex,
      completed: nextIndex >= combination.length,
      distance,
    };
  }
  return {
    matched: false,
    nextIndex: currentStep,
    completed: false,
    distance,
  };
}

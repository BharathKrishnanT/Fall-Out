import type {
  DifficultyId,
  EscapeMode,
  EscalationPhase,
  MutatorId,
  RunConfig,
  TacticalInventory,
} from './types';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  shortDesc: string;
  radiationDrainMult: number;
  radiationTimeMult: number;
  creatureDamageMult: number;
  creatureSpeedMult: number;
  creatureDetectMult: number;
  strikeCooldownMult: number;
  medsOffset: number; // added to playMode startingFirstAid & startingAntiRad (clamped >= 0)
  starterFlares: number;
  holdoutDurationSec: number;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    shortDesc: 'Balanced Sector 4 survival · Full field kit · 26s extraction holdout',
    radiationDrainMult: 1.0,
    radiationTimeMult: 1.0,
    creatureDamageMult: 1.0,
    creatureSpeedMult: 1.0,
    creatureDetectMult: 1.0,
    strikeCooldownMult: 1.0,
    medsOffset: 0,
    starterFlares: 1,
    holdoutDurationSec: 26,
  },
  hardcore: {
    id: 'hardcore',
    label: 'Hardcore',
    shortDesc: '1.3x radiation drain · Deadlier anomalies · Scarce meds · 32s holdout',
    radiationDrainMult: 1.3,
    radiationTimeMult: 0.85,
    creatureDamageMult: 1.28,
    creatureSpeedMult: 1.12,
    creatureDetectMult: 1.18,
    strikeCooldownMult: 0.82,
    medsOffset: -1,
    starterFlares: 1,
    holdoutDurationSec: 32,
  },
  nightmare: {
    id: 'nightmare',
    label: 'Nightmare',
    shortDesc: '1.6x radiation drain · Relentless hunters · Zero starter meds · 38s holdout',
    radiationDrainMult: 1.6,
    radiationTimeMult: 0.72,
    creatureDamageMult: 1.55,
    creatureSpeedMult: 1.24,
    creatureDetectMult: 1.32,
    strikeCooldownMult: 0.68,
    medsOffset: -2,
    starterFlares: 0,
    holdoutDurationSec: 38,
  },
};

export interface MutatorConfig {
  id: MutatorId;
  label: string;
  shortDesc: string;
}

export const MUTATOR_CONFIGS: Record<MutatorId, MutatorConfig> = {
  permanent_blizzard: {
    id: 'permanent_blizzard',
    label: 'Permanent Ash Blizzard',
    shortDesc: 'Locks weather to Graphite Ash Squall with harsh drag and low visibility.',
  },
  blind_flashlight: {
    id: 'blind_flashlight',
    label: 'Blind Flashlight Flicker',
    shortDesc: 'Electromagnetic surges violently dim and flicker your beam every few seconds.',
  },
  double_stalkers: {
    id: 'double_stalkers',
    label: 'Double Stalkers',
    shortDesc: 'Deploys 2 additional mutant anomalies (6 total) prowling Sector 4.',
  },
};

export const MUTATOR_LIST: MutatorId[] = [
  'permanent_blizzard',
  'blind_flashlight',
  'double_stalkers',
];

export const DEFAULT_RUN_CONFIG: RunConfig = {
  difficulty: 'standard',
  mutators: [],
  dailyDate: null,
};

export function createInitialTacticalInventory(difficulty: DifficultyId = 'standard'): TacticalInventory {
  return {
    flares: DIFFICULTY_CONFIGS[difficulty].starterFlares,
    decoys: 0,
    doorWelders: 0,
  };
}

/**
 * Deterministic YYYY-MM-DD UTC date string for Daily Run seeding.
 */
export function getUtcDateKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Simple deterministic string hash (FNV-1a 32-bit) for Daily Run selection.
 */
function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Murmur3 32-bit finalizer for full avalanche across adjacent dates
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface DailyRunPreset {
  dateKey: string;
  escapeMode: EscapeMode;
  runConfig: RunConfig;
  codeName: string;
}

const DAILY_ESCAPE_MODES: EscapeMode[] = ['truck', 'helicopter', 'railway'];
const DAILY_DIFFICULTIES: DifficultyId[] = ['hardcore', 'hardcore', 'nightmare'];
const DAILY_CODENAMES = [
  'OP-PRIPYAT ASH',
  'OP-RED FOREST',
  'OP-GAMMA VEIL',
  'OP-BLACKOUT FOUR',
  'OP-BURIED RAIL',
  'OP-IRON SARCOPHAGUS',
];

export function getDailyRunPreset(dateKey: string = getUtcDateKey()): DailyRunPreset {
  const seed = hashString(`sector4-daily-${dateKey}`);
  const escapeMode = DAILY_ESCAPE_MODES[seed % DAILY_ESCAPE_MODES.length];
  const difficulty = DAILY_DIFFICULTIES[(seed >>> 4) % DAILY_DIFFICULTIES.length];
  const primaryMutator = MUTATOR_LIST[(seed >>> 8) % MUTATOR_LIST.length];
  const secondaryMutator = MUTATOR_LIST[((seed >>> 12) % 2 === 0 ? 1 : 2 + ((seed >>> 8) % MUTATOR_LIST.length)) % MUTATOR_LIST.length];
  const mutators: MutatorId[] =
    primaryMutator === secondaryMutator ? [primaryMutator] : [primaryMutator, secondaryMutator];
  const codeName = DAILY_CODENAMES[(seed >>> 16) % DAILY_CODENAMES.length];

  return {
    dateKey,
    escapeMode,
    codeName,
    runConfig: {
      difficulty,
      mutators,
      dailyDate: dateKey,
    },
  };
}

export const BLACKOUT_SURGE_DURATION_SEC = 20;
export const FLARE_DURATION_SEC = 12;
export const FLARE_LURE_RADIUS = 36;
export const DECOY_DURATION_SEC = 16;
export const DECOY_LURE_RADIUS = 46;
export const DOOR_WELD_STRENGTH = 4;

export interface EscalationComputedState {
  phase: EscalationPhase;
  label: string;
  speedMult: number;
  detectMult: number;
  surgeActive: boolean;
}

/**
 * Progressive Creature Evolution & Escalation Phases:
 * - Phase 0 (0/3 breakers): Dormant Patrol (1.0x speed, 1.0x detect)
 * - Phase 1 (1/3 breakers): Pack Awakened (1.10x speed, 1.14x detect)
 * - Phase 2 (2/3 breakers): Blackout Surge (1.28x speed during 20s surge, then 1.18x speed / 1.24x detect)
 * - Phase 3 (Extraction Defense Holdout): Extraction Siege (1.26x speed, 1.45x detect, converging on vehicle)
 */
export function computeEscalationState(
  repairedBreakers: number,
  surgeTimeLeft: number,
  holdoutActive: boolean,
): EscalationComputedState {
  if (holdoutActive) {
    return {
      phase: 3,
      label: 'PHASE III · EXTRACTION SIEGE',
      speedMult: 1.26,
      detectMult: 1.45,
      surgeActive: false,
    };
  }
  if (repairedBreakers >= 2) {
    const surgeActive = surgeTimeLeft > 0;
    return {
      phase: 2,
      label: surgeActive ? 'PHASE II · BLACKOUT SURGE' : 'PHASE II · PACK HUNTING',
      speedMult: surgeActive ? 1.28 : 1.18,
      detectMult: surgeActive ? 1.35 : 1.24,
      surgeActive,
    };
  }
  if (repairedBreakers >= 1) {
    return {
      phase: 1,
      label: 'PHASE I · PACK AWAKENED',
      speedMult: 1.1,
      detectMult: 1.14,
      surgeActive: false,
    };
  }
  return {
    phase: 0,
    label: 'PHASE 0 · DORMANT PATROL',
    speedMult: 1.0,
    detectMult: 1.0,
    surgeActive: false,
  };
}

/**
 * Resolves a heavy anomaly slam against a welded steel door.
 * Each slam removes 1 weld bar; door only breaches when weldStrength drops to 0.
 */
export function resolveDoorWeldSlam(weldStrength: number): {
  breached: boolean;
  remainingStrength: number;
} {
  if (weldStrength <= 0) {
    return { breached: true, remainingStrength: 0 };
  }
  const next = Math.max(0, Math.floor(weldStrength) - 1);
  return {
    breached: next <= 0,
    remainingStrength: next,
  };
}

/**
 * Evaluates Blind Flashlight Flicker mutator intensity (0.08..1.0) deterministically over time.
 */
export function computeFlashlightFlickerMult(timeSec: number, enabled: boolean): number {
  if (!enabled) return 1.0;
  const cycle = timeSec % 7.5;
  if (cycle > 5.2 && cycle < 6.45) {
    const wave = Math.sin(timeSec * 47.0) * Math.cos(timeSec * 29.0);
    return wave > 0.15 ? 0.12 : 0.35;
  }
  if (cycle >= 6.45 && cycle < 6.85) {
    return 0.08;
  }
  return 0.92 + Math.sin(timeSec * 11.3) * 0.08;
}

export interface RadarProjectedPoint {
  nx: number; // -1..1 (right is +X)
  ny: number; // -1..1 (forward/up is -Y on screen, down is +Y)
  distance: number;
  clamped: boolean;
}

/**
 * Projects a world target (x, z) onto a player-heading-up Soviet CRT radar disc.
 * In Three.js right-handed space with player camera yaw:
 * Forward vector = (-sin(yaw), -cos(yaw))
 * Right vector   = (cos(yaw), -sin(yaw))
 */
export function projectToRadar(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  targetX: number,
  targetZ: number,
  maxRange: number,
): RadarProjectedPoint {
  const dx = targetX - playerX;
  const dz = targetZ - playerZ;
  const distance = Math.hypot(dx, dz);

  const sinY = Math.sin(playerYaw);
  const cosY = Math.cos(playerYaw);

  // Forward projection (+forward -> negative screen Y so ahead is UP on radar)
  const forward = -dx * sinY - dz * cosY;
  // Right projection (+right -> positive screen X)
  const right = dx * cosY - dz * sinY;

  const safeRange = Math.max(1, maxRange);
  let nx = right / safeRange;
  let ny = -forward / safeRange;

  const r = Math.hypot(nx, ny);
  let clamped = false;
  if (r > 0.94) {
    nx = (nx / r) * 0.94;
    ny = (ny / r) * 0.94;
    clamped = true;
  }

  return { nx, ny, distance, clamped };
}

import type {
  BadgeId,
  BlackBoxTelemetry,
  BlowoutState,
  DifficultyId,
  TacticalPing,
  TacticalPingKind,
} from './types';

export interface BadgeMeta {
  id: BadgeId;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
}

export const BADGE_LIST: BadgeId[] = [
  'ghost_of_pripyat',
  'tesla_tactician',
  'storm_shelter',
  'nightmare_liquidator',
  'speed_evac',
  'pripyat_archivist',
];

export const BADGE_META: Record<BadgeId, BadgeMeta> = {
  ghost_of_pripyat: {
    id: 'ghost_of_pripyat',
    label: 'Ghost of Pripyat',
    shortLabel: 'GHOST',
    description: 'Escape Sector 4 without taking a single creature strike.',
    accentHex: '#38bdf8',
  },
  tesla_tactician: {
    id: 'tesla_tactician',
    label: 'Tesla Tactician',
    shortLabel: 'TESLA',
    description: 'Lure and stun 2 or more anomalies inside Electro-Arc fields in one run.',
    accentHex: '#22d3ee',
  },
  storm_shelter: {
    id: 'storm_shelter',
    label: 'Emission Survivor',
    shortLabel: 'EMISSION',
    description: 'Shelter through an active Chernobyl Blowout wave and survive.',
    accentHex: '#f97316',
  },
  nightmare_liquidator: {
    id: 'nightmare_liquidator',
    label: 'Nightmare Survivor',
    shortLabel: 'NIGHTMARE',
    description: 'Complete an extraction on Nightmare difficulty.',
    accentHex: '#ef4444',
  },
  speed_evac: {
    id: 'speed_evac',
    label: 'Flash Evac',
    shortLabel: 'FLASH',
    description: 'Extract from Sector 4 in under 4:00.',
    accentHex: '#facc15',
  },
  pripyat_archivist: {
    id: 'pripyat_archivist',
    label: 'Pripyat Archivist',
    shortLabel: 'ARCHIVIST',
    description: 'Recover all 8 Pripyat field notes and cassette logs.',
    accentHex: '#4ade80',
  },
};

export interface TacticalPingCalloutMeta {
  kind: TacticalPingKind;
  callout: string;
  shortLabel: string;
  hex: string;
  colorInt: number;
}

export const TACTICAL_PING_CALLOUTS: Record<TacticalPingKind, TacticalPingCalloutMeta> = {
  breach: {
    kind: 'breach',
    callout: 'Cover Me',
    shortLabel: 'COVER ME',
    hex: '#38bdf8',
    colorInt: 0x38bdf8,
  },
  objective: {
    kind: 'objective',
    callout: 'Fix Breaker',
    shortLabel: 'FIX BREAKER',
    hex: '#f4b942',
    colorInt: 0xf4b942,
  },
  danger: {
    kind: 'danger',
    callout: 'Anomaly Here',
    shortLabel: 'ANOMALY HERE',
    hex: '#ef5348',
    colorInt: 0xef5348,
  },
  regroup: {
    kind: 'regroup',
    callout: 'Regroup',
    shortLabel: 'REGROUP',
    hex: '#52d68a',
    colorInt: 0x52d68a,
  },
};

export function computeFluorescentBallastFlicker(
  elapsedSec: number,
  ignitedAtSec: number | null,
  phase: number,
): number {
  if (ignitedAtSec === null) return 0;
  const age = Math.max(0, elapsedSec - ignitedAtSec);
  if (age < 1.85) {
    // Authentic Soviet fluorescent starter-tube ignition strikes
    const strike = Math.sin(age * 34 + phase * 3.1) * Math.cos(age * 17 + phase);
    return strike > -0.15 ? 0.55 + (age / 1.85) * 0.55 : 0.12;
  }
  const hum = Math.sin(elapsedSec * 19.0 + phase);
  return hum > -0.92 ? 1.0 : 0.48;
}

export const BLOWOUT_WARNING_SEC = 25;
export const BLOWOUT_ACTIVE_SEC = 16;
export const BLOWOUT_RECOVER_SEC = 4;
export const DYNAMO_CRANK_COOLDOWN_SEC = 0.42;
export const DYNAMO_CRANK_CHARGE = 22;
export const DYNAMO_CRANK_NOISE = 78;
export const PING_LIFETIME_SEC = 12;

export function createInitialBlowoutState(difficulty: DifficultyId = 'standard'): BlowoutState {
  const firstInterval = difficulty === 'nightmare' ? 115 : difficulty === 'hardcore' ? 135 : 155;
  return {
    phase: 'calm',
    timerSec: firstInterval,
    totalPhaseSec: firstInterval,
    sheltered: false,
    cycleCount: 0,
    intensity: 0,
  };
}

export function stepBlowoutCycle(
  current: BlowoutState,
  dt: number,
  isSheltered: boolean,
  difficulty: DifficultyId,
): {
  next: BlowoutState;
  exposedDamage: number;
  sirenStarted: boolean;
  waveStarted: boolean;
  waveEnded: boolean;
} {
  let phase = current.phase;
  let timerSec = Math.max(0, current.timerSec - dt);
  let totalPhaseSec = current.totalPhaseSec;
  let cycleCount = current.cycleCount;
  let sirenStarted = false;
  let waveStarted = false;
  let waveEnded = false;
  let exposedDamage = 0;

  if (timerSec <= 0) {
    if (phase === 'calm') {
      phase = 'warning';
      timerSec = BLOWOUT_WARNING_SEC;
      totalPhaseSec = BLOWOUT_WARNING_SEC;
      sirenStarted = true;
    } else if (phase === 'warning') {
      phase = 'active';
      timerSec = BLOWOUT_ACTIVE_SEC;
      totalPhaseSec = BLOWOUT_ACTIVE_SEC;
      cycleCount += 1;
      waveStarted = true;
    } else if (phase === 'active') {
      phase = 'recovering';
      timerSec = BLOWOUT_RECOVER_SEC;
      totalPhaseSec = BLOWOUT_RECOVER_SEC;
      waveEnded = true;
    } else {
      phase = 'calm';
      const nextCalm = difficulty === 'nightmare' ? 135 : difficulty === 'hardcore' ? 165 : 195;
      timerSec = nextCalm;
      totalPhaseSec = nextCalm;
    }
  }

  let intensity = 0;
  if (phase === 'warning') {
    const progress = 1 - timerSec / Math.max(1, totalPhaseSec);
    intensity = Math.max(0.08, Math.min(0.7, progress * 0.68));
  } else if (phase === 'active') {
    intensity = 1;
    if (!isSheltered) {
      const dps = difficulty === 'nightmare' ? 17 : difficulty === 'hardcore' ? 14 : 11;
      exposedDamage = dps * dt;
    }
  } else if (phase === 'recovering') {
    intensity = Math.max(0, timerSec / BLOWOUT_RECOVER_SEC) * 0.55;
  }

  return {
    next: {
      phase,
      timerSec,
      totalPhaseSec,
      sheltered: isSheltered,
      cycleCount,
      intensity,
    },
    exposedDamage,
    sirenStarted,
    waveStarted,
    waveEnded,
  };
}

export function crankDynamoFlashlight(
  currentBattery: number,
  cooldownRemaining: number,
): {
  cranked: boolean;
  nextBattery: number;
  nextCooldown: number;
  noiseSpike: number;
} {
  if (cooldownRemaining > 0.01) {
    return {
      cranked: false,
      nextBattery: currentBattery,
      nextCooldown: cooldownRemaining,
      noiseSpike: 0,
    };
  }
  const nextBattery = Math.min(100, Math.round((currentBattery + DYNAMO_CRANK_CHARGE) * 10) / 10);
  return {
    cranked: true,
    nextBattery,
    nextCooldown: DYNAMO_CRANK_COOLDOWN_SEC,
    noiseSpike: DYNAMO_CRANK_NOISE,
  };
}

export interface PingContextTarget {
  x: number;
  z: number;
  kind: TacticalPingKind;
  label: string;
}

export function resolveContextualPing(
  aimX: number,
  aimZ: number,
  candidates: PingContextTarget[],
  maxSnapDist = 7.5,
): { kind: TacticalPingKind; label: string; x: number; z: number } {
  let best: PingContextTarget | null = null;
  let bestDist = maxSnapDist;
  for (const c of candidates) {
    const d = Math.hypot(c.x - aimX, c.z - aimZ);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  if (best) {
    return {
      kind: best.kind,
      label: best.label,
      x: best.x,
      z: best.z,
    };
  }
  return {
    kind: 'regroup',
    label: 'REGROUP HERE',
    x: aimX,
    z: aimZ,
  };
}

export function pruneExpiredPings(pings: TacticalPing[], nowMs: number): TacticalPing[] {
  return pings.filter((p) => p.expiresAt > nowMs).slice(-4);
}

export function createInitialBlackBoxTelemetry(startX = 0, startZ = 26): BlackBoxTelemetry {
  return {
    path: [{ x: Math.round(startX * 10) / 10, z: Math.round(startZ * 10) / 10, t: 0 }],
    events: [{ kind: 'start', x: startX, z: startZ, t: 0, label: 'Drop-In' }],
    hitsTaken: 0,
    electroStuns: 0,
    blowoutsSurvived: 0,
    lockerHides: 0,
    dynamoCranks: 0,
    pingsSent: 0,
  };
}

export function appendBlackBoxPoint(
  telemetry: BlackBoxTelemetry,
  x: number,
  z: number,
  elapsedSec: number,
): BlackBoxTelemetry {
  const last = telemetry.path[telemetry.path.length - 1];
  if (last && Math.hypot(x - last.x, z - last.z) < 2.8 && elapsedSec - last.t < 2.0) {
    return telemetry;
  }
  const rx = Math.round(x * 10) / 10;
  const rz = Math.round(z * 10) / 10;
  const rt = Math.round(elapsedSec);
  const nextPath = [...telemetry.path, { x: rx, z: rz, t: rt }];
  if (nextPath.length > 260) {
    // Downsample older middle points while keeping start and recent trail intact
    nextPath.splice(1, 1);
  }
  return {
    ...telemetry,
    path: nextPath,
  };
}

export function evaluateEarnedBadges(input: {
  victory: boolean;
  difficulty: DifficultyId;
  elapsedSec: number;
  hitsTaken: number;
  electroStuns: number;
  blowoutsSurvived: number;
  totalUnlockedLore: number;
}): BadgeId[] {
  const earned: BadgeId[] = [];
  if (input.victory && input.hitsTaken === 0) {
    earned.push('ghost_of_pripyat');
  }
  if (input.electroStuns >= 2) {
    earned.push('tesla_tactician');
  }
  if (input.blowoutsSurvived >= 1) {
    earned.push('storm_shelter');
  }
  if (input.victory && input.difficulty === 'nightmare') {
    earned.push('nightmare_liquidator');
  }
  if (input.victory && input.elapsedSec > 0 && input.elapsedSec <= 240) {
    earned.push('speed_evac');
  }
  if (input.totalUnlockedLore >= 8) {
    earned.push('pripyat_archivist');
  }
  return earned;
}

export const PA_BROADCAST_LINES: Record<string, string> = {
  phase_1:
    'Attention Sector 4 personnel. Grid Breaker One energized. Anomalous bio-signatures detected in the courtyard.',
  phase_2:
    'Warning. High-voltage surge across Pripyat substation. Emergency corridor lighting engaging. Expect accelerated hostiles.',
  phase_3:
    'All evacuation units standby. Extraction holdout sequence initiated. Hold perimeter until vehicle launch.',
  blowout_warning:
    'Civil Defense Alert. Atmospheric psionic emission imminent. Seek reinforced concrete shelter immediately.',
  blowout_clear:
    'Emission wave subsiding. Courtyard radiation returning to baseline exclusion levels.',
};

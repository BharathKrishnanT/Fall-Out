import type { EscapeMode, PlayMode } from './types';
import type { KeyValueStorage } from './settings';

/**
 * Versioned local Career & Extraction Record persistence (save-systems skill).
 * Writes atomically with a .bak fallback so corrupted storage never wipes records.
 */

export const CAREER_SAVE_VERSION = 1;
export const CAREER_STORAGE_KEY = 'sector4_career_v1';
export const CAREER_BACKUP_KEY = 'sector4_career_v1.bak';

export interface CareerProfile {
  version: number;
  totalRuns: number;
  totalEscapes: number;
  bestEscapeTimeSec: Record<EscapeMode, number | null>;
  highestBreakersRepaired: number;
  lastEscapeMode: EscapeMode;
  lastPlayMode: PlayMode;
}

export interface RunOutcomeInput {
  victory: boolean;
  escapeMode: EscapeMode;
  playMode: PlayMode;
  elapsedSec: number;
  breakersRepaired: number;
}

export function createInitialCareerProfile(): CareerProfile {
  return {
    version: CAREER_SAVE_VERSION,
    totalRuns: 0,
    totalEscapes: 0,
    bestEscapeTimeSec: {
      truck: null,
      helicopter: null,
      railway: null,
    },
    highestBreakersRepaired: 0,
    lastEscapeMode: 'truck',
    lastPlayMode: 'bots',
  };
}

function sanitizeTime(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  return Math.round(v * 10) / 10;
}

export function sanitizeCareerProfile(raw: unknown): CareerProfile {
  const base = createInitialCareerProfile();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version === 'number' && obj.version > CAREER_SAVE_VERSION) {
    return base;
  }

  const timesRaw = (obj.bestEscapeTimeSec && typeof obj.bestEscapeTimeSec === 'object'
    ? obj.bestEscapeTimeSec
    : {}) as Record<string, unknown>;

  const totalRuns =
    typeof obj.totalRuns === 'number' && Number.isFinite(obj.totalRuns) && obj.totalRuns >= 0
      ? Math.floor(obj.totalRuns)
      : 0;
  const totalEscapes =
    typeof obj.totalEscapes === 'number' && Number.isFinite(obj.totalEscapes) && obj.totalEscapes >= 0
      ? Math.min(totalRuns, Math.floor(obj.totalEscapes))
      : 0;
  const highestBreakers =
    typeof obj.highestBreakersRepaired === 'number' && Number.isFinite(obj.highestBreakersRepaired)
      ? Math.max(0, Math.min(3, Math.floor(obj.highestBreakersRepaired)))
      : 0;

  const lastEscapeMode: EscapeMode =
    obj.lastEscapeMode === 'truck' || obj.lastEscapeMode === 'helicopter' || obj.lastEscapeMode === 'railway'
      ? obj.lastEscapeMode
      : 'truck';
  const lastPlayMode: PlayMode =
    obj.lastPlayMode === 'solo' || obj.lastPlayMode === 'bots' || obj.lastPlayMode === 'multiplayer'
      ? obj.lastPlayMode
      : 'bots';

  return {
    version: CAREER_SAVE_VERSION,
    totalRuns,
    totalEscapes,
    bestEscapeTimeSec: {
      truck: sanitizeTime(timesRaw.truck),
      helicopter: sanitizeTime(timesRaw.helicopter),
      railway: sanitizeTime(timesRaw.railway),
    },
    highestBreakersRepaired: highestBreakers,
    lastEscapeMode,
    lastPlayMode,
  };
}

export function recordRunOutcome(
  current: CareerProfile,
  outcome: RunOutcomeInput,
): { nextProfile: CareerProfile; isNewRecord: boolean } {
  const safeElapsed = Math.max(1, Math.round(outcome.elapsedSec * 10) / 10);
  const prevBest = current.bestEscapeTimeSec[outcome.escapeMode];
  let isNewRecord = false;
  let nextBest = prevBest;

  if (outcome.victory) {
    if (prevBest === null || safeElapsed < prevBest) {
      nextBest = safeElapsed;
      isNewRecord = true;
    }
  }

  const nextProfile: CareerProfile = {
    version: CAREER_SAVE_VERSION,
    totalRuns: current.totalRuns + 1,
    totalEscapes: current.totalEscapes + (outcome.victory ? 1 : 0),
    bestEscapeTimeSec: {
      ...current.bestEscapeTimeSec,
      [outcome.escapeMode]: nextBest,
    },
    highestBreakersRepaired: Math.max(
      current.highestBreakersRepaired,
      Math.max(0, Math.min(3, Math.floor(outcome.breakersRepaired))),
    ),
    lastEscapeMode: outcome.escapeMode,
    lastPlayMode: outcome.playMode,
  };

  return { nextProfile, isNewRecord };
}

function getDefaultStorage(): KeyValueStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // blocked storage
  }
  return null;
}

export function loadCareerProfile(storage: KeyValueStorage | null = getDefaultStorage()): CareerProfile {
  if (!storage) return createInitialCareerProfile();

  const tryParse = (raw: string | null): CareerProfile | null => {
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const ver = (parsed as Record<string, unknown>).version;
      if (typeof ver === 'number' && ver > CAREER_SAVE_VERSION) return null;
      return sanitizeCareerProfile(parsed);
    } catch {
      return null;
    }
  };

  return (
    tryParse(storage.getItem(CAREER_STORAGE_KEY)) ??
    tryParse(storage.getItem(CAREER_BACKUP_KEY)) ??
    createInitialCareerProfile()
  );
}

export function saveCareerProfile(
  profile: CareerProfile,
  storage: KeyValueStorage | null = getDefaultStorage(),
): CareerProfile {
  const clean = sanitizeCareerProfile(profile);
  if (!storage) return clean;
  try {
    const prev = storage.getItem(CAREER_STORAGE_KEY);
    if (prev) {
      storage.setItem(CAREER_BACKUP_KEY, prev);
    }
    storage.setItem(CAREER_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore quota errors
  }
  return clean;
}

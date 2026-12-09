import type { BadgeId, CareerUpgradeId, DifficultyId, EscapeMode, MutatorId, OperatorClassId, PlayMode } from './types';
import type { KeyValueStorage } from './settings';
import { LORE_ENTRIES } from './lore';
import { BADGE_LIST } from './immersionSystems';
import { CAREER_UPGRADES, CAREER_UPGRADE_LIST } from './peerHorrorSystems';

/**
 * Versioned local Career, Difficulty/Daily Record, Badges & Lore Archive persistence (v2 with lossless v1 migration).
 * Writes atomically with a .bak fallback so corrupted storage never wipes records.
 */

export const CAREER_SAVE_VERSION = 2;
export const CAREER_STORAGE_KEY = 'sector4_career_v1';
export const CAREER_BACKUP_KEY = 'sector4_career_v1.bak';

export type DifficultyEscapeRecords = Record<DifficultyId, Record<EscapeMode, number | null>>;

export interface CareerProfile {
  version: number;
  totalRuns: number;
  totalEscapes: number;
  bestEscapeTimeSec: Record<EscapeMode, number | null>;
  bestEscapeByDifficulty: DifficultyEscapeRecords;
  dailyCompletedDates: string[];
  unlockedLoreIds: string[];
  unlockedBadges: BadgeId[];
  extractionCredits: number;
  unlockedUpgrades: CareerUpgradeId[];
  highestBreakersRepaired: number;
  lastEscapeMode: EscapeMode;
  lastPlayMode: PlayMode;
  lastDifficulty: DifficultyId;
  lastOperatorClass: OperatorClassId;
}

export interface RunOutcomeInput {
  victory: boolean;
  escapeMode: EscapeMode;
  playMode: PlayMode;
  elapsedSec: number;
  breakersRepaired: number;
  difficulty?: DifficultyId;
  mutators?: MutatorId[];
  dailyDate?: string | null;
  operatorClass?: OperatorClassId;
  earnedBadges?: BadgeId[];
  creditsEarned?: number;
}

function createEmptyModeTimes(): Record<EscapeMode, number | null> {
  return {
    truck: null,
    helicopter: null,
    railway: null,
  };
}

export function createInitialCareerProfile(): CareerProfile {
  return {
    version: CAREER_SAVE_VERSION,
    totalRuns: 0,
    totalEscapes: 0,
    bestEscapeTimeSec: createEmptyModeTimes(),
    bestEscapeByDifficulty: {
      standard: createEmptyModeTimes(),
      hardcore: createEmptyModeTimes(),
      nightmare: createEmptyModeTimes(),
    },
    dailyCompletedDates: [],
    unlockedLoreIds: [],
    unlockedBadges: [],
    extractionCredits: 0,
    unlockedUpgrades: [],
    highestBreakersRepaired: 0,
    lastEscapeMode: 'truck',
    lastPlayMode: 'bots',
    lastDifficulty: 'standard',
    lastOperatorClass: 'engineer',
  };
}

function sanitizeTime(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  return Math.round(v * 10) / 10;
}

function sanitizeDifficulty(v: unknown): DifficultyId {
  return v === 'standard' || v === 'hardcore' || v === 'nightmare' ? v : 'standard';
}

function sanitizeOperatorClass(v: unknown): OperatorClassId {
  return v === 'engineer' || v === 'medic' || v === 'scout' ? v : 'engineer';
}

const VALID_LORE_IDS = new Set(LORE_ENTRIES.map((e) => e.id));
const VALID_BADGE_IDS = new Set<string>(BADGE_LIST);
const VALID_UPGRADE_IDS = new Set<string>(CAREER_UPGRADE_LIST);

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

  const legacyBest: Record<EscapeMode, number | null> = {
    truck: sanitizeTime(timesRaw.truck),
    helicopter: sanitizeTime(timesRaw.helicopter),
    railway: sanitizeTime(timesRaw.railway),
  };

  const byDiffRaw = (obj.bestEscapeByDifficulty && typeof obj.bestEscapeByDifficulty === 'object'
    ? obj.bestEscapeByDifficulty
    : null) as Record<string, Record<string, unknown> | undefined> | null;

  const readDiffTimes = (diff: DifficultyId, fallback?: Record<EscapeMode, number | null>): Record<EscapeMode, number | null> => {
    const src = byDiffRaw?.[diff];
    if (!src || typeof src !== 'object') {
      return fallback ? { ...fallback } : createEmptyModeTimes();
    }
    return {
      truck: sanitizeTime(src.truck),
      helicopter: sanitizeTime(src.helicopter),
      railway: sanitizeTime(src.railway),
    };
  };

  // Lossless v1 -> v2 migration: migrate legacy bestEscapeTimeSec into standard if v2 table missing
  const bestEscapeByDifficulty: DifficultyEscapeRecords = {
    standard: readDiffTimes('standard', legacyBest),
    hardcore: readDiffTimes('hardcore'),
    nightmare: readDiffTimes('nightmare'),
  };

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

  const dailyCompletedDates = Array.isArray(obj.dailyCompletedDates)
    ? Array.from(
        new Set(
          obj.dailyCompletedDates.filter(
            (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d),
          ),
        ),
      ).slice(-60)
    : [];

  const unlockedLoreIds = Array.isArray(obj.unlockedLoreIds)
    ? Array.from(
        new Set(
          obj.unlockedLoreIds.filter((id): id is string => typeof id === 'string' && VALID_LORE_IDS.has(id)),
        ),
      )
    : [];

  const unlockedBadges = Array.isArray(obj.unlockedBadges)
    ? Array.from(
        new Set(
          obj.unlockedBadges.filter((id): id is BadgeId => typeof id === 'string' && VALID_BADGE_IDS.has(id)),
        ),
      )
    : [];

  const extractionCredits =
    typeof obj.extractionCredits === 'number' && Number.isFinite(obj.extractionCredits) && obj.extractionCredits >= 0
      ? Math.min(999999, Math.floor(obj.extractionCredits))
      : 0;

  const unlockedUpgrades = Array.isArray(obj.unlockedUpgrades)
    ? Array.from(
        new Set(
          obj.unlockedUpgrades.filter((id): id is CareerUpgradeId => typeof id === 'string' && VALID_UPGRADE_IDS.has(id)),
        ),
      )
    : [];

  return {
    version: CAREER_SAVE_VERSION,
    totalRuns,
    totalEscapes,
    bestEscapeTimeSec: legacyBest,
    bestEscapeByDifficulty,
    dailyCompletedDates,
    unlockedLoreIds,
    unlockedBadges,
    extractionCredits,
    unlockedUpgrades,
    highestBreakersRepaired: highestBreakers,
    lastEscapeMode,
    lastPlayMode,
    lastDifficulty: sanitizeDifficulty(obj.lastDifficulty),
    lastOperatorClass: sanitizeOperatorClass(obj.lastOperatorClass),
  };
}

export function unlockLoreEntry(
  current: CareerProfile,
  loreId: string,
): { nextProfile: CareerProfile; newlyUnlocked: boolean } {
  if (!VALID_LORE_IDS.has(loreId) || current.unlockedLoreIds.includes(loreId)) {
    return { nextProfile: current, newlyUnlocked: false };
  }
  return {
    nextProfile: {
      ...current,
      version: CAREER_SAVE_VERSION,
      unlockedLoreIds: [...current.unlockedLoreIds, loreId],
    },
    newlyUnlocked: true,
  };
}

export function recordRunOutcome(
  current: CareerProfile,
  outcome: RunOutcomeInput,
): { nextProfile: CareerProfile; isNewRecord: boolean } {
  const safeElapsed = Math.max(1, Math.round(outcome.elapsedSec * 10) / 10);
  const diff: DifficultyId = outcome.difficulty ?? 'standard';
  const prevOverallBest = current.bestEscapeTimeSec[outcome.escapeMode];
  const prevDiffBest = current.bestEscapeByDifficulty[diff][outcome.escapeMode];

  let isNewRecord = false;
  let nextOverallBest = prevOverallBest;
  let nextDiffBest = prevDiffBest;

  if (outcome.victory) {
    if (prevOverallBest === null || safeElapsed < prevOverallBest) {
      nextOverallBest = safeElapsed;
      isNewRecord = true;
    }
    if (prevDiffBest === null || safeElapsed < prevDiffBest) {
      nextDiffBest = safeElapsed;
      isNewRecord = true;
    }
  }

  const nextDailyDates =
    outcome.victory && outcome.dailyDate && !current.dailyCompletedDates.includes(outcome.dailyDate)
      ? [...current.dailyCompletedDates, outcome.dailyDate].slice(-60)
      : current.dailyCompletedDates;

  const nextBadges = Array.from(
    new Set([
      ...current.unlockedBadges,
      ...(outcome.earnedBadges ?? []).filter((b): b is BadgeId => VALID_BADGE_IDS.has(b)),
    ]),
  );

  const nextProfile: CareerProfile = {
    ...current,
    version: CAREER_SAVE_VERSION,
    totalRuns: current.totalRuns + 1,
    totalEscapes: current.totalEscapes + (outcome.victory ? 1 : 0),
    bestEscapeTimeSec: {
      ...current.bestEscapeTimeSec,
      [outcome.escapeMode]: nextOverallBest,
    },
    bestEscapeByDifficulty: {
      ...current.bestEscapeByDifficulty,
      [diff]: {
        ...current.bestEscapeByDifficulty[diff],
        [outcome.escapeMode]: nextDiffBest,
      },
    },
    dailyCompletedDates: nextDailyDates,
    unlockedBadges: nextBadges,
    extractionCredits: Math.min(
      999999,
      current.extractionCredits + Math.max(0, Math.floor(outcome.creditsEarned ?? 0)),
    ),
    unlockedUpgrades: current.unlockedUpgrades,
    highestBreakersRepaired: Math.max(
      current.highestBreakersRepaired,
      Math.max(0, Math.min(3, Math.floor(outcome.breakersRepaired))),
    ),
    lastEscapeMode: outcome.escapeMode,
    lastPlayMode: outcome.playMode,
    lastDifficulty: diff,
    lastOperatorClass: outcome.operatorClass ?? current.lastOperatorClass,
  };

  return { nextProfile, isNewRecord };
}

export function purchaseCareerUpgrade(
  current: CareerProfile,
  upgradeId: CareerUpgradeId,
): { ok: boolean; nextProfile: CareerProfile; message: string } {
  const spec = CAREER_UPGRADES[upgradeId];
  if (!spec) {
    return { ok: false, nextProfile: current, message: 'Unknown upgrade.' };
  }
  if (current.unlockedUpgrades.includes(upgradeId)) {
    return { ok: false, nextProfile: current, message: `${spec.name} is already unlocked.` };
  }
  if (current.extractionCredits < spec.costCredits) {
    return {
      ok: false,
      nextProfile: current,
      message: `Need ${spec.costCredits} CR (you have ${current.extractionCredits} CR).`,
    };
  }
  return {
    ok: true,
    nextProfile: {
      ...current,
      extractionCredits: current.extractionCredits - spec.costCredits,
      unlockedUpgrades: [...current.unlockedUpgrades, upgradeId],
    },
    message: `Unlocked ${spec.name}!`,
  };
}

function pickFasterTime(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

/**
 * Lossless cross-device merge between local and cloud CareerProfile snapshots.
 * Keeps fastest extraction records, maximum counters, and the union of unlocked lore & daily runs.
 */
export function mergeCareerProfiles(local: CareerProfile, cloud: CareerProfile): CareerProfile {
  const a = sanitizeCareerProfile(local);
  const b = sanitizeCareerProfile(cloud);
  const totalRuns = Math.max(a.totalRuns, b.totalRuns);
  const totalEscapes = Math.min(totalRuns, Math.max(a.totalEscapes, b.totalEscapes));

  const mergeModeTimes = (
    x: Record<EscapeMode, number | null>,
    y: Record<EscapeMode, number | null>,
  ): Record<EscapeMode, number | null> => ({
    truck: pickFasterTime(x.truck, y.truck),
    helicopter: pickFasterTime(x.helicopter, y.helicopter),
    railway: pickFasterTime(x.railway, y.railway),
  });

  return sanitizeCareerProfile({
    version: CAREER_SAVE_VERSION,
    totalRuns,
    totalEscapes,
    bestEscapeTimeSec: mergeModeTimes(a.bestEscapeTimeSec, b.bestEscapeTimeSec),
    bestEscapeByDifficulty: {
      standard: mergeModeTimes(a.bestEscapeByDifficulty.standard, b.bestEscapeByDifficulty.standard),
      hardcore: mergeModeTimes(a.bestEscapeByDifficulty.hardcore, b.bestEscapeByDifficulty.hardcore),
      nightmare: mergeModeTimes(a.bestEscapeByDifficulty.nightmare, b.bestEscapeByDifficulty.nightmare),
    },
    dailyCompletedDates: Array.from(new Set([...a.dailyCompletedDates, ...b.dailyCompletedDates])).sort(),
    unlockedLoreIds: Array.from(new Set([...a.unlockedLoreIds, ...b.unlockedLoreIds])),
    unlockedBadges: Array.from(new Set([...a.unlockedBadges, ...b.unlockedBadges])),
    extractionCredits: Math.max(a.extractionCredits, b.extractionCredits),
    unlockedUpgrades: Array.from(new Set([...a.unlockedUpgrades, ...b.unlockedUpgrades])),
    highestBreakersRepaired: Math.max(a.highestBreakersRepaired, b.highestBreakersRepaired),
    lastEscapeMode: a.totalRuns >= b.totalRuns ? a.lastEscapeMode : b.lastEscapeMode,
    lastPlayMode: a.totalRuns >= b.totalRuns ? a.lastPlayMode : b.lastPlayMode,
    lastDifficulty: a.totalRuns >= b.totalRuns ? a.lastDifficulty : b.lastDifficulty,
    lastOperatorClass: a.totalRuns >= b.totalRuns ? a.lastOperatorClass : b.lastOperatorClass,
  });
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

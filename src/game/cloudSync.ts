import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import type { BadgeId, DifficultyId, EscapeMode, MutatorId, OperatorClassId } from './types';
import {
  mergeCareerProfiles,
  sanitizeCareerProfile,
  type CareerProfile,
} from './saveSystem';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface LeaderboardEntry {
  id: string;
  uid: string;
  callsign: string;
  escapeMode: EscapeMode;
  difficulty: DifficultyId;
  operatorClass: OperatorClassId;
  mutators: MutatorId[];
  dailyDate: string | null;
  escapeTimeSec: number;
  loreFoundCount: number;
  badges: BadgeId[];
  createdAt: string;
}

export interface SubmitLeaderboardRunInput {
  uid: string;
  callsign: string;
  escapeMode: EscapeMode;
  difficulty: DifficultyId;
  operatorClass: OperatorClassId;
  mutators: MutatorId[];
  dailyDate: string | null;
  escapeTimeSec: number;
  loreFoundCount: number;
  badges?: BadgeId[];
}

function buildUserCareerPayload(uid: string, callsign: string, profile: CareerProfile) {
  const clean = sanitizeCareerProfile(profile);
  return {
    uid,
    callsign: callsign.trim().slice(0, 32) || 'Liquidator',
    totalRuns: clean.totalRuns,
    totalEscapes: Math.min(clean.totalRuns, clean.totalEscapes),
    totalBreakersRepaired: clean.highestBreakersRepaired,
    bestEscapeSeconds: clean.bestEscapeTimeSec,
    bestEscapeByDifficulty: clean.bestEscapeByDifficulty,
    unlockedLoreIds: clean.unlockedLoreIds,
    unlockedBadges: clean.unlockedBadges,
    extractionCredits: clean.extractionCredits,
    unlockedUpgrades: clean.unlockedUpgrades,
    dailyCompletedDates: clean.dailyCompletedDates,
    lastEscapeMode: clean.lastEscapeMode,
    lastPlayMode: clean.lastPlayMode,
    lastDifficulty: clean.lastDifficulty,
    lastOperatorClass: clean.lastOperatorClass,
    updatedAt: new Date().toISOString(),
  };
}

export async function syncCareerWithCloud(
  uid: string,
  callsign: string,
  localProfile: CareerProfile,
): Promise<CareerProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    let merged = sanitizeCareerProfile(localProfile);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      const cloudProfile = sanitizeCareerProfile({
        version: 2,
        totalRuns: data.totalRuns,
        totalEscapes: data.totalEscapes,
        bestEscapeTimeSec: data.bestEscapeSeconds,
        bestEscapeByDifficulty: data.bestEscapeByDifficulty,
        unlockedLoreIds: data.unlockedLoreIds,
        unlockedBadges: data.unlockedBadges,
        extractionCredits: data.extractionCredits,
        unlockedUpgrades: data.unlockedUpgrades,
        dailyCompletedDates: data.dailyCompletedDates,
        highestBreakersRepaired: data.totalBreakersRepaired,
        lastEscapeMode: data.lastEscapeMode,
        lastPlayMode: data.lastPlayMode,
        lastDifficulty: data.lastDifficulty,
        lastOperatorClass: data.lastOperatorClass,
      });
      merged = mergeCareerProfiles(localProfile, cloudProfile);
    }
    await setDoc(ref, buildUserCareerPayload(uid, callsign, merged));
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushCareerToCloud(
  uid: string,
  callsign: string,
  profile: CareerProfile,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), buildUserCareerPayload(uid, callsign, profile));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitLeaderboardRun(input: SubmitLeaderboardRunInput): Promise<void> {
  const path = 'leaderboard_runs';
  const safeSec = Math.max(15, Math.min(7200, Math.round(input.escapeTimeSec)));
  const safeLore = Math.max(0, Math.min(8, Math.floor(input.loreFoundCount)));
  try {
    await addDoc(collection(db, 'leaderboard_runs'), {
      uid: input.uid,
      callsign: input.callsign.trim().slice(0, 32) || 'Liquidator',
      escapeMode: input.escapeMode,
      difficulty: input.difficulty,
      operatorClass: input.operatorClass,
      mutators: input.mutators.slice(0, 3),
      dailyDate: input.dailyDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dailyDate) ? input.dailyDate : null,
      escapeTimeSec: safeSec,
      loreFoundCount: safeLore,
      badges: (input.badges ?? []).slice(0, 6),
      isPublic: true,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchLeaderboardRuns(opts: {
  dailyDate?: string | null;
  escapeMode?: 'all' | EscapeMode;
  difficulty?: 'all' | DifficultyId;
  maxRows?: number;
}): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard_runs';
  try {
    const q = query(
      collection(db, 'leaderboard_runs'),
      where('isPublic', '==', true),
      limit(60),
    );
    const snap = await getDocs(q);
    const rows: LeaderboardEntry[] = [];
    snap.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const escapeMode = data.escapeMode as EscapeMode;
      const difficulty = data.difficulty as DifficultyId;
      const operatorClass = (data.operatorClass as OperatorClassId) ?? 'engineer';
      const dailyDate = typeof data.dailyDate === 'string' ? data.dailyDate : null;
      const escapeTimeSec = typeof data.escapeTimeSec === 'number' ? data.escapeTimeSec : 9999;

      if (opts.dailyDate && dailyDate !== opts.dailyDate) return;
      if (opts.escapeMode && opts.escapeMode !== 'all' && escapeMode !== opts.escapeMode) return;
      if (opts.difficulty && opts.difficulty !== 'all' && difficulty !== opts.difficulty) return;

      rows.push({
        id: d.id,
        uid: String(data.uid ?? ''),
        callsign: String(data.callsign ?? 'Liquidator'),
        escapeMode,
        difficulty,
        operatorClass,
        mutators: Array.isArray(data.mutators) ? (data.mutators as MutatorId[]) : [],
        dailyDate,
        escapeTimeSec,
        loreFoundCount: typeof data.loreFoundCount === 'number' ? data.loreFoundCount : 0,
        badges: Array.isArray(data.badges) ? (data.badges as BadgeId[]) : [],
        createdAt: String(data.createdAt ?? ''),
      });
    });

    rows.sort((a, b) => a.escapeTimeSec - b.escapeTimeSec);
    return rows.slice(0, opts.maxRows ?? 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

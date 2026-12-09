import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Cloud, LogIn, LogOut, RefreshCw, Trophy, X } from 'lucide-react';
import type { DifficultyId, EscapeMode } from '../game/types';
import { ESCAPE_MODE_INFO, formatClock } from '../game/rules';
import { DIFFICULTY_CONFIGS, getDailyRunPreset } from '../game/tacticalAndModes';
import { OPERATOR_CLASSES } from '../game/operatorAndSurvival';
import { BADGE_META } from '../game/immersionSystems';
import { fetchLeaderboardRuns, type LeaderboardEntry } from '../game/cloudSync';

interface LeaderboardModalProps {
  signedInUser: { uid: string; callsign: string } | null;
  cloudSyncStatus: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  signedInUser,
  cloudSyncStatus,
  onSignIn,
  onSignOut,
  onClose,
}) => {
  const dailyPreset = getDailyRunPreset();
  const [boardTab, setBoardTab] = useState<'daily' | 'all'>('daily');
  const [routeFilter, setRouteFilter] = useState<'all' | EscapeMode>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | DifficultyId>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await fetchLeaderboardRuns({
        dailyDate: boardTab === 'daily' ? dailyPreset.dateKey : null,
        escapeMode: routeFilter,
        difficulty: diffFilter,
        maxRows: 25,
      });
      setEntries(rows);
    } catch {
      setErrorMsg('Unable to reach Sector 4 Cloud Leaderboard right now. Check connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [boardTab, dailyPreset.dateKey, routeFilter, diffFilter]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  return (
    <div className="fixed inset-0 z-30 bg-[#07090a]/88 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="Sector 4 Extraction Leaderboard"
        data-testid="leaderboard-modal"
        className="w-full max-w-3xl max-h-[86vh] bg-[#111415] border border-white/15 rounded-sm flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#d49b2a]" />
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-[#f2f4ef]">
                SECTOR 4 EXTRACTION LEADERBOARD
              </h2>
              <p className="text-xs text-[#9ea5a0]">
                Verified online extraction times · Daily Run &amp; Route Speedruns
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Leaderboard"
            className="w-9 h-9 flex items-center justify-center bg-[#1b2022] hover:bg-[#272e31] border border-white/10 text-[#e6e8e4] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cloud Account & Sync Bar */}
        <div className="px-5 py-2.5 bg-[#15191b] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          {signedInUser ? (
            <div className="flex items-center gap-2 text-[#c8d0cb]">
              <Cloud className="w-4 h-4 text-[#52d68a]" />
              <span>
                Signed in as <strong className="text-[#f2f4ef]">{signedInUser.callsign}</strong>
              </span>
              {cloudSyncStatus && (
                <span className="font-mono-tech text-[11px] text-[#7ed9a4]">· {cloudSyncStatus}</span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#a7afa9]">
              <Cloud className="w-4 h-4 text-[#d49b2a]" />
              <span>Sign in with Google to sync Career Records &amp; post verified escape times.</span>
            </div>
          )}

          {signedInUser ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#1e2427] hover:bg-[#2a3236] border border-white/15 text-[#dce0dc] rounded-sm cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold rounded-sm cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Google Sign-In
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="leaderboard-tab-daily"
              onClick={() => setBoardTab('daily')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                boardTab === 'daily'
                  ? 'bg-[#d49b2a] text-[#0c0e0f]'
                  : 'bg-[#181c1e] text-[#c5cac4] hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Daily ({dailyPreset.dateKey})
            </button>
            <button
              type="button"
              data-testid="leaderboard-tab-all"
              onClick={() => setBoardTab('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                boardTab === 'all'
                  ? 'bg-[#e6e8e4] text-[#0c0e0f]'
                  : 'bg-[#181c1e] text-[#c5cac4] hover:text-white'
              }`}
            >
              All-Time Speedruns
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <select
              aria-label="Filter by Escape Route"
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value as 'all' | EscapeMode)}
              className="bg-[#181c1e] border border-white/15 text-[#e6e8e4] px-2 py-1.5 rounded-sm text-xs"
            >
              <option value="all">All Routes</option>
              <option value="truck">Armored Truck</option>
              <option value="helicopter">Mi-8 Chopper</option>
              <option value="railway">Metro Train</option>
            </select>

            <select
              aria-label="Filter by Difficulty"
              value={diffFilter}
              onChange={(e) => setDiffFilter(e.target.value as 'all' | DifficultyId)}
              className="bg-[#181c1e] border border-white/15 text-[#e6e8e4] px-2 py-1.5 rounded-sm text-xs"
            >
              <option value="all">All Difficulties</option>
              <option value="standard">Standard</option>
              <option value="hardcore">Hardcore</option>
              <option value="nightmare">Nightmare</option>
            </select>

            <button
              type="button"
              onClick={() => void loadBoard()}
              aria-label="Refresh Leaderboard"
              className="w-8 h-8 flex items-center justify-center bg-[#181c1e] hover:bg-[#23292c] border border-white/15 text-[#dce0dc] rounded-sm cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-xs font-mono-tech text-[#9ea5a0]">
              Querying Pripyat Dispatch Ledger...
            </div>
          ) : errorMsg ? (
            <div className="py-10 text-center text-xs text-[#fca5a5]">{errorMsg}</div>
          ) : entries.length === 0 ? (
            <div
              data-testid="leaderboard-empty"
              className="py-12 text-center space-y-2 text-xs text-[#9ea5a0]"
            >
              <div className="text-sm font-semibold text-[#dce0dc]">
                No verified extractions logged for this filter yet.
              </div>
              <div>
                Sign in with Google and complete an escape to claim the #1 Sector 4 record.
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-mono-tech uppercase text-[#939a95]">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Operator</th>
                    <th className="py-2 pr-3">Class</th>
                    <th className="py-2 pr-3">Route</th>
                    <th className="py-2 pr-3">Difficulty</th>
                    <th className="py-2 pr-3 text-right">Logs</th>
                    <th className="py-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {entries.map((entry, idx) => {
                    const isMe = signedInUser && entry.uid === signedInUser.uid;
                    const clsLabel =
                      OPERATOR_CLASSES[entry.operatorClass]?.label ?? 'Field Engineer';
                    const routeLabel =
                      ESCAPE_MODE_INFO[entry.escapeMode]?.title ?? entry.escapeMode;
                    const diffLabel =
                      DIFFICULTY_CONFIGS[entry.difficulty]?.label ?? entry.difficulty;

                    return (
                      <tr
                        key={entry.id}
                        className={isMe ? 'bg-[#211d11]/70 text-[#f7e1a0]' : 'text-[#dce0dc]'}
                      >
                        <td className="py-2.5 pr-3 font-mono-tech font-bold text-[#d49b2a]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          <div>
                            {entry.callsign}
                            {isMe && (
                              <span className="ml-1.5 text-[10px] font-mono-tech text-[#52d68a]">
                                (YOU)
                              </span>
                            )}
                          </div>
                          {entry.badges && entry.badges.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {entry.badges.slice(0, 3).map((b) => (
                                <span
                                  key={b}
                                  title={BADGE_META[b]?.label ?? b}
                                  className="px-1 py-0.2 bg-[#231d0e] border border-[#d49b2a]/45 text-[9px] font-mono-tech text-[#f5d27a] rounded-sm"
                                >
                                  {BADGE_META[b]?.shortLabel ?? b}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-[#b2bab5]">{clsLabel}</td>
                        <td className="py-2.5 pr-3 text-[#b2bab5]">{routeLabel}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`font-mono-tech text-[11px] ${
                              entry.difficulty === 'nightmare'
                                ? 'text-[#f87171]'
                                : entry.difficulty === 'hardcore'
                                  ? 'text-[#fb923c]'
                                  : 'text-[#9ea5a0]'
                            }`}
                          >
                            {diffLabel}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-tech text-[#9ea5a0]">
                          {entry.loreFoundCount}/8
                        </td>
                        <td className="py-2.5 text-right font-mono-tech font-bold text-[#52d68a]">
                          {formatClock(entry.escapeTimeSec)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import {
  BookOpen,
  Calendar,
  Cloud,
  Coins,
  Flame,
  Globe,
  LogIn,
  Play,
  Shield,
  SlidersHorizontal,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  DifficultyId,
  EscapeMode,
  MutatorId,
  OperatorClassId,
  PlayMode,
  RunConfig,
} from '../game/types';
import { ESCAPE_MODE_INFO, formatClock, getPlayModeRules } from '../game/rules';
import { buildPreviewChecklist } from '../game/missionChecklist';
import type { CareerProfile } from '../game/saveSystem';
import {
  DIFFICULTY_CONFIGS,
  MUTATOR_CONFIGS,
  MUTATOR_LIST,
  getDailyRunPreset,
} from '../game/tacticalAndModes';
import { OPERATOR_CLASSES, OPERATOR_CLASS_LIST } from '../game/operatorAndSurvival';
import { LORE_ENTRIES } from '../game/lore';
import { MissionChecklistPanel } from './MissionChecklistPanel';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  playMode: PlayMode;
  escapeMode: EscapeMode;
  runConfig: RunConfig;
  roomCode: string | null;
  fillWithBots: boolean;
  connectedCount: number;
  career: CareerProfile;
  signedInUser: { uid: string; callsign: string } | null;
  cloudSyncStatus: string | null;
  modalOpen: boolean;
  onSelectPlayMode: (mode: PlayMode) => void;
  onSelectEscapeMode: (mode: EscapeMode) => void;
  onChangeRunConfig: (next: RunConfig) => void;
  onApplyDailyRun: () => void;
  onStartMission: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLeaderboard: () => void;
  onOpenMultiplayer: () => void;
  onOpenGenieRecon: () => void;
  onOpenLoreArchive: () => void;
  onOpenSettings: () => void;
  onOpenArmory: () => void;
}

const MUTATOR_SHORT_LABELS: Record<MutatorId, string> = {
  permanent_blizzard: 'Ash Blizzard',
  blind_flashlight: 'Blind Flicker',
  double_stalkers: '2x Stalkers',
};

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  escapeMode,
  runConfig,
  roomCode,
  fillWithBots,
  connectedCount,
  career,
  signedInUser,
  cloudSyncStatus,
  modalOpen,
  onSelectPlayMode,
  onSelectEscapeMode,
  onChangeRunConfig,
  onApplyDailyRun,
  onStartMission,
  onSignIn,
  onSignOut,
  onOpenLeaderboard,
  onOpenMultiplayer,
  onOpenGenieRecon,
  onOpenLoreArchive,
  onOpenSettings,
  onOpenArmory,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartMission();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartMission, modalOpen]);

  const activeRoute = ESCAPE_MODE_INFO[escapeMode];
  const playRules = getPlayModeRules(playMode, Math.max(1, connectedCount), fillWithBots);
  const previewChecklist = buildPreviewChecklist(escapeMode, playMode, fillWithBots);
  const diffCfg = DIFFICULTY_CONFIGS[runConfig.difficulty];
  const activeClassId: OperatorClassId = runConfig.operatorClass ?? 'engineer';
  const activeClassCfg = OPERATOR_CLASSES[activeClassId] ?? OPERATOR_CLASSES.engineer;
  const routeDiffBestSec = career.bestEscapeByDifficulty[runConfig.difficulty][escapeMode];
  const dailyPreset = getDailyRunPreset();
  const isDailyActive = runConfig.dailyDate === dailyPreset.dateKey;
  const dailyDone = career.dailyCompletedDates.includes(dailyPreset.dateKey);

  const toggleMutator = (mutId: MutatorId) => {
    const exists = runConfig.mutators.includes(mutId);
    const nextMutators = exists
      ? runConfig.mutators.filter((m) => m !== mutId)
      : [...runConfig.mutators, mutId];
    onChangeRunConfig({
      difficulty: runConfig.difficulty,
      mutators: nextMutators,
      dailyDate: null,
      operatorClass: activeClassId,
    });
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5 md:p-7 safe-area-inset overflow-y-auto pointer-events-none">
      {/* Subtle directional readability scrim on left third only — leaves center 3D Chernobyl courtyard open */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,11,12,0.93) 0%, rgba(9,11,12,0.78) 38%, rgba(9,11,12,0.18) 68%, rgba(9,11,12,0.34) 100%)',
        }}
      />

      {/* Top row: Left Title/Config + Right Mode Completion Checklist Preview */}
      <div className="flex items-start justify-between gap-6 lg:gap-8">
        <div className="max-w-xl w-full pointer-events-auto">
          <svg
            viewBox="0 0 540 100"
            className="w-full max-w-[320px] sm:max-w-[430px] md:max-w-[465px] h-auto"
            role="img"
            aria-label="SECTOR 4: BLACKOUT — Pripyat Exclusion Zone"
          >
            <g transform="translate(34, 46)">
              <circle cx="0" cy="0" r="25" fill="none" stroke="#d49b2a" strokeWidth="2" opacity="0.85" />
              <circle cx="0" cy="0" r="5.2" fill="#d49b2a" />
              <path d="M-3,-9 L-15,-21 A23,23 0 0,1 15,-21 L3,-9 Z" fill="#d49b2a" opacity="0.92" />
              <path d="M9,2 L24,5 A23,23 0 0,1 9,22 L3,8 Z" fill="#d49b2a" opacity="0.92" />
              <path d="M-9,2 L-24,5 A23,23 0 0,0 -9,22 L-3,8 Z" fill="#d49b2a" opacity="0.92" />
            </g>

            <line x1="76" y1="14" x2="76" y2="86" stroke="#e6e8e4" strokeOpacity="0.24" strokeWidth="1.5" />
            <text
              x="92"
              y="50"
              fill="#f2f4ef"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="700"
              fontSize="44"
              letterSpacing="2.5"
            >
              SECTOR 4: BLACKOUT
            </text>
            <text
              x="94"
              y="72"
              fill="#c79735"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fontSize="12"
              letterSpacing="2.2"
            >
              CHERNOBYL EXCLUSION ZONE · 1986
            </text>
            <line x1="92" y1="84" x2="518" y2="84" stroke="#d49b2a" strokeOpacity="0.45" strokeWidth="1" />
          </svg>

          {/* Compact Career Record + Cloud Auth + PWA Install Strip */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {career.totalRuns > 0 && (
              <div
                data-testid="career-record-strip"
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono-tech text-[#c5cac4]"
              >
                <span className="flex items-center gap-1 text-[#d49b2a]">
                  <Trophy className="w-3.5 h-3.5" />
                  {routeDiffBestSec !== null
                    ? `${diffCfg.label} ${activeRoute.title}: ${formatClock(routeDiffBestSec)}`
                    : `No ${diffCfg.label} Record`}
                </span>
                <span className="text-[#9aa19c]">
                  {career.totalEscapes}/{career.totalRuns}
                </span>
              </div>
            )}

            <button
              type="button"
              data-testid="cloud-auth-btn"
              onClick={signedInUser ? onSignOut : onSignIn}
              title={
                signedInUser
                  ? `Signed in as ${signedInUser.callsign} — click to sign out`
                  : 'Sign in with Google for Cloud Save & Online Leaderboards'
              }
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono-tech rounded-sm border transition-colors cursor-pointer ${
                signedInUser
                  ? 'bg-[#12261c] border-[#46c97d]/60 text-[#86efac] hover:bg-[#193325]'
                  : 'bg-[#141718] border-white/15 text-[#c5cac4] hover:border-[#d49b2a]/70 hover:text-white'
              }`}
            >
              {signedInUser ? (
                <>
                  <Cloud className="w-3 h-3 text-[#52d68a]" />
                  <span>
                    {signedInUser.callsign}
                    {cloudSyncStatus ? ` · ${cloudSyncStatus}` : ''}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-3 h-3 text-[#d49b2a]" />
                  <span>Cloud Sign-In</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="title-armory-btn"
              onClick={onOpenArmory}
              title="Open Operator Rig & Field Armory — spend Extraction Credits on permanent upgrades"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono-tech rounded-sm border bg-[#221a0b] border-[#d49b2a]/60 text-[#fde68a] hover:bg-[#33260f] transition-colors cursor-pointer tabular-nums"
            >
              <Coins className="w-3 h-3 text-[#f59e0b]" />
              <span>{career.extractionCredits} CR · Armory</span>
            </button>

            <PWAInstallButton compact />
          </div>

          {/* Configuration panel */}
          <div className="mt-2 sm:mt-3 space-y-2.5 max-w-[468px]">
            {/* Squad Mode */}
            <div>
              <div className="flex items-center justify-between text-xs text-[#9da39e] mb-1">
                <span className="font-medium">Squad Mode</span>
                <span className="font-mono-tech text-[#d49b2a]">
                  {roomCode ? `Room ${roomCode} (${Math.max(1, connectedCount)}/4)` : playRules.label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded-sm">
                {(
                  [
                    { id: 'solo', label: 'Solo' },
                    { id: 'bots', label: 'Co-op + Bots' },
                    { id: 'multiplayer', label: '4P Online' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSelectPlayMode(opt.id);
                      if (opt.id === 'multiplayer') onOpenMultiplayer();
                    }}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                      playMode === opt.id
                        ? 'bg-[#d49b2a] text-[#0c0e0f]'
                        : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Escape Route Mode */}
            <div>
              <div className="flex items-center justify-between text-xs text-[#9da39e] mb-1">
                <span className="font-medium">Escape Route</span>
                <span className="font-mono-tech text-[#d49b2a]">{activeRoute.zoneName}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded-sm">
                {(['truck', 'helicopter', 'railway'] as EscapeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onSelectEscapeMode(mode)}
                    className={`py-1.5 px-1.5 text-[11px] sm:text-xs font-semibold rounded-sm transition-colors truncate cursor-pointer ${
                      escapeMode === mode
                        ? 'bg-[#e6e8e4] text-[#0c0e0f]'
                        : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {ESCAPE_MODE_INFO[mode].title}
                  </button>
                ))}
              </div>
            </div>

            {/* Liquidator Operator Class */}
            <div>
              <div className="flex items-center justify-between text-xs text-[#9da39e] mb-1">
                <span className="font-medium flex items-center gap-1">
                  <Shield className="w-3 h-3 text-[#3ec2e0]" />
                  Operator Class
                </span>
                <span className="font-mono-tech text-[10px] text-[#9ce5f5] truncate ml-2">
                  {activeClassCfg.perkSummary}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded-sm">
                {OPERATOR_CLASS_LIST.map((clsId) => {
                  const cfg = OPERATOR_CLASSES[clsId];
                  const selected = activeClassId === clsId;
                  return (
                    <button
                      key={clsId}
                      type="button"
                      data-testid={`class-${clsId}`}
                      onClick={() =>
                        onChangeRunConfig({
                          ...runConfig,
                          operatorClass: clsId,
                        })
                      }
                      className={`py-1.5 px-1.5 text-[11px] sm:text-xs font-semibold rounded-sm transition-colors truncate cursor-pointer ${
                        selected
                          ? 'bg-[#3ec2e0] text-[#090d0e]'
                          : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Preset + Daily Run + Mutators */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#9da39e]">
                <span className="font-medium">Difficulty &amp; Mutators</span>
                <button
                  type="button"
                  data-testid="daily-run-btn"
                  onClick={onApplyDailyRun}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono-tech rounded-sm border transition-colors cursor-pointer ${
                    isDailyActive
                      ? 'bg-[#2a210f] border-[#d49b2a] text-[#f5d27a]'
                      : 'bg-[#141718] border-white/15 text-[#c5cac4] hover:border-[#d49b2a]/60'
                  }`}
                  title={`Apply today's seeded Daily Run (${dailyPreset.codeName})`}
                >
                  <Calendar className="w-3 h-3 text-[#d49b2a]" />
                  <span>
                    Daily: {dailyPreset.codeName}
                    {dailyDone ? ' ✓' : ''}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded-sm">
                {(['standard', 'hardcore', 'nightmare'] as DifficultyId[]).map((diffId) => {
                  const selected = runConfig.difficulty === diffId;
                  return (
                    <button
                      key={diffId}
                      type="button"
                      data-testid={`difficulty-${diffId}`}
                      onClick={() =>
                        onChangeRunConfig({
                          difficulty: diffId,
                          mutators: runConfig.mutators,
                          dailyDate: null,
                          operatorClass: activeClassId,
                        })
                      }
                      className={`py-1.5 px-2 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                        selected
                          ? diffId === 'nightmare'
                            ? 'bg-[#b91c1c] text-white'
                            : diffId === 'hardcore'
                              ? 'bg-[#c2410c] text-white'
                              : 'bg-[#d49b2a] text-[#0c0e0f]'
                          : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {DIFFICULTY_CONFIGS[diffId].label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {MUTATOR_LIST.map((mutId) => {
                  const active = runConfig.mutators.includes(mutId);
                  return (
                    <button
                      key={mutId}
                      type="button"
                      data-testid={`mutator-${mutId}`}
                      title={MUTATOR_CONFIGS[mutId].shortDesc}
                      onClick={() => toggleMutator(mutId)}
                      className={`flex items-center justify-center gap-1 py-1 px-1.5 text-[11px] font-mono-tech rounded-sm border transition-colors truncate cursor-pointer ${
                        active
                          ? 'bg-[#2e1612] border-[#ef5348]/80 text-[#fecaca]'
                          : 'bg-[#121516]/90 border-white/10 text-[#9aa19c] hover:text-white hover:border-white/25'
                      }`}
                    >
                      <Flame className={`w-3 h-3 shrink-0 ${active ? 'text-[#f97316]' : 'text-[#6c736e]'}`} />
                      <span className="truncate">{MUTATOR_SHORT_LABELS[mutId]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="space-y-1.5 pt-0.5">
              <button
                type="button"
                data-start="true"
                onClick={onStartMission}
                className="w-full min-h-[42px] flex items-center justify-center gap-2.5 px-6 py-2.5 bg-[#d49b2a] hover:bg-[#e3ab3b] text-[#0b0d0e] font-bold text-sm tracking-wide rounded-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {roomCode && playMode === 'multiplayer'
                  ? `Start Mission · Room ${roomCode}`
                  : isDailyActive
                    ? `Launch Daily Run (${dailyPreset.codeName})`
                    : `Start ${diffCfg.label} · ${activeClassCfg.label}`}
              </button>

              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenMultiplayer}
                  className="min-h-[38px] flex items-center justify-center gap-1 px-1.5 py-2 bg-[#171b1c] hover:bg-[#22282a] border border-white/15 text-[#e6e8e4] font-semibold text-[11px] rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  Lobby
                </button>

                <button
                  type="button"
                  data-testid="title-leaderboard-btn"
                  onClick={onOpenLeaderboard}
                  className="min-h-[38px] flex items-center justify-center gap-1 px-1.5 py-2 bg-[#1b1912] hover:bg-[#292416] border border-[#d49b2a]/45 text-[#f5d27a] font-semibold text-[11px] rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0 text-[#d49b2a]" />
                  Board
                </button>

                <button
                  type="button"
                  onClick={onOpenGenieRecon}
                  className="min-h-[38px] flex items-center justify-center gap-1 px-1.5 py-2 bg-[#121a1e] hover:bg-[#1a262c] border border-[#3ec2e0]/40 text-[#9ce5f5] font-semibold text-[11px] rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  Recon
                </button>

                <button
                  type="button"
                  data-testid="title-lore-btn"
                  onClick={onOpenLoreArchive}
                  className="min-h-[38px] flex items-center justify-center gap-1 px-1.5 py-2 bg-[#171b1c] hover:bg-[#22282a] border border-white/15 text-[#e6e8e4] font-semibold text-[11px] rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#d49b2a]" />
                  {career.unlockedLoreIds.length}/{LORE_ENTRIES.length}
                </button>

                <button
                  type="button"
                  data-testid="title-settings-btn"
                  onClick={onOpenSettings}
                  className="min-h-[38px] flex items-center justify-center gap-1 px-1.5 py-2 bg-[#171b1c] hover:bg-[#22282a] border border-white/15 text-[#e6e8e4] font-semibold text-[11px] rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-[#d49b2a]" />
                  Gear
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right-side Mode Completion Checklist Preview */}
        <div className="hidden lg:block w-[336px] shrink-0 pointer-events-auto">
          <MissionChecklistPanel checklist={previewChecklist} variant="preview" />
        </div>
      </div>

      {/* Bottom single flat borderless control-hint line */}
      <div className="hidden sm:flex items-center justify-between text-[11px] font-mono-tech text-[#a2a8a3] hud-text-shadow pt-1.5">
        <span>
          WASD Move · C Crouch · E Interact · Z Rig · H Detector · X CCTV · V Mask · G Bolt · Tab Radar · 1-7 Gear · T View
        </span>
      </div>
    </div>
  );
};


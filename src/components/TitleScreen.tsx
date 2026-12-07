import React, { useEffect } from 'react';
import { Globe, Play, SlidersHorizontal, Trophy, Users } from 'lucide-react';
import type { EscapeMode, PlayMode } from '../game/types';
import { ESCAPE_MODE_INFO, formatClock, getPlayModeRules } from '../game/rules';
import { buildPreviewChecklist } from '../game/missionChecklist';
import type { CareerProfile } from '../game/saveSystem';
import { MissionChecklistPanel } from './MissionChecklistPanel';

interface TitleScreenProps {
  playMode: PlayMode;
  escapeMode: EscapeMode;
  roomCode: string | null;
  fillWithBots: boolean;
  connectedCount: number;
  career: CareerProfile;
  modalOpen: boolean;
  onSelectPlayMode: (mode: PlayMode) => void;
  onSelectEscapeMode: (mode: EscapeMode) => void;
  onStartMission: () => void;
  onOpenMultiplayer: () => void;
  onOpenGenieRecon: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  escapeMode,
  roomCode,
  fillWithBots,
  connectedCount,
  career,
  modalOpen,
  onSelectPlayMode,
  onSelectEscapeMode,
  onStartMission,
  onOpenMultiplayer,
  onOpenGenieRecon,
  onOpenSettings,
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
  const routeBestSec = career.bestEscapeTimeSec[escapeMode];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-10 safe-area-inset overflow-y-auto pointer-events-none">
      {/* Subtle directional readability scrim on left third only — leaves center 3D Chernobyl courtyard open */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,11,12,0.92) 0%, rgba(9,11,12,0.74) 36%, rgba(9,11,12,0.18) 68%, rgba(9,11,12,0.34) 100%)',
        }}
      />

      {/* Top row: Left Title/Config + Right Mode Completion Checklist Preview */}
      <div className="flex items-start justify-between gap-6 lg:gap-8">
        <div className="max-w-xl w-full pointer-events-auto">
          <svg
            viewBox="0 0 540 118"
            className="w-full max-w-[340px] sm:max-w-[460px] md:max-w-[500px] h-auto"
            role="img"
            aria-label="SECTOR 4: BLACKOUT — Pripyat Exclusion Zone"
          >
            {/* Radiation trefoil emblem */}
            <g transform="translate(34, 52)">
              <circle cx="0" cy="0" r="28" fill="none" stroke="#d49b2a" strokeWidth="2" opacity="0.85" />
              <circle cx="0" cy="0" r="6" fill="#d49b2a" />
              <path d="M-3,-9 L-16,-22 A24,24 0 0,1 16,-22 L3,-9 Z" fill="#d49b2a" opacity="0.92" />
              <path d="M9,2 L25,5 A24,24 0 0,1 9,23 L3,8 Z" fill="#d49b2a" opacity="0.92" />
              <path d="M-9,2 L-25,5 A24,24 0 0,0 -9,23 L-3,8 Z" fill="#d49b2a" opacity="0.92" />
            </g>

            {/* Industrial hairline & title lettering */}
            <line x1="78" y1="20" x2="78" y2="96" stroke="#e6e8e4" strokeOpacity="0.24" strokeWidth="1.5" />
            <text
              x="94"
              y="55"
              fill="#f2f4ef"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="700"
              fontSize="44"
              letterSpacing="2.5"
            >
              SECTOR 4: BLACKOUT
            </text>
            <text
              x="96"
              y="78"
              fill="#c79735"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fontSize="12.5"
              letterSpacing="2.4"
            >
              CHERNOBYL EXCLUSION ZONE · 1986
            </text>
            <line x1="94" y1="92" x2="518" y2="92" stroke="#d49b2a" strokeOpacity="0.45" strokeWidth="1" />
          </svg>

          {/* Compact Career Best Strip (shown once the player has completed at least 1 run) */}
          {career.totalRuns > 0 && (
            <div
              data-testid="career-record-strip"
              className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tech text-[#c5cac4]"
            >
              <span className="flex items-center gap-1.5 text-[#d49b2a]">
                <Trophy className="w-3.5 h-3.5" />
                {routeBestSec !== null
                  ? `Best ${activeRoute.title}: ${formatClock(routeBestSec)}`
                  : `No ${activeRoute.title} Escape Yet`}
              </span>
              <span className="text-[#9aa19c]">
                Escapes {career.totalEscapes} / {career.totalRuns}
              </span>
            </div>
          )}

          {/* Configuration panel — clean unboxed spacing & segmented controls */}
          <div className="mt-3 sm:mt-5 space-y-3.5 sm:space-y-5 max-w-[440px]">
            <div>
              <div className="flex items-center justify-between text-xs text-[#9da39e] mb-1.5 sm:mb-2">
                <span className="font-medium">Squad Mode</span>
                <span className="font-mono-tech text-[#d49b2a]">
                  {roomCode ? `Room ${roomCode} (${Math.max(1, connectedCount)}/4)` : playRules.label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded">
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
                    className={`py-2 px-2 sm:px-3 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                      playMode === opt.id
                        ? 'bg-[#d49b2a] text-[#0c0e0f]'
                        : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#a8afa9] hidden sm:block">
                {playRules.summary}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-[#9da39e] mb-1.5 sm:mb-2">
                <span className="font-medium">Escape Route Mode</span>
                <span className="font-mono-tech text-[#d49b2a]">{activeRoute.zoneName}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded">
                {(['truck', 'helicopter', 'railway'] as EscapeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onSelectEscapeMode(mode)}
                    className={`py-2 px-1.5 sm:px-2 text-[11px] sm:text-xs font-semibold rounded-sm transition-colors truncate cursor-pointer ${
                      escapeMode === mode
                        ? 'bg-[#e6e8e4] text-[#0c0e0f]'
                        : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {ESCAPE_MODE_INFO[mode].title}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#b2b8b3] hidden sm:block">
                {activeRoute.summary} <span className="text-[#d49b2a]">{activeRoute.weatherNote}</span>
              </p>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                data-start="true"
                onClick={onStartMission}
                className="w-full min-h-[46px] flex items-center justify-center gap-2.5 px-6 py-3 bg-[#d49b2a] hover:bg-[#e3ab3b] text-[#0b0d0e] font-bold text-sm tracking-wide rounded-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {roomCode && playMode === 'multiplayer'
                  ? `Start Mission · Room ${roomCode}`
                  : 'Start Mission'}
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onOpenMultiplayer}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 bg-[#171b1c] hover:bg-[#22282a] border border-white/15 text-[#e6e8e4] font-semibold text-xs sm:text-sm rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  4P Lobby
                </button>

                <button
                  type="button"
                  onClick={onOpenGenieRecon}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 bg-[#121a1e] hover:bg-[#1a262c] border border-[#3ec2e0]/40 text-[#9ce5f5] font-semibold text-xs sm:text-sm rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  Recon
                </button>

                <button
                  type="button"
                  data-testid="title-settings-btn"
                  onClick={onOpenSettings}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 bg-[#171b1c] hover:bg-[#22282a] border border-white/15 text-[#e6e8e4] font-semibold text-xs sm:text-sm rounded-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-[#d49b2a]" />
                  Settings
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right-side Mode Completion Checklist Preview (updates live for every Escape Mode & Squad Mode) */}
        <div className="hidden lg:block w-[336px] shrink-0 pointer-events-auto">
          <MissionChecklistPanel checklist={previewChecklist} variant="preview" />
        </div>
      </div>

      {/* Bottom single flat borderless control-hint line */}
      <div className="hidden sm:flex items-center justify-between text-xs font-mono-tech text-[#a2a8a3] hud-text-shadow pt-3">
        <span>
          WASD Move · Shift Sprint · Mouse Drag / Arrows Look · T 1P/3P View · E Interact · F Flashlight · 1 Medkit · 2 Anti-Rad · Esc Pause
        </span>
      </div>
    </div>
  );
};

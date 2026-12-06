import React, { useEffect } from 'react';
import { Globe, Play, Users } from 'lucide-react';
import type { EscapeMode, PlayMode } from '../game/types';
import { ESCAPE_MODE_INFO, getPlayModeRules } from '../game/rules';
import { buildPreviewChecklist } from '../game/missionChecklist';
import { MissionChecklistPanel } from './MissionChecklistPanel';

interface TitleScreenProps {
  playMode: PlayMode;
  escapeMode: EscapeMode;
  roomCode: string | null;
  fillWithBots: boolean;
  connectedCount: number;
  onSelectPlayMode: (mode: PlayMode) => void;
  onSelectEscapeMode: (mode: EscapeMode) => void;
  onStartMission: () => void;
  onOpenMultiplayer: () => void;
  onOpenGenieRecon: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  escapeMode,
  roomCode,
  fillWithBots,
  connectedCount,
  onSelectPlayMode,
  onSelectEscapeMode,
  onStartMission,
  onOpenMultiplayer,
  onOpenGenieRecon,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartMission();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartMission]);

  const activeRoute = ESCAPE_MODE_INFO[escapeMode];
  const playRules = getPlayModeRules(playMode, Math.max(1, connectedCount), fillWithBots);
  const previewChecklist = buildPreviewChecklist(escapeMode, playMode, fillWithBots);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Subtle directional readability scrim on left third only — leaves center 3D Chernobyl courtyard open */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,11,12,0.92) 0%, rgba(9,11,12,0.74) 36%, rgba(9,11,12,0.18) 68%, rgba(9,11,12,0.34) 100%)',
        }}
      />

      {/* Top row: Left Title/Config + Right Mode Completion Checklist Preview */}
      <div className="flex items-start justify-between gap-8">
      <div className="max-w-xl pointer-events-auto">
        <svg
          viewBox="0 0 540 118"
          className="w-full max-w-[500px] h-auto"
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

        {/* Configuration panel — clean unboxed spacing & segmented controls */}
        <div className="mt-5 space-y-5 max-w-[440px]">
          <div>
            <div className="flex items-center justify-between text-xs text-[#9da39e] mb-2">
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
                  className={`py-2 px-3 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    playMode === opt.id
                      ? 'bg-[#d49b2a] text-[#0c0e0f]'
                      : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#a8afa9]">{playRules.summary}</p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-[#9da39e] mb-2">
              <span className="font-medium">Escape Route Mode</span>
              <span className="font-mono-tech text-[#d49b2a]">{activeRoute.zoneName}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141718]/95 border border-white/10 rounded">
              {(['truck', 'helicopter', 'railway'] as EscapeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectEscapeMode(mode)}
                  className={`py-2 px-2.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    escapeMode === mode
                      ? 'bg-[#e6e8e4] text-[#0c0e0f]'
                      : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {ESCAPE_MODE_INFO[mode].title}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[#b2b8b3]">
              {activeRoute.summary} <span className="text-[#d49b2a]">{activeRoute.weatherNote}</span>
            </p>
          </div>

          {/* Primary & Secondary Actions (<= 3 menu actions total, balanced hierarchy) */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStartMission}
              className="w-full flex items-center justify-center gap-2.5 px-6 py-3 bg-[#d49b2a] hover:bg-[#e3ab3b] text-[#0b0d0e] font-bold text-sm tracking-wide rounded-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {roomCode && playMode === 'multiplayer'
                ? `Start Mission · Room ${roomCode}`
                : 'Start Mission'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#171b1c] hover:bg-[#22282a] border border-white/15 text-[#e6e8e4] font-semibold text-sm rounded-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <Users className="w-4 h-4" />
                4P Lobby
              </button>

              <button
                type="button"
                onClick={onOpenGenieRecon}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#121a1e] hover:bg-[#1a262c] border border-[#3ec2e0]/40 text-[#9ce5f5] font-semibold text-sm rounded-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                Genie 4 Recon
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
      <div className="flex items-center justify-between text-xs font-mono-tech text-[#a2a8a3] hud-text-shadow">
        <span>
          WASD Move · Shift Sprint · Mouse Drag / Arrows Look · T 1P/3P Suit View · E Interact / Revive · C Craft · F Flashlight · 1 Medkit · 2 Anti-Rad · V Voice · Esc Pause
        </span>
      </div>
    </div>
  );
};

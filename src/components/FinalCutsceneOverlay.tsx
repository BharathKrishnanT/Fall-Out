import React from 'react';
import { FastForward } from 'lucide-react';
import type { EndingKind } from '../game/types';
import { ENDING_CUTSCENES, getActiveCutsceneCaption } from '../game/endingCutscenes';

interface FinalCutsceneOverlayProps {
  endingKind: EndingKind;
  progress: number; // 0..1
  onSkip: () => void;
}

export const FinalCutsceneOverlay: React.FC<FinalCutsceneOverlayProps> = ({
  endingKind,
  progress,
  onSkip,
}) => {
  const spec = ENDING_CUTSCENES[endingKind];
  const caption = getActiveCutsceneCaption(endingKind, progress);
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const fadeOutOpacity = progress > 0.86 ? Math.min(1, (progress - 0.86) / 0.14) : 0;

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between select-none"
      role="region"
      aria-label={`Ending Cutscene: ${spec.title}`}
    >
      {/* Subtle final fade to black as the cutscene hands off to the summary modal */}
      <div
        className="fixed inset-0 bg-[#050708] transition-opacity duration-150 pointer-events-none"
        style={{ opacity: fadeOutOpacity * 0.85 }}
      />

      {/* Top Cinema Letterbox Bar */}
      <header className="relative z-10 h-16 sm:h-20 bg-[#07090a] border-b border-white/10 px-6 flex items-center justify-between pointer-events-auto">
        <div className="flex items-center gap-4 min-w-0">
          <div
            className="w-1.5 h-8 shrink-0"
            style={{ backgroundColor: spec.accentHex }}
          />
          <div className="min-w-0">
            <div className="font-display text-xl sm:text-2xl font-bold tracking-[0.14em] text-[#f2f4ef] leading-none">
              {spec.title}
            </div>
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#969e98] mt-1 truncate">
              {spec.subtitle}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="flex items-center gap-2 px-3.5 py-2 bg-[#161a1c] hover:bg-[#22282b] border border-white/15 text-[#e6e8e4] text-xs font-semibold tracking-wider uppercase rounded-sm cursor-pointer shrink-0"
        >
          <span>Skip Cutscene</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* Bottom Cinema Letterbox Bar with Timed Narrative Caption + Progress Bar */}
      <footer className="relative z-10 bg-[#07090a] border-t border-white/10 px-6 py-4 sm:py-5 pointer-events-auto">
        <div className="max-w-3xl mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-4">
            <span
              className="font-mono-tech text-[11px] font-bold uppercase tracking-[0.18em]"
              style={{ color: spec.accentHex }}
            >
              {caption.speaker}
            </span>
            <span className="font-mono-tech text-[11px] text-[#7c847e]">
              {spec.outcome === 'victory' ? 'EXTRACTION SEQUENCE' : 'BLACKBOX RECORDING'} · {pct}%
            </span>
          </div>

          <p className="text-sm sm:text-base text-[#edf0ea] leading-relaxed font-medium">
            {caption.text}
          </p>

          <div className="w-full h-1 bg-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${pct}%`,
                backgroundColor: spec.accentHex,
              }}
            />
          </div>
        </div>
      </footer>
    </div>
  );
};

import React, { useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';
import type { MobilePromptReason } from '../game/mobilePolicy';
import { requestMobileFullscreenLandscape } from '../game/mobilePolicy';

interface MobileFullscreenPromptProps {
  reason: MobilePromptReason;
  onAcceptedOrSynced: () => void;
  onDismiss: () => void;
}

export const MobileFullscreenPrompt: React.FC<MobileFullscreenPromptProps> = ({
  reason,
  onAcceptedOrSynced,
  onDismiss,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isPortrait = reason === 'portrait_and_fullscreen' || reason === 'portrait_only';

  const handleEnterFullscreenLandscape = async () => {
    setBusy(true);
    setFeedback(null);
    const result = await requestMobileFullscreenLandscape();
    setBusy(false);

    if (result.fallbackMessage) {
      setFeedback(result.fallbackMessage);
    }
    onAcceptedOrSynced();
  };

  return (
    <div
      data-testid="mobile-fullscreen-prompt"
      className="fixed inset-0 z-50 bg-[#07090a]/92 flex items-center justify-center p-4 safe-area-inset"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-fs-title"
        className="w-full max-w-sm bg-[#111415] border border-[#d49b2a]/50 rounded-sm p-5 sm:p-6 shadow-2xl space-y-5"
      >
        {/* Header with landscape rotation visual cue */}
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-sm bg-[#1b1f20] border border-[#d49b2a]/40 flex items-center justify-center shrink-0">
            {isPortrait ? (
              <RotateCw className="w-6 h-6 text-[#d49b2a]" />
            ) : (
              <Maximize2 className="w-6 h-6 text-[#d49b2a]" />
            )}
          </div>
          <div>
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#d49b2a]">
              Mobile Tactical View
            </div>
            <h2
              id="mobile-fs-title"
              className="font-display text-2xl font-bold tracking-wide text-[#f2f4ef] leading-tight mt-0.5"
            >
              Switch to Fullscreen Landscape
            </h2>
          </div>
        </div>

        {/* Concise visual schematic */}
        <div className="bg-[#0b0e0f] border border-white/10 rounded-sm p-3.5 flex items-center gap-3.5">
          <div className="flex items-center gap-2 shrink-0 text-[#d49b2a]" aria-hidden="true">
            <Smartphone className="w-6 h-6 opacity-50" />
            <span className="font-mono-tech text-xs text-[#9ea5a0]">→</span>
            <Smartphone className="w-7 h-7 rotate-90" />
          </div>
          <p className="text-xs leading-relaxed text-[#c6ccc7]">
            {isPortrait
              ? 'SECTOR 4: BLACKOUT plays best in fullscreen horizontal landscape with dual-thumb controls and wide 3D sightlines.'
              : 'Enable fullscreen mode to hide browser bars and unlock the full widescreen Chernobyl Exclusion Zone view.'}
          </p>
        </div>

        {feedback && (
          <div
            role="status"
            className="px-3 py-2 bg-[#211b0f] border border-[#d49b2a]/50 rounded-sm text-xs text-[#f2d085] leading-relaxed"
          >
            {feedback}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            data-testid="enter-fullscreen-landscape-btn"
            disabled={busy}
            onClick={() => void handleEnterFullscreenLandscape()}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-[#d49b2a] hover:bg-[#e5aa36] active:bg-[#c38b20] text-[#0b0d0e] font-bold text-sm tracking-wide rounded-sm transition-colors cursor-pointer disabled:opacity-70"
          >
            <Maximize2 className="w-4 h-4" />
            {busy ? 'Switching View...' : 'Enter Fullscreen Landscape'}
          </button>

          <button
            type="button"
            data-testid="dismiss-mobile-prompt-btn"
            onClick={onDismiss}
            className="w-full min-h-[44px] flex items-center justify-center px-4 py-2.5 bg-[#181c1e] hover:bg-[#23292c] border border-white/12 text-[#c6ccc7] font-medium text-xs rounded-sm transition-colors cursor-pointer"
          >
            Continue Without Fullscreen
          </button>
        </div>
      </div>
    </div>
  );
};

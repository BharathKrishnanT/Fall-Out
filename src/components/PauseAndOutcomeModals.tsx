import React from 'react';
import { Play, RotateCcw, ShieldCheck, Skull, Home } from 'lucide-react';
import type { GameHudSnapshot } from '../game/types';
import { ESCAPE_MODE_INFO, formatClock } from '../game/rules';

interface ModalProps {
  hud: GameHudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseAndOutcomeModals: React.FC<ModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'victory' && hud.phase !== 'gameover') {
    return null;
  }

  const routeInfo = ESCAPE_MODE_INFO[hud.escapeMode];
  const breakersDone = hud.breakers.filter(Boolean).length;

  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 bg-[#07090a]/82 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label="Mission Paused"
          className="w-full max-w-sm bg-[#111415] border border-white/15 rounded-sm p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-3xl font-bold tracking-wide text-[#f2f4ef]">Mission Paused</h2>
            <p className="text-xs text-[#9ea5a0] mt-1">
              {routeInfo.vehicleName} · Radiation Clock {formatClock(hud.radiationTimeLeft)}
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-sm rounded-sm cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume Mission
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#1b2022] hover:bg-[#262d30] border border-white/12 text-[#f2f4ef] font-semibold text-sm rounded-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Sector 4
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-transparent hover:bg-white/5 border border-white/10 text-[#b4bab5] font-medium text-sm rounded-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Return to Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isVictory = hud.phase === 'victory';

  return (
    <div className="fixed inset-0 z-30 bg-[#07090a]/88 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label={isVictory ? 'Extraction Successful' : 'Mission Failed'}
        className="w-full max-w-md bg-[#111415] border border-white/15 rounded-sm p-6 space-y-5"
      >
        <div className="flex items-start gap-3">
          {isVictory ? (
            <ShieldCheck className="w-8 h-8 text-[#52d68a] shrink-0 mt-0.5" />
          ) : (
            <Skull className="w-8 h-8 text-[#ef5348] shrink-0 mt-0.5" />
          )}
          <div>
            <h2 className="font-display text-3xl font-bold tracking-wide text-[#f2f4ef]">
              {isVictory ? 'Zone Escaped' : 'Lost to Sector 4'}
            </h2>
            <p className="text-xs text-[#b0b7b2] mt-1">
              {isVictory
                ? `Successfully evacuated via ${routeInfo.vehicleName}.`
                : hud.causeOfDeath || 'Fatal exposure inside the Chernobyl Exclusion Zone.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 border-y border-white/10 py-4 text-center">
          <div>
            <div className="text-[11px] text-[#8f9691]">Elapsed</div>
            <div className="font-mono-tech text-lg font-bold text-[#f2f4ef]">
              {formatClock(hud.elapsedSec)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8f9691]">Power</div>
            <div className="font-mono-tech text-lg font-bold text-[#d49b2a]">{breakersDone}/3</div>
          </div>
          <div>
            <div className="text-[11px] text-[#8f9691]">Vehicle</div>
            <div className="font-mono-tech text-lg font-bold text-[#3ec2e0]">
              {hud.installedParts.length}/3
            </div>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-sm rounded-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {isVictory ? 'Play Again' : 'Try Again'}
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-4 py-2.5 bg-[#1b2022] hover:bg-[#262d30] border border-white/12 text-[#e6e8e4] font-semibold text-sm rounded-sm cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};

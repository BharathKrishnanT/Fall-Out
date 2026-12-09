import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Lock, X, Zap } from 'lucide-react';
import type { ActiveMinigame } from '../game/types';
import { advanceBreakerRelay, evaluateSafeDialAttempt } from '../game/operatorAndSurvival';

interface MinigameModalProps {
  minigame: NonNullable<ActiveMinigame>;
  onComplete: (completed: NonNullable<ActiveMinigame>) => void;
  onCancel: () => void;
}

export const MinigameModal: React.FC<MinigameModalProps> = ({
  minigame,
  onComplete,
  onCancel,
}) => {
  // Breaker Relay state
  const [relayStep, setRelayStep] = useState(0);
  const [relayFaultFlash, setRelayFaultFlash] = useState(false);

  // Safe Dial state
  const [safeStep, setSafeStep] = useState(0);
  const [dialValue, setDialValue] = useState(0);
  const [safeFeedback, setSafeFeedback] = useState<string>('Rotate dial until tumbler clicks, then Lock.');

  // Reset local state when a new minigame starts
  useEffect(() => {
    setRelayStep(0);
    setRelayFaultFlash(false);
    setSafeStep(0);
    setDialValue(0);
    setSafeFeedback('Rotate dial until stethoscope spikes green, then press Lock [Enter].');
  }, [minigame]);

  const handlePressRelay = (sw: number) => {
    if (minigame.kind !== 'breaker') return;
    const res = advanceBreakerRelay(minigame.sequence, relayStep, sw);
    if (res.reset) {
      setRelayStep(0);
      setRelayFaultFlash(true);
      window.setTimeout(() => setRelayFaultFlash(false), 320);
      return;
    }
    setRelayStep(res.nextIndex);
    if (res.completed) {
      onComplete(minigame);
    }
  };

  const handleLockSafeTumbler = () => {
    if (minigame.kind !== 'safe') return;
    const res = evaluateSafeDialAttempt(minigame.combination, safeStep, dialValue, 2);
    if (res.matched) {
      setSafeStep(res.nextIndex);
      setSafeFeedback(`Tumbler ${res.nextIndex}/3 locked!`);
      if (res.completed) {
        onComplete(minigame);
      }
    } else {
      setSafeFeedback(
        res.distance <= 6
          ? `Very close! Off by ~${res.distance} ticks — adjust slowly.`
          : `Missed tumbler (Δ${res.distance}). Watch acoustic meter.`,
      );
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
        return;
      }

      if (minigame.kind === 'breaker') {
        const map: Record<string, number> = {
          Digit1: 1,
          Digit2: 2,
          Digit3: 3,
          Digit4: 4,
        };
        const sw = map[e.code];
        if (sw) {
          e.preventDefault();
          e.stopPropagation();
          handlePressRelay(sw);
        }
      } else if (minigame.kind === 'safe') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          e.stopPropagation();
          setDialValue((v) => (v + 59) % 60);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          e.stopPropagation();
          setDialValue((v) => (v + 1) % 60);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          handleLockSafeTumbler();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  if (minigame.kind === 'breaker') {
    const expected = minigame.sequence[relayStep];
    return (
      <div
        data-testid="minigame-breaker-modal"
        className="fixed inset-0 z-25 pointer-events-none flex items-center justify-center p-4"
      >
        <div
          role="dialog"
          aria-label="Breaker Voltage Relay Panel"
          className={`pointer-events-auto w-full max-w-md bg-[#111516]/96 border rounded-sm shadow-2xl p-4 space-y-3 transition-colors ${
            relayFaultFlash ? 'border-[#ef5348] bg-[#241110]/96' : 'border-[#d49b2a]/75'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#d49b2a]" />
              <div>
                <div className="font-display text-lg font-bold tracking-wide text-[#f2f4ef]">
                  BREAKER #{minigame.breakerIndex + 1} RELAY PANEL
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech text-[#ef5348]">
                  <AlertTriangle className="w-3 h-3" />
                  WORLD LIVE · CREATURES ACTIVE · [ESC] ABORT
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Abort Breaker Relay"
              className="w-8 h-8 flex items-center justify-center bg-[#1c2123] hover:bg-[#2a3134] border border-white/10 text-[#dce0dc] rounded-sm cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs text-[#b7beb9]">
            Flip relays in the exact sequence below using keys <span className="font-mono-tech text-[#f5d27a]">[1–4]</span> or by clicking:
          </div>

          {/* Target Sequence Strip */}
          <div className="flex items-center justify-center gap-2 py-2 bg-[#0a0d0e] border border-white/10 rounded-sm">
            {minigame.sequence.map((num, idx) => {
              const done = idx < relayStep;
              const active = idx === relayStep;
              return (
                <div
                  key={`${num}-${idx}`}
                  className={`w-12 h-11 flex flex-col items-center justify-center font-mono-tech font-bold rounded-sm border ${
                    done
                      ? 'bg-[#133022] border-[#46c97d] text-[#6ee7b7]'
                      : active
                        ? 'bg-[#2e2310] border-[#f0b949] text-[#fde68a]'
                        : 'bg-[#141819] border-white/10 text-[#6d7470]'
                  }`}
                >
                  <span className="text-[9px] font-normal">STEP {idx + 1}</span>
                  <span className="text-sm">{done ? 'OK' : `SW-${num}`}</span>
                </div>
              );
            })}
          </div>

          {/* 4 Bakelite Switch Buttons */}
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((sw) => {
              const isNext = sw === expected;
              return (
                <button
                  key={sw}
                  type="button"
                  data-testid={`breaker-switch-${sw}`}
                  onClick={() => handlePressRelay(sw)}
                  className={`py-3 px-2 rounded-sm border font-mono-tech font-bold text-sm transition-colors cursor-pointer ${
                    isNext
                      ? 'bg-[#2a210f] hover:bg-[#3a2d13] border-[#d49b2a] text-[#fde68a]'
                      : 'bg-[#181d1f] hover:bg-[#242b2e] border-white/15 text-[#d6dbd7]'
                  }`}
                >
                  [{sw}] SW-{sw}
                </button>
              );
            })}
          </div>

          {relayFaultFlash && (
            <div className="text-center text-xs font-mono-tech text-[#fca5a5]">
              ARC FAULT — SEQUENCE RESET!
            </div>
          )}
        </div>
      </div>
    );
  }

  // Safe Combination Dial Minigame
  const currentTarget = minigame.combination[safeStep] ?? 0;
  const rawDiff = Math.abs(dialValue - currentTarget);
  const distance = Math.min(rawDiff, 60 - rawDiff);
  const inSweetSpot = distance <= 2;
  const proximityPct = Math.max(0, Math.min(100, Math.round((1 - distance / 30) * 100)));
  const dialAngleDeg = (dialValue / 60) * 360;

  return (
    <div
      data-testid="minigame-safe-modal"
      className="fixed inset-0 z-25 pointer-events-none flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-label="Soviet Vault Safe Combination Dial"
        className="pointer-events-auto w-full max-w-md bg-[#111516]/96 border border-[#3ec2e0]/75 rounded-sm shadow-2xl p-4 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#3ec2e0]" />
            <div>
              <div className="font-display text-lg font-bold tracking-wide text-[#f2f4ef]">
                VAULT DIAL · {minigame.safeLabel}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono-tech text-[#ef5348]">
                <AlertTriangle className="w-3 h-3" />
                WORLD LIVE · [←/→] DIAL · [ENTER] LOCK · [ESC] ABORT
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Abort Safe Cracking"
            className="w-8 h-8 flex items-center justify-center bg-[#1c2123] hover:bg-[#2a3134] border border-white/10 text-[#dce0dc] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Tumbler Slots */}
        <div className="grid grid-cols-3 gap-2">
          {minigame.combination.map((num, idx) => {
            const unlocked = idx < safeStep;
            const active = idx === safeStep;
            return (
              <div
                key={`tumbler-${idx}`}
                className={`py-2 px-2.5 text-center font-mono-tech rounded-sm border ${
                  unlocked
                    ? 'bg-[#133022] border-[#46c97d] text-[#6ee7b7]'
                    : active
                      ? 'bg-[#102429] border-[#3ec2e0] text-[#9ee8f7]'
                      : 'bg-[#141819] border-white/10 text-[#6d7470]'
                }`}
              >
                <div className="text-[10px]">TUMBLER {idx + 1}</div>
                <div className="text-sm font-bold flex items-center justify-center gap-1 mt-0.5">
                  {unlocked ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {num}
                    </>
                  ) : active ? (
                    <span>≈ {num}</span>
                  ) : (
                    <span>--</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Brass Safe Dial Visualization & Acoustic Meter */}
        <div className="flex items-center gap-4 bg-[#0a0d0e] border border-white/10 rounded-sm p-3">
          <svg width="86" height="86" viewBox="0 0 86 86" className="shrink-0">
            <circle cx="43" cy="43" r="38" fill="#14191b" stroke="#4c5d63" strokeWidth="2" />
            <polygon points="43,2 39,10 47,10" fill={inSweetSpot ? '#46c97d' : '#d49b2a'} />
            <g transform={`rotate(${dialAngleDeg} 43 43)`}>
              <circle cx="43" cy="43" r="28" fill="#1e2528" stroke="#85969c" strokeWidth="1.4" />
              <line x1="43" y1="15" x2="43" y2="27" stroke="#f5d27a" strokeWidth="2.5" />
              <circle cx="43" cy="43" r="7" fill="#323d41" />
            </g>
            <text
              x="43"
              y="47"
              textAnchor="middle"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
              fill="#f2f4ef"
            >
              {dialValue}
            </text>
          </svg>

          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono-tech">
              <span className="text-[#9ea5a0]">Acoustic Tumbler Signal</span>
              <span className={inSweetSpot ? 'text-[#52d68a] font-bold' : 'text-[#d49b2a]'}>
                {inSweetSpot ? 'CLICK! LOCK NOW' : `${proximityPct}%`}
              </span>
            </div>
            <div className="h-2 bg-white/10 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  inSweetSpot ? 'bg-[#46c97d]' : proximityPct > 72 ? 'bg-[#f0b949]' : 'bg-[#3ec2e0]'
                }`}
                style={{ width: `${proximityPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={59}
              value={dialValue}
              onChange={(e) => setDialValue(Number(e.target.value))}
              aria-label="Safe Combination Dial"
              className="w-full accent-[#3ec2e0] cursor-pointer"
            />
          </div>
        </div>

        {/* Fine Nudge Controls + Lock Button */}
        <div className="grid grid-cols-5 gap-1.5">
          {[-5, -1, 1, 5].map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => setDialValue((v) => (v + delta + 60) % 60)}
              className="py-2 bg-[#181d1f] hover:bg-[#232a2d] border border-white/15 text-xs font-mono-tech font-semibold text-[#dce0dc] rounded-sm cursor-pointer"
            >
              {delta > 0 ? `+${delta}` : delta}
            </button>
          ))}
          <button
            type="button"
            data-testid="safe-lock-btn"
            onClick={handleLockSafeTumbler}
            className={`py-2 text-xs font-bold rounded-sm cursor-pointer transition-colors ${
              inSweetSpot
                ? 'bg-[#46c97d] hover:bg-[#58db8f] text-[#090c0b]'
                : 'bg-[#3ec2e0] hover:bg-[#59d0eb] text-[#090c0b]'
            }`}
          >
            LOCK
          </button>
        </div>

        <div className="text-[11px] font-mono-tech text-[#a4aba6] text-center">{safeFeedback}</div>
      </div>
    </div>
  );
};

import React, { useCallback, useRef, useState } from 'react';
import { Eye, Flashlight, Hand, HeartPulse, Pill, Zap } from 'lucide-react';
import type { GameHudSnapshot } from '../game/types';
import { applyRadialDeadzone } from '../game/settings';

interface MobileTouchControlsProps {
  hud: GameHudSnapshot;
  onMoveInput: (x: number, y: number, sprint: boolean) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onInteract: () => void;
  onToggleFlashlight: () => void;
  onToggleCameraMode: () => void;
  onUseFirstAid: () => void;
  onUseAntiRad: () => void;
}

const STICK_RADIUS = 48;

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  hud,
  onMoveInput,
  onLookDelta,
  onInteract,
  onToggleFlashlight,
  onToggleCameraMode,
  onUseFirstAid,
  onUseAntiRad,
}) => {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickTouchIdRef = useRef<number | null>(null);
  const lookTouchIdRef = useRef<number | null>(null);
  const lastLookPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  const updateStickFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      const el = stickBaseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(STICK_RADIUS, dist);
      const angle = Math.atan2(dy, dx);
      const ox = dist > 0.01 ? Math.cos(angle) * clampedDist : 0;
      const oy = dist > 0.01 ? Math.sin(angle) * clampedDist : 0;
      setKnobOffset({ x: ox, y: oy });

      const rawX = ox / STICK_RADIUS;
      const rawForward = -oy / STICK_RADIUS; // up on stick = forward (+1)
      const filtered = applyRadialDeadzone(rawX, rawForward, 0.14, 1.45);
      const autoSprint = sprintLocked || (filtered.y > 0.82 && filtered.magnitude > 0.85);
      onMoveInput(filtered.x, filtered.y, autoSprint);
    },
    [onMoveInput, sprintLocked],
  );

  const resetStick = useCallback(() => {
    stickTouchIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveInput(0, 0, false);
  }, [onMoveInput]);

  const handleStickTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (stickTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    stickTouchIdRef.current = t.identifier;
    updateStickFromClientPos(t.clientX, t.clientY);
  };

  const handleStickTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchIdRef.current) {
        updateStickFromClientPos(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleStickTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchIdRef.current) {
        resetStick();
        break;
      }
    }
  };

  const handleLookTouchStart = (e: React.TouchEvent) => {
    if (lookTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouchIdRef.current = t.identifier;
    lastLookPosRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookTouchMove = (e: React.TouchEvent) => {
    if (lookTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchIdRef.current) {
        const dx = t.clientX - lastLookPosRef.current.x;
        const dy = t.clientY - lastLookPosRef.current.y;
        lastLookPosRef.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx, dy);
        break;
      }
    }
  };

  const handleLookTouchEnd = (e: React.TouchEvent) => {
    if (lookTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
        lookTouchIdRef.current = null;
        break;
      }
    }
  };

  const hasInteract = Boolean(hud.nearbyPrompt);
  const isInjured = hud.vitals.status === 'injured';

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-0 z-[15] pointer-events-none select-none safe-area-inset"
    >
      {/* Right-half invisible touch look surface (behind HUD buttons) */}
      <div
        aria-label="Drag to look around"
        onTouchStart={handleLookTouchStart}
        onTouchMove={handleLookTouchMove}
        onTouchEnd={handleLookTouchEnd}
        onTouchCancel={handleLookTouchEnd}
        style={{ touchAction: 'none' }}
        className="fixed top-14 right-0 bottom-0 left-[40%] pointer-events-auto"
      />

      {/* Left Virtual Thumbstick + Sprint Toggle */}
      <div className="fixed bottom-4 left-4 flex items-end gap-3 pointer-events-auto">
        <div
          ref={stickBaseRef}
          data-testid="mobile-joystick"
          onTouchStart={handleStickTouchStart}
          onTouchMove={handleStickTouchMove}
          onTouchEnd={handleStickTouchEnd}
          onTouchCancel={handleStickTouchEnd}
          style={{ touchAction: 'none' }}
          className="relative w-28 h-28 rounded-full bg-[#0e1112]/72 border-2 border-white/20 flex items-center justify-center"
        >
          <div className="w-14 h-14 rounded-full border border-white/10 pointer-events-none" />
          <div
            className="absolute w-12 h-12 rounded-full bg-[#d49b2a]/85 border-2 border-[#f6d992] shadow-lg pointer-events-none"
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
          />
        </div>

        <button
          type="button"
          aria-label="Toggle Sprint"
          onClick={() => setSprintLocked((v) => !v)}
          className={`w-11 h-11 rounded-sm border flex items-center justify-center cursor-pointer transition-colors ${
            sprintLocked
              ? 'bg-[#d49b2a] border-[#f4cb73] text-[#0b0d0e]'
              : 'bg-[#0e1112]/88 border-white/20 text-[#d5dad6]'
          }`}
        >
          <Zap className="w-4 h-4" />
        </button>
      </div>

      {/* Right-side ergonomic tactical touch action cluster (>= 44x44px hitboxes) */}
      <div className="fixed bottom-4 right-4 flex flex-col items-end gap-2.5 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Use First-Aid Kit"
            onClick={onUseFirstAid}
            className={`min-w-[44px] h-11 px-2.5 rounded-sm border flex items-center justify-center gap-1 text-xs font-mono-tech font-bold cursor-pointer ${
              isInjured && hud.vitals.firstAidKits > 0
                ? 'bg-[#5a1c18] border-[#ef5348] text-white'
                : 'bg-[#0e1112]/88 border-white/20 text-[#dce0dc]'
            }`}
          >
            <HeartPulse className="w-4 h-4 text-[#52d68a]" />
            <span>{hud.vitals.firstAidKits}</span>
          </button>

          <button
            type="button"
            aria-label="Use Anti-Rad Medicine"
            onClick={onUseAntiRad}
            className="min-w-[44px] h-11 px-2.5 rounded-sm bg-[#0e1112]/88 border border-white/20 text-[#dce0dc] flex items-center justify-center gap-1 text-xs font-mono-tech font-bold cursor-pointer"
          >
            <Pill className="w-4 h-4 text-[#d49b2a]" />
            <span>{hud.vitals.antiRadMeds}</span>
          </button>

          <button
            type="button"
            aria-label="Toggle Flashlight"
            onClick={onToggleFlashlight}
            className={`w-11 h-11 rounded-sm border flex items-center justify-center cursor-pointer ${
              hud.flashlightOn
                ? 'bg-[#2a210f]/95 border-[#d49b2a] text-[#f5d27a]'
                : 'bg-[#0e1112]/88 border-white/20 text-[#b4bab5]'
            }`}
          >
            <Flashlight className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Toggle 1P/3P Camera"
            onClick={onToggleCameraMode}
            className={`w-11 h-11 rounded-sm border flex items-center justify-center cursor-pointer ${
              hud.cameraMode === 'third_person'
                ? 'bg-[#2a210f]/95 border-[#d49b2a] text-[#f5d27a]'
                : 'bg-[#0e1112]/88 border-white/20 text-[#b4bab5]'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Interact button (52px tall for easy thumb reach) */}
        <button
          type="button"
          data-testid="mobile-interact-btn"
          aria-label="Interact"
          onClick={onInteract}
          className={`min-w-[136px] min-h-[50px] px-4 py-2.5 rounded-sm border font-bold text-xs tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            hasInteract
              ? 'bg-[#d49b2a] border-[#f6d992] text-[#0b0d0e] shadow-lg'
              : 'bg-[#14181a]/90 border-white/20 text-[#d6dbd7]'
          }`}
        >
          <Hand className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-[140px]">
            {hasInteract ? 'USE / INTERACT' : 'INTERACT'}
          </span>
        </button>
      </div>
    </div>
  );
};

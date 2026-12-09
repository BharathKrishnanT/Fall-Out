import React from 'react';
import type { DetectorState } from '../game/types';

interface Props {
  detector: DetectorState;
}

export const DetectorOverlay: React.FC<Props> = ({ detector }) => {
  if (!detector.active) return null;

  const isVeles = detector.tier === 'veles';
  const angleDeg = Math.round((detector.nearestTargetRelAngle * 180) / Math.PI);
  const sigPct = Math.round(detector.signalStrength * 100);

  return (
    <div
      data-testid="detector-overlay"
      className="pointer-events-none fixed bottom-3 right-[332px] z-20 w-44 border border-[#325243] bg-[#09110e] p-2.5 font-mono text-[#d8ece1] shadow-xl"
      style={{ backgroundColor: 'rgba(9, 17, 14, 0.92)' }}
    >
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
        <span className={isVeles ? 'text-[#34d399]' : 'text-[#fbbf24]'}>
          {isVeles ? 'VELES SCOPE 42M' : 'ECHO CLICKER 26M'}
        </span>
        <span className="text-[#86a395]">[H]</span>
      </div>

      {isVeles ? (
        <svg viewBox="0 0 120 120" className="mx-auto mb-1.5 h-28 w-28 border border-[#1f3b2e] bg-[#040a07]">
          <circle cx={60} cy={60} r={52} fill="none" stroke="#183829" strokeWidth="1" />
          <circle cx={60} cy={60} r={28} fill="none" stroke="#132c20" strokeWidth="1" />
          <line x1={60} y1={6} x2={60} y2={114} stroke="#143022" strokeWidth="1" />
          <line x1={6} y1={60} x2={114} y2={60} stroke="#143022" strokeWidth="1" />
          {/* Forward cone */}
          <path d="M60,60 L34,14 A52,52 0 0,1 86,14 Z" fill="rgba(52, 211, 153, 0.08)" />
          {detector.targets.map((t) => {
            const cx = Math.max(10, Math.min(110, 60 + t.relX * 48));
            const cy = Math.max(10, Math.min(110, 60 + t.relZ * 48));
            const fill =
              t.kind === 'artifact'
                ? '#c084fc'
                : t.kind === 'contraband'
                  ? '#facc15'
                  : t.kind === 'sleeper'
                    ? '#fb923c'
                    : '#38bdf8';
            return <circle key={t.id} cx={cx} cy={cy} r={t.kind === 'artifact' ? 4 : 3} fill={fill} />;
          })}
          <polygon points="60,55 56,64 64,64" fill="#e2e8f0" />
        </svg>
      ) : (
        <div className="mb-1.5 flex items-center justify-between border border-[#2a3324] bg-[#0d120b] px-2.5 py-2">
          <div className="flex flex-col">
            <span className="text-[9px] text-[#98a88c] uppercase">BEARING</span>
            <span className="text-sm font-bold text-[#fcd34d] tabular-nums">
              {detector.nearestTargetDist !== null ? `${detector.nearestTargetDist.toFixed(1)}m` : '--.-m'}
            </span>
          </div>
          <div
            className="flex h-9 w-9 items-center justify-center border border-[#3f4d35] bg-[#141c11] text-base font-bold text-[#fbbf24]"
            style={{
              transform: `rotate(${angleDeg}deg)`,
              opacity: detector.nearestTargetDist !== null ? 1 : 0.3,
            }}
          >
            ▲
          </div>
        </div>
      )}

      {/* Signal Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[#8ba699] uppercase">
            {detector.nearestTargetKind ? detector.nearestTargetKind : 'SCANNING'}
          </span>
          <span className="tabular-nums text-[#d8ece1]">{sigPct}%</span>
        </div>
        <div className="h-1.5 w-full bg-[#16241d]">
          <div
            className="h-full transition-all"
            style={{
              width: `${sigPct}%`,
              backgroundColor: isVeles ? '#34d399' : '#f59e0b',
            }}
          />
        </div>
      </div>
    </div>
  );
};

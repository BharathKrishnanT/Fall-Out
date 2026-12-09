import React from 'react';
import { Radar, X } from 'lucide-react';
import type { RadarSnapshot } from '../game/types';
import { projectToRadar } from '../game/tacticalAndModes';

interface TacticalRadarProps {
  radar: RadarSnapshot;
  escalationPhase: number;
  compact?: boolean;
  onClose: () => void;
}

export const TacticalRadar: React.FC<TacticalRadarProps> = ({
  radar,
  escalationPhase,
  compact = false,
  onClose,
}) => {
  const size = compact ? 120 : 182;
  const center = size / 2;
  const radius = center - 10;

  return (
    <div
      data-testid="tactical-radar"
      className={`fixed z-20 pointer-events-auto select-none bg-[#0a120d]/95 border border-[#3a6b4e]/80 rounded-sm shadow-2xl ${
        compact ? 'top-3 left-[232px] p-1.5' : 'bottom-3 left-[308px] p-2'
      }`}
    >
      {/* Soviet CRT Top Bezel */}
      <div className="flex items-center justify-between gap-2 pb-1 mb-1 border-b border-[#2b523b]/70">
        <div className="flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-wider text-[#6ee7a8]">
          <Radar className="w-3 h-3 text-[#4ade80]" />
          <span>{compact ? 'CRT-4' : 'PRIPYAT CRT-4'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono-tech text-[9px] text-[#7fb392]">{radar.maxRange}m</span>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            aria-label="Hide Tactical Radar"
            className="text-[#7fb392] hover:text-[#d1fae5] cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Circular Phosphor Scope */}
      <div className="relative flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="rounded-full bg-[#06100a] border border-[#2c5c3f]"
          aria-label="Tactical Radar Scope"
        >
          <defs>
            <radialGradient id="crtGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#143d25" stopOpacity="0.65" />
              <stop offset="75%" stopColor="#091f12" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#040d08" stopOpacity="1" />
            </radialGradient>
            <linearGradient id="sweepGrad" x1="50%" y1="50%" x2="50%" y2="0%">
              <stop offset="0%" stopColor="#4ade80" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#4ade80" stopOpacity="0.34" />
            </linearGradient>
          </defs>

          <circle cx={center} cy={center} r={radius + 6} fill="url(#crtGlow)" />

          {/* Range rings */}
          <circle cx={center} cy={center} r={radius * 0.33} fill="none" stroke="#245336" strokeWidth="0.8" />
          <circle cx={center} cy={center} r={radius * 0.66} fill="none" stroke="#245336" strokeWidth="0.8" />
          <circle cx={center} cy={center} r={radius} fill="none" stroke="#367a50" strokeWidth="1" />

          {/* Crosshair axes */}
          <line x1={center} y1={center - radius} x2={center} y2={center + radius} stroke="#1d442c" strokeWidth="0.7" />
          <line x1={center - radius} y1={center} x2={center + radius} y2={center} stroke="#1d442c" strokeWidth="0.7" />

          {/* Forward player FOV cone */}
          <path
            d={`M ${center} ${center} L ${center - radius * 0.42} ${center - radius * 0.85} A ${radius} ${radius} 0 0 1 ${center + radius * 0.42} ${center - radius * 0.85} Z`}
            fill="#4ade80"
            fillOpacity="0.08"
          />

          {/* Rotating phosphor sweep arm */}
          <g style={{ transformOrigin: `${center}px ${center}px` }} className="animate-[spin_4s_linear_infinite]">
            <path
              d={`M ${center} ${center} L ${center - radius * 0.28} ${center - radius * 0.94} A ${radius} ${radius} 0 0 1 ${center} ${center - radius} Z`}
              fill="url(#sweepGrad)"
            />
            <line
              x1={center}
              y1={center}
              x2={center}
              y2={center - radius}
              stroke="#52e58e"
              strokeOpacity="0.65"
              strokeWidth="1.2"
            />
          </g>

          {/* World Blips */}
          {radar.blips.map((blip) => {
            const proj = projectToRadar(
              radar.playerX,
              radar.playerZ,
              radar.playerYaw,
              blip.x,
              blip.z,
              radar.maxRange,
            );
            const bx = center + proj.nx * radius;
            const by = center + proj.ny * radius;

            if (blip.kind === 'anomaly') {
              const alpha = Math.max(0.28, Math.min(0.95, blip.intensity ?? 0.55));
              return (
                <g key={blip.id}>
                  <circle
                    cx={bx}
                    cy={by}
                    r={compact ? 5.5 : 7}
                    fill="#ef4444"
                    fillOpacity={alpha * 0.28}
                  />
                  <circle
                    cx={bx}
                    cy={by}
                    r={compact ? 2.6 : 3.2}
                    fill={escalationPhase >= 2 ? '#ff4d42' : '#f97316'}
                    fillOpacity={alpha}
                  />
                </g>
              );
            }

            if (blip.kind === 'breaker_off' || blip.kind === 'breaker_on') {
              const isOn = blip.kind === 'breaker_on';
              return (
                <g key={blip.id}>
                  <rect
                    x={bx - 3.5}
                    y={by - 3.5}
                    width="7"
                    height="7"
                    fill={isOn ? '#34d399' : '#ef4444'}
                    stroke="#06100a"
                    strokeWidth="0.8"
                  />
                  {!compact && blip.label && (
                    <text
                      x={bx + 5}
                      y={by + 3}
                      fontSize="7.5"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isOn ? '#86efac' : '#fca5a5'}
                    >
                      {blip.label}
                    </text>
                  )}
                </g>
              );
            }

            if (blip.kind === 'workshop') {
              return (
                <g key={blip.id}>
                  <polygon
                    points={`${bx},${by - 4.8} ${bx + 4.8},${by} ${bx},${by + 4.8} ${bx - 4.8},${by}`}
                    fill="#f59e0b"
                    stroke="#06100a"
                    strokeWidth="0.8"
                  />
                  {!compact && (
                    <text
                      x={bx + 5.5}
                      y={by + 3}
                      fontSize="7.5"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#fcd34d"
                    >
                      W
                    </text>
                  )}
                </g>
              );
            }

            if (blip.kind === 'escape') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="6.5" fill="none" stroke="#38bdf8" strokeWidth="1" strokeOpacity="0.7" />
                  <circle cx={bx} cy={by} r="3.4" fill="#38bdf8" />
                  {!compact && (
                    <text
                      x={bx + 6}
                      y={by + 3}
                      fontSize="7.5"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#7dd3fc"
                    >
                      EVAC
                    </text>
                  )}
                </g>
              );
            }

            if (blip.kind === 'flare' || blip.kind === 'decoy') {
              const col = blip.kind === 'flare' ? '#fb923c' : '#2dd4bf';
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="6" fill="none" stroke={col} strokeWidth="1" strokeDasharray="2 2" />
                  <circle cx={bx} cy={by} r="2.6" fill={col} />
                </g>
              );
            }

            if (blip.kind === 'ping') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="7" fill="none" stroke="#facc15" strokeWidth="1.1" strokeOpacity="0.85" />
                  <polygon
                    points={`${bx},${by - 4.2} ${bx + 4.2},${by} ${bx},${by + 4.2} ${bx - 4.2},${by}`}
                    fill="#fde047"
                    stroke="#06100a"
                    strokeWidth="0.7"
                  />
                  {!compact && blip.label && (
                    <text
                      x={bx + 6}
                      y={by + 3}
                      fontSize="7"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#fef08a"
                    >
                      {blip.label}
                    </text>
                  )}
                </g>
              );
            }

            if (blip.kind === 'artifact') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="5.5" fill="#c084fc" fillOpacity="0.22" stroke="#c084fc" strokeWidth="0.9" />
                  <polygon
                    points={`${bx},${by - 3.6} ${bx + 3.2},${by} ${bx},${by + 3.6} ${bx - 3.2},${by}`}
                    fill="#e879f9"
                    stroke="#06100a"
                    strokeWidth="0.6"
                  />
                  {!compact && blip.label && (
                    <text x={bx + 5} y={by + 2.5} fontSize="6.5" fontFamily="JetBrains Mono, monospace" fill="#f0abfc">
                      {blip.label}
                    </text>
                  )}
                </g>
              );
            }

            if (blip.kind === 'supply_drop') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="7.5" fill="none" stroke="#fb7185" strokeWidth="1.2" strokeDasharray="2.5 1.5" />
                  <rect x={bx - 3.5} y={by - 3.5} width="7" height="7" fill="#fb7185" stroke="#06100a" strokeWidth="0.7" />
                  {!compact && (
                    <text x={bx + 6} y={by + 3} fontSize="7" fontFamily="JetBrains Mono, monospace" fill="#fda4af">
                      DROP
                    </text>
                  )}
                </g>
              );
            }

            if (blip.kind === 'hazard') {
              const alpha = Math.max(0.35, Math.min(0.9, blip.intensity ?? 0.72));
              const isVortex = blip.label?.toLowerCase().includes('vortex');
              const col = isVortex ? '#a855f7' : '#22d3ee';
              return (
                <g key={blip.id}>
                  <circle
                    cx={bx}
                    cy={by}
                    r={compact ? 5.5 : 7}
                    fill={col}
                    fillOpacity={alpha * 0.22}
                    stroke={col}
                    strokeWidth="0.9"
                    strokeDasharray="2 1.5"
                  />
                  <circle cx={bx} cy={by} r="2.1" fill={col} fillOpacity={alpha} />
                </g>
              );
            }

            if (blip.kind === 'sleeper') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="4.8" fill="#fb923c" fillOpacity="0.22" stroke="#f97316" strokeWidth="0.9" />
                  <circle cx={bx} cy={by} r="2" fill="#fdba74" />
                </g>
              );
            }

            if (blip.kind === 'bioscan') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="6.2" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 1.5" />
                  <rect x={bx - 2.6} y={by - 2.6} width="5.2" height="5.2" fill="#38bdf8" stroke="#06100a" strokeWidth="0.6" />
                </g>
              );
            }

            if (blip.kind === 'contraband') {
              return (
                <g key={blip.id}>
                  <polygon
                    points={`${bx},${by - 4} ${bx + 3.8},${by + 3} ${bx - 3.8},${by + 3}`}
                    fill="#facc15"
                    stroke="#06100a"
                    strokeWidth="0.7"
                  />
                </g>
              );
            }

            if (blip.kind === 'tripwire') {
              return (
                <g key={blip.id}>
                  <circle cx={bx} cy={by} r="4" fill="none" stroke="#22d3ee" strokeWidth="1" />
                  <circle cx={bx} cy={by} r="1.8" fill="#67e8f9" />
                </g>
              );
            }

            if (blip.kind === 'noise') {
              const intensity = Math.max(0.15, Math.min(1, blip.intensity ?? 0.4));
              const ringR = Math.max(10, Math.min(radius * 0.92, intensity * radius * 0.85));
              return (
                <circle
                  key={blip.id}
                  cx={center}
                  cy={center}
                  r={ringR}
                  fill="none"
                  stroke={intensity > 0.65 ? '#f59e0b' : '#4ade80'}
                  strokeOpacity={0.48}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              );
            }

            // Squadmate
            const injured = blip.kind === 'squad_injured';
            return (
              <circle
                key={blip.id}
                cx={bx}
                cy={by}
                r="2.8"
                fill={injured ? '#f87171' : '#6ee7b7'}
                stroke="#06100a"
                strokeWidth="0.7"
              />
            );
          })}

          {/* Player arrow at exact center */}
          <polygon
            points={`${center},${center - 5} ${center + 3.5},${center + 4} ${center},${center + 2} ${center - 3.5},${center + 4}`}
            fill="#e6ffef"
          />
        </svg>
      </div>

      {/* Compact Legend */}
      {!compact && (
        <div className="mt-1.5 flex items-center justify-between text-[9px] font-mono-tech text-[#89b89b]">
          <span className="text-[#fca5a5]">■Grid</span>
          <span className="text-[#fcd34d]">◆Craft</span>
          <span className="text-[#7dd3fc]">◎Evac</span>
          <span className="text-[#fb923c]">●Motion</span>
        </div>
      )}
    </div>
  );
};

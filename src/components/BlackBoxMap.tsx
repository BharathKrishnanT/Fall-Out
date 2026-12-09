import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { BlackBoxEventKind, BlackBoxTelemetry, EscapeMode } from '../game/types';
import { CRAFTING_WORKSHOP_LOCATION, ESCAPE_MODE_INFO, formatClock } from '../game/rules';

interface BlackBoxMapProps {
  blackBox: BlackBoxTelemetry;
  escapeMode: EscapeMode;
}

const SVG_W = 340;
const SVG_H = 190;

const BREAKERS_POS: Array<{ x: number; z: number; label: string }> = [
  { x: -12, z: 6, label: 'B1' },
  { x: 21, z: 4, label: 'B2' },
  { x: 0, z: -24, label: 'B3' },
];

const EVENT_COLORS: Record<BlackBoxEventKind, string> = {
  start: '#52d68a',
  breaker: '#facc15',
  locker: '#a7f3d0',
  close_call: '#fb923c',
  blowout: '#f87171',
  electro_stun: '#38bdf8',
  escape: '#34d399',
  death: '#ef4444',
};

export const BlackBoxMap: React.FC<BlackBoxMapProps> = ({ blackBox, escapeMode }) => {
  const [replayPct, setReplayPct] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);

  const totalPoints = Math.max(1, blackBox.path.length);
  const maxTimeSec = useMemo(() => {
    const lastPt = blackBox.path[blackBox.path.length - 1]?.t ?? 0;
    const lastEv = blackBox.events[blackBox.events.length - 1]?.t ?? 0;
    return Math.max(1, lastPt, lastEv);
  }, [blackBox.path, blackBox.events]);

  // Smooth auto-animated Black Box replay trace across the 620m map
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setReplayPct((prev) => {
        if (prev >= 100) {
          setPlaying(false);
          return 100;
        }
        return Math.min(100, prev + 2.6);
      });
    }, 60);
    return () => window.clearInterval(timer);
  }, [playing]);

  // Compute dynamic bounds spanning Sector 4 core + any extended 620m excursion coordinates
  const bounds = useMemo(() => {
    let minX = -82;
    let maxX = 82;
    let minZ = -70;
    let maxZ = 56;
    const esc = ESCAPE_MODE_INFO[escapeMode].position;
    minX = Math.min(minX, esc.x - 12);
    maxX = Math.max(maxX, esc.x + 12);
    minZ = Math.min(minZ, esc.z - 12);
    maxZ = Math.max(maxZ, esc.z + 12);
    for (const pt of blackBox.path) {
      minX = Math.min(minX, pt.x - 10);
      maxX = Math.max(maxX, pt.x + 10);
      minZ = Math.min(minZ, pt.z - 10);
      maxZ = Math.max(maxZ, pt.z + 10);
    }
    return { minX, maxX, minZ, maxZ };
  }, [blackBox.path, escapeMode]);

  const project = (x: number, z: number) => {
    const nx = Math.max(0, Math.min(1, (x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX)));
    const ny = Math.max(0, Math.min(1, (z - bounds.minZ) / Math.max(1, bounds.maxZ - bounds.minZ)));
    return {
      sx: Math.round((14 + nx * (SVG_W - 28)) * 10) / 10,
      sy: Math.round((14 + ny * (SVG_H - 28)) * 10) / 10,
    };
  };

  const escPos = ESCAPE_MODE_INFO[escapeMode].position;
  const workshopPt = project(CRAFTING_WORKSHOP_LOCATION.x, CRAFTING_WORKSHOP_LOCATION.z);
  const escPt = project(escPos.x, escPos.z);

  const visibleCount = Math.max(1, Math.round((replayPct / 100) * totalPoints));
  const visiblePath = blackBox.path.slice(0, visibleCount);
  const currentTimeSec = Math.round((replayPct / 100) * maxTimeSec);

  const fullPolyline = blackBox.path
    .map((pt) => {
      const p = project(pt.x, pt.z);
      return `${p.sx},${p.sy}`;
    })
    .join(' ');

  const replayPolyline = visiblePath
    .map((pt) => {
      const p = project(pt.x, pt.z);
      return `${p.sx},${p.sy}`;
    })
    .join(' ');

  const startPt =
    blackBox.path.length > 0 ? project(blackBox.path[0].x, blackBox.path[0].z) : project(0, 26);
  const headPointRaw = visiblePath[visiblePath.length - 1] ?? blackBox.path[0] ?? { x: 0, z: 26, t: 0 };
  const headPt = project(headPointRaw.x, headPointRaw.z);

  const visibleEvents = blackBox.events.filter((ev) => ev.t <= currentTimeSec || replayPct >= 99);
  const latestEvent = visibleEvents[visibleEvents.length - 1] ?? blackBox.events[0] ?? null;

  const handleTogglePlay = () => {
    if (replayPct >= 100) {
      setReplayPct(0);
      setPlaying(true);
    } else {
      setPlaying((p) => !p);
    }
  };

  return (
    <div
      data-testid="black-box-map"
      className="bg-[#090e0b] border border-[#2d4c39]/80 rounded-sm p-2.5 space-y-1.5"
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech">
        <span className="text-[#6ee7a8] font-semibold uppercase tracking-wider truncate">
          BLACK BOX REPLAY · 620M SECTOR 4 TRACE
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[#7ea68d] tabular-nums">{formatClock(currentTimeSec)}</span>
          <button
            type="button"
            data-testid="blackbox-replay-toggle"
            onClick={handleTogglePlay}
            aria-label={playing ? 'Pause Black Box Replay' : 'Play Black Box Replay'}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#132219] hover:bg-[#1c3325] border border-[#3d6d50] text-[#9ff0c2] rounded-sm cursor-pointer"
          >
            {playing ? (
              <>
                <Pause className="w-2.5 h-2.5" />
                Pause
              </>
            ) : replayPct >= 100 ? (
              <>
                <RotateCcw className="w-2.5 h-2.5" />
                Replay
              </>
            ) : (
              <>
                <Play className="w-2.5 h-2.5" />
                Play
              </>
            )}
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-[126px] bg-[#060b08] border border-[#1f3b2a] rounded-sm"
        aria-label="Post-Run Black Box Tactical Path Map"
      >
        {/* Sector 4 tactical grid */}
        {[0.25, 0.5, 0.75].map((t) => (
          <g key={t}>
            <line
              x1={SVG_W * t}
              y1={0}
              x2={SVG_W * t}
              y2={SVG_H}
              stroke="#142b1d"
              strokeWidth="0.8"
            />
            <line
              x1={0}
              y1={SVG_H * t}
              x2={SVG_W}
              y2={SVG_H * t}
              stroke="#142b1d"
              strokeWidth="0.8"
            />
          </g>
        ))}

        {/* Reactor No. 4 north landmark */}
        <rect x={SVG_W / 2 - 28} y={5} width={56} height={13} fill="#1f1412" stroke="#7f2b24" strokeWidth="0.8" />
        <text x={SVG_W / 2} y={14} textAnchor="middle" fontSize="6.8" fontFamily="JetBrains Mono, monospace" fill="#f87171">
          REACTOR NO. 4
        </text>

        {/* Breakers, Workshop & Escape landmarks */}
        {BREAKERS_POS.map((b) => {
          const bp = project(b.x, b.z);
          return (
            <g key={b.label}>
              <rect x={bp.sx - 3} y={bp.sy - 3} width={6} height={6} fill="#334155" stroke="#94a3b8" strokeWidth="0.7" />
              <text x={bp.sx + 5} y={bp.sy + 2.5} fontSize="7" fontFamily="JetBrains Mono, monospace" fill="#94a3b8">
                {b.label}
              </text>
            </g>
          );
        })}

        <polygon
          points={`${workshopPt.sx},${workshopPt.sy - 4.5} ${workshopPt.sx + 4.5},${workshopPt.sy} ${workshopPt.sx},${workshopPt.sy + 4.5} ${workshopPt.sx - 4.5},${workshopPt.sy}`}
          fill="#d49b2a"
          fillOpacity="0.85"
        />
        <text
          x={workshopPt.sx + 6}
          y={workshopPt.sy + 2.5}
          fontSize="6.8"
          fontFamily="JetBrains Mono, monospace"
          fill="#fcd34d"
        >
          CRAFT
        </text>

        <circle cx={escPt.sx} cy={escPt.sy} r="5.5" fill="none" stroke="#38bdf8" strokeWidth="1" />
        <circle cx={escPt.sx} cy={escPt.sy} r="2.3" fill="#38bdf8" />
        <text
          x={escPt.sx + 7}
          y={escPt.sy + 2.5}
          fontSize="6.8"
          fontFamily="JetBrains Mono, monospace"
          fill="#7dd3fc"
        >
          EVAC
        </text>

        {/* Dimmed full reference trail */}
        {blackBox.path.length > 1 && (
          <polyline
            points={fullPolyline}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.2"
            strokeOpacity="0.22"
          />
        )}

        {/* Active animated replay trace */}
        {visiblePath.length > 1 && (
          <polyline
            points={replayPolyline}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2"
            strokeDasharray="3.5 1.8"
            strokeOpacity="0.95"
          />
        )}

        {/* Start point */}
        <circle cx={startPt.sx} cy={startPt.sy} r="3" fill="#52d68a" stroke="#060b08" strokeWidth="0.8" />

        {/* Revealed milestone event pins */}
        {visibleEvents.map((ev, i) => {
          const ep = project(ev.x, ev.z);
          const color = EVENT_COLORS[ev.kind] ?? '#fb923c';
          return (
            <g key={`${ev.kind}-${ev.t}-${i}`}>
              <title>{`${formatClock(ev.t)} · ${ev.label}`}</title>
              <circle cx={ep.sx} cy={ep.sy} r="5" fill={color} fillOpacity="0.24" />
              <circle cx={ep.sx} cy={ep.sy} r="2.6" fill={color} stroke="#060b08" strokeWidth="0.7" />
            </g>
          );
        })}

        {/* Animated operator trace head */}
        <circle cx={headPt.sx} cy={headPt.sy} r="5.2" fill="#f59e0b" fillOpacity="0.3" />
        <circle cx={headPt.sx} cy={headPt.sy} r="2.6" fill="#fef08a" stroke="#060b08" strokeWidth="0.8" />
      </svg>

      {/* Interactive Replay Scrubber & Live Event Caption + Compact Legend */}
      <div className="flex items-center gap-2 text-[9px] font-mono-tech">
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(replayPct)}
          aria-label="Scrub Black Box Route Replay"
          onChange={(e) => {
            setPlaying(false);
            setReplayPct(Number(e.target.value));
          }}
          className="w-24 accent-[#f59e0b] h-1 cursor-pointer"
        />
        <span className="text-[#c7d3cb] truncate flex-1">
          {latestEvent ? `${formatClock(latestEvent.t)} · ${latestEvent.label}` : 'Drop-In recorded'}
        </span>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-[#8ea095] shrink-0">
          <span className="text-[#facc15]">●Brk</span>
          <span className="text-[#a7f3d0]">●Lck</span>
          <span className="text-[#fb923c]">●Close</span>
          <span className="text-[#f87171]">●Blow</span>
        </span>
      </div>

      {/* Run Telemetry Strip */}
      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-mono-tech">
        <div className="bg-[#0e1511] border border-white/8 py-1 px-1.5 rounded-sm">
          <div className="text-[#7e9286]">HITS</div>
          <div className={`font-bold ${blackBox.hitsTaken === 0 ? 'text-[#52d68a]' : 'text-[#f87171]'}`}>
            {blackBox.hitsTaken}
          </div>
        </div>
        <div className="bg-[#0e1511] border border-white/8 py-1 px-1.5 rounded-sm">
          <div className="text-[#7e9286]">STUNS</div>
          <div className="font-bold text-[#38bdf8]">{blackBox.electroStuns}</div>
        </div>
        <div className="bg-[#0e1511] border border-white/8 py-1 px-1.5 rounded-sm">
          <div className="text-[#7e9286]">BLOWOUTS</div>
          <div className="font-bold text-[#fb923c]">{blackBox.blowoutsSurvived}</div>
        </div>
        <div className="bg-[#0e1511] border border-white/8 py-1 px-1.5 rounded-sm">
          <div className="text-[#7e9286]">PINGS/CRANK</div>
          <div className="font-bold text-[#fcd34d]">
            {blackBox.pingsSent}/{blackBox.dynamoCranks}
          </div>
        </div>
      </div>
    </div>
  );
};

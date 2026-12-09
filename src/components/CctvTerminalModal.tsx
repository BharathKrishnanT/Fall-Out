import React, { useMemo, useState } from 'react';
import { Camera, Lock, Radio, ShieldAlert, X, Zap } from 'lucide-react';
import type { CctvCameraFeedHud, GameHudSnapshot } from '../game/types';
import { CCTV_CAMERAS } from '../game/peerHorrorSystems';

interface Props {
  open: boolean;
  hud: GameHudSnapshot;
  onClose: () => void;
  onPulseFloodlights: (camId: string) => void;
  onToggleMagLocks: (camId: string) => void;
  onThermalPing: (x: number, z: number, label: string) => void;
}

export const CctvTerminalModal: React.FC<Props> = ({
  open,
  hud,
  onClose,
  onPulseFloodlights,
  onToggleMagLocks,
  onThermalPing,
}) => {
  const [selectedId, setSelectedId] = useState<string>(CCTV_CAMERAS[0].id);

  const activeFeed: CctvCameraFeedHud = useMemo(() => {
    return hud.cctvFeeds.find((f) => f.id === selectedId) ?? hud.cctvFeeds[0] ?? {
      id: CCTV_CAMERAS[0].id,
      label: CCTV_CAMERAS[0].label,
      sector: CCTV_CAMERAS[0].sector,
      x: CCTV_CAMERAS[0].x,
      z: CCTV_CAMERAS[0].z,
      anomaliesInRange: 0,
      nearestAnomalyPos: null,
      sleepersInRange: 0,
      floodlightPulseCooldownSec: 0,
      magLockCooldownSec: 0,
    };
  }, [hud.cctvFeeds, selectedId]);

  const camSpec = useMemo(
    () => CCTV_CAMERAS.find((c) => c.id === activeFeed.id) ?? CCTV_CAMERAS[0],
    [activeFeed.id],
  );

  if (!open) return null;

  const isInjuredRemote = hud.vitals.status === 'injured';
  const radius = camSpec.coverageRadius;

  // Project radar blips within the selected camera's field onto a 300x190 phosphor tactical viewport
  const projectedBlips = hud.radar.blips
    .filter((b) => Math.hypot(b.x - camSpec.lookX, b.z - camSpec.lookZ) <= radius + 6)
    .map((b) => {
      const nx = (b.x - camSpec.lookX) / (radius + 6);
      const nz = (b.z - camSpec.lookZ) / (radius + 6);
      return {
        ...b,
        sx: Math.max(12, Math.min(288, 150 + nx * 130)),
        sy: Math.max(12, Math.min(178, 95 + nz * 78)),
      };
    });

  const playerNx = (hud.playerPos.x - camSpec.lookX) / (radius + 6);
  const playerNz = (hud.playerPos.z - camSpec.lookZ) / (radius + 6);
  const playerVisible = Math.abs(playerNx) <= 1.05 && Math.abs(playerNz) <= 1.05;
  const playerSx = Math.max(12, Math.min(288, 150 + playerNx * 130));
  const playerSy = Math.max(12, Math.min(178, 95 + playerNz * 78));

  const pingTarget = activeFeed.nearestAnomalyPos ?? { x: camSpec.lookX, z: camSpec.lookZ };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 10, 9, 0.86)' }}
    >
      <div
        data-testid="cctv-terminal-modal"
        className="w-full max-w-4xl border border-[#2d4a3c] bg-[#0b110f] text-[#e4ece7] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#24382f] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Camera className="h-4 w-4 text-[#34d399]" />
            <div>
              <h2 className="font-mono text-sm font-bold tracking-wider text-[#e9f5ee] uppercase">
                Pripyat Sector 4 CCTV Security Terminal
              </h2>
              <p className="font-mono text-[11px] text-[#8fa89b]">
                {isInjuredRemote
                  ? 'EMERGENCY REMOTE LINK ACTIVE (INJURED) — Support squad with floodlights, mag-locks & thermal pings'
                  : 'Remote Surveillance & Grid Control · World remains LIVE while viewing feeds'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 border border-[#354c42] bg-[#141f1b] px-3 py-1.5 font-mono text-xs text-[#d6e4dc] hover:border-[#34d399] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            CLOSE [X]
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-[268px_1fr]">
          {/* Camera selector column */}
          <div className="flex flex-col gap-2">
            <div className="font-mono text-[11px] font-semibold tracking-wider text-[#8fa89b] uppercase">
              Surveillance Feeds
            </div>
            {hud.cctvFeeds.map((feed) => {
              const selected = feed.id === activeFeed.id;
              const hot = feed.anomaliesInRange > 0;
              return (
                <button
                  key={feed.id}
                  type="button"
                  onClick={() => setSelectedId(feed.id)}
                  className={`flex flex-col border px-3 py-2 text-left font-mono transition-colors ${
                    selected
                      ? 'border-[#34d399] bg-[#12261e] text-[#f0faf4]'
                      : 'border-[#22322b] bg-[#0e1613] text-[#b4c8bd] hover:border-[#3f6253]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="truncate">{feed.label}</span>
                    {hot && (
                      <span className="shrink-0 bg-[#7f1d1d] px-1.5 py-0.5 text-[10px] text-[#fecaca] tabular-nums">
                        {feed.anomaliesInRange} HOSTILE
                      </span>
                    )}
                  </div>
                  <span className="mt-0.5 truncate text-[10px] text-[#829b8e]">{feed.sector}</span>
                </button>
              );
            })}
          </div>

          {/* Live Phosphor Monitor + Remote Countermeasures */}
          <div className="flex flex-col gap-3">
            <div className="relative overflow-hidden border border-[#2a4a3c] bg-[#060d0a] p-3">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[#6ee7b7]">
                <span>{activeFeed.label}</span>
                <span className="tabular-nums text-[#a7f3d0]">
                  CONTACTS: {activeFeed.anomaliesInRange} STALKERS · {activeFeed.sleepersInRange} SLEEPERS
                </span>
              </div>

              <svg viewBox="0 0 300 190" className="h-52 w-full border border-[#1a3328] bg-[#040907]">
                {/* Gridlines */}
                {[50, 100, 150, 200, 250].map((gx) => (
                  <line key={gx} x1={gx} y1={0} x2={gx} y2={190} stroke="#10291e" strokeWidth="1" />
                ))}
                {[38, 76, 114, 152].map((gy) => (
                  <line key={gy} x1={0} y1={gy} x2={300} y2={gy} stroke="#10291e" strokeWidth="1" />
                ))}
                {/* Camera coverage circle */}
                <circle
                  cx={150}
                  cy={95}
                  r={74}
                  fill="rgba(16, 185, 129, 0.05)"
                  stroke="#1f5c44"
                  strokeDasharray="4 4"
                  strokeWidth="1.2"
                />
                {/* Crosshair */}
                <line x1={142} y1={95} x2={158} y2={95} stroke="#2a7a59" strokeWidth="1" />
                <line x1={150} y1={87} x2={150} y2={103} stroke="#2a7a59" strokeWidth="1" />

                {/* Live Sector Contacts */}
                {projectedBlips.map((b) => {
                  const color =
                    b.kind === 'anomaly'
                      ? '#f87171'
                      : b.kind === 'sleeper'
                        ? '#fbbf24'
                        : b.kind === 'squad' || b.kind === 'squad_injured'
                          ? '#38bdf8'
                          : b.kind === 'contraband'
                            ? '#facc15'
                            : b.kind === 'bioscan'
                              ? '#22d3ee'
                              : '#34d399';
                  return (
                    <g key={b.id}>
                      <circle cx={b.sx} cy={b.sy} r={b.kind === 'anomaly' ? 5.5 : 3.8} fill={color} />
                      <text
                        x={b.sx + 7}
                        y={b.sy + 3}
                        fill={color}
                        fontSize="8"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        {b.kind === 'anomaly' ? 'STALKER' : b.label ?? b.kind.toUpperCase()}
                      </text>
                    </g>
                  );
                })}

                {/* Local Operator Marker */}
                {playerVisible && (
                  <g>
                    <circle cx={playerSx} cy={playerSy} r={4.5} fill="#e2e8f0" stroke="#10b981" strokeWidth="1.5" />
                    <text x={playerSx + 7} y={playerSy + 3} fill="#e2e8f0" fontSize="8" fontFamily="monospace">
                      YOU
                    </text>
                  </g>
                )}

                <text x={10} y={180} fill="#4a8068" fontSize="8" fontFamily="monospace">
                  SEC-4 FEED · {camSpec.sector.toUpperCase()}
                </text>
              </svg>
            </div>

            {/* Remote Countermeasure Actions */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                data-testid="cctv-floodlight-btn"
                disabled={activeFeed.floodlightPulseCooldownSec > 0}
                onClick={() => onPulseFloodlights(activeFeed.id)}
                className="flex flex-col items-start gap-1 border border-[#78591c] bg-[#1e180c] px-3 py-2.5 text-left font-mono transition-colors hover:border-[#f59e0b] disabled:opacity-45 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#fcd34d]">
                  <Zap className="h-3.5 w-3.5" />
                  {activeFeed.floodlightPulseCooldownSec > 0
                    ? `UV PULSE (${activeFeed.floodlightPulseCooldownSec}s)`
                    : 'PULSE FLOODLIGHTS'}
                </span>
                <span className="text-[10px] text-[#cbb88b]">
                  Stuns stalkers &amp; sleepers in feed for 4.5s
                </span>
              </button>

              <button
                type="button"
                disabled={activeFeed.magLockCooldownSec > 0}
                onClick={() => onToggleMagLocks(activeFeed.id)}
                className="flex flex-col items-start gap-1 border border-[#1d4e66] bg-[#0c1a22] px-3 py-2.5 text-left font-mono transition-colors hover:border-[#38bdf8] disabled:opacity-45"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#7dd3fc]">
                  <Lock className="h-3.5 w-3.5" />
                  {activeFeed.magLockCooldownSec > 0
                    ? `MAG-LOCKS (${activeFeed.magLockCooldownSec}s)`
                    : 'SEAL MAG-LOCKS'}
                </span>
                <span className="text-[10px] text-[#98bfd1]">
                  Remotely slams &amp; EM-locks sector doors
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onThermalPing(
                    pingTarget.x,
                    pingTarget.z,
                    activeFeed.anomaliesInRange > 0
                      ? `Hostile @ ${activeFeed.label.split('·')[1]?.trim() ?? 'Sector'}`
                      : `Clearance @ ${activeFeed.label.split('·')[1]?.trim() ?? 'Sector'}`,
                  )
                }
                className="flex flex-col items-start gap-1 border border-[#6e2424] bg-[#210d0d] px-3 py-2.5 text-left font-mono transition-colors hover:border-[#f87171]"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#fca5a5]">
                  <Radio className="h-3.5 w-3.5" />
                  DROP THERMAL PING
                </span>
                <span className="text-[10px] text-[#d6a3a3]">
                  Marks sector contact in 3D for all squadmates
                </span>
              </button>
            </div>

            {hud.adaptiveAi.activeAdaptationLabel && (
              <div className="flex items-center gap-2 border border-[#7c2d12] bg-[#1f100a] px-3 py-2 font-mono text-[11px] text-[#fdba74]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#f97316]" />
                <span>
                  STALKER BEHAVIORAL TELEMETRY: <strong>{hud.adaptiveAi.activeAdaptationLabel}</strong> — vary your
                  tactics to reset pattern prediction.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

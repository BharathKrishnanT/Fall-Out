import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Camera,
  CloudRain,
  Crosshair,
  Disc,
  Eye,
  Flame,
  Flashlight,
  Footprints,
  Gamepad2,
  HeartPulse,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Radar,
  Radio,
  RotateCw,
  Send,
  Shield,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  ActiveMinigame,
  ChatMessage,
  FirearmId,
  GameHudSnapshot,
  TacticalPingKind,
  WeatherType,
  ZoneArtifactId,
} from '../game/types';
import { TACTICAL_PING_CALLOUTS } from '../game/immersionSystems';
import { GRID_POWER_MODES, MAX_EQUIPPED_ARTIFACTS, ZONE_ARTIFACTS } from '../game/zoneDepthSystems';
import {
  CRAFTING_WORKSHOP_LOCATION,
  QUICK_MESSAGES,
  WEATHER_CONFIGS,
  WEATHER_ORDER,
  formatClock,
  getCompassBearing,
  getPlayModeRules,
} from '../game/rules';
import { OPERATOR_CLASSES } from '../game/operatorAndSurvival';
import { buildModeChecklist } from '../game/missionChecklist';
import { MissionChecklistPanel } from './MissionChecklistPanel';
import { TacticalRadar } from './TacticalRadar';
import { GasMaskOverlay } from './GasMaskOverlay';
import { MinigameModal } from './MinigameModal';
import { DetectorOverlay } from './DetectorOverlay';
import { OPERATOR_RIG_SPECS } from '../game/peerHorrorSystems';

interface GameHudProps {
  hud: GameHudSnapshot;
  muted: boolean;
  micActive: boolean;
  radarOpen: boolean;
  radioOpen: boolean;
  isFullscreen: boolean;
  isMobileTouch: boolean;
  reducedFlash: boolean;
  chatMessages: ChatMessage[];
  onToggleCrafting: () => void;
  onToggleRadar: () => void;
  onToggleRadio: () => void;
  onToggleCctv: () => void;
  onToggleDetector: () => void;
  onActivateRig: () => void;
  onUsePsyBlock: () => void;
  onUseMaintenanceKit: () => void;
  onToggleArtifact: (id: ZoneArtifactId) => void;
  onToggleCameraMode: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onPause: () => void;
  onUseFirstAid: () => void;
  onUseAntiRad: () => void;
  onThrowFlare: () => void;
  onDeployDecoy: () => void;
  onWeldDoor: () => void;
  onToggleGasMask: () => void;
  onSwapFilter: () => void;
  onThrowBolt: () => void;
  onToggleCrouch: () => void;
  onCrankDynamo: () => void;
  onDropPing: (kind?: TacticalPingKind) => void;
  onCompleteMinigame: (minigame: NonNullable<ActiveMinigame>) => void;
  onCancelMinigame: () => void;
  onInteract: () => void;
  onCycleWeather: (next: WeatherType) => void;
  onSendChat: (text: string, channel: 'proximity' | 'radio') => void;
  onLockPointer: () => void;
  onFireWeapon: () => void;
  onReloadWeapon: () => void;
  onSelectWeapon: (id: FirearmId | null) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  micActive,
  radarOpen,
  radioOpen,
  isFullscreen,
  isMobileTouch,
  reducedFlash,
  chatMessages,
  onToggleCrafting,
  onToggleRadar,
  onToggleRadio,
  onToggleCctv,
  onToggleDetector,
  onActivateRig,
  onUsePsyBlock,
  onUseMaintenanceKit,
  onToggleArtifact,
  onToggleCameraMode,
  onToggleVoice,
  onToggleMute,
  onToggleFullscreen,
  onPause,
  onUseFirstAid,
  onUseAntiRad,
  onThrowFlare,
  onDeployDecoy,
  onWeldDoor,
  onToggleGasMask,
  onSwapFilter,
  onThrowBolt,
  onToggleCrouch,
  onCrankDynamo,
  onDropPing,
  onCompleteMinigame,
  onCancelMinigame,
  onInteract,
  onCycleWeather,
  onSendChat,
  onLockPointer,
  onFireWeapon,
  onReloadWeapon,
  onSelectWeapon,
}) => {
  const [compactViewport, setCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight <= 620 || window.innerWidth <= 1040 : false,
  );
  const isCompactHud = isMobileTouch || compactViewport;

  useEffect(() => {
    const onResize = () => {
      setCompactViewport(window.innerHeight <= 620 || window.innerWidth <= 1040);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [chatInput, setChatInput] = useState('');
  const [chatChannel, setChatChannel] = useState<'proximity' | 'radio'>('proximity');
  const [chatExpanded, setChatExpanded] = useState(!isCompactHud);
  const [pingWheelOpen, setPingWheelOpen] = useState(false);
  const [ghostHealth, setGhostHealth] = useState(hud.vitals.health);
  const [damageFlash, setDamageFlash] = useState(false);
  const prevHealthRef = useRef(hud.vitals.health);

  // Delayed trailing damage ghost bar + brief impact flash (game-feel skill, photosensitivity-safe)
  useEffect(() => {
    const current = hud.vitals.health;
    const prev = prevHealthRef.current;
    prevHealthRef.current = current;

    if (current < prev - 0.5) {
      if (!reducedFlash) {
        setDamageFlash(true);
        const flashTimer = window.setTimeout(() => setDamageFlash(false), 190);
        const ghostTimer = window.setTimeout(() => setGhostHealth(current), 280);
        return () => {
          window.clearTimeout(flashTimer);
          window.clearTimeout(ghostTimer);
        };
      }
      const ghostTimer = window.setTimeout(() => setGhostHealth(current), 280);
      return () => window.clearTimeout(ghostTimer);
    }

    setGhostHealth(current);
    return undefined;
  }, [hud.vitals.health, reducedFlash]);

  const playRules = getPlayModeRules(hud.playMode, 1, hud.fillWithBots);
  const weatherCfg = WEATHER_CONFIGS[hud.weather];
  const isCriticalRad = hud.radiationTimeLeft < 180;
  const isInjured = hud.vitals.status === 'injured';
  const creatureNear = hud.creatureDistance < 18;
  const workshopDir = getCompassBearing(
    hud.playerPos.x,
    hud.playerPos.z,
    CRAFTING_WORKSHOP_LOCATION.x,
    CRAFTING_WORKSHOP_LOCATION.z,
  );
  const missionChecklist = buildModeChecklist({
    escapeMode: hud.escapeMode,
    playMode: hud.playMode,
    fillWithBots: hud.fillWithBots,
    breakers: hud.breakers,
    inventory: hud.inventory,
    tools: hud.tools,
    craftedParts: hud.craftedParts,
    installedParts: hud.installedParts,
    playerPos: hud.playerPos,
    nearCraftingWorkshop: hud.nearCraftingWorkshop,
  });

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed, chatChannel);
    setChatInput('');
  };

  const nextWeather = WEATHER_ORDER[(WEATHER_ORDER.indexOf(hud.weather) + 1) % WEATHER_ORDER.length];

  const operatorClassLabel = OPERATOR_CLASSES[hud.operatorClass]?.label ?? 'Field Engineer';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none safe-area-inset">
      {/* Diegetic GP-5 Gas Mask Visor & Glass Cracks */}
      <GasMaskOverlay gasMask={hud.gasMask} reducedFlash={reducedFlash} />

      {/* Real-time Breaker Relay / Safe Combination Dial Minigame */}
      {hud.activeMinigame && (
        <MinigameModal
          minigame={hud.activeMinigame}
          onComplete={onCompleteMinigame}
          onCancel={onCancelMinigame}
        />
      )}

      {/* Periodic Chernobyl Blowout Crimson Emission Atmospheric Overlay (z-0, zero backdrop-blur) */}
      {hud.blowout.intensity > 0.02 && (
        <div
          data-testid="blowout-vignette"
          className="fixed inset-0 z-0 pointer-events-none transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle at center, rgba(160, 26, 20, ${Math.min(0.28, hud.blowout.intensity * 0.28)}) 25%, rgba(125, 16, 14, ${Math.min(0.62, hud.blowout.intensity * 0.62)}) 100%)`,
          }}
        />
      )}

      {/* Psy-Emission Hallucination Violet Vignette (zero backdrop-blur) */}
      {hud.psy.hallucinationIntensity > 0.08 && !reducedFlash && (
        <div
          data-testid="psy-vignette"
          className="fixed inset-0 z-0 pointer-events-none transition-opacity duration-300"
          style={{
            boxShadow: `inset 0 0 ${Math.round(90 + hud.psy.hallucinationIntensity * 90)}px rgba(147, 51, 234, ${Math.min(0.55, hud.psy.hallucinationIntensity * 0.55)})`,
          }}
        />
      )}

      {/* Diegetic Handheld Echo/Veles Anomaly & Artifact Detector */}
      <DetectorOverlay detector={hud.detector} />

      {/* Peripheral damage / radiation / creature proximity screen vignette */}
      {(damageFlash || isInjured || hud.vitals.health < 45 || creatureNear) && (
        <div
          className="fixed inset-0 z-0 pointer-events-none transition-opacity duration-200"
          style={{
            boxShadow: damageFlash
              ? 'inset 0 0 130px rgba(226, 46, 36, 0.78)'
              : isInjured
                ? 'inset 0 0 110px rgba(210, 38, 28, 0.72)'
                : creatureNear
                  ? 'inset 0 0 95px rgba(48, 198, 232, 0.35)'
                  : 'inset 0 0 80px rgba(190, 42, 32, 0.42)',
          }}
        />
      )}

      {/* Exact Center Crosshair, Ballistic Hitmarker & Dynamic World Interaction Prompt */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center pointer-events-none">
        <div className="relative flex items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r={hud.weapons.equippedId ? '1.8' : '2'}
              fill={
                hud.weapons.hitMarkerKind === 'kill'
                  ? '#ef4444'
                  : hud.weapons.hitMarkerKind === 'crit'
                    ? '#facc15'
                    : hud.nearbyPrompt
                      ? '#d49b2a'
                      : hud.weapons.equippedId
                        ? '#f5d27a'
                        : 'rgba(230,232,228,0.75)'
              }
            />
            <line
              x1="12"
              y1="2"
              x2="12"
              y2="6.5"
              stroke={hud.weapons.equippedId ? 'rgba(245,210,122,0.85)' : 'rgba(230,232,228,0.55)'}
              strokeWidth="1.3"
            />
            <line
              x1="12"
              y1="17.5"
              x2="12"
              y2="22"
              stroke={hud.weapons.equippedId ? 'rgba(245,210,122,0.85)' : 'rgba(230,232,228,0.55)'}
              strokeWidth="1.3"
            />
            <line
              x1="2"
              y1="12"
              x2="6.5"
              y2="12"
              stroke={hud.weapons.equippedId ? 'rgba(245,210,122,0.85)' : 'rgba(230,232,228,0.55)'}
              strokeWidth="1.3"
            />
            <line
              x1="17.5"
              y1="12"
              x2="22"
              y2="12"
              stroke={hud.weapons.equippedId ? 'rgba(245,210,122,0.85)' : 'rgba(230,232,228,0.55)'}
              strokeWidth="1.3"
            />
            {hud.weapons.hitMarkerKind !== 'none' && (
              <g
                data-testid="hitmarker"
                stroke={
                  hud.weapons.hitMarkerKind === 'kill'
                    ? '#ef4444'
                    : hud.weapons.hitMarkerKind === 'crit'
                      ? '#facc15'
                      : '#f8fafc'
                }
                strokeWidth="2"
              >
                <line x1="5" y1="5" x2="9" y2="9" />
                <line x1="19" y1="5" x2="15" y2="9" />
                <line x1="5" y1="19" x2="9" y2="15" />
                <line x1="19" y1="19" x2="15" y2="15" />
              </g>
            )}
          </svg>
        </div>

        {hud.weapons.hitMarkerTimerSec > 0 && hud.weapons.lastTargetName && (
          <div className="mt-1 px-2 py-0.5 bg-[#120d0d]/92 border border-[#ef4444]/60 text-[10px] font-mono-tech font-bold text-[#fecaca] rounded-sm">
            {hud.weapons.lastTargetName}
            {hud.weapons.lastTargetHpPct !== null && hud.weapons.lastTargetHpPct > 0
              ? ` · ${hud.weapons.lastTargetHpPct}% HP`
              : ''}
          </div>
        )}

        {hud.nearbyPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="mt-4 px-3.5 py-1.5 bg-[#0e1112]/90 border border-[#d49b2a]/70 text-xs font-semibold text-[#f2f4ef] rounded-sm pointer-events-auto cursor-pointer hover:bg-[#1a1f21]"
          >
            {hud.nearbyPrompt}
          </button>
        )}
      </div>

      {/* Chernobyl Blowout / Emission Shelter Countdown Alert */}
      {(hud.blowout.phase === 'warning' || hud.blowout.phase === 'active') && (
        <div
          data-testid="blowout-alert-bar"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-20 w-[300px] sm:w-[390px] px-3 py-2 rounded-sm shadow-xl border ${
            hud.blowout.sheltered
              ? 'bg-[#0e1b14]/95 border-[#46c97d]/80'
              : 'bg-[#250c0b]/95 border-[#ef5348]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tech font-bold">
            <span className={hud.blowout.sheltered ? 'text-[#86efac]' : 'text-[#fecaca]'}>
              {hud.blowout.phase === 'warning' ? 'BLOWOUT SIREN' : 'PSIONIC BLOWOUT ACTIVE'} ·{' '}
              {hud.blowout.sheltered ? 'SHELTERED ✓' : 'EXPOSED — GET INDOORS!'}
            </span>
            <span className="tabular-nums text-[#f5d27a] ml-2">
              {Math.ceil(hud.blowout.timerSec)}s
            </span>
          </div>
          {!hud.blowout.sheltered && hud.nearestShelter && (
            <div className="mt-1 flex items-center justify-between text-[10px] font-mono-tech text-[#fde68a]">
              <span>NEAREST CONCRETE SHELTER: {hud.nearestShelter.label}</span>
              <span className="font-bold">
                {hud.nearestShelter.distanceMeters}m {hud.nearestShelter.bearing}
              </span>
            </div>
          )}
          <div className="mt-1.5 h-1.5 bg-white/10 overflow-hidden rounded-sm">
            <div
              className={`h-full transition-all duration-150 ${
                hud.blowout.sheltered ? 'bg-[#46c97d]' : 'bg-[#ef5348]'
              }`}
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (hud.blowout.timerSec / Math.max(1, hud.blowout.totalPhaseSec)) * 100),
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Phase II Blackout Surge / Phase III Extraction Defense Holdout Countdown Bar */}
      {(hud.holdout?.active || hud.surgeTimeLeft > 0) && (
        <div
          data-testid="escalation-alert-bar"
          className={`fixed ${hud.blowout.phase === 'warning' || hud.blowout.phase === 'active' ? 'top-32' : 'top-14'} left-1/2 -translate-x-1/2 z-20 w-[300px] sm:w-[360px] bg-[#1a0d0c]/95 border border-[#ef5348]/80 px-3 py-2 rounded-sm shadow-xl`}
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tech font-bold text-[#fecaca]">
            <span className="flex items-center gap-1.5 truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-[#ef5348] shrink-0" />
              <span className="truncate">
                {hud.holdout?.active ? hud.holdout.label.toUpperCase() : 'BLACKOUT SURGE · PACK SPRINTING'}
              </span>
            </span>
            <span className="tabular-nums text-[#f5d27a] ml-2">
              {Math.ceil(hud.holdout?.active ? hud.holdout.remainingSec : hud.surgeTimeLeft)}s
            </span>
          </div>
          <div className="mt-1.5 h-1.5 bg-white/10 overflow-hidden rounded-sm">
            <div
              className={`h-full transition-all duration-150 ${hud.holdout?.active ? 'bg-[#38bdf8]' : 'bg-[#ef5348]'}`}
              style={{
                width: `${
                  hud.holdout?.active
                    ? Math.max(0, Math.min(100, ((hud.holdout.totalSec - hud.holdout.remainingSec) / Math.max(1, hud.holdout.totalSec)) * 100))
                    : Math.max(0, Math.min(100, (hud.surgeTimeLeft / 20) * 100))
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Soviet Civil-Defense Courtyard PA Loudspeaker Transcript Strip */}
      {hud.paBroadcast && (
        <div
          data-testid="pa-broadcast-banner"
          className={`fixed ${hud.weapons.equippedId ? 'bottom-28' : 'bottom-16'} left-1/2 -translate-x-1/2 z-20 max-w-lg px-3.5 py-2 rounded-sm border shadow-xl ${
            hud.paBroadcast.tone === 'blowout'
              ? 'bg-[#210c0b]/94 border-[#ef5348]/80 text-[#fecaca]'
              : hud.paBroadcast.tone === 'clear'
                ? 'bg-[#0e1b14]/94 border-[#46c97d]/70 text-[#bbf7d0]'
                : 'bg-[#1a160c]/94 border-[#d49b2a]/75 text-[#fde68a]'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[9px] font-mono-tech uppercase tracking-widest opacity-80">
            <Radio className="w-3 h-3 shrink-0" />
            PRIPYAT COURTYARD CIVIL-DEFENSE PA BROADCAST
          </div>
          <div className="text-xs font-medium mt-0.5 leading-snug">&ldquo;{hud.paBroadcast.text}&rdquo;</div>
        </div>
      )}

      {/* Soviet Locker Firearm & Limited Ammo Readout (Bottom-Center — Zero Overlap) */}
      {!isCompactHud && (() => {
        const equipped = hud.weapons.owned.find((w) => w.id === hud.weapons.equippedId) ?? null;
        return (
          <div
            data-testid="weapon-hud-panel"
            className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[18] w-[262px] bg-[#0e1112]/94 border border-[#3a4238] px-3 py-2 rounded-sm pointer-events-auto shadow-xl"
          >
            {equipped ? (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-tech font-bold text-[#f5d27a] truncate uppercase">
                      {equipped.name}
                    </div>
                    <div className="text-[9px] font-mono-tech text-[#95a098]">
                      {equipped.caliber} · Mutants Killed: {hud.weapons.mutantsKilled}
                    </div>
                  </div>
                  <div className="text-right font-mono-tech tabular-nums shrink-0">
                    <span
                      className={`text-lg font-bold leading-none ${
                        equipped.magAmmo === 0 ? 'text-[#ef5348]' : 'text-[#f2f4ef]'
                      }`}
                    >
                      {equipped.magAmmo}
                    </span>
                    <span className="text-xs text-[#8c9690]"> / {equipped.reserveAmmo}</span>
                  </div>
                </div>

                {hud.weapons.reloading ? (
                  <div className="space-y-0.5">
                    <div className="text-[9px] font-mono-tech uppercase text-[#fde68a]">RELOADING...</div>
                    <div className="h-1.5 w-full bg-white/10 overflow-hidden rounded-sm">
                      <div
                        className="h-full bg-[#f59e0b] transition-all duration-75"
                        style={{ width: `${Math.round(hud.weapons.reloadProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="weapon-fire-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onFireWeapon();
                      }}
                      className="flex-1 py-1 px-2 text-[10px] font-mono-tech font-bold bg-[#2b1512] hover:bg-[#3d1c17] border border-[#ef5348]/70 text-[#fecaca] rounded-sm cursor-pointer"
                    >
                      FIRE [LMB / SPACE]
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="weapon-reload-btn"
                      disabled={equipped.magAmmo >= equipped.magSize || equipped.reserveAmmo <= 0}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onReloadWeapon();
                      }}
                      className="py-1 px-2 text-[10px] font-mono-tech bg-[#181d1f] hover:bg-[#232b2e] border border-white/15 text-[#dce0dc] disabled:opacity-40 rounded-sm cursor-pointer"
                    >
                      [R] RELOAD
                    </button>
                  </div>
                )}

                {hud.weapons.owned.length > 1 && (
                  <div className="flex items-center gap-1 pt-1 border-t border-white/10">
                    {hud.weapons.owned.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSelectWeapon(w.id);
                        }}
                        className={`flex-1 py-0.5 px-1 text-[9px] font-mono-tech rounded-sm border cursor-pointer truncate ${
                          w.id === equipped.id
                            ? 'bg-[#2a210f] border-[#d49b2a] text-[#fde68a] font-bold'
                            : 'bg-[#131718] border-white/10 text-[#9aa19c] hover:text-white'
                        }`}
                      >
                        {w.shortLabel}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech">
                <div className="min-w-0">
                  <div className="font-bold text-[#d49b2a] uppercase">UNARMED · LOCKER ARMORY</div>
                  <div className="text-[9px] text-[#9aa19c] truncate">
                    Open Steel Lockers [E] for guns &amp; ammo
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums text-[#fca5a5]">
                  <div className="font-bold">
                    {hud.weapons.mutantsRemaining}/{hud.weapons.mutantsTotal}
                  </div>
                  <div className="text-[8px] text-[#8d9690] uppercase">MUTANTS</div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Channeled Field Bandaging Progress Strip (2.5s wrap, sprinting cancels) */}
      {hud.bandage.active && (
        <div
          data-testid="bandage-channel-bar"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 w-[268px] px-3 py-2 bg-[#0d1813]/95 border border-[#46c97d]/80 rounded-sm shadow-xl"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tech font-bold text-[#86efac]">
            <span>BANDAGING WOUNDS...</span>
            <span className="tabular-nums text-[#f5d27a]">
              {Math.max(0, hud.bandage.totalSec - hud.bandage.progressSec).toFixed(1)}s
            </span>
          </div>
          <div className="mt-1.5 h-1.5 bg-white/10 rounded-sm overflow-hidden">
            <div
              className="h-full bg-[#46c97d] transition-all duration-100"
              style={{
                width: `${Math.min(100, (hud.bandage.progressSec / Math.max(0.1, hud.bandage.totalSec)) * 100)}%`,
              }}
            />
          </div>
          <div className="mt-1 text-[9px] font-mono-tech text-[#95b8a4]">
            Movement slowed · Sprinting cancels wrap
          </div>
        </div>
      )}

      {/* Synchronized Bio-Scan Security Vault Progress Strip */}
      {(() => {
        const activeBio = hud.bioScans.find((v) => v.scanningNow);
        if (!activeBio) return null;
        const pct = Math.min(100, Math.round((activeBio.progressSec / Math.max(0.1, activeBio.requiredSec)) * 100));
        return (
          <div
            data-testid="bioscan-progress-bar"
            className="fixed bottom-36 left-1/2 -translate-x-1/2 z-20 w-[280px] px-3 py-2 bg-[#0c1922]/95 border border-[#38bdf8] rounded-sm shadow-xl"
          >
            <div className="flex items-center justify-between text-[11px] font-mono-tech font-bold text-[#7dd3fc]">
              <span className="truncate">BIO-SCAN: {activeBio.label.toUpperCase()}</span>
              <span className="tabular-nums text-[#fde68a] ml-2">{pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 bg-white/10 rounded-sm overflow-hidden">
              <div className="h-full bg-[#38bdf8] transition-all duration-100" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 text-[9px] font-mono-tech text-[#9cc9dc]">
              Hold inside ring · Squadmate accelerates scan +55%
            </div>
          </div>
        );
      })()}

      {/* Active 3D Tactical Ping Indicator (docked cleanly below top utility row — zero overlap) */}
      {hud.activePings.length > 0 && !isCompactHud && (() => {
        const latestPing = hud.activePings[hud.activePings.length - 1];
        const calloutMeta = TACTICAL_PING_CALLOUTS[latestPing.kind] ?? TACTICAL_PING_CALLOUTS.regroup;
        return (
          <div
            data-testid="active-ping-indicator"
            className="fixed top-14 left-1/2 -translate-x-1/2 z-[18] px-3 py-1 bg-[#141913]/92 border text-[11px] font-mono-tech rounded-sm flex items-center gap-2 shadow-lg"
            style={{
              borderColor: `${calloutMeta.hex}b8`,
              color: calloutMeta.hex,
              marginTop:
                hud.blowout.phase === 'warning' ||
                hud.blowout.phase === 'active' ||
                hud.holdout?.active ||
                hud.surgeTimeLeft > 0
                  ? '72px'
                  : '0px',
            }}
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold uppercase">{calloutMeta.shortLabel}</span>
            <span className="text-[#f2f4ef] truncate max-w-[200px]">{latestPing.label}</span>
            <span className="text-[#9ea5a0]">
              {Math.round(
                Math.hypot(latestPing.x - hud.playerPos.x, latestPing.z - hud.playerPos.z),
              )}
              m
            </span>
          </div>
        );
      })()}

      {/* Physical Hiding Locker Breath-Hold Indicator */}
      {hud.stealth.hidingLockerId && (
        <div
          data-testid="locker-hiding-hud"
          className={`fixed ${hud.holdout?.active || hud.surgeTimeLeft > 0 ? 'top-20' : 'top-3'} left-1/2 -translate-x-1/2 z-20 w-[290px] sm:w-[340px] bg-[#0c1311]/95 border border-[#46c97d]/70 px-3 py-2 rounded-sm shadow-xl`}
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tech font-bold text-[#a7f3d0]">
            <span>HIDING IN LOCKER · [E] EXIT</span>
            <span className="tabular-nums text-[#f5d27a]">
              {hud.stealth.holdingBreath ? 'BREATH HELD' : `${hud.stealth.noiseLevel} dB`}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-[10px] font-mono-tech text-[#8fb8a3] shrink-0">
              [SHIFT] BREATH
            </span>
            <div className="flex-1 h-1.5 bg-white/10 overflow-hidden rounded-sm">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.stealth.breathPct < 25 ? 'bg-[#ef5348]' : 'bg-[#38bdf8]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.stealth.breathPct))}%` }}
              />
            </div>
            <span className="text-[10px] font-mono-tech tabular-nums text-[#dce0dc] w-8 text-right">
              {Math.round(hud.stealth.breathPct)}%
            </span>
          </div>
        </div>
      )}

      {/* Event Notification Banner (top-center on desktop, uncluttered bottom-center corridor on compact/mobile) */}
      {hud.lastEventBanner && (
        <div
          className={
            isCompactHud
              ? 'fixed bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[350px] px-3 py-1 bg-[#101314]/92 border border-[#d49b2a]/45 text-[11px] font-medium text-[#f2f4ef] text-center truncate rounded-sm shadow-lg'
              : `fixed ${hud.activePings.length > 0 || hud.holdout?.active || hud.surgeTimeLeft > 0 || hud.stealth.hidingLockerId ? 'top-24' : 'top-14'} left-1/2 -translate-x-1/2 z-20 max-w-md px-3.5 py-1.5 bg-[#101314]/92 border border-[#d49b2a]/45 text-xs font-medium text-[#f2f4ef] text-center rounded-sm shadow-lg`
          }
        >
          {hud.lastEventBanner}
        </div>
      )}

      {/* Toggleable Diegetic Soviet CRT Tactical Radar ([Tab] / [M]) */}
      {radarOpen && (
        <TacticalRadar
          radar={hud.radar}
          escalationPhase={hud.escalationPhase}
          compact={isCompactHud}
          onClose={onToggleRadar}
        />
      )}

      {/* TOP-LEFT ZONE: Compact Radiation Clock (+ inline vitals on mobile/compact) + Squad Status Roster */}
      <div
        className={`fixed top-3 left-3 z-10 flex flex-col gap-2 ${
          isCompactHud ? 'w-[214px]' : 'w-[288px]'
        }`}
      >
        <div className="bg-[#0e1112]/94 border border-white/10 p-2.5 sm:p-3 rounded-sm space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#98a09a] whitespace-nowrap">
                <span>Lethal Radiation</span>
                {!isCompactHud && (
                  <span
                    data-testid="active-play-mode"
                    className="font-mono-tech text-[10px] text-[#d49b2a] truncate"
                  >
                    · {playRules.label}
                  </span>
                )}
              </div>
              <div
                className={`font-display text-xl sm:text-2xl font-bold leading-none font-mono-tech tabular-nums mt-0.5 ${
                  isCriticalRad ? 'text-[#ef5348]' : 'text-[#f2f4ef]'
                }`}
                data-testid="radiation-clock"
              >
                {formatClock(hud.radiationTimeLeft)}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-medium text-[#98a09a]">Geiger</div>
              <div className="font-mono-tech tabular-nums text-xs font-semibold text-[#d49b2a]">
                {hud.geigerCpm} CPM
              </div>
            </div>
          </div>

          {/* Mobile/compact Health & Stamina inline strip so bottom-left stays free for virtual thumbstick */}
          {isCompactHud && (
            <div className="border-t border-white/10 pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono-tech tabular-nums">
                <span className={isInjured ? 'text-[#ef5348] font-bold' : 'text-[#52d68a] font-semibold'}>
                  HP {Math.round(hud.vitals.health)}
                </span>
                <span className="text-[#9aa19c]">STA {Math.round(hud.stamina)}%</span>
                <span className="text-[#d49b2a]">RAD {Math.round(hud.vitals.radiationSickness)}%</span>
              </div>
              <div className="relative h-1.5 bg-white/10 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#f0b949]/75 transition-all duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, ghostHealth))}%` }}
                />
                <div
                  className={`relative h-full transition-all duration-150 ${
                    isInjured || hud.vitals.health < 35 ? 'bg-[#e0483e]' : 'bg-[#46c97d]'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.vitals.health))}%` }}
                />
              </div>
            </div>
          )}

          {!isCompactHud && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#b4bab5] border-t border-white/10 pt-1.5">
              <span className="flex items-center gap-1.5 truncate">
                <CloudRain className="w-3.5 h-3.5 text-[#8cb9c7] shrink-0" />
                <span className="truncate">{weatherCfg.label}</span>
              </span>
              <span className="font-mono-tech text-[10px] text-[#9ce5f5] shrink-0">
                {operatorClassLabel} · Rad {Math.round(hud.vitals.radiationSickness)}%
              </span>
            </div>
          )}
        </div>

        {/* Squad Roster relocated cleanly to Top-Left on desktop (hidden on compact screens to keep viewport clear) */}
        {!isCompactHud && hud.squad.length > 0 && (
          <div
            className="bg-[#0e1112]/94 border border-white/10 px-3 py-2 rounded-sm space-y-1 pointer-events-auto"
            data-testid="squad-telemetry"
          >
            <div className="flex items-center justify-between text-[10px] font-medium text-[#98a09a]">
              <span>Squad Status</span>
              <span className="font-mono-tech tabular-nums">
                {hud.creatureDistance < 25 ? `Anomaly ${hud.creatureDistance}m` : 'Perimeter Quiet'}
              </span>
            </div>
            {hud.squad.map((m) => {
              const emotionColor =
                m.emotionTier === 'panicked' || m.emotionTier === 'defiant'
                  ? 'text-[#ef5348]'
                  : m.emotionTier === 'shaken' || m.emotionTier === 'alert'
                    ? 'text-[#e8a838]'
                    : m.emotionTier === 'protective'
                      ? 'text-[#3ec2e0]'
                      : 'text-[#52d68a]';
              const callsign = m.name.split(' ').pop() ?? m.name;
              return (
                <button
                  key={m.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setChatExpanded(true);
                    setChatInput((prev) =>
                      prev.toLowerCase().startsWith(callsign.toLowerCase()) ? prev : `${callsign}, ${prev}`,
                    );
                  }}
                  title={m.mentalNote ? `${m.name} (${m.mbti ?? m.role}): ${m.mentalNote}` : `Address ${m.name}`}
                  className="w-full text-left px-1.5 py-0.5 -mx-1.5 hover:bg-white/5 rounded-sm transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#d6dbd7]">
                    <span className="truncate">
                      <span className="font-medium">{m.name}</span>
                      <span className="text-[#8e9590] ml-1">· {m.directive}</span>
                    </span>
                    <span className="font-mono-tech tabular-nums text-[10px] shrink-0 ml-1.5 flex items-center gap-1.5">
                      {m.status === 'injured' ? (
                        <span className="text-[#ff6b61] font-bold">REVIVE [E]</span>
                      ) : m.status === 'dead' ? (
                        <span className="text-[#787f7a] font-semibold">KIA</span>
                      ) : (
                        <span className={m.health < 55 ? 'text-[#e8a838]' : 'text-[#52d68a]'}>
                          {Math.round(m.health)}HP
                        </span>
                      )}
                      <span className="text-[#a9b0ab]">{m.distanceMeters}m</span>
                    </span>
                  </div>
                  {m.isBot && m.emotionTier && (
                    <div className="flex items-center justify-between text-[10px]">
                      <span className={`font-semibold uppercase tracking-wide truncate ${emotionColor}`}>
                        {m.emotionTier}
                        {m.mentalNote ? (
                          <span className="font-normal normal-case tracking-normal text-[#858d88] ml-1">
                            — {m.mentalNote}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono-tech tabular-nums text-[#7e8681] shrink-0 ml-1.5">
                        S:{m.stress ?? 0} T:{m.trust ?? 0}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT ZONE: Operator Vitals, First-Aid [1], Anti-Rad [2], and Breaching Tools (desktop/tablet) */}
      {!isCompactHud && (
        <div
          data-testid="vitals-panel"
          className="fixed bottom-3 left-3 z-10 w-[288px] bg-[#0e1112]/94 border border-white/10 p-3 rounded-sm space-y-2.5 pointer-events-auto"
        >
          {isInjured && (
            <div className="flex items-center justify-between px-2 py-1 bg-[#3d1412] border border-[#ef5348]/70 text-[11px] font-semibold text-[#ffd4d1] rounded-sm">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#ef5348]" />
                INJURED — BLEEDING OUT
              </span>
              <span className="font-mono-tech tabular-nums">{Math.ceil(hud.vitals.bleedoutTimer)}s</span>
            </div>
          )}

          {!isInjured && hud.bandage.bleeding && (
            <div
              data-testid="bleeding-indicator"
              className="flex items-center justify-between px-2 py-1 bg-[#331112] border border-[#f43f5e]/70 text-[10px] font-mono-tech font-semibold text-[#fecdd3] rounded-sm"
            >
              <span>BLEEDING · BLOOD SCENT (+18 dB)</span>
              <span className="text-[#fde68a]">[1] WRAP</span>
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[#d5dad6]">
                <HeartPulse className={`w-3.5 h-3.5 ${isInjured ? 'text-[#ef5348]' : 'text-[#52d68a]'}`} />
                Health
              </span>
              <span className="font-mono-tech tabular-nums font-semibold text-[#f2f4ef]">
                {Math.round(hud.vitals.health)} / {hud.vitals.maxHealth}
              </span>
            </div>
            <div className="relative h-1.5 bg-white/10 overflow-hidden">
              <div
                data-testid="health-ghost-bar"
                className="absolute inset-y-0 left-0 bg-[#f0b949]/75 transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, ghostHealth))}%` }}
              />
              <div
                className={`relative h-full transition-all duration-150 ${
                  isInjured || hud.vitals.health < 35 ? 'bg-[#e0483e]' : 'bg-[#46c97d]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.vitals.health))}%` }}
              />
            </div>

          <div className="flex items-center justify-between text-[11px] text-[#9aa19c] pt-0.5">
            <span className="font-mono-tech tabular-nums">Stamina {Math.round(hud.stamina)}%</span>
            <span className="flex items-center gap-1 font-mono-tech tabular-nums">
              <Flashlight className="w-3 h-3 text-[#d49b2a]" />
              {hud.flashlightOn ? 'ON' : 'OFF'} · {Math.round(hud.flashlightBattery)}%
            </span>
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono-tech tabular-nums text-[#9ea6a0]">
            <span className={hud.psy.stability < 50 ? 'text-[#d8b4fe] font-bold' : 'text-[#a7b3ab]'}>
              Psy {Math.round(hud.psy.stability)}%
            </span>
            <span
              className={
                hud.encumbrance.tier === 'overburdened'
                  ? 'text-[#f87171] font-bold'
                  : hud.encumbrance.tier === 'heavy'
                    ? 'text-[#fbbf24]'
                    : 'text-[#9ea6a0]'
              }
            >
              {hud.encumbrance.carryWeightKg.toFixed(1)}/{hud.encumbrance.maxWeightKg}kg · CR{' '}
              {hud.encumbrance.contrabandCount}/{hud.encumbrance.totalContrabandInSector}
            </span>
          </div>

          {(hud.adaptiveAi.activeAdaptationLabel || hud.gearWear.needsMaintenance) && (
            <div className="flex items-center justify-between gap-1 text-[9px] font-mono-tech uppercase">
              {hud.adaptiveAi.activeAdaptationLabel && (
                <span className="text-[#fb923c] truncate">AI: {hud.adaptiveAi.activeAdaptationLabel}</span>
              )}
              {hud.gearWear.needsMaintenance && (
                <span className="text-[#f87171] shrink-0">GEAR WEAR [7]</span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onUseFirstAid();
            }}
            className={`flex items-center justify-between px-2 py-1.5 text-xs rounded-sm border transition-colors cursor-pointer ${
              isInjured && hud.vitals.firstAidKits > 0
                ? 'bg-[#4a1a17] border-[#ef5348] text-white font-semibold'
                : 'bg-[#161a1c] hover:bg-[#202629] border-white/12 text-[#dce0dc]'
            }`}
          >
            <span className="truncate">{isInjured ? '[1] Revive' : '[1] First-Aid'}</span>
            <span className="font-mono-tech tabular-nums font-semibold text-[#52d68a] ml-1">
              {hud.vitals.firstAidKits}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onUseAntiRad();
            }}
            className="flex items-center justify-between px-2 py-1.5 text-xs bg-[#161a1c] hover:bg-[#202629] border border-white/12 text-[#dce0dc] rounded-sm transition-colors cursor-pointer"
          >
            <span className="truncate">[2] Anti-Rad</span>
            <span className="font-mono-tech tabular-nums font-semibold text-[#d49b2a] ml-1">
              {hud.vitals.antiRadMeds}
            </span>
          </button>
        </div>

        {/* Tactical Defense & Distraction Gear Hotbar ([3] Flare · [4] Decoy · [5] Weld) */}
        <div className="grid grid-cols-3 gap-1 pt-1 border-t border-white/10">
          <button
            type="button"
            tabIndex={-1}
            data-testid="tactical-flare-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onThrowFlare();
            }}
            title="Throw Magnesium Lure Flare [3] — lures anomalies for 12s"
            className="flex items-center justify-between px-1.5 py-1 text-[10px] bg-[#161a1c] hover:bg-[#24211e] border border-white/12 text-[#dce0dc] rounded-sm cursor-pointer"
          >
            <span className="flex items-center gap-1 truncate">
              <Flame className="w-3 h-3 text-[#f97316] shrink-0" />
              [3]
            </span>
            <span className="font-mono-tech font-semibold text-[#fb923c]">{hud.tactical.flares}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="tactical-decoy-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onDeployDecoy();
            }}
            title="Deploy Acoustic Decoy [4] — draws anomalies within 46m for 16s"
            className="flex items-center justify-between px-1.5 py-1 text-[10px] bg-[#161a1c] hover:bg-[#192623] border border-white/12 text-[#dce0dc] rounded-sm cursor-pointer"
          >
            <span className="flex items-center gap-1 truncate">
              <Radio className="w-3 h-3 text-[#34d399] shrink-0" />
              [4]
            </span>
            <span className="font-mono-tech font-semibold text-[#6ee7b7]">{hud.tactical.decoys}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="tactical-weld-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onWeldDoor();
            }}
            title="Weld Closed Steel Door [5] — reinforces door against 4 heavy anomaly slams"
            className="flex items-center justify-between px-1.5 py-1 text-[10px] bg-[#161a1c] hover:bg-[#262018] border border-white/12 text-[#dce0dc] rounded-sm cursor-pointer"
          >
            <span className="flex items-center gap-1 truncate">
              <Shield className="w-3 h-3 text-[#d49b2a] shrink-0" />
              [5]
            </span>
            <span className="font-mono-tech font-semibold text-[#f5d27a]">{hud.tactical.doorWelders}</span>
          </button>
        </div>

        {/* GP-5 Gas Mask, Infinite Steel Bolt & Stealth Noise Strip */}
        <div className="grid grid-cols-3 gap-1 pt-1 border-t border-white/10">
          <button
            type="button"
            tabIndex={-1}
            data-testid="gas-mask-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleGasMask();
            }}
            title={`Toggle GP-5 Gas Mask [V] · Filter ${Math.round(hud.gasMask.filterPct)}% (${hud.gasMask.spareFilters} spare)`}
            className={`flex items-center justify-between px-1.5 py-1 text-[10px] rounded-sm border cursor-pointer transition-colors ${
              hud.gasMask.equipped
                ? hud.gasMask.filterPct < 20
                  ? 'bg-[#3b1514] border-[#ef5348] text-[#fecaca]'
                  : 'bg-[#11281d] border-[#46c97d]/80 text-[#86efac]'
                : 'bg-[#161a1c] hover:bg-[#202629] border-white/12 text-[#dce0dc]'
            }`}
          >
            <span className="flex items-center gap-1 truncate">
              <Wind className="w-3 h-3 shrink-0" />
              [V]
            </span>
            <span className="font-mono-tech font-semibold tabular-nums">
              {Math.round(hud.gasMask.filterPct)}%
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="bolt-throw-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onThrowBolt();
            }}
            title="Throw Scrap Steel Bolt [G] — discharges Electro-Arc & Gravity Vortex anomalies for 8s"
            className="flex items-center justify-between px-1.5 py-1 text-[10px] bg-[#161a1c] hover:bg-[#1b2428] border border-white/12 text-[#dce0dc] rounded-sm cursor-pointer"
          >
            <span className="flex items-center gap-1 truncate">
              <Disc className="w-3 h-3 text-[#3ec2e0] shrink-0" />
              [G]
            </span>
            <span className="font-mono-tech font-semibold text-[#9ce5f5] tabular-nums">
              {hud.boltCooldownSec > 0.05 ? `${hud.boltCooldownSec.toFixed(1)}s` : '∞'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="crouch-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCrouch();
            }}
            title="Toggle Crouch Stealth [C] — reduces acoustic signature"
            className={`flex items-center justify-between px-1.5 py-1 text-[10px] rounded-sm border cursor-pointer transition-colors ${
              hud.stealth.crouched
                ? 'bg-[#102429] border-[#3ec2e0]/80 text-[#9ee8f7]'
                : 'bg-[#161a1c] hover:bg-[#202629] border-white/12 text-[#dce0dc]'
            }`}
          >
            <span className="flex items-center gap-1 truncate">
              <Footprints className="w-3 h-3 shrink-0" />
              [C]
            </span>
            <span
              className={`font-mono-tech font-semibold tabular-nums ${
                hud.stealth.noiseLevel > 65
                  ? 'text-[#f87171]'
                  : hud.stealth.noiseLevel > 35
                    ? 'text-[#f5d27a]'
                    : 'text-[#6ee7b7]'
              }`}
            >
              {hud.stealth.noiseLevel}dB
            </span>
          </button>
        </div>

        {/* Hand-Crank Dynamo Flashlight [R] & 3D Tactical Ping [Q] + Explicit 4-Callout Quick Strip */}
        <div className="space-y-1 pt-1 border-t border-white/10">
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              tabIndex={-1}
              data-testid="dynamo-crank-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onCrankDynamo();
              }}
              title="Hand-Crank Dynamo Flashlight [R] — +22% charge, generates loud 78 dB mechanical clicks"
              className={`flex items-center justify-between px-1.5 py-1 text-[10px] border rounded-sm cursor-pointer transition-colors ${
                hud.dynamoCooldownSec > 0.05
                  ? 'bg-[#31240e] border-[#f59e0b] text-[#fef08a]'
                  : 'bg-[#161a1c] hover:bg-[#242015] border-white/12 text-[#dce0dc]'
              }`}
            >
              <span className="flex items-center gap-1 truncate">
                <RotateCw className={`w-3 h-3 text-[#d49b2a] shrink-0 ${hud.dynamoCooldownSec > 0.05 ? 'animate-spin' : ''}`} />
                [R] Dynamo
              </span>
              <span className="font-mono-tech font-semibold text-[#f5d27a] tabular-nums">
                {Math.round(hud.flashlightBattery)}%
              </span>
            </button>

            <div className="flex gap-1">
              <button
                type="button"
                tabIndex={-1}
                data-testid="tactical-ping-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDropPing();
                }}
                title="Smart 3D Tactical Ping [Q / Middle-Click] — marks breaker, doorway, safe, or anomaly"
                className="flex-1 flex items-center justify-between px-1.5 py-1 text-[10px] bg-[#161a1c] hover:bg-[#192329] border border-white/12 text-[#dce0dc] rounded-sm cursor-pointer"
              >
                <span className="flex items-center gap-1 truncate">
                  <Crosshair className="w-3 h-3 text-[#facc15] shrink-0" />
                  [Q] Ping
                </span>
                <span className="font-mono-tech font-semibold text-[#fef08a] tabular-nums">
                  {hud.activePings.length > 0 ? `${hud.activePings.length}` : '3D'}
                </span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="ping-wheel-toggle-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setPingWheelOpen((v) => !v);
                }}
                aria-label="Toggle 3D Ping Callout Menu"
                title="Choose explicit Ping Callout (Cover Me, Fix Breaker, Anomaly Here, Regroup)"
                className={`px-1.5 py-1 text-[10px] font-mono-tech rounded-sm border cursor-pointer ${
                  pingWheelOpen
                    ? 'bg-[#2a210f] border-[#facc15] text-[#fef08a]'
                    : 'bg-[#161a1c] hover:bg-[#23292c] border-white/12 text-[#a7afa9]'
                }`}
              >
                4×
              </button>
            </div>
          </div>

          {pingWheelOpen && (
            <div data-testid="ping-callout-menu" className="grid grid-cols-2 gap-1 pt-0.5">
              {(['breach', 'objective', 'danger', 'regroup'] as TacticalPingKind[]).map((kind) => {
                const meta = TACTICAL_PING_CALLOUTS[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    tabIndex={-1}
                    data-testid={`ping-callout-${kind}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onDropPing(kind);
                      setPingWheelOpen(false);
                    }}
                    className="px-1.5 py-1 text-[9px] font-mono-tech font-bold rounded-sm border bg-[#121617] hover:bg-[#1d2326] text-left truncate cursor-pointer"
                    style={{ borderColor: `${meta.hex}66`, color: meta.hex }}
                  >
                    ● {meta.callout}
                  </button>
                );
              })}
            </div>
          )}
        {/* Operator Rig [Z], Anomaly Detector [H], Psy-Block [6] & Field Maintenance [7] */}
        <div className="grid grid-cols-4 gap-1 pt-1 border-t border-white/10">
          <button
            type="button"
            tabIndex={-1}
            data-testid="operator-rig-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onActivateRig();
            }}
            title={`${hud.rig.name} [Z] — ${OPERATOR_RIG_SPECS[hud.rig.classId]?.description ?? ''}`}
            className={`flex flex-col items-center justify-center px-1 py-1 text-[9px] font-mono-tech rounded-sm border cursor-pointer transition-colors ${
              hud.rig.activeEffectSec > 0
                ? 'bg-[#122b26] border-[#34d399] text-[#a7f3d0] font-bold'
                : hud.rig.cooldownSec > 0.05
                  ? 'bg-[#15181a] border-white/8 text-[#7d8580]'
                  : 'bg-[#211b0d] hover:bg-[#312812] border-[#d49b2a]/70 text-[#fde68a] font-bold'
            }`}
          >
            <span className="truncate w-full text-center">[Z] RIG</span>
            <span className="tabular-nums">
              {hud.rig.cooldownSec > 0.05
                ? `${Math.ceil(hud.rig.cooldownSec)}s`
                : OPERATOR_RIG_SPECS[hud.rig.classId]?.shortLabel ?? 'RDY'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="detector-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDetector();
            }}
            title={`Toggle ${hud.detector.tier === 'veles' ? 'Veles 42m Scope' : 'Echo 26m Detector'} [H]`}
            className={`flex flex-col items-center justify-center px-1 py-1 text-[9px] font-mono-tech rounded-sm border cursor-pointer transition-colors ${
              hud.detector.active
                ? 'bg-[#10261d] border-[#34d399] text-[#86efac] font-bold'
                : 'bg-[#161a1c] hover:bg-[#202629] border-white/12 text-[#dce0dc]'
            }`}
          >
            <span>[H] DET</span>
            <span className="uppercase">{hud.detector.tier}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="psy-block-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUsePsyBlock();
            }}
            title="Take Psy-Block Pills [6] — restores +55% Psy-Stability and banishes phantoms"
            className="flex flex-col items-center justify-center px-1 py-1 text-[9px] font-mono-tech bg-[#161a1c] hover:bg-[#251a2e] border border-white/12 text-[#d8b4fe] rounded-sm cursor-pointer"
          >
            <span className="flex items-center gap-0.5">
              <Brain className="w-2.5 h-2.5" />
              [6]
            </span>
            <span className="tabular-nums">x{hud.psy.psyBlockPills}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="maint-kit-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUseMaintenanceKit();
            }}
            title="Apply Field Maintenance Kit [7] — restores Flashlight, GP-5 Seal & Breaching Tools to 100%"
            className={`flex flex-col items-center justify-center px-1 py-1 text-[9px] font-mono-tech rounded-sm border cursor-pointer ${
              hud.gearWear.needsMaintenance
                ? 'bg-[#2c1512] border-[#f87171] text-[#fecaca] font-bold'
                : 'bg-[#161a1c] hover:bg-[#202629] border-white/12 text-[#dce0dc]'
            }`}
          >
            <span>[7] FIX</span>
            <span className="tabular-nums">x{hud.gearWear.repairKits}</span>
          </button>
        </div>

        </div>

        {hud.gasMask.equipped && hud.gasMask.filterPct < 55 && hud.gasMask.spareFilters > 0 && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="swap-filter-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onSwapFilter();
            }}
            className="w-full py-1 px-2 text-[10px] font-mono-tech font-bold bg-[#2a210f] hover:bg-[#3b2f16] border border-[#d49b2a] text-[#fde68a] rounded-sm cursor-pointer"
          >
            [B] SWAP CHARCOAL FILTER ({hud.gasMask.spareFilters} LEFT)
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10 text-[10px]">
          <div
            data-testid="tool-bolt-cutters"
            className={`flex items-center justify-between px-2 py-1 rounded-sm border ${
              hud.tools.bolt_cutters
                ? 'bg-[#262011] border-[#d49b2a]/55 text-[#f2d085]'
                : 'bg-[#121617] border-white/8 text-[#757c77]'
            }`}
          >
            <span className="truncate">Bolt Cutters</span>
            <span className="font-mono-tech font-semibold ml-1">{hud.tools.bolt_cutters ? 'OK' : '--'}</span>
          </div>
          <div
            data-testid="tool-plasma-cutter"
            className={`flex items-center justify-between px-2 py-1 rounded-sm border ${
              hud.tools.plasma_cutter
                ? 'bg-[#102429] border-[#3ec2e0]/55 text-[#9ee8f7]'
                : 'bg-[#121617] border-white/8 text-[#757c77]'
            }`}
          >
            <span className="truncate">Plasma Cutter</span>
            <span className="font-mono-tech font-semibold ml-1">{hud.tools.plasma_cutter ? 'OK' : '--'}</span>
          </div>
        </div>

        {/* Active Substation Grid Routing Bus chip (shown when >=1 breaker is energized) */}
        {hud.indoorLightsPowered > 0 && (
          <div
            data-testid="grid-bus-chip"
            className="flex items-center justify-between px-2 py-1 bg-[#0f1d24] border border-[#38bdf8]/40 rounded-sm text-[10px] font-mono-tech"
          >
            <span className="flex items-center gap-1 text-[#7dd3fc]">
              <Zap className="w-3 h-3 shrink-0" />
              GRID BUS
            </span>
            <span className="font-semibold text-[#e0f2fe]">
              {GRID_POWER_MODES[hud.gridPowerMode].shortLabel}
            </span>
          </div>
        )}

        {/* Radioactive Zone Artifact Belt (2 Risk-Reward Slots) */}
        {hud.ownedArtifacts.length > 0 && (
          <div data-testid="artifact-belt" className="pt-1 border-t border-white/10 space-y-1">
            <div className="flex items-center justify-between text-[9px] font-mono-tech text-[#d8b4fe]">
              <span>ARTIFACT BELT ({hud.equippedArtifacts.length}/{MAX_EQUIPPED_ARTIFACTS})</span>
              <span className="text-[#9ea5a0]">Click to toggle</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {hud.ownedArtifacts.map((artId) => {
                const spec = ZONE_ARTIFACTS[artId];
                const eq = hud.equippedArtifacts.includes(artId);
                return (
                  <button
                    key={artId}
                    type="button"
                    tabIndex={-1}
                    data-testid={`artifact-slot-${artId}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleArtifact(artId);
                    }}
                    title={`${spec.name}: ${spec.perkText} (${spec.drawbackText})`}
                    className={`px-1.5 py-0.5 text-[10px] font-mono-tech rounded-sm border cursor-pointer transition-colors ${
                      eq
                        ? 'bg-[#2a1638] border-[#c084fc] text-[#f5d0fe] font-semibold'
                        : 'bg-[#141718] border-white/12 text-[#8d9690] hover:text-[#dce0dc]'
                    }`}
                  >
                    {eq ? '◆ ' : '◇ '}
                    {spec.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        </div>
      )}

      {/* TOP-RIGHT ZONE: Compact Utility Bar + Mode Mission Checklist */}
      <div className="fixed top-3 right-3 z-10 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {hud.gamepadConnected && (
            <div
              title="Controller Connected"
              className="w-9 h-9 flex items-center justify-center bg-[#13261b]/95 border border-[#4ade80]/60 text-[#6ee7a8] rounded-sm"
            >
              <Gamepad2 className="w-4 h-4" />
            </div>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="radar-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleRadar();
            }}
            aria-label={radarOpen ? 'Hide Tactical Radar' : 'Show Tactical Radar'}
            title="Toggle Soviet CRT Tactical Radar [Tab / M]"
            className={`flex items-center gap-1.5 px-2.5 h-9 border text-xs font-semibold rounded-sm cursor-pointer transition-colors whitespace-nowrap ${
              radarOpen
                ? 'bg-[#11261a]/95 border-[#4ade80]/80 text-[#86efac]'
                : 'bg-[#0e1112]/88 hover:bg-[#1c2123] border-white/15 text-[#c5cac4]'
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            {!isCompactHud && <span>Radar [Tab]</span>}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="radio-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleRadio();
            }}
            aria-label={radioOpen ? 'Close R-105 Field Radio' : 'Open R-105 Field Radio'}
            title="Soviet R-105 Field Radio Tuner [N] — scan safe codes, patrol intel & Mi-8 supply drop"
            className={`flex items-center gap-1.5 px-2.5 h-9 border text-xs font-semibold rounded-sm cursor-pointer transition-colors whitespace-nowrap ${
              radioOpen
                ? 'bg-[#11261a]/95 border-[#4ade80]/80 text-[#86efac]'
                : 'bg-[#0e1112]/88 hover:bg-[#1c2123] border-white/15 text-[#c5cac4]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {!isCompactHud && <span>Radio [N]</span>}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="cctv-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCctv();
            }}
            aria-label="Open Pripyat CCTV Security Terminal"
            title="Pripyat CCTV Security Desk [X] — monitor 5 sector feeds, pulse UV floodlights & seal mag-locks (usable while injured!)"
            className={`flex items-center gap-1.5 px-2.5 h-9 border text-xs font-semibold rounded-sm cursor-pointer transition-colors whitespace-nowrap ${
              isInjured || hud.nearSecurityDesk
                ? 'bg-[#11261e]/95 border-[#34d399] text-[#a7f3d0]'
                : 'bg-[#0e1112]/88 hover:bg-[#1c2123] border-white/15 text-[#c5cac4]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            {!isCompactHud && <span>CCTV [X]</span>}
          </button>

          {!isCompactHud && (
            <>
              <button
                type="button"
                tabIndex={-1}
                data-testid="camera-mode-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCameraMode();
                }}
                aria-label={
                  hud.cameraMode === 'third_person'
                    ? 'Switch to First-Person View'
                    : 'Switch to Third-Person Suit View'
                }
                title="Toggle Player View Mode [T]"
                className={`flex items-center gap-1.5 px-2.5 h-9 border text-xs font-semibold rounded-sm cursor-pointer transition-colors whitespace-nowrap ${
                  hud.cameraMode === 'third_person'
                    ? 'bg-[#2a210f]/95 border-[#d49b2a] text-[#f5d27a]'
                    : 'bg-[#0e1112]/88 hover:bg-[#1c2123] border-white/15 text-[#c5cac4]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {hud.cameraMode === 'third_person' ? '3P Suit [T]' : '1P View [T]'}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onLockPointer();
                }}
                title="Lock Mouse Aim"
                className="px-2.5 h-9 bg-[#0e1112]/88 hover:bg-[#1c2123] border border-white/15 text-xs font-medium text-[#c5cac4] rounded-sm cursor-pointer whitespace-nowrap"
              >
                FPS Aim
              </button>
            </>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="workshop-locator-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCrafting();
            }}
            aria-label={
              hud.nearCraftingWorkshop
                ? 'Open Sector 4 Crafting Workshop'
                : `Locate Sector 4 Crafting Workshop (${hud.workshopDistanceMeters}m ${workshopDir})`
            }
            title={
              hud.nearCraftingWorkshop
                ? 'Inside Crafting Workshop — open workbench'
                : `Visit Sector 4 Crafting Workshop (${hud.workshopDistanceMeters}m ${workshopDir}) to craft`
            }
            className={`flex items-center gap-1.5 px-2.5 h-9 border text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap transition-colors ${
              hud.nearCraftingWorkshop
                ? 'bg-[#2a210f]/95 hover:bg-[#382c13] border-[#d49b2a] text-[#f5d27a]'
                : 'bg-[#0e1112]/88 hover:bg-[#1c2123] border-white/15 text-[#c5cac4]'
            }`}
          >
            <Wrench className={`w-3.5 h-3.5 ${hud.nearCraftingWorkshop ? 'text-[#f5d27a]' : 'text-[#d49b2a]'}`} />
            {isCompactHud
              ? hud.nearCraftingWorkshop
                ? 'Craft'
                : `${hud.workshopDistanceMeters}m`
              : hud.nearCraftingWorkshop
                ? 'Workshop [E]'
                : `Workshop ${hud.workshopDistanceMeters}m ${workshopDir}`}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleWeather(nextWeather);
            }}
            aria-label="Shift Weather Condition"
            title={`Shift Weather -> ${WEATHER_CONFIGS[nextWeather].label}`}
            className="w-9 h-9 flex items-center justify-center bg-[#0e1112]/88 hover:bg-[#1c2123] border border-white/15 text-[#c5cac4] rounded-sm cursor-pointer"
          >
            <CloudRain className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleVoice();
            }}
            aria-label={micActive ? 'Mute Proximity Voice' : 'Enable Proximity Voice'}
            className={`w-9 h-9 flex items-center justify-center border rounded-sm cursor-pointer ${
              micActive
                ? 'bg-[#1c3326] border-[#52d68a] text-[#7cf0aa]'
                : 'bg-[#0e1112]/88 hover:bg-[#1c2123] border-white/15 text-[#c5cac4]'
            }`}
          >
            {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="w-9 h-9 flex items-center justify-center bg-[#0e1112]/88 hover:bg-[#1c2123] border border-white/15 text-[#c5cac4] rounded-sm cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-[#ef5348]" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-fullscreen-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="w-9 h-9 flex items-center justify-center bg-[#0e1112]/88 hover:bg-[#1c2123] border border-white/15 text-[#c5cac4] rounded-sm cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            className="w-9 h-9 flex items-center justify-center bg-[#0e1112]/88 hover:bg-[#1c2123] border border-white/15 text-[#c5cac4] rounded-sm cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Live Mode-Specific Checklist docked cleanly on Top-Right (collapsed by default on compact screens) */}
        <div className={isCompactHud ? 'w-[224px]' : 'w-[300px]'}>
          <MissionChecklistPanel
            key={isCompactHud ? 'compact-checklist' : 'full-checklist'}
            checklist={missionChecklist}
            variant="hud"
            defaultExpanded={!isCompactHud}
            compact={isCompactHud}
            onOpenCrafting={onToggleCrafting}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT ZONE: Compact Proximity Comms & Squad Commands (desktop/tablet only so compact/mobile stays uncluttered) */}
      {!isCompactHud && (
        <div
          data-testid="comms-panel"
          className="fixed bottom-3 right-3 z-10 w-[312px] max-w-[calc(100vw-1.5rem)] pointer-events-auto"
        >
        <div className="bg-[#0e1112]/94 border border-white/10 rounded-sm overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs font-medium text-[#d5dad6]">
              <Radio className={`w-3.5 h-3.5 ${hud.mimicAlertActive ? 'text-[#fb7185]' : 'text-[#d49b2a]'}`} />
              <span>{chatChannel === 'proximity' ? 'Proximity Comms' : 'Squad Radio'}</span>
              {hud.mimicAlertActive && (
                <span className="font-mono-tech text-[9px] font-bold text-[#fb7185] uppercase tracking-wider">
                  · VERIFY RADAR
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setChatChannel((c) => (c === 'proximity' ? 'radio' : 'proximity'));
                }}
                className="text-[11px] text-[#d49b2a] hover:underline cursor-pointer"
              >
                Switch
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setChatExpanded((v) => !v);
                }}
                aria-label="Toggle Chat Panel"
                className="text-[#9ea5a0] hover:text-white cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {chatExpanded && (
            <>
              <div className="max-h-20 overflow-y-auto px-3 py-1.5 space-y-1 text-[11px] [scrollbar-width:thin] [scrollbar-color:rgba(212,155,42,0.35)_transparent]">
                {chatMessages.length === 0 ? (
                  <div className="text-[#858c87]">
                    Click a squadmate on the left or type to command, hide indoors, or coordinate.
                  </div>
                ) : (
                  chatMessages.slice(-5).map((msg) => (
                    <div key={msg.id} className="leading-snug">
                      <span
                        className={`font-semibold ${
                          msg.isMimic
                            ? 'text-[#fb7185]'
                            : msg.channel === 'system'
                              ? 'text-[#d49b2a]'
                              : msg.isBot
                                ? 'text-[#7fd4a0]'
                                : 'text-[#9ce5f5]'
                        }`}
                      >
                        {msg.senderName}
                      </span>
                      {msg.isMimic && (
                        <span className="text-[9px] font-mono-tech text-[#fda4af] ml-1">
                          [STATIC?]
                        </span>
                      )}
                      {typeof msg.distanceMeters === 'number' && msg.channel === 'proximity' && (
                        <span className="text-[10px] font-mono-tech text-[#89908b] ml-1">
                          [{msg.distanceMeters}m{msg.reception === 'faint' ? ' faint' : ''}]
                        </span>
                      )}
                      <span className={msg.isMimic ? 'text-[#fecdd3] italic ml-1' : 'text-[#dfe3df] ml-1'}>
                        {msg.text}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {/* Compact 3x2 Quick Command Grid */}
              <div className="grid grid-cols-3 gap-1 px-2 py-1.5 border-t border-white/10 bg-[#121617]">
                {QUICK_MESSAGES.map((qm) => (
                  <button
                    key={qm.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSendChat(qm.text, chatChannel);
                    }}
                    className="px-1.5 py-1 text-[10px] bg-[#1a2022] hover:bg-[#273033] border border-white/10 text-[#d5dad6] rounded-sm transition-colors truncate cursor-pointer"
                  >
                    {qm.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleChatSubmit} className="flex items-center border-t border-white/10">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Order squad (e.g. Hide indoors, Fix power)..."
                  className="flex-1 bg-transparent px-2.5 py-1.5 text-xs text-[#f2f4ef] placeholder-[#7d847f] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send Message"
                  className="px-2.5 py-1.5 text-[#d49b2a] hover:text-[#f0b949] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </>
          )}
        </div>
        </div>
      )}
    </div>
  );
};

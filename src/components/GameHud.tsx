import React, { useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Eye,
  Flashlight,
  HeartPulse,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Radio,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { ChatMessage, GameHudSnapshot, WeatherType } from '../game/types';
import {
  CRAFTING_WORKSHOP_LOCATION,
  QUICK_MESSAGES,
  WEATHER_CONFIGS,
  WEATHER_ORDER,
  formatClock,
  getCompassBearing,
  getPlayModeRules,
} from '../game/rules';
import { buildModeChecklist } from '../game/missionChecklist';
import { MissionChecklistPanel } from './MissionChecklistPanel';

interface GameHudProps {
  hud: GameHudSnapshot;
  muted: boolean;
  micActive: boolean;
  isFullscreen: boolean;
  isMobileTouch: boolean;
  reducedFlash: boolean;
  chatMessages: ChatMessage[];
  onToggleCrafting: () => void;
  onToggleCameraMode: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onPause: () => void;
  onUseFirstAid: () => void;
  onUseAntiRad: () => void;
  onInteract: () => void;
  onCycleWeather: (next: WeatherType) => void;
  onSendChat: (text: string, channel: 'proximity' | 'radio') => void;
  onLockPointer: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  micActive,
  isFullscreen,
  isMobileTouch,
  reducedFlash,
  chatMessages,
  onToggleCrafting,
  onToggleCameraMode,
  onToggleVoice,
  onToggleMute,
  onToggleFullscreen,
  onPause,
  onUseFirstAid,
  onUseAntiRad,
  onInteract,
  onCycleWeather,
  onSendChat,
  onLockPointer,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [chatChannel, setChatChannel] = useState<'proximity' | 'radio'>('proximity');
  const [chatExpanded, setChatExpanded] = useState(!isMobileTouch);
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

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none safe-area-inset">
      {/* Peripheral damage / radiation / creature proximity screen vignette */}
      {(damageFlash || isInjured || hud.vitals.health < 45 || creatureNear) && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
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

      {/* Exact Center Crosshair & Dynamic World Interaction Prompt */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="2" fill={hud.nearbyPrompt ? '#d49b2a' : 'rgba(230,232,228,0.75)'} />
          <line x1="10" y1="2" x2="10" y2="5.5" stroke="rgba(230,232,228,0.55)" strokeWidth="1.2" />
          <line x1="10" y1="14.5" x2="10" y2="18" stroke="rgba(230,232,228,0.55)" strokeWidth="1.2" />
          <line x1="2" y1="10" x2="5.5" y2="10" stroke="rgba(230,232,228,0.55)" strokeWidth="1.2" />
          <line x1="14.5" y1="10" x2="18" y2="10" stroke="rgba(230,232,228,0.55)" strokeWidth="1.2" />
        </svg>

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

      {/* Event Notification Banner (top-center on desktop, uncluttered bottom-center corridor on mobile) */}
      {hud.lastEventBanner && (
        <div
          className={
            isMobileTouch
              ? 'fixed bottom-4 left-1/2 -translate-x-1/2 max-w-[350px] px-3 py-1 bg-[#101314]/92 border border-[#d49b2a]/45 text-[11px] font-medium text-[#f2f4ef] text-center truncate rounded-sm shadow-lg'
              : 'fixed top-16 left-1/2 -translate-x-1/2 max-w-md px-3.5 py-1.5 bg-[#101314]/92 border border-[#d49b2a]/45 text-xs font-medium text-[#f2f4ef] text-center rounded-sm shadow-lg'
          }
        >
          {hud.lastEventBanner}
        </div>
      )}

      {/* TOP-LEFT ZONE: Compact Radiation Clock (+ inline vitals on mobile) + Squad Status Roster */}
      <div
        className={`fixed top-3 left-3 flex flex-col gap-2 ${
          isMobileTouch ? 'w-[218px]' : 'w-[288px]'
        }`}
      >
        <div className="bg-[#0e1112]/94 border border-white/10 p-2.5 sm:p-3 rounded-sm space-y-1.5">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#98a09a]">
                <span>Lethal Radiation</span>
                {!isMobileTouch && (
                  <span
                    data-testid="active-play-mode"
                    className="font-mono-tech text-[10px] text-[#d49b2a]"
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

          {/* Mobile compact Health & Stamina inline strip so bottom-left stays completely free for virtual thumbstick */}
          {isMobileTouch && (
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

          {!isMobileTouch && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#b4bab5] border-t border-white/10 pt-1.5">
              <span className="flex items-center gap-1.5 truncate">
                <CloudRain className="w-3.5 h-3.5 text-[#8cb9c7] shrink-0" />
                <span className="truncate">{weatherCfg.label}</span>
              </span>
              <span className="font-mono-tech tabular-nums shrink-0">
                Rad {Math.round(hud.vitals.radiationSickness)}%
                {hud.roomCode ? ` · ${hud.roomCode}` : ''}
              </span>
            </div>
          )}
        </div>

        {/* Squad Roster relocated cleanly to Top-Left on desktop (hidden on compact phones to keep viewport clear) */}
        {!isMobileTouch && hud.squad.length > 0 && (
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
      {!isMobileTouch && (
        <div
          data-testid="vitals-panel"
          className="fixed bottom-3 left-3 w-[288px] bg-[#0e1112]/94 border border-white/10 p-3 rounded-sm space-y-2.5 pointer-events-auto"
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
        </div>
      )}

      {/* TOP-RIGHT ZONE: Compact Utility Bar + Mode Mission Checklist */}
      <div className="fixed top-3 right-3 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {!isMobileTouch && (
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
            {hud.nearCraftingWorkshop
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

        {/* Live Mode-Specific Checklist docked cleanly on Top-Right (collapsed by default on compact mobile) */}
        <div className={isMobileTouch ? 'w-[228px]' : 'w-[300px]'}>
          <MissionChecklistPanel
            checklist={missionChecklist}
            variant="hud"
            defaultExpanded={!isMobileTouch}
            compact={isMobileTouch}
            onOpenCrafting={onToggleCrafting}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT ZONE: Compact Proximity Comms & Squad Commands (desktop/tablet only so mobile touch controls stay uncluttered) */}
      {!isMobileTouch && (
        <div
          data-testid="comms-panel"
          className="fixed bottom-3 right-3 w-[312px] max-w-[calc(100vw-1.5rem)] pointer-events-auto"
        >
        <div className="bg-[#0e1112]/94 border border-white/10 rounded-sm overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs font-medium text-[#d5dad6]">
              <Radio className="w-3.5 h-3.5 text-[#d49b2a]" />
              <span>{chatChannel === 'proximity' ? 'Proximity Comms' : 'Squad Radio'}</span>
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
                          msg.channel === 'system'
                            ? 'text-[#d49b2a]'
                            : msg.isBot
                              ? 'text-[#7fd4a0]'
                              : 'text-[#9ce5f5]'
                        }`}
                      >
                        {msg.senderName}
                      </span>
                      {typeof msg.distanceMeters === 'number' && msg.channel === 'proximity' && (
                        <span className="text-[10px] font-mono-tech text-[#89908b] ml-1">
                          [{msg.distanceMeters}m{msg.reception === 'faint' ? ' faint' : ''}]
                        </span>
                      )}
                      <span className="text-[#dfe3df] ml-1">{msg.text}</span>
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

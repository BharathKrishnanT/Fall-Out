import React, { useState } from 'react';
import { Copy, Check, Users, X } from 'lucide-react';
import type { EscapeMode } from '../game/types';
import { ESCAPE_MODE_INFO, getPlayModeRules } from '../game/rules';

interface MultiplayerModalProps {
  escapeMode: EscapeMode;
  fillWithBots: boolean;
  activeRoomCode: string | null;
  connectedPlayers: Array<{ id: string; name: string }>;
  error: string | null;
  onSelectEscapeMode: (mode: EscapeMode) => void;
  onToggleFillBots: (next: boolean) => void;
  onCreateRoom: (playerName: string, escapeMode: EscapeMode) => void;
  onJoinRoom: (code: string, playerName: string) => void;
  onLaunchMission: () => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  escapeMode,
  fillWithBots,
  activeRoomCode,
  connectedPlayers,
  error,
  onSelectEscapeMode,
  onToggleFillBots,
  onCreateRoom,
  onJoinRoom,
  onLaunchMission,
  onClose,
}) => {
  const [playerName, setPlayerName] = useState('Operator-1');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!activeRoomCode) return;
    void navigator.clipboard?.writeText(activeRoomCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const humanCount = Math.max(1, connectedPlayers.length);
  const rules = getPlayModeRules('multiplayer', humanCount, fillWithBots);

  return (
    <div className="fixed inset-0 z-30 bg-[#07090a]/85 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="4-Player Co-op Lobby"
        className="w-full max-w-lg bg-[#111415] border border-white/15 rounded-sm p-6 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#d49b2a]" />
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#f2f4ef]">
              4-Player Co-op Lobby
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Multiplayer Lobby"
            className="w-8 h-8 flex items-center justify-center bg-[#1b2022] hover:bg-[#262d30] text-[#e6e8e4] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block text-xs text-[#9ea5a0]">
            Operator Callsign
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={18}
              className="mt-1.5 w-full px-3 py-2 bg-[#0c0e0f] border border-white/15 text-sm text-[#f2f4ef] rounded-sm focus:outline-none focus:border-[#d49b2a]"
            />
          </label>

          {/* Synced Escape Route Mode Selector */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#9ea5a0] mb-1.5">
              <span>Squad Escape Route</span>
              <span className="font-mono-tech text-[#d49b2a]">{ESCAPE_MODE_INFO[escapeMode].zoneName}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0c0e0f] border border-white/10 rounded-sm">
              {(['truck', 'helicopter', 'railway'] as EscapeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectEscapeMode(mode)}
                  className={`py-1.5 px-2 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                    escapeMode === mode
                      ? 'bg-[#e6e8e4] text-[#0c0e0f]'
                      : 'text-[#b6bcb7] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {ESCAPE_MODE_INFO[mode].title}
                </button>
              ))}
            </div>
          </div>

          {/* AI Squad Backfill Toggle */}
          <label className="flex items-center justify-between gap-3 px-3 py-2 bg-[#161a1b] border border-white/10 rounded-sm cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[#e6e8e4]">Fill empty squad slots with AI Bots</div>
              <div className="text-[11px] text-[#98a09a]">
                {fillWithBots
                  ? `${rules.botCount} AI bot${rules.botCount === 1 ? '' : 's'} will share creature aggro & revives`
                  : 'Human operators only (no AI squad backfill)'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={fillWithBots}
              onChange={(e) => onToggleFillBots(e.target.checked)}
              className="w-4 h-4 accent-[#d49b2a] cursor-pointer"
            />
          </label>
        </div>

        {!activeRoomCode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="p-4 bg-[#161a1b] border border-white/10 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#f2f4ef]">Host New Squad</div>
                <p className="text-xs text-[#9ea5a0] mt-1">
                  Creates a synchronized WebSocket room for up to 4 players with proximity voice & chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCreateRoom(playerName, escapeMode)}
                className="w-full py-2.5 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-xs rounded-sm cursor-pointer"
              >
                Create Room
              </button>
            </div>

            <div className="p-4 bg-[#161a1b] border border-white/10 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#f2f4ef]">Join by Code</div>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="4-CHAR CODE"
                  maxLength={4}
                  className="mt-2 w-full px-3 py-2 bg-[#0c0e0f] border border-white/15 font-mono-tech text-sm tracking-widest text-[#f2f4ef] rounded-sm focus:outline-none focus:border-[#d49b2a]"
                />
              </div>
              <button
                type="button"
                onClick={() => onJoinRoom(joinCode, playerName)}
                className="w-full py-2.5 bg-[#22282a] hover:bg-[#2d3538] border border-white/15 text-[#f2f4ef] font-semibold text-xs rounded-sm cursor-pointer"
              >
                Join Room
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-[#161a1b] border border-[#d49b2a]/40 rounded-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#9ea5a0]">Active Room Code</div>
                <div className="font-mono-tech text-2xl font-bold tracking-widest text-[#d49b2a]">
                  {activeRoomCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#212729] hover:bg-[#2b3336] text-xs font-medium text-[#e6e8e4] rounded-sm cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#52d68a]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            <div className="border-t border-white/10 pt-2.5 space-y-1">
              <div className="text-xs text-[#9ea5a0]">Operators Connected ({connectedPlayers.length}/4)</div>
              {connectedPlayers.map((p) => (
                <div key={p.id} className="text-xs text-[#e6e8e4]">
                  {p.name}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onLaunchMission}
              className="w-full py-2.5 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-sm rounded-sm cursor-pointer"
            >
              Deploy Squad to Sector 4 (Syncs All Players)
            </button>
          </div>
        )}

        {error && (
          <div className="px-3 py-2 bg-[#3b1513] border border-[#ef5348]/60 text-xs text-[#ffd2ce] rounded-sm">
            {error}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Compass, Globe, Play, Square, X } from 'lucide-react';
import { startGenieZoneRecon, type GenieMoveKey, type GenieWorldHandle } from '../game/genie4';

interface GenieReconModalProps {
  onClose: () => void;
}

const RECON_PRESETS = [
  {
    id: 'reactor_yard',
    label: 'Reactor 4 Courtyard',
    prompt:
      'Continuous first-person tactical POV walking slowly across rain-slicked cracked Chernobyl concrete tarmac toward the towering weathered Reactor 4 sarcophagus and red-and-white vent chimney in misty dusk twilight, flashlight beam illuminating damp steel debris, crisp footstep crunch on wet gravel and rain pattering on hazmat hood, no camera cuts.',
  },
  {
    id: 'turbine_hall',
    label: 'Blackout Turbine Hall',
    prompt:
      'Continuous first-person POV advancing slowly down an abandoned dark Soviet nuclear turbine hall with towering corroded generators, flickering amber emergency bulkhead lights, faint ionized mist drifting over wet concrete puddles, heavy boot steps echoing on steel grating, no camera cuts.',
  },
  {
    id: 'metro_tunnel',
    label: 'Underground Railway D-4',
    prompt:
      'Continuous first-person POV moving along a damp subterranean Soviet concrete railway tunnel beneath Chernobyl with rusted steel rails, heavy riveted blast doors, flickering caged corridor bulbs, water dripping onto iron tracks and boots crunching ballast stones, no camera cuts.',
  },
];

const KEY_MAP: Record<string, GenieMoveKey> = {
  KeyW: 'key_w',
  KeyA: 'key_a',
  KeyS: 'key_s',
  KeyD: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
};

export const GenieReconModal: React.FC<GenieReconModalProps> = ({ onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handleRef = useRef<GenieWorldHandle | null>(null);
  const heldRef = useRef<Set<GenieMoveKey>>(new Set());

  const [presetId, setPresetId] = useState(RECON_PRESETS[0].id);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'ended' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(120);

  const stopSession = async () => {
    const h = handleRef.current;
    handleRef.current = null;
    heldRef.current.clear();
    if (h) {
      await h.stop();
    }
    setStatus((s) => (s === 'live' || s === 'connecting' ? 'ended' : s));
  };

  useEffect(() => {
    return () => {
      const h = handleRef.current;
      handleRef.current = null;
      if (h) {
        void h.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (status !== 'live') return;
    const interval = window.setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [status]);

  useEffect(() => {
    if (status !== 'live') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const mapped = KEY_MAP[e.code];
      if (!mapped || !handleRef.current) return;
      e.preventDefault();
      heldRef.current.add(mapped);
      void handleRef.current.sendKey('key_down', mapped);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = KEY_MAP[e.code];
      if (!mapped || !handleRef.current) return;
      heldRef.current.delete(mapped);
      void handleRef.current.sendKey('key_up', mapped);
    };
    const onBlur = () => {
      if (!handleRef.current) return;
      for (const k of heldRef.current) {
        void handleRef.current.sendKey('key_up', k);
      }
      heldRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [status]);

  const handleLaunch = async () => {
    if (!videoRef.current) return;
    setErrorMsg(null);
    setStatus('connecting');
    setRemainingSec(120);

    const preset = RECON_PRESETS.find((p) => p.id === presetId) ?? RECON_PRESETS[0];
    try {
      const handle = await startGenieZoneRecon(
        videoRef.current,
        preset.prompt,
        (errText) => {
          setErrorMsg(errText);
          setStatus('error');
        },
        () => {
          handleRef.current = null;
          setStatus('ended');
        },
      );
      handleRef.current = handle;
      setStatus('live');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  };

  const handleSteer = (text: string) => {
    if (handleRef.current && status === 'live') {
      void handleRef.current.steerWorld(text);
    }
  };

  const handleClose = async () => {
    await stopSession();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#060809]/92 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="Genie 4 Zone Recon"
        className="w-full max-w-5xl bg-[#0f1315] border border-[#3ec2e0]/35 rounded-sm overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-[#3ec2e0]" />
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-[#f2f4ef]">
                Live Genie 4 Zone Recon
              </h2>
              <p className="text-xs text-[#9aa3a6]">
                Real-time interactive 720p WebRTC Chernobyl world stream · WASD + Arrow keys steer live
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {status === 'live' && (
              <span className="font-mono-tech text-xs text-[#3ec2e0]">Session {remainingSec}s</span>
            )}
            <button
              type="button"
              onClick={() => void handleClose()}
              aria-label="Close Zone Recon"
              className="w-9 h-9 flex items-center justify-center bg-[#192023] hover:bg-[#242e33] text-[#e6e8e4] rounded-sm cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sector Selection Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-[#13181a] border-b border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            {RECON_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={status === 'live' || status === 'connecting'}
                onClick={() => setPresetId(p.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                  presetId === p.id
                    ? 'bg-[#3ec2e0] text-[#090d0f]'
                    : 'bg-[#1a2225] text-[#c2ccd0] hover:bg-[#232d31]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {status !== 'live' ? (
              <button
                type="button"
                disabled={status === 'connecting'}
                onClick={() => void handleLaunch()}
                className="flex items-center gap-2 px-4 py-2 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-xs rounded-sm cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {status === 'connecting' ? 'Connecting WebRTC...' : 'Launch Live World'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopSession()}
                className="flex items-center gap-2 px-4 py-2 bg-[#c73c32] hover:bg-[#dc4a3f] text-white font-bold text-xs rounded-sm cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                End Session
              </button>
            )}
          </div>
        </div>

        {/* 16:9 WebRTC World Viewport */}
        <div className="relative aspect-video bg-[#080a0c] flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className={`w-full h-full object-cover ${status === 'live' ? 'block' : 'hidden'}`}
          />

          {status !== 'live' && (
            <div className="max-w-md text-center px-6 space-y-3">
              {status === 'error' && errorMsg ? (
                <>
                  <AlertTriangle className="w-8 h-8 text-[#d49b2a] mx-auto" />
                  <div className="text-sm font-semibold text-[#f2f4ef]">Genie 4 Session Unavailable</div>
                  <p className="text-xs leading-relaxed text-[#c2c8c5]">{errorMsg}</p>
                </>
              ) : (
                <>
                  <Compass className="w-8 h-8 text-[#3ec2e0] mx-auto" />
                  <div className="text-sm font-semibold text-[#f2f4ef]">
                    {status === 'connecting'
                      ? 'Establishing Genie 4 WebRTC Live Stream...'
                      : status === 'ended'
                        ? 'Recon Session Completed'
                        : 'Select a Chernobyl Sector to Explore Live'}
                  </div>
                  <p className="text-xs leading-relaxed text-[#9aa3a6]">
                    Requires a billing-enabled Gemini API key. Once live, use WASD and Arrow keys to explore in
                    real time or send mid-session environment shifts below.
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mid-session Steering Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 bg-[#13181a] border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={status !== 'live'}
              onClick={() => handleSteer('Heavy radioactive acid rain storm intensifies with wind gusts')}
              className="px-3 py-1.5 text-xs bg-[#1a2225] hover:bg-[#232f33] disabled:opacity-40 text-[#d5dee0] rounded-sm cursor-pointer"
            >
              Trigger Acid Rain
            </button>
            <button
              type="button"
              disabled={status !== 'live'}
              onClick={() => handleSteer('Flickering orange emergency floodlights illuminate rusted concrete ahead')}
              className="px-3 py-1.5 text-xs bg-[#1a2225] hover:bg-[#232f33] disabled:opacity-40 text-[#d5dee0] rounded-sm cursor-pointer"
            >
              Surge Emergency Lights
            </button>
            <button
              type="button"
              disabled={status !== 'live'}
              onClick={() => handleSteer('Tall gaunt shadowy anomaly silhouette passes through distant steam fog')}
              className="px-3 py-1.5 text-xs bg-[#1a2225] hover:bg-[#232f33] disabled:opacity-40 text-[#d5dee0] rounded-sm cursor-pointer"
            >
              Sight Anomaly Shadow
            </button>
          </div>
          <span className="text-[11px] font-mono-tech text-[#899499]">WASD Move · Arrows Look · 120s Max</span>
        </div>
      </div>
    </div>
  );
};

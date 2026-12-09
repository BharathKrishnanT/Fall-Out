import React, { useEffect } from 'react';
import { Gamepad2, RotateCcw, SlidersHorizontal, Volume2, X } from 'lucide-react';
import {
  DEFAULT_USER_SETTINGS,
  type QualityPreference,
  type UserSettings,
} from '../game/settings';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ id: QualityPreference; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'performance', label: 'Perf' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const update = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div
      data-testid="settings-modal"
      className="fixed inset-0 z-40 bg-[#07090a]/88 flex items-center justify-center p-4 safe-area-inset"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#111415] border border-white/15 rounded-sm p-5 sm:p-6 space-y-5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-[#d49b2a]" />
            <h2
              id="settings-modal-title"
              className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#f2f4ef]"
            >
              Settings & Accessibility
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Settings"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center bg-[#181c1e] hover:bg-[#23292c] border border-white/12 text-[#d5dad6] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Audio Buses */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#d49b2a]">
              <Volume2 className="w-3.5 h-3.5" />
              Audio Mix
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#d6dbd7]">
                <span>Master Volume</span>
                <span className="font-mono-tech tabular-nums text-[#d49b2a]">
                  {Math.round(settings.masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.masterVolume * 100)}
                onChange={(e) => update('masterVolume', Number(e.target.value) / 100)}
                className="w-full accent-[#d49b2a] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#d6dbd7]">
                <span>SFX & Creatures</span>
                <span className="font-mono-tech tabular-nums text-[#d49b2a]">
                  {Math.round(settings.sfxVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.sfxVolume * 100)}
                onChange={(e) => update('sfxVolume', Number(e.target.value) / 100)}
                className="w-full accent-[#d49b2a] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#d6dbd7]">
                <span>Storm & Ambience</span>
                <span className="font-mono-tech tabular-nums text-[#d49b2a]">
                  {Math.round(settings.ambienceVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.ambienceVolume * 100)}
                onChange={(e) => update('ambienceVolume', Number(e.target.value) / 100)}
                className="w-full accent-[#d49b2a] cursor-pointer"
              />
            </label>
          </section>

          {/* Controls & Camera */}
          <section className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#d49b2a]">
              Camera & Input
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#d6dbd7]">
                <span>Look Sensitivity</span>
                <span className="font-mono-tech tabular-nums text-[#d49b2a]">
                  {settings.lookSensitivity.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={250}
                step={5}
                value={Math.round(settings.lookSensitivity * 100)}
                onChange={(e) => update('lookSensitivity', Number(e.target.value) / 100)}
                className="w-full accent-[#d49b2a] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#d6dbd7]">
                <span>Field of View (FOV)</span>
                <span
                  data-testid="settings-fov-value"
                  className="font-mono-tech tabular-nums text-[#d49b2a]"
                >
                  {settings.fov}°
                </span>
              </div>
              <input
                type="range"
                data-testid="settings-fov-slider"
                min={60}
                max={90}
                step={1}
                value={settings.fov}
                onChange={(e) => update('fov', Number(e.target.value))}
                className="w-full accent-[#d49b2a] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between pt-1 text-xs text-[#d6dbd7] cursor-pointer">
              <span>Invert Y-Axis Look</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => update('invertY', e.target.checked)}
                className="w-4 h-4 accent-[#d49b2a] cursor-pointer"
              />
            </label>
          </section>
        </div>

        {/* Graphics & Accessibility */}
        <section className="border-t border-white/10 pt-4 space-y-3.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#d49b2a]">
            Graphics & Comfort
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#d6dbd7]">
              <span>Graphics Preset</span>
              <span className="text-[11px] text-[#9ea5a0]">Auto adapts live to maintain smooth FPS</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#0b0e0f] border border-white/10 rounded-sm">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('quality', opt.id)}
                  className={`py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                    settings.quality === opt.id
                      ? 'bg-[#d49b2a] text-[#0b0d0e]'
                      : 'text-[#c5cac4] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[#d6dbd7]">
                <span>Camera Shake</span>
                <span className="font-mono-tech tabular-nums text-[#d49b2a]">
                  {Math.round(settings.cameraShakeScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(settings.cameraShakeScale * 100)}
                onChange={(e) => update('cameraShakeScale', Number(e.target.value) / 100)}
                className="w-full accent-[#d49b2a] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between px-3 py-2 bg-[#0b0e0f] border border-white/10 rounded-sm text-xs text-[#d6dbd7] cursor-pointer">
              <span>Reduced Screen Flash</span>
              <input
                type="checkbox"
                checked={settings.reducedFlash}
                onChange={(e) => update('reducedFlash', e.target.checked)}
                className="w-4 h-4 accent-[#d49b2a] cursor-pointer"
              />
            </label>
          </div>
          <div className="flex items-start gap-2.5 px-3 py-2 bg-[#0b0e0f] border border-white/10 rounded-sm text-[11px] text-[#9ea5a0]">
            <Gamepad2 className="w-4 h-4 text-[#d49b2a] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#dce0dc]">Xbox / PlayStation Controller Ready:</strong> LS Move · RS Look · L3/LT Sprint · A/Cross Interact · X/Square Flare · Y/Triangle Light · LB/RB Meds · D-Pad Decoy/Weld/Radar/Craft.
            </span>
          </div>
        </section>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_USER_SETTINGS })}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#181c1e] hover:bg-[#23292c] border border-white/12 text-xs font-medium text-[#c6ccc7] rounded-sm cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            <PWAInstallButton compact />
          </div>

          <button
            type="button"
            data-testid="settings-done-btn"
            onClick={onClose}
            className="px-6 py-2 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-sm rounded-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

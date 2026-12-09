import React from 'react';
import { Crosshair, Lock, Package, Radio, Signal, X } from 'lucide-react';
import type { FieldRadioState } from '../game/types';
import {
  RADIO_CHANNELS,
  RADIO_MAX_MHZ,
  RADIO_MIN_MHZ,
  evaluateRadioSignal,
} from '../game/zoneDepthSystems';

interface RadioTunerModalProps {
  radio: FieldRadioState;
  onSetFrequency: (freqMhz: number) => void;
  onScanIntel: () => void;
  onCallSupplyDrop: () => void;
  onClose: () => void;
}

export const RadioTunerModal: React.FC<RadioTunerModalProps> = ({
  radio,
  onSetFrequency,
  onScanIntel,
  onCallSupplyDrop,
  onClose,
}) => {
  const signal = evaluateRadioSignal(radio.frequencyMhz);
  const lockPct = Math.round(signal.signalStrength * 100);
  const lockedChannel = signal.locked ? signal.channel : null;

  return (
    <div className="fixed inset-0 z-30 bg-[#060908]/80 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="Soviet R-105 Field Radio Tuner"
        data-testid="radio-tuner-modal"
        className="w-full max-w-xl max-h-[86vh] bg-[#0f1512] border border-[#3a6b4e]/80 rounded-sm shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Military Bezel */}
        <div className="shrink-0 flex items-center justify-between px-5 py-3 bg-[#0a100d] border-b border-[#2b523b]/70">
          <div className="flex items-center gap-2.5">
            <Radio className="w-4 h-4 text-[#4ade80]" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#e8f5ec]">
                R-105M Field Radio Tuner
              </h2>
              <p className="text-[11px] font-mono-tech text-[#82a890]">
                PRIPYAT VHF BAND · 100.0 – 125.0 MHz · HOTKEY [N]
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Field Radio"
            className="w-8 h-8 flex items-center justify-center bg-[#18221c] hover:bg-[#233229] border border-white/10 text-[#d4e8da] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Phosphor Frequency Readout + Signal Lock Bar */}
          <div className="p-3.5 bg-[#070d0a] border border-[#2d5a3e] rounded-sm space-y-2.5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono-tech uppercase tracking-wider text-[#72a384]">
                  Tuned Carrier
                </div>
                <div
                  data-testid="radio-frequency-readout"
                  className="font-mono-tech text-3xl font-bold tracking-wider text-[#52e58e]"
                >
                  {radio.frequencyMhz.toFixed(1)}{' '}
                  <span className="text-sm font-normal text-[#7ab590]">MHz</span>
                </div>
              </div>

              <div className="text-right">
                <div className="flex items-center justify-end gap-1.5 text-[11px] font-mono-tech">
                  <Signal className={`w-3.5 h-3.5 ${lockedChannel ? 'text-[#52e58e]' : 'text-[#87978e]'}`} />
                  <span className={lockedChannel ? 'text-[#52e58e] font-semibold' : 'text-[#8c9b92]'}>
                    {lockedChannel ? `LOCKED · ${lockPct}%` : `STATIC · ${lockPct}%`}
                  </span>
                </div>
                <div className="text-xs text-[#d6e4da] font-semibold mt-0.5">
                  {lockedChannel ? lockedChannel.callsign : signal.channel ? `Faint: ${signal.channel.callsign}` : 'No Carrier Signal'}
                </div>
              </div>
            </div>

            {/* Signal Strength Meter */}
            <div className="h-2 bg-[#121d17] rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  lockedChannel ? 'bg-[#4ade80]' : lockPct > 30 ? 'bg-[#d49b2a]' : 'bg-[#47544c]'
                }`}
                style={{ width: `${Math.max(4, lockPct)}%` }}
              />
            </div>

            {/* Interactive Frequency Slider + Fine Step */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => onSetFrequency(Math.round((radio.frequencyMhz - 0.2) * 10) / 10)}
                className="px-2.5 py-1 text-xs font-mono-tech bg-[#16221b] hover:bg-[#223329] border border-white/10 text-[#d9ebe0] rounded-sm cursor-pointer"
              >
                -0.2
              </button>
              <input
                type="range"
                aria-label="Radio Frequency MHz"
                min={RADIO_MIN_MHZ}
                max={RADIO_MAX_MHZ}
                step={0.1}
                value={radio.frequencyMhz}
                onChange={(e) => onSetFrequency(Number(e.target.value))}
                className="flex-1 accent-[#4ade80] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onSetFrequency(Math.round((radio.frequencyMhz + 0.2) * 10) / 10)}
                className="px-2.5 py-1 text-xs font-mono-tech bg-[#16221b] hover:bg-[#223329] border border-white/10 text-[#d9ebe0] rounded-sm cursor-pointer"
              >
                +0.2
              </button>
            </div>
          </div>

          {/* 3 Pripyat Guard Frequencies */}
          <div>
            <div className="text-[11px] font-mono-tech uppercase tracking-wider text-[#90b49c] mb-1.5">
              Known Sector 4 Frequencies
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {RADIO_CHANNELS.map((ch) => {
                const isSelected = lockedChannel?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    data-testid={`radio-preset-${ch.id}`}
                    onClick={() => onSetFrequency(ch.frequencyMhz)}
                    className={`p-2.5 text-left rounded-sm border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#152d1f] border-[#4ade80]/75 text-[#ecfdf5]'
                        : 'bg-[#121915] hover:bg-[#1a241f] border-white/10 text-[#c9d6ce]'
                    }`}
                  >
                    <div className="font-mono-tech text-xs font-bold text-[#52e58e]">
                      {ch.bandLabel}
                    </div>
                    <div className="text-xs font-semibold mt-0.5">{ch.callsign}</div>
                    <div className="text-[10px] text-[#8ba093] mt-0.5 leading-snug">{ch.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Carrier Action */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {lockedChannel?.id === 'mi8_drop' ? (
              <button
                type="button"
                data-testid="radio-call-drop-btn"
                disabled={radio.supplyDropCalled}
                onClick={onCallSupplyDrop}
                className={`flex-1 py-2 px-4 text-xs font-bold uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors ${
                  radio.supplyDropCalled
                    ? 'bg-[#1f2622] text-[#7c8880] cursor-not-allowed'
                    : 'bg-[#dc2626] hover:bg-[#ef4444] text-white cursor-pointer'
                }`}
              >
                <Package className="w-4 h-4" />
                {radio.supplyDropLooted
                  ? 'Mi-8 Drop Recovered'
                  : radio.supplyDropCalled
                    ? 'Mi-8 Crate Deployed (Follow Crimson Flare)'
                    : 'Transmit Mi-8 Emergency Supply Drop'}
              </button>
            ) : (
              <button
                type="button"
                data-testid="radio-scan-btn"
                disabled={!lockedChannel}
                onClick={onScanIntel}
                className={`flex-1 py-2 px-4 text-xs font-bold uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors ${
                  lockedChannel
                    ? 'bg-[#46c97d] hover:bg-[#58db8f] text-[#07110b] cursor-pointer'
                    : 'bg-[#1d2420] text-[#6d7a72] cursor-not-allowed'
                }`}
              >
                {lockedChannel?.id === 'safe_codes' ? (
                  <>
                    <Lock className="w-4 h-4" /> Intercept Armored Safe Codes
                  </>
                ) : lockedChannel?.id === 'patrol_intel' ? (
                  <>
                    <Crosshair className="w-4 h-4" /> Triangulate Anomaly Bearing
                  </>
                ) : (
                  <>Tune to a Signal to Decode</>
                )}
              </button>
            )}
          </div>

          {/* Decoded Intel Readout Panel */}
          {(radio.interceptedSafeCodes.length > 0 || radio.lastPatrolIntel || radio.supplyDropCalled) && (
            <div
              data-testid="radio-intel-log"
              className="p-3 bg-[#0a100d] border border-[#2c523b]/70 rounded-sm space-y-2 text-[11px] font-mono-tech"
            >
              {radio.interceptedSafeCodes.length > 0 && (
                <div>
                  <div className="text-[10px] uppercase text-[#d49b2a] mb-1">
                    Intercepted Safe Dial Ciphers ({radio.interceptedSafeCodes.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 max-h-24 overflow-y-auto text-[#e7efe9] pr-1">
                    {radio.interceptedSafeCodes.map((line) => (
                      <div key={line} className="truncate">{line}</div>
                    ))}
                  </div>
                </div>
              )}
              {radio.lastPatrolIntel && (
                <div>
                  <div className="text-[10px] uppercase text-[#38bdf8] mb-0.5">Anomaly Patrol Triangulation</div>
                  <div className="text-[#e7efe9]">{radio.lastPatrolIntel}</div>
                </div>
              )}
              {radio.supplyDropCalled && (
                <div>
                  <div className="text-[10px] uppercase text-[#fb7185] mb-0.5">Mi-8 Emergency Supply Drop</div>
                  <div className="text-[#e7efe9]">
                    {radio.supplyDropLooted
                      ? 'Supply crate looted.'
                      : 'Parachute crate deployed in Central Courtyard — crimson smoke flare lures nearby anomalies!'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

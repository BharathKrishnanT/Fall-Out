import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Disc3, Lock, Volume2, VolumeX, X } from 'lucide-react';
import { LORE_ENTRIES, type LoreEntry } from '../game/lore';
import { CassetteTapeDeck, type CassetteProgressTelemetry } from '../game/audio';

interface LoreArchiveModalProps {
  unlockedLoreIds: string[];
  onClose: () => void;
}

function formatTapeSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const LoreArchiveModal: React.FC<LoreArchiveModalProps> = ({ unlockedLoreIds, onClose }) => {
  const unlockedSet = new Set(unlockedLoreIds);
  const firstUnlocked = LORE_ENTRIES.find((e) => unlockedSet.has(e.id)) ?? LORE_ENTRIES[0];
  const [selectedId, setSelectedId] = useState<string>(firstUnlocked.id);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [tapeTelemetry, setTapeTelemetry] = useState<CassetteProgressTelemetry>({
    progressPct: 0,
    elapsedSec: 0,
    estimatedTotalSec: 12,
    vuLevel: 0,
  });
  const deckRef = useRef<CassetteTapeDeck | null>(null);

  const selected: LoreEntry = LORE_ENTRIES.find((e) => e.id === selectedId) ?? LORE_ENTRIES[0];
  const isSelectedUnlocked = unlockedSet.has(selected.id);

  const stopDeck = () => {
    deckRef.current?.stop();
    setPlayingId(null);
    setTapeTelemetry((prev) => ({ ...prev, vuLevel: 0 }));
  };

  useEffect(() => {
    deckRef.current = new CassetteTapeDeck();
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        deckRef.current?.stop();
        setPlayingId(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      deckRef.current?.stop();
      deckRef.current = null;
    };
  }, [onClose]);

  const handleTogglePlayCassette = (entry: LoreEntry) => {
    const deck = deckRef.current;
    if (!deck) return;
    if (playingId === entry.id) {
      stopDeck();
      return;
    }
    setPlayingId(entry.id);
    setTapeTelemetry({ progressPct: 0, elapsedSec: 0, estimatedTotalSec: 12, vuLevel: 0.4 });
    deck.play(
      `${entry.title}. ${entry.author}. ${entry.transcript}`,
      () => {
        setPlayingId((cur) => (cur === entry.id ? null : cur));
      },
      (telemetry) => {
        setTapeTelemetry(telemetry);
      },
    );
  };

  const isPlayingSelected = playingId === selected.id;
  const transcriptWords = selected.transcript.split(/\s+/);
  const spokenWordCut = isPlayingSelected
    ? Math.max(1, Math.min(transcriptWords.length, Math.round((tapeTelemetry.progressPct / 100) * transcriptWords.length)))
    : 0;

  return (
    <div
      data-testid="lore-archive-modal"
      className="fixed inset-0 z-40 bg-[#07090a]/90 flex items-center justify-center p-4 safe-area-inset"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pripyat Sector 4 Lore Archive"
        className="w-full max-w-4xl max-h-[86vh] bg-[#101415] border border-white/15 rounded-sm flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#d49b2a]" />
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-[#f2f4ef]">
                Pripyat Sector 4 Field Archive
              </h2>
              <p className="text-xs font-mono-tech text-[#9ea5a0]">
                Recovered {unlockedLoreIds.length} / {LORE_ENTRIES.length} Scientist Notes &amp; Analog Cassette Logs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopDeck();
              onClose();
            }}
            aria-label="Close Lore Archive"
            className="w-9 h-9 flex items-center justify-center bg-[#181c1e] hover:bg-[#23292c] border border-white/12 text-[#d5dad6] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-column Soviet Dossier Viewer */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-white/10">
          {/* Index List */}
          <div className="md:col-span-5 p-3 space-y-1.5 bg-[#0c1011]">
            {LORE_ENTRIES.map((entry) => {
              const unlocked = unlockedSet.has(entry.id);
              const active = entry.id === selected.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    stopDeck();
                    setSelectedId(entry.id);
                    setTapeTelemetry({ progressPct: 0, elapsedSec: 0, estimatedTotalSec: 12, vuLevel: 0 });
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-sm border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1b2224] border-[#d49b2a]/70'
                      : 'bg-[#121617] border-white/5 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech">
                    <span className={unlocked ? (entry.category === 'cassette' ? 'text-[#38bdf8]' : 'text-[#d49b2a]') : 'text-[#6c736e]'}>
                      {entry.code}
                    </span>
                    {unlocked ? (
                      entry.category === 'cassette' ? (
                        <Disc3 className="w-3.5 h-3.5 text-[#38bdf8]" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 text-[#d49b2a]" />
                      )
                    ) : (
                      <Lock className="w-3 h-3 text-[#6c736e]" />
                    )}
                  </div>
                  <div className={`text-xs font-semibold mt-0.5 truncate ${unlocked ? 'text-[#eef0ec]' : 'text-[#767d78]'}`}>
                    {unlocked ? entry.title : 'CLASSIFIED — UNRECOVERED'}
                  </div>
                  <div className="text-[10px] text-[#858c87] truncate">
                    Location: {entry.locationHint}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Reading / Analog Cassette Deck Pane */}
          <div className="md:col-span-7 p-6 flex flex-col justify-between bg-[#111516]">
            {isSelectedUnlocked ? (
              <div className="space-y-4">
                <div className="border-b border-white/10 pb-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs text-[#d49b2a]">{selected.code}</span>
                    <span className="font-mono-tech text-[11px] text-[#8d9590]">{selected.timestamp}</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#f2f4ef]">{selected.title}</h3>
                  <div className="text-xs text-[#9ea5a0]">
                    Author: <span className="text-[#dce0dc]">{selected.author}</span> · Found near{' '}
                    <span className="text-[#d49b2a]">{selected.locationHint}</span>
                  </div>
                </div>

                {/* Diegetic Soviet MK-60 Analog Cassette Deck */}
                <div
                  data-testid="cassette-tape-deck"
                  className="bg-[#0b0e0f] border border-white/12 rounded-sm p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex items-center gap-2 shrink-0 px-2.5 py-1.5 bg-[#151a1c] border border-white/10 rounded-sm">
                        <svg
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          className={isPlayingSelected ? 'animate-[spin_2.2s_linear_infinite]' : ''}
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="9" fill="none" stroke="#d49b2a" strokeWidth="1.5" />
                          <circle cx="12" cy="12" r="3" fill="#d49b2a" />
                          <line x1="12" y1="3" x2="12" y2="9" stroke="#f2f4ef" strokeWidth="1.4" />
                          <line x1="12" y1="15" x2="12" y2="21" stroke="#f2f4ef" strokeWidth="1.4" />
                        </svg>
                        <svg
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          className={isPlayingSelected ? 'animate-[spin_2.2s_linear_infinite]' : ''}
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="9" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
                          <circle cx="12" cy="12" r="3" fill="#38bdf8" />
                          <line x1="3" y1="12" x2="9" y2="12" stroke="#f2f4ef" strokeWidth="1.4" />
                          <line x1="15" y1="12" x2="21" y2="12" stroke="#f2f4ef" strokeWidth="1.4" />
                        </svg>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-tech uppercase tracking-wider text-[#9ea5a0]">
                          ELEKTRONIKA-302 · MK-60 MAGNETIC TAPE
                        </div>
                        <div
                          className={`text-xs font-mono-tech font-semibold truncate ${
                            isPlayingSelected ? 'text-[#38bdf8]' : 'text-[#c9cfc9]'
                          }`}
                        >
                          {isPlayingSelected
                            ? `PLAYING · ${formatTapeSec(tapeTelemetry.elapsedSec)} / ${formatTapeSec(tapeTelemetry.estimatedTotalSec)} · HISS + WOW/FLUTTER`
                            : 'DECK READY · CLICK TO PLAY'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="cassette-play-btn"
                      onClick={() => handleTogglePlayCassette(selected)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono-tech font-semibold rounded-sm border shrink-0 transition-colors cursor-pointer ${
                        isPlayingSelected
                          ? 'bg-[#102d38] border-[#38bdf8] text-[#9be7ff]'
                          : 'bg-[#1a2023] hover:bg-[#242d31] border-white/15 text-[#eef0ec]'
                      }`}
                    >
                      {isPlayingSelected ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-[#38bdf8]" />
                          Stop
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-[#d49b2a]" />
                          Play Tape
                        </>
                      )}
                    </button>
                  </div>

                  {/* Live Analog VU Meter + Magnetic Tape Progress */}
                  <div className="flex items-center gap-3 pt-1 border-t border-white/8">
                    <div className="flex items-end gap-0.5 h-4 shrink-0" aria-label="Analog Tape VU Meter">
                      {[0.25, 0.45, 0.65, 0.85, 1.0, 0.8, 0.55, 0.35].map((scale, idx) => {
                        const activeHeight = isPlayingSelected
                          ? Math.max(20, Math.min(100, Math.round(tapeTelemetry.vuLevel * scale * 125)))
                          : 18;
                        const color = idx >= 6 ? 'bg-[#ef5348]' : idx >= 4 ? 'bg-[#d49b2a]' : 'bg-[#46c97d]';
                        return (
                          <div
                            key={idx}
                            className={`w-1 rounded-xs transition-all duration-100 ${isPlayingSelected ? color : 'bg-white/15'}`}
                            style={{ height: `${activeHeight}%` }}
                          />
                        );
                      })}
                    </div>
                    <div className="flex-1 h-1.5 bg-white/10 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-[#38bdf8] transition-all duration-150"
                        style={{ width: `${isPlayingSelected ? tapeTelemetry.progressPct : 0}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono-tech tabular-nums text-[#8e9691] shrink-0">
                      {isPlayingSelected ? `${Math.round(tapeTelemetry.progressPct)}%` : '00:00'}
                    </span>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[#dce1dd] font-serif bg-[#0b0e0f] border border-white/10 p-4 rounded-sm">
                  &ldquo;
                  {isPlayingSelected ? (
                    <>
                      <span className="text-[#fef08a]">{transcriptWords.slice(0, spokenWordCut).join(' ')}</span>
                      {spokenWordCut < transcriptWords.length ? (
                        <span className="text-[#9fa8a3]"> {transcriptWords.slice(spokenWordCut).join(' ')}</span>
                      ) : null}
                    </>
                  ) : (
                    selected.transcript
                  )}
                  &rdquo;
                </p>
              </div>
            ) : (
              <div className="my-auto text-center space-y-3 py-10">
                <Lock className="w-10 h-10 text-[#5d645f] mx-auto" />
                <div className="font-display text-xl font-bold text-[#c5cac4]">
                  {selected.code} — FILE SEALED
                </div>
                <p className="text-xs text-[#8f9792] max-w-sm mx-auto leading-relaxed">
                  Locate and collect this Pripyat field log inside Sector 4 near{' '}
                  <span className="text-[#d49b2a] font-semibold">{selected.locationHint}</span> to permanently
                  decrypt it in your Career Archive.
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-white/10 text-[11px] text-[#838b86]">
              Tip: Recovered Pripyat notes and cassette logs unlock permanently in your Career Profile and support full degraded-tape playback.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

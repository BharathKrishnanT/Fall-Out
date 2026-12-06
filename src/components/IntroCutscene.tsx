import React, { useEffect, useState } from 'react';
import { ChevronRight, FastForward } from 'lucide-react';
import type { EscapeMode } from '../game/types';
import { ESCAPE_MODE_INFO } from '../game/rules';
import { ASSET_PATHS } from '../game/world/textures';

interface IntroCutsceneProps {
  escapeMode: EscapeMode;
  onComplete: () => void;
}

export const IntroCutscene: React.FC<IntroCutsceneProps> = ({ escapeMode, onComplete }) => {
  const [sceneIndex, setSceneIndex] = useState(0);
  const route = ESCAPE_MODE_INFO[escapeMode];

  const scenes = [
    {
      image: ASSET_PATHS.cutsceneReactor,
      timestamp: 'APRIL 28, 1986 · 03:14 HRS · PRIPYAT SECTOR 4',
      headline: 'The Sarcophagus Breached',
      narration:
        'Forty-eight hours after the Reactor No. 4 explosion, backup diesel grids across Sector 4 collapsed. A massive secondary gamma pulse is building inside the core — in 12 minutes, acute radiation poisoning will overwhelm every operator left inside the perimeter.',
    },
    {
      image: ASSET_PATHS.cutsceneAnomaly,
      timestamp: 'CONTAINMENT LOG #09 · TURBINE CORRIDOR',
      headline: 'The Anomalous Stalker',
      narration:
        'Something emerged from the ionized Cherenkov steam beneath the melted core. It hunts flashlight beams and sprinting footsteps. Its strikes often leave operators bleeding and incapacitated rather than dead — keep Trauma First-Aid Kits ready to revive fallen teammates and Potassium Iodide to buy precious minutes.',
    },
    {
      image: ASSET_PATHS.cutsceneReactor,
      timestamp: `EVACUATION DIRECTIVE · ${route.zoneName.toUpperCase()}`,
      headline: `Extraction Objective: ${route.vehicleName}`,
      narration: `Restore all 3 Sector 4 power breakers, scavenge raw industrial parts across the storm-swept yard, and craft the 3 critical assemblies needed to launch the ${route.vehicleName}. Dynamic acid rain, fallout storms, and ash squalls will test your squad's visibility and radiation clock.`,
    },
  ];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (sceneIndex < scenes.length - 1) {
        setSceneIndex((i) => i + 1);
      } else {
        onComplete();
      }
    }, 9500);
    return () => window.clearTimeout(timer);
  }, [sceneIndex, scenes.length, onComplete]);

  const current = scenes[sceneIndex];

  return (
    <div className="fixed inset-0 z-30 bg-[#080a0b] flex flex-col justify-between overflow-hidden">
      {/* Full-bleed photorealistic documentary cutscene visual */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          key={sceneIndex}
          src={current.image}
          alt={current.headline}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-75 animate-cutscene-pan"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,10,11,0.72) 0%, rgba(8,10,11,0.18) 38%, rgba(8,10,11,0.94) 100%)',
          }}
        />
      </div>

      {/* Top Briefing Progress & Skip */}
      <div className="relative z-10 flex items-center justify-between px-8 py-6">
        <div className="flex items-center gap-3 text-xs font-mono-tech text-[#c79735]">
          <span>{current.timestamp}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#a4aaa5]">
            Briefing {sceneIndex + 1} / {scenes.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="flex items-center gap-2 px-4 py-2 bg-[#16191b] hover:bg-[#23282b] border border-white/15 text-xs font-semibold text-[#e6e8e4] rounded-sm transition-colors cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          Skip Briefing
        </button>
      </div>

      {/* Bottom Documentary Subtitle Narration */}
      <div className="relative z-10 w-full px-8 pb-10">
        <div className="max-w-3xl">
          <h2 className="font-display text-4xl md:text-5xl font-bold tracking-wide text-[#f2f4ef] mb-3">
            {current.headline}
          </h2>
          <p className="text-base md:text-lg leading-relaxed text-[#d4d8d4]">
            {current.narration}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            {scenes.map((_, i) => (
              <div
                key={i}
                className={`h-1 rounded-none transition-all ${
                  i === sceneIndex ? 'w-14 bg-[#d49b2a]' : i < sceneIndex ? 'w-7 bg-[#d49b2a]/50' : 'w-7 bg-white/20'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (sceneIndex < scenes.length - 1) {
                setSceneIndex((i) => i + 1);
              } else {
                onComplete();
              }
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-sm rounded-sm transition-colors cursor-pointer"
          >
            {sceneIndex < scenes.length - 1 ? 'Continue' : 'Deploy to Sector 4'}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

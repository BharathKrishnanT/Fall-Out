import type { EndingKind, EscapeMode } from './types';

export interface EndingCutsceneCaption {
  atProgress: number; // 0..1
  speaker: string;
  text: string;
}

export interface EndingCutsceneSpec {
  kind: EndingKind;
  outcome: 'victory' | 'gameover';
  durationSec: number;
  title: string;
  subtitle: string;
  accentHex: string;
  captions: EndingCutsceneCaption[];
}

export const ENDING_CUTSCENES: Record<EndingKind, EndingCutsceneSpec> = {
  victory_truck: {
    kind: 'victory_truck',
    outcome: 'victory',
    durationSec: 7.5,
    title: 'CONVOY BREAKOUT',
    subtitle: 'Shielded KAMAZ-4310 · West Motor Pool Exit',
    accentHex: '#d49b2a',
    captions: [
      {
        atProgress: 0.0,
        speaker: 'VEHICLE TELEMETRY',
        text: 'Lead-lined bulkhead sealed. High-pressure diesel injectors online — full throttle engaged.',
      },
      {
        atProgress: 0.34,
        speaker: 'SECTOR COMMS',
        text: 'KAMAZ-4310 smashing through the West Motor Pool perimeter barrier into open highway.',
      },
      {
        atProgress: 0.68,
        speaker: 'EVAC DISPATCH',
        text: 'Radiation dropping below lethal threshold. Exclusion Zone cleared — extraction confirmed.',
      },
    ],
  },
  victory_helicopter: {
    kind: 'victory_helicopter',
    outcome: 'victory',
    durationSec: 7.8,
    title: 'AIRLIFT EXTRACTION',
    subtitle: 'Mi-8 Evacuation Helicopter · East Helipad',
    accentHex: '#3ec2e0',
    captions: [
      {
        atProgress: 0.0,
        speaker: 'FLIGHT DECK',
        text: 'Twin kerosene turbines at 100% RPM. Main rotor collective pulling pitch — clearing helipad.',
      },
      {
        atProgress: 0.34,
        speaker: 'AIRBORNE EVAC',
        text: 'Banking hard over Reactor No. 4 Sarcophagus. Anomalies stranded below in the ash cloud.',
      },
      {
        atProgress: 0.68,
        speaker: 'EVAC DISPATCH',
        text: 'Climbing above the fallout ceiling. Course locked for Pripyat Forward Hospital.',
      },
    ],
  },
  victory_railway: {
    kind: 'victory_railway',
    outcome: 'victory',
    durationSec: 7.6,
    title: 'SUBTERRANEAN ESCAPE',
    subtitle: 'Armored Draisine Railcar · Tunnel D-4',
    accentHex: '#52d68a',
    captions: [
      {
        atProgress: 0.0,
        speaker: 'BREACH CHARGE',
        text: 'Thermite charge detonated. Tunnel D-4 reinforced blast doors forced wide open.',
      },
      {
        atProgress: 0.34,
        speaker: 'RAIL TRACTION',
        text: 'Copper drive coil surging at 600 volts. Armored railcar accelerating into the deep bunker.',
      },
      {
        atProgress: 0.68,
        speaker: 'EVAC DISPATCH',
        text: 'Subterranean concrete shielding holding. Leaving Reactor No. 4 miles behind.',
      },
    ],
  },
  gameover_creature: {
    kind: 'gameover_creature',
    outcome: 'gameover',
    durationSec: 6.2,
    title: 'CONTAINMENT LOST',
    subtitle: 'Overrun Inside Sector 4',
    accentHex: '#ef5348',
    captions: [
      {
        atProgress: 0.0,
        speaker: 'SUIT BIOMETRICS',
        text: 'Hazmat pressure seal ruptured. Severe trauma detected — operator immobilized.',
      },
      {
        atProgress: 0.42,
        speaker: 'PROXIMITY ALERT',
        text: 'Anomaly predator closing over downed visor beacon. Signal degrading rapidly.',
      },
      {
        atProgress: 0.74,
        speaker: 'SECTOR COMMS',
        text: 'Operator vital telemetry flatlined. Sector 4 remains sealed in blackout.',
      },
    ],
  },
  gameover_radiation: {
    kind: 'gameover_radiation',
    outcome: 'gameover',
    durationSec: 6.2,
    title: 'LETHAL EXPOSURE',
    subtitle: 'Acute Radiation Failure · Reactor No. 4',
    accentHex: '#e6a12e',
    captions: [
      {
        atProgress: 0.0,
        speaker: 'DP-5V DOSIMETER',
        text: 'Warning: 1,200+ Roentgen/hr saturation. Protective lead-lined suit integrity breached.',
      },
      {
        atProgress: 0.42,
        speaker: 'SUIT BIOMETRICS',
        text: 'Critical acute radiation sickness. Vision failing beneath the Reactor No. 4 plume.',
      },
      {
        atProgress: 0.74,
        speaker: 'SECTOR COMMS',
        text: 'Carrier wave lost in Cherenkov interference. No survivors recovered.',
      },
    ],
  },
};

export function resolveVictoryEndingKind(escapeMode: EscapeMode): EndingKind {
  if (escapeMode === 'helicopter') return 'victory_helicopter';
  if (escapeMode === 'railway') return 'victory_railway';
  return 'victory_truck';
}

export function resolveGameOverEndingKind(cause: 'radiation' | 'creature'): EndingKind {
  return cause === 'radiation' ? 'gameover_radiation' : 'gameover_creature';
}

export function isVictoryEnding(kind: EndingKind): boolean {
  return ENDING_CUTSCENES[kind].outcome === 'victory';
}

export function getActiveCutsceneCaption(kind: EndingKind, progress01: number): EndingCutsceneCaption {
  const spec = ENDING_CUTSCENES[kind];
  const clamped = Math.max(0, Math.min(1, progress01));
  let chosen = spec.captions[0];
  for (const cap of spec.captions) {
    if (clamped >= cap.atProgress) {
      chosen = cap;
    }
  }
  return chosen;
}

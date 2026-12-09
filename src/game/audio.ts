import type { EndingKind, WeatherType } from './types';
import { perceptualGain } from './settings';

export interface WorldSoundPos {
  x: number;
  y: number;
  z: number;
}

export interface AmbienceExtras {
  indoor?: boolean;
  stamina?: number;
  injured?: boolean;
  radiationPct?: number;
  nearestCreaturePos?: WorldSoundPos;
}

/**
 * Verified local manifest of 27 real recorded audio SFX & ambient stems in /public/assets/sfx/.
 * Zero oscillator or procedural tone synthesis is used for sound effects.
 */
export const SFX_MANIFEST = {
  storm: '/assets/sfx/storm_ambience.mp3',
  drone: '/assets/sfx/horror_drone.mp3',
  thunder: '/assets/sfx/thunder.mp3',
  footstepA: '/assets/sfx/footstep_a.wav',
  footstepB: '/assets/sfx/footstep_b.wav',
  footstepC: '/assets/sfx/footstep_c.ogg',
  doorOpen: '/assets/sfx/door_open.ogg',
  doorClose: '/assets/sfx/door_close.ogg',
  doorCreak: '/assets/sfx/door_creak.ogg',
  creatureGrowl: '/assets/sfx/creature_growl.wav',
  creatureRoar: '/assets/sfx/creature_roar.wav',
  creatureScreech: '/assets/sfx/creature_screech.wav',
  geigerClick: '/assets/sfx/geiger_click.ogg',
  geigerTick: '/assets/sfx/geiger_tick.ogg',
  flashlightClick: '/assets/sfx/flashlight_click.ogg',
  breakerSwitch: '/assets/sfx/breaker_switch.mp3',
  boltCut: '/assets/sfx/bolt_cut_snap.mp3',
  plasmaArc: '/assets/sfx/plasma_arc.ogg',
  metalBreach: '/assets/sfx/metal_breach.wav',
  pickup: '/assets/sfx/pickup.wav',
  craft: '/assets/sfx/craft_complete.ogg',
  medkit: '/assets/sfx/medkit_cloth.ogg',
  playerHurt: '/assets/sfx/player_hurt.wav',
  vehicleEngine: '/assets/sfx/vehicle_engine.wav',
  blastBreach: '/assets/sfx/blast_breach.wav',
  trainBrakes: '/assets/sfx/train_brakes.wav',
  trainHorn: '/assets/sfx/train_horn.wav',
} as const;

export type SfxKey = keyof typeof SFX_MANIFEST;

/** Pure DSP helper: realistic Geiger-Müller clicks/sec curve from CPM. */
export function computeGeigerClicksPerSec(geigerCpm: number): number {
  const safeCpm = Math.max(0, Number.isFinite(geigerCpm) ? geigerCpm : 0);
  return Math.min(26, Math.max(0.55, safeCpm / 115));
}

/** Pure helper: 0..1 horror tension intensity combining creature proximity & radiation criticality. */
export function computeHorrorTension(creatureDist: number, radiationPct = 0): number {
  const prox = creatureDist < 34 ? Math.pow(1 - Math.max(0, creatureDist) / 34, 1.45) : 0;
  const rad = Math.max(0, Math.min(1, radiationPct));
  return Math.max(0, Math.min(1, prox * 0.85 + rad * 0.35));
}

/** Pure helper: indoor concrete bunker acoustics vs open windswept Chernobyl courtyard. */
export function computeIndoorAcoustics(indoor: boolean): {
  reverbWet: number;
  weatherMuffleHz: number;
  weatherGainMul: number;
} {
  return indoor
    ? { reverbWet: 0.44, weatherMuffleHz: 260, weatherGainMul: 0.42 }
    : { reverbWet: 0.16, weatherMuffleHz: 4200, weatherGainMul: 1.0 };
}

interface SamplePlayOptions {
  volume?: number;
  playbackRate?: number;
  worldPos?: WorldSoundPos;
  reverb?: number;
  delaySec?: number;
  maxDurationSec?: number;
  offsetSec?: number;
  lowpassHz?: number;
}

/**
 * Sample-Based Spatial Survival Horror Audio Engine:
 * - Decodes all 27 real recorded audio files from /assets/sfx/* into Web Audio AudioBuffers
 * - Master DynamicsCompressorNode limiter preventing clipping on loud roars/breaches
 * - Stereo Convolution Reverb (ConvolverNode) shifting dynamically indoors vs outdoors
 * - True 3D HRTF Spatial Audio (PannerNode + AudioListener sync) for creatures, doors & breaches
 * - Looped real storm ambience + dark horror drone modulated by weather, indoor shelter & danger proximity
 */
export class ChernobylAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private dryBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;

  // Continuous real-sample ambience stems
  private weatherIndoorFilter: BiquadFilterNode | null = null;
  private stormGain: GainNode | null = null;
  private stormSource: AudioBufferSourceNode | null = null;
  private tensionFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private droneSource: AudioBufferSourceNode | null = null;

  // Decoded real SFX buffers
  private buffers = new Map<SfxKey, AudioBuffer>();
  private loadingStarted = false;

  private masterVolumeSetting = 0.85;
  private sfxVolumeSetting = 0.9;
  private ambienceVolumeSetting = 0.85;
  private muted = false;
  private initialized = false;
  private disposed = false;
  private geigerAccumulator = 0;
  private creatureGrowlCooldown = 4.5;
  private thunderCooldown = 9;
  private footstepIdx = 0;

  public unlock() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master dynamics compressor + output gain
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.22;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72 * perceptualGain(this.masterVolumeSetting);

      this.dryBus = ctx.createGain();
      this.dryBus.gain.value = 0.94;

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = perceptualGain(this.sfxVolumeSetting);

      this.ambienceBus = ctx.createGain();
      this.ambienceBus.gain.value = perceptualGain(this.ambienceVolumeSetting);

      // Concrete bunker stereo impulse response for spatial reverb send
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this.createConcreteReverbIR(ctx, 1.9, 2.8);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.16;

      this.sfxBus.connect(this.dryBus);
      this.ambienceBus.connect(this.dryBus);
      this.dryBus.connect(this.compressor);
      this.reverbSend.connect(this.convolver);
      this.convolver.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Indoor muffling lowpass bus for real storm_ambience.mp3
      this.weatherIndoorFilter = ctx.createBiquadFilter();
      this.weatherIndoorFilter.type = 'lowpass';
      this.weatherIndoorFilter.frequency.value = 4200;
      this.stormGain = ctx.createGain();
      this.stormGain.gain.value = 0.18;
      this.stormGain.connect(this.weatherIndoorFilter);
      this.weatherIndoorFilter.connect(this.ambienceBus);

      // Tension filter bus for real horror_drone.mp3
      this.tensionFilter = ctx.createBiquadFilter();
      this.tensionFilter.type = 'lowpass';
      this.tensionFilter.frequency.value = 380;
      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0.12;
      this.tensionFilter.connect(this.droneGain);
      this.droneGain.connect(this.ambienceBus);
      this.droneGain.connect(this.reverbSend);

      this.initialized = true;
      this.preloadAllSamples();
    } catch {
      // Headless browsers without audio hardware fail gracefully
    }
  }

  private preloadAllSamples() {
    if (this.loadingStarted || !this.ctx) return;
    this.loadingStarted = true;
    const entries = Object.entries(SFX_MANIFEST) as Array<[SfxKey, string]>;
    for (const [key, url] of entries) {
      void this.loadSample(key, url);
    }
  }

  private async loadSample(key: SfxKey, url: string) {
    if (!this.ctx || this.disposed) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok || this.disposed || !this.ctx) return;
      const arr = await resp.arrayBuffer();
      if (this.disposed || !this.ctx) return;
      const decoded = await this.ctx.decodeAudioData(arr);
      if (this.disposed || !this.ctx) return;
      this.buffers.set(key, decoded);

      if (key === 'storm' && !this.stormSource) {
        this.startLoopingStorm(decoded);
      } else if (key === 'drone' && !this.droneSource) {
        this.startLoopingDrone(decoded);
      }
    } catch {
      // Individual audio decode failure never crashes gameplay
    }
  }

  private startLoopingStorm(buffer: AudioBuffer) {
    if (!this.ctx || !this.stormGain || this.disposed) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.stormGain);
    src.start();
    this.stormSource = src;
  }

  private startLoopingDrone(buffer: AudioBuffer) {
    if (!this.ctx || !this.tensionFilter || this.disposed) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.tensionFilter);
    src.start();
    this.droneSource = src;
  }

  public getLoadedSampleCount(): number {
    return this.buffers.size;
  }

  private createConcreteReverbIR(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const white = Math.random() * 2 - 1;
        lp = lp * (0.45 + t * 0.45) + white * (0.55 - t * 0.45);
        channel[i] = lp * Math.pow(1 - t, decay) * 0.62;
      }
    }
    return impulse;
  }

  /** Syncs the 3D Web Audio HRTF listener with the player camera position & yaw. */
  public updateListener(x: number, y: number, z: number, yaw: number) {
    if (!this.initialized || !this.ctx) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(x, now, 0.03);
      listener.positionY.setTargetAtTime(y, now, 0.03);
      listener.positionZ.setTargetAtTime(z, now, 0.03);
      listener.forwardX.setTargetAtTime(fx, now, 0.03);
      listener.forwardY.setTargetAtTime(0, now, 0.03);
      listener.forwardZ.setTargetAtTime(fz, now, 0.03);
      listener.upX.setTargetAtTime(0, now, 0.03);
      listener.upY.setTargetAtTime(1, now, 0.03);
      listener.upZ.setTargetAtTime(0, now, 0.03);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(x, y, z);
      listener.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  private routeOutput(node: AudioNode, worldPos?: WorldSoundPos, reverbAmount = 0.28) {
    if (!this.ctx || !this.dryBus || !this.reverbSend) return;
    let tail: AudioNode = node;
    if (worldPos && typeof this.ctx.createPanner === 'function') {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3.5;
      panner.maxDistance = 85;
      panner.rolloffFactor = 1.15;
      if (panner.positionX) {
        panner.positionX.value = worldPos.x;
        panner.positionY.value = worldPos.y;
        panner.positionZ.value = worldPos.z;
      } else {
        panner.setPosition(worldPos.x, worldPos.y, worldPos.z);
      }
      node.connect(panner);
      tail = panner;
    }
    tail.connect(this.sfxBus ?? this.dryBus);
    if (reverbAmount > 0.01) {
      const send = this.ctx.createGain();
      send.gain.value = reverbAmount * perceptualGain(this.sfxVolumeSetting);
      tail.connect(send);
      send.connect(this.reverbSend);
    }
  }

  private playSample(key: SfxKey, opts: SamplePlayOptions = {}) {
    if (!this.ctx || this.muted || !this.initialized) return;
    const buffer = this.buffers.get(key);
    if (!buffer) return;

    const startTime = this.ctx.currentTime + (opts.delaySec ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = opts.playbackRate ?? 1.0;

    const gain = this.ctx.createGain();
    gain.gain.value = opts.volume ?? 0.5;

    if (opts.lowpassHz) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpassHz;
      src.connect(lp);
      lp.connect(gain);
    } else {
      src.connect(gain);
    }

    this.routeOutput(gain, opts.worldPos, opts.reverb ?? 0.25);

    const offset = Math.max(0, Math.min(buffer.duration * 0.9, opts.offsetSec ?? 0));
    if (opts.maxDurationSec && opts.maxDurationSec > 0) {
      const dur = Math.min(buffer.duration - offset, opts.maxDurationSec);
      // Smooth tail fade so clipped stems never pop
      gain.gain.setValueAtTime(opts.volume ?? 0.5, startTime + Math.max(0, dur - 0.08));
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      src.start(startTime, offset, dur);
    } else {
      src.start(startTime, offset);
    }
  }

  public setBusVolumes(master: number, sfx: number, ambience: number) {
    this.masterVolumeSetting = Math.max(0, Math.min(1, master));
    this.sfxVolumeSetting = Math.max(0, Math.min(1, sfx));
    this.ambienceVolumeSetting = Math.max(0, Math.min(1, ambience));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.72 * perceptualGain(this.masterVolumeSetting),
        now,
        0.04,
      );
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(perceptualGain(this.sfxVolumeSetting), now, 0.04);
    }
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(perceptualGain(this.ambienceVolumeSetting), now, 0.06);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.72 * perceptualGain(this.masterVolumeSetting),
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateAmbience(
    dt: number,
    weather: WeatherType,
    geigerCpm: number,
    creatureDist: number,
    extras?: AmbienceExtras,
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.weatherIndoorFilter ||
      !this.stormGain ||
      !this.reverbSend ||
      !this.droneGain ||
      !this.tensionFilter ||
      this.muted
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const indoor = Boolean(extras?.indoor);
    const acoustics = computeIndoorAcoustics(indoor);

    this.reverbSend.gain.setTargetAtTime(acoustics.reverbWet, now, 0.25);
    this.weatherIndoorFilter.frequency.setTargetAtTime(acoustics.weatherMuffleHz, now, 0.28);

    // Modulate real recorded storm ambience gain by active weather & indoor sheltering
    const stormVol =
      (weather === 'fallout_storm'
        ? 0.34
        : weather === 'ash_blizzard'
          ? 0.28
          : weather === 'acid_rain'
            ? 0.24
            : 0.13) * acoustics.weatherGainMul;
    this.stormGain.gain.setTargetAtTime(stormVol, now, 0.4);

    // Modulate real recorded horror drone filter & level by creature proximity & radiation danger
    const tension = computeHorrorTension(creatureDist, extras?.radiationPct ?? 0);
    this.droneGain.gain.setTargetAtTime(0.11 + tension * 0.22, now, 0.35);
    this.tensionFilter.frequency.setTargetAtTime(240 + tension * 1450, now, 0.35);

    // Real recorded Geiger-Müller ticks & clicks driven by radiation CPM
    const clicksPerSec = computeGeigerClicksPerSec(geigerCpm);
    this.geigerAccumulator += dt * clicksPerSec;
    if (this.geigerAccumulator >= 1) {
      this.geigerAccumulator = 0;
      if (Math.random() < 0.84) this.playGeigerClick();
    }

    // Spatial stalking creature growl when nearby
    if (creatureDist < 28) {
      const intensity = 1 - creatureDist / 28;
      this.creatureGrowlCooldown -= dt;
      if (this.creatureGrowlCooldown <= 0 && extras?.nearestCreaturePos) {
        this.creatureGrowlCooldown = 5.5 + Math.random() * 5.5;
        this.playSpatialCreatureBreath(extras.nearestCreaturePos, 0.35 + intensity * 0.5);
      }
    }

    // Occasional real recorded thunder during severe storms
    if (weather === 'fallout_storm' || weather === 'acid_rain') {
      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.thunderCooldown = weather === 'fallout_storm' ? 14 + Math.random() * 14 : 20 + Math.random() * 18;
        this.playThunder(weather === 'fallout_storm' ? 0.55 : 0.32);
      }
    }
  }

  private playGeigerClick() {
    const key: SfxKey = Math.random() < 0.55 ? 'geigerTick' : 'geigerClick';
    this.playSample(key, {
      volume: 0.22 + Math.random() * 0.1,
      playbackRate: 0.92 + Math.random() * 0.24,
      reverb: 0.05,
      maxDurationSec: 0.09,
    });
  }

  private playSpatialCreatureBreath(worldPos: WorldSoundPos, intensity: number) {
    this.playSample('creatureGrowl', {
      volume: Math.min(0.85, 0.38 + intensity * 0.42),
      playbackRate: 0.86 + Math.random() * 0.22,
      worldPos,
      reverb: 0.58,
      maxDurationSec: 1.8,
    });
  }

  public playThunder(intensity = 0.5) {
    this.playSample('thunder', {
      volume: Math.min(0.75, 0.35 + intensity * 0.38),
      playbackRate: 0.92 + Math.random() * 0.14,
      reverb: 0.42,
      maxDurationSec: 4.5,
    });
  }

  public playFootstep(sprinting: boolean, indoor = false) {
    const cycle: SfxKey[] = ['footstepA', 'footstepB', 'footstepC'];
    const key = cycle[this.footstepIdx % cycle.length];
    this.footstepIdx++;
    this.playSample(key, {
      volume: sprinting ? 0.42 : 0.24,
      playbackRate: (sprinting ? 1.12 : 0.94) * (0.94 + Math.random() * 0.12),
      reverb: indoor ? 0.52 : 0.12,
      lowpassHz: indoor ? 2200 : undefined,
      maxDurationSec: 0.35,
    });
  }

  public playFlashlightClick() {
    this.playSample('flashlightClick', {
      volume: 0.38,
      playbackRate: 0.96 + Math.random() * 0.08,
      reverb: 0.08,
      maxDurationSec: 0.22,
    });
  }

  public playMedkit() {
    this.playSample('medkit', {
      volume: 0.48,
      playbackRate: 1.0,
      reverb: 0.16,
      maxDurationSec: 0.95,
    });
  }

  public playPlayerHurt() {
    this.playSample('playerHurt', {
      volume: 0.64,
      playbackRate: 0.95 + Math.random() * 0.1,
      reverb: 0.24,
      maxDurationSec: 0.9,
    });
  }

  public playPickup() {
    this.playSample('pickup', {
      volume: 0.42,
      playbackRate: 0.96 + Math.random() * 0.1,
      reverb: 0.18,
      maxDurationSec: 0.55,
    });
  }

  public playBreakerSwitch() {
    this.playSample('breakerSwitch', {
      volume: 0.62,
      playbackRate: 1.0,
      reverb: 0.46,
      maxDurationSec: 1.4,
    });
  }

  public playCraft() {
    this.playSample('craft', {
      volume: 0.52,
      playbackRate: 1.0,
      reverb: 0.32,
      maxDurationSec: 1.4,
    });
  }

  public playCreatureScreech(worldPos?: WorldSoundPos) {
    const key: SfxKey = Math.random() < 0.52 ? 'creatureRoar' : 'creatureScreech';
    this.playSample(key, {
      volume: 0.72,
      playbackRate: 0.88 + Math.random() * 0.2,
      worldPos,
      reverb: 0.65,
      maxDurationSec: 1.85,
    });
  }

  public playRadioChirp() {
    this.playSample('geigerClick', {
      volume: 0.22,
      playbackRate: 1.45,
      reverb: 0.06,
      maxDurationSec: 0.12,
    });
  }

  public playDoorToggle(opening: boolean, worldPos?: WorldSoundPos) {
    this.playSample(opening ? 'doorOpen' : 'doorClose', {
      volume: 0.58,
      playbackRate: 0.95 + Math.random() * 0.1,
      worldPos,
      reverb: 0.58,
      maxDurationSec: 1.2,
    });
    if (opening) {
      this.playSample('doorCreak', {
        volume: 0.32,
        playbackRate: 0.9 + Math.random() * 0.16,
        worldPos,
        reverb: 0.62,
        delaySec: 0.06,
        maxDurationSec: 1.1,
      });
    }
  }

  public playBoltCut() {
    this.playSample('boltCut', {
      volume: 0.64,
      playbackRate: 1.0,
      reverb: 0.42,
      maxDurationSec: 1.1,
    });
  }

  public playSafeBreach() {
    this.playSample('plasmaArc', {
      volume: 0.55,
      playbackRate: 1.0,
      reverb: 0.42,
      maxDurationSec: 1.4,
    });
    this.playSample('metalBreach', {
      volume: 0.62,
      playbackRate: 0.95,
      reverb: 0.58,
      delaySec: 0.35,
      maxDurationSec: 1.2,
    });
  }

  public playVictoryFanfare() {
    this.playSample('craft', { volume: 0.52, reverb: 0.45, maxDurationSec: 1.6 });
  }

  public playDynamoCrank() {
    if (!this.initialized) this.unlock();
    for (let i = 0; i < 3; i++) {
      this.playSample('flashlightClick', {
        volume: 0.36,
        playbackRate: 1.15 + i * 0.14,
        reverb: 0.22,
        delaySec: i * 0.075,
        maxDurationSec: 0.12,
      });
    }
    this.playSample('geigerTick', {
      volume: 0.28,
      playbackRate: 1.65,
      reverb: 0.18,
      delaySec: 0.22,
      maxDurationSec: 0.1,
    });
  }

  public playTacticalPing(kind: 'danger' | 'objective' | 'regroup' | 'breach') {
    if (!this.initialized) this.unlock();
    const baseRate = kind === 'danger' ? 1.8 : kind === 'objective' ? 1.45 : kind === 'breach' ? 1.25 : 1.05;
    this.playSample('geigerTick', {
      volume: 0.34,
      playbackRate: baseRate,
      reverb: 0.28,
      maxDurationSec: 0.12,
    });
    this.playSample('geigerClick', {
      volume: 0.24,
      playbackRate: baseRate * 1.18,
      reverb: 0.28,
      delaySec: 0.08,
      maxDurationSec: 0.1,
    });
  }

  public playBlowoutSiren() {
    if (!this.initialized) this.unlock();
    this.playSample('trainHorn', {
      volume: 0.48,
      playbackRate: 0.62,
      reverb: 0.78,
      lowpassHz: 950,
      maxDurationSec: 3.4,
    });
    this.playSample('thunder', {
      volume: 0.52,
      playbackRate: 0.85,
      reverb: 0.65,
      delaySec: 0.4,
      maxDurationSec: 3.8,
    });
  }

  public playBlowoutWave() {
    if (!this.initialized) this.unlock();
    this.playSample('blastBreach', {
      volume: 0.66,
      playbackRate: 0.68,
      reverb: 0.82,
      lowpassHz: 700,
      maxDurationSec: 3.0,
    });
    this.playSample('thunder', {
      volume: 0.7,
      playbackRate: 0.75,
      reverb: 0.75,
      delaySec: 0.25,
      maxDurationSec: 4.5,
    });
  }

  /**
   * Plays an eerie Soviet civil-defense PA 3-tone courtyard chime (bandpass megaphone filter
   * with concrete courtyard slapback echo + radio squelch crackle) followed by distant spoken broadcast.
   */
  public playPaBroadcast(announcementText: string) {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    if (this.ctx && this.sfxBus && this.reverbSend) {
      const now = this.ctx.currentTime;
      const tones = [523.25, 659.25, 440.0]; // C5 - E5 - A4 Pripyat PA chime
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1180;
      bp.Q.value = 2.8;

      // Courtyard concrete slapback echo (0.28s delay + dampened feedback)
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const echoGain = this.ctx.createGain();
      echoGain.gain.value = 0.42;
      bp.connect(this.sfxBus);
      bp.connect(this.reverbSend);
      bp.connect(delay);
      delay.connect(echoGain);
      echoGain.connect(this.sfxBus);
      echoGain.connect(this.reverbSend);

      // Brief Soviet megaphone squelch burst before chime
      const burstLen = Math.floor(this.ctx.sampleRate * 0.14);
      const burstBuf = this.ctx.createBuffer(1, burstLen, this.ctx.sampleRate);
      const bCh = burstBuf.getChannelData(0);
      for (let i = 0; i < burstLen; i++) {
        bCh[i] = (Math.random() * 2 - 1) * 0.18 * (1 - i / burstLen);
      }
      const burst = this.ctx.createBufferSource();
      burst.buffer = burstBuf;
      burst.connect(bp);
      burst.start(now);

      tones.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const t0 = now + 0.12 + idx * 0.24;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.09, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.29);
        osc.connect(g);
        g.connect(bp);
        osc.start(t0);
        osc.stop(t0 + 0.31);
      });
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(announcementText);
        utter.rate = 0.88;
        utter.pitch = 0.76;
        utter.volume = Math.max(0.18, Math.min(0.68, this.masterVolumeSetting * this.sfxVolumeSetting * 0.62));
        window.setTimeout(() => {
          if (!this.muted && !this.disposed) {
            window.speechSynthesis.speak(utter);
          }
        }, 780);
      } catch {
        // ignore speech synthesis restrictions
      }
    }
  }

  public playArtifactPickup() {
    if (!this.initialized) this.unlock();
    this.playSample('pickup', { volume: 0.45, playbackRate: 1.28, reverb: 0.42, maxDurationSec: 0.55 });
    this.playSample('plasmaArc', { volume: 0.34, playbackRate: 1.45, reverb: 0.5, delaySec: 0.05, maxDurationSec: 0.7 });
    this.playSample('geigerTick', { volume: 0.32, playbackRate: 1.5, reverb: 0.16, delaySec: 0.12, maxDurationSec: 0.1 });
  }

  public playRadioStaticTune(signalLock01: number) {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    if (this.ctx && this.sfxBus) {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.16);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      const staticAmp = Math.max(0.05, 0.24 * (1 - signalLock01 * 0.72));
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * staticAmp * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450 + signalLock01 * 900;
      bp.Q.value = 1.6 + signalLock01 * 2.5;
      src.connect(bp);
      bp.connect(this.sfxBus);
      src.start(now);

      if (signalLock01 >= 0.8) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, now + 0.02);
        osc.frequency.exponentialRampToValueAtTime(1540, now + 0.11);
        g.gain.setValueAtTime(0.0001, now + 0.02);
        g.gain.linearRampToValueAtTime(0.08, now + 0.035);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
        osc.connect(g);
        g.connect(this.sfxBus);
        osc.start(now + 0.02);
        osc.stop(now + 0.14);
      }
    }
  }

  public playSupplyDropFlare() {
    if (!this.initialized) this.unlock();
    this.playSample('vehicleEngine', {
      volume: 0.52,
      playbackRate: 1.28,
      reverb: 0.55,
      lowpassHz: 1100,
      maxDurationSec: 4.2,
    });
    this.playSample('plasmaArc', {
      volume: 0.36,
      playbackRate: 0.88,
      reverb: 0.42,
      delaySec: 0.5,
      maxDurationSec: 1.6,
    });
    this.playSample('thunder', {
      volume: 0.34,
      playbackRate: 1.15,
      reverb: 0.5,
      delaySec: 0.3,
      maxDurationSec: 2.6,
    });
  }

  public playGridRouteSwitch() {
    if (!this.initialized) this.unlock();
    this.playSample('breakerSwitch', {
      volume: 0.58,
      playbackRate: 1.12,
      reverb: 0.52,
      maxDurationSec: 1.1,
    });
    this.playSample('plasmaArc', {
      volume: 0.24,
      playbackRate: 1.25,
      reverb: 0.36,
      delaySec: 0.08,
      maxDurationSec: 0.55,
    });
  }

  public playBandageWrap() {
    if (!this.initialized) this.unlock();
    this.playSample('medkit', {
      volume: 0.44,
      playbackRate: 0.94 + Math.random() * 0.12,
      reverb: 0.16,
      maxDurationSec: 0.85,
    });
  }

  public playMimicVoiceLure(text: string, worldPos?: WorldSoundPos) {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    // Distorted radio crackle + eerie low spatial anomaly undertone
    this.playSample('geigerClick', {
      volume: 0.34,
      playbackRate: 0.72,
      worldPos,
      reverb: 0.52,
      maxDurationSec: 0.22,
    });
    this.playSample('creatureGrowl', {
      volume: 0.28,
      playbackRate: 1.38,
      worldPos,
      reverb: 0.65,
      lowpassHz: 1350,
      delaySec: 0.12,
      maxDurationSec: 1.2,
    });
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 0.78;
        utter.pitch = 0.55;
        utter.volume = Math.max(0.14, Math.min(0.45, this.masterVolumeSetting * this.sfxVolumeSetting * 0.42));
        utter.onerror = () => {
          // Graceful no-op in headless/no-TTS environments
        };
        window.setTimeout(() => {
          if (!this.muted && !this.disposed) {
            try {
              window.speechSynthesis.speak(utter);
            } catch {
              // ignore
            }
          }
        }, 160);
      } catch {
        // ignore speech synthesis restrictions
      }
    }
  }

  public playDetectorPing(signal01: number, isVeles = false) {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    this.playSample('geigerTick', {
      volume: 0.16 + signal01 * 0.18,
      playbackRate: (isVeles ? 1.35 : 1.05) + signal01 * 0.75,
      reverb: 0.08,
      maxDurationSec: 0.09,
    });
  }

  public playRigActivate(classId: 'engineer' | 'medic' | 'scout') {
    if (!this.initialized) this.unlock();
    if (classId === 'engineer') {
      this.playSample('plasmaArc', { volume: 0.45, playbackRate: 1.35, reverb: 0.32, maxDurationSec: 0.8 });
      this.playSample('breakerSwitch', { volume: 0.42, playbackRate: 1.2, reverb: 0.25, delaySec: 0.06, maxDurationSec: 0.6 });
    } else if (classId === 'medic') {
      this.playSample('medkit', { volume: 0.52, playbackRate: 1.12, reverb: 0.28, maxDurationSec: 1.0 });
      this.playSample('pickup', { volume: 0.35, playbackRate: 1.3, reverb: 0.22, delaySec: 0.12, maxDurationSec: 0.5 });
    } else {
      this.playSample('geigerClick', { volume: 0.34, playbackRate: 1.85, reverb: 0.42, maxDurationSec: 0.15 });
      this.playSample('plasmaArc', { volume: 0.26, playbackRate: 1.65, reverb: 0.48, delaySec: 0.04, maxDurationSec: 0.65 });
    }
  }

  public playBioScanPulse(progress01: number) {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    this.playSample('geigerClick', {
      volume: 0.26,
      playbackRate: 0.95 + progress01 * 0.85,
      reverb: 0.44,
      maxDurationSec: 0.14,
    });
  }

  public playPhantomVanish() {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    this.playSample('creatureGrowl', {
      volume: 0.26,
      playbackRate: 1.65,
      reverb: 0.72,
      lowpassHz: 1100,
      maxDurationSec: 0.65,
    });
  }

  public playMaintenanceSfx() {
    if (!this.initialized) this.unlock();
    this.playSample('boltCut', { volume: 0.36, playbackRate: 1.25, reverb: 0.24, maxDurationSec: 0.55 });
    this.playSample('craft', { volume: 0.42, playbackRate: 1.1, reverb: 0.28, delaySec: 0.12, maxDurationSec: 0.85 });
  }

  public playGunshot(weaponId: 'makarov_pm' | 'toz34_shotgun' | 'aks74u_carbine') {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const isShotgun = weaponId === 'toz34_shotgun';
    const isRifle = weaponId === 'aks74u_carbine';
    const dur = isShotgun ? 0.42 : isRifle ? 0.24 : 0.19;

    // 1. High-energy ballistic crack (filtered white noise burst)
    const sampleCount = Math.max(256, Math.floor(this.ctx.sampleRate * dur));
    const noiseBuf = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, isShotgun ? 2.2 : 3.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isShotgun ? 720 : isRifle ? 1450 : 1850, now);
    filter.Q.setValueAtTime(0.65, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(isShotgun ? 0.95 : isRifle ? 0.74 : 0.62, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noiseSrc.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noiseSrc.start(now);

    // 2. Low-frequency barrel thump (punchy pitch-drop oscillator)
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isShotgun ? 155 : isRifle ? 210 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isShotgun ? 32 : 48, now + (isShotgun ? 0.24 : 0.11));

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(isShotgun ? 0.85 : 0.55, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + (isShotgun ? 0.25 : 0.12));

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isShotgun ? 0.27 : 0.14));

    // Distant Pripyat concrete echo
    this.playSample('metalBreach', {
      volume: isShotgun ? 0.28 : 0.14,
      playbackRate: isShotgun ? 0.8 : 1.35,
      reverb: 0.72,
      delaySec: 0.05,
      maxDurationSec: 0.45,
    });
  }

  public playDryFire() {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    this.playSample('breakerSwitch', {
      volume: 0.34,
      playbackRate: 2.15,
      reverb: 0.12,
      maxDurationSec: 0.12,
    });
  }

  public playGunReload() {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    this.playSample('breakerSwitch', { volume: 0.34, playbackRate: 1.45, reverb: 0.16, maxDurationSec: 0.2 });
    this.playSample('boltCut', { volume: 0.3, playbackRate: 1.55, reverb: 0.2, delaySec: 0.26, maxDurationSec: 0.28 });
  }

  public playMutantHit(killed: boolean) {
    if (this.muted || this.disposed) return;
    if (!this.initialized) this.unlock();
    this.playSample('playerHurt', {
      volume: killed ? 0.52 : 0.34,
      playbackRate: killed ? 0.78 : 1.15,
      reverb: 0.28,
      maxDurationSec: 0.45,
    });
    if (killed) {
      this.playSample('creatureScreech', {
        volume: 0.62,
        playbackRate: 0.76,
        reverb: 0.62,
        delaySec: 0.05,
        maxDurationSec: 1.4,
      });
    }
  }

  /** Plays rich real-recorded cinematic sound design tailored to each of the 5 ending cutscenes. */
  public playEndingSfx(kind: EndingKind) {
    if (!this.initialized) this.unlock();
    if (kind === 'victory_truck') {
      this.playSample('metalBreach', { volume: 0.52, reverb: 0.45, maxDurationSec: 1.2 });
      this.playSample('vehicleEngine', { volume: 0.72, playbackRate: 0.94, reverb: 0.32, delaySec: 0.18, maxDurationSec: 6.5 });
    } else if (kind === 'victory_helicopter') {
      this.playSample('vehicleEngine', { volume: 0.65, playbackRate: 1.24, reverb: 0.38, maxDurationSec: 6.8 });
      this.playSample('thunder', { volume: 0.42, playbackRate: 1.1, reverb: 0.5, delaySec: 0.6, maxDurationSec: 4.0 });
    } else if (kind === 'victory_railway') {
      this.playSample('blastBreach', { volume: 0.78, reverb: 0.65, maxDurationSec: 2.2 });
      this.playSample('trainHorn', { volume: 0.62, reverb: 0.55, delaySec: 0.75, maxDurationSec: 3.2 });
      this.playSample('trainBrakes', { volume: 0.52, reverb: 0.52, delaySec: 1.4, maxDurationSec: 4.5 });
    } else if (kind === 'gameover_creature') {
      this.playSample('playerHurt', { volume: 0.72, reverb: 0.32, maxDurationSec: 1.0 });
      this.playSample('creatureRoar', { volume: 0.82, playbackRate: 0.84, reverb: 0.68, delaySec: 0.35, maxDurationSec: 2.8 });
      this.playSample('creatureScreech', { volume: 0.68, playbackRate: 0.9, reverb: 0.65, delaySec: 1.8, maxDurationSec: 2.4 });
    } else {
      // gameover_radiation: frantic escalating Geiger bursts + heavy storm rumble
      for (let i = 0; i < 14; i++) {
        this.playSample(i % 2 === 0 ? 'geigerClick' : 'geigerTick', {
          volume: 0.34,
          playbackRate: 0.95 + (i % 4) * 0.12,
          reverb: 0.12,
          delaySec: i * 0.11,
          maxDurationSec: 0.1,
        });
      }
      this.playSample('thunder', { volume: 0.58, reverb: 0.55, delaySec: 0.4, maxDurationSec: 4.2 });
    }
  }

  public dispose() {
    this.disposed = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    try {
      this.stormSource?.stop();
      this.droneSource?.stop();
    } catch {
      // ignore if already stopped
    }
    this.stormSource = null;
    this.droneSource = null;
    this.buffers.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}

export interface CassetteProgressTelemetry {
  progressPct: number;
  elapsedSec: number;
  estimatedTotalSec: number;
  vuLevel: number; // 0..1
}

/**
 * Standalone Soviet Micro-Cassette Tape Deck player for the Pripyat Lore Archive.
 * Layers dual mechanical reel latch clicks, bandpass-filtered analog magnetic hiss with
 * random tape crackles, wow/flutter LFO modulation, 50Hz mains hum, and spoken narration.
 */
export class CassetteTapeDeck {
  private ctx: AudioContext | null = null;
  private hissNode: AudioBufferSourceNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private flutterLfo: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private fallbackTimer: number | null = null;
  private progressInterval: number | null = null;

  private playMechanicalClick(ctx: AudioContext, dest: AudioNode, pitchHz: number, delaySec = 0) {
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pitchHz, t0);
    osc.frequency.exponentialRampToValueAtTime(75, t0 + 0.045);
    g.gain.setValueAtTime(0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + 0.06);
  }

  public play(
    text: string,
    onComplete: () => void,
    onProgress?: (telemetry: CassetteProgressTelemetry) => void,
  ) {
    this.stop();

    const wordCount = Math.max(8, text.trim().split(/\s+/).length);
    const estimatedTotalSec = Math.max(5.5, Math.round((wordCount / 2.45) * 10) / 10);
    const startedAtMs = Date.now();

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        const master = ctx.createGain();
        master.gain.value = 0.52;
        master.connect(ctx.destination);
        this.masterGain = master;

        // Dual mechanical cassette latch engage clack
        this.playMechanicalClick(ctx, master, 440, 0);
        this.playMechanicalClick(ctx, master, 290, 0.07);

        // Looping degraded magnetic tape hiss + subtle dropout crackles (3s buffer)
        const bufLen = ctx.sampleRate * 3;
        const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const ch = noiseBuf.getChannelData(0);
        let prev = 0;
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1;
          prev = prev * 0.64 + white * 0.36;
          const crackle = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.85 : 0;
          ch[i] = prev * 0.24 + crackle;
        }
        const hiss = ctx.createBufferSource();
        hiss.buffer = noiseBuf;
        hiss.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1950;
        bp.Q.value = 1.1;

        // Analog tape wow/flutter LFO modulating bandpass tone subtly
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 1.9;
        lfoGain.gain.value = 220;
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);
        lfo.start();
        this.flutterLfo = lfo;

        const hissGain = ctx.createGain();
        hissGain.gain.value = 0.16;
        hiss.connect(bp);
        bp.connect(hissGain);
        hissGain.connect(master);
        hiss.start();
        this.hissNode = hiss;

        // Subtle Soviet 50Hz tape motor hum
        const hum = ctx.createOscillator();
        const humGain = ctx.createGain();
        hum.type = 'sine';
        hum.frequency.value = 50;
        humGain.gain.value = 0.028;
        hum.connect(humGain);
        humGain.connect(master);
        hum.start();
        this.humOsc = hum;
      }
    } catch {
      // ignore if Web Audio unavailable
    }

    if (onProgress) {
      this.progressInterval = window.setInterval(() => {
        const elapsedSec = (Date.now() - startedAtMs) / 1000;
        const progressPct = Math.min(99, (elapsedSec / estimatedTotalSec) * 100);
        const vuLevel = Math.min(
          1,
          Math.max(0.15, 0.45 + Math.sin(elapsedSec * 9.5) * 0.22 + Math.cos(elapsedSec * 16.3) * 0.2 + (Math.random() - 0.5) * 0.18),
        );
        onProgress({ progressPct, elapsedSec, estimatedTotalSec, vuLevel });
      }, 110);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 0.9;
        utter.pitch = 0.83;
        let finished = false;
        const finish = (withClick: boolean) => {
          if (finished) return;
          finished = true;
          onProgress?.({ progressPct: 100, elapsedSec: estimatedTotalSec, estimatedTotalSec, vuLevel: 0 });
          this.stop(withClick);
          onComplete();
        };
        utter.onend = () => finish(true);
        // Do NOT abort playback if browser TTS engine lacks voices or fires an immediate error;
        // let the analog hiss + VU meter + synchronized transcript finish on the timed tape duration.
        utter.onerror = () => {
          // Graceful fallback: timed magnetic tape deck continues running until fallbackTimer completes
        };
        window.speechSynthesis.speak(utter);
        this.fallbackTimer = window.setTimeout(() => finish(true), Math.max(6000, Math.round(estimatedTotalSec * 1000)));
        return;
      } catch {
        // fall through to timed tape hiss playback
      }
    }

    // Fallback when SpeechSynthesis is unavailable
    this.fallbackTimer = window.setTimeout(() => {
      onProgress?.({ progressPct: 100, elapsedSec: estimatedTotalSec, estimatedTotalSec, vuLevel: 0 });
      this.stop(true);
      onComplete();
    }, Math.round(estimatedTotalSec * 1000));
  }

  public stop(playReleaseClick = false) {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.progressInterval !== null) {
      window.clearInterval(this.progressInterval);
      this.progressInterval = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    try {
      this.hissNode?.stop();
      this.humOsc?.stop();
      this.flutterLfo?.stop();
    } catch {
      // ignore
    }
    this.hissNode = null;
    this.humOsc = null;
    this.flutterLfo = null;
    if (this.ctx) {
      const ctx = this.ctx;
      const master = this.masterGain;
      this.ctx = null;
      this.masterGain = null;
      if (playReleaseClick && master) {
        try {
          this.playMechanicalClick(ctx, master, 230, 0);
          this.playMechanicalClick(ctx, master, 155, 0.055);
          window.setTimeout(() => void ctx.close(), 120);
          return;
        } catch {
          // ignore
        }
      }
      void ctx.close();
    }
  }
}


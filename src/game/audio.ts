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

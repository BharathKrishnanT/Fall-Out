/**
 * Launch-ready User Settings, Game Feel math, Audio gain curve, and Input deadzone helpers.
 * Grounded in patterns from gamedev-skills/awesome-gamedev-agent-skills:
 * - audio-design: perceptual squared gain curve (0..1 -> x^2)
 * - game-feel: smooth summed-sine trauma^2 camera shake + accessibility shake/flash controls
 * - camera-systems: frame-rate-independent exponential damping (1 - exp(-rate * dt))
 * - input-systems: radial stick deadzone + exponential response curve
 * - save-systems: versioned JSON persistence with .bak fallback
 */

export const SETTINGS_VERSION = 1;
export const SETTINGS_STORAGE_KEY = 'sector4_settings_v1';
export const SETTINGS_BACKUP_KEY = 'sector4_settings_v1.bak';

export type QualityPreference = 'auto' | 'high' | 'balanced' | 'performance';

export interface UserSettings {
  version: number;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  lookSensitivity: number; // 0.3..2.5
  invertY: boolean;
  fov: number; // 60..90 degrees
  quality: QualityPreference;
  cameraShakeScale: number; // 0..1 (accessibility: 0 = off)
  reducedFlash: boolean; // accessibility: caps screen flash intensity
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  version: SETTINGS_VERSION,
  masterVolume: 0.85,
  sfxVolume: 0.9,
  ambienceVolume: 0.85,
  lookSensitivity: 1.0,
  invertY: false,
  fov: 68,
  quality: 'auto',
  cameraShakeScale: 1.0,
  reducedFlash: false,
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function sanitizeUserSettings(raw: unknown): UserSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_USER_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version === 'number' && obj.version > SETTINGS_VERSION) {
    // Refuse incompatible future save version safely
    return { ...DEFAULT_USER_SETTINGS };
  }
  const q = obj.quality;
  const quality: QualityPreference =
    q === 'auto' || q === 'high' || q === 'balanced' || q === 'performance' ? q : 'auto';

  return {
    version: SETTINGS_VERSION,
    masterVolume: clamp(
      typeof obj.masterVolume === 'number' ? obj.masterVolume : DEFAULT_USER_SETTINGS.masterVolume,
      0,
      1,
    ),
    sfxVolume: clamp(
      typeof obj.sfxVolume === 'number' ? obj.sfxVolume : DEFAULT_USER_SETTINGS.sfxVolume,
      0,
      1,
    ),
    ambienceVolume: clamp(
      typeof obj.ambienceVolume === 'number' ? obj.ambienceVolume : DEFAULT_USER_SETTINGS.ambienceVolume,
      0,
      1,
    ),
    lookSensitivity: clamp(
      typeof obj.lookSensitivity === 'number' ? obj.lookSensitivity : DEFAULT_USER_SETTINGS.lookSensitivity,
      0.3,
      2.5,
    ),
    invertY: typeof obj.invertY === 'boolean' ? obj.invertY : DEFAULT_USER_SETTINGS.invertY,
    fov: Math.round(clamp(typeof obj.fov === 'number' ? obj.fov : DEFAULT_USER_SETTINGS.fov, 60, 90)),
    quality,
    cameraShakeScale: clamp(
      typeof obj.cameraShakeScale === 'number'
        ? obj.cameraShakeScale
        : DEFAULT_USER_SETTINGS.cameraShakeScale,
      0,
      1,
    ),
    reducedFlash: typeof obj.reducedFlash === 'boolean' ? obj.reducedFlash : DEFAULT_USER_SETTINGS.reducedFlash,
  };
}

function getDefaultStorage(): KeyValueStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Private browsing or blocked storage
  }
  return null;
}

export function loadUserSettings(storage: KeyValueStorage | null = getDefaultStorage()): UserSettings {
  if (!storage) return { ...DEFAULT_USER_SETTINGS };

  const tryParse = (raw: string | null): UserSettings | null => {
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const ver = (parsed as Record<string, unknown>).version;
      if (typeof ver === 'number' && ver > SETTINGS_VERSION) return null;
      return sanitizeUserSettings(parsed);
    } catch {
      return null;
    }
  };

  return (
    tryParse(storage.getItem(SETTINGS_STORAGE_KEY)) ??
    tryParse(storage.getItem(SETTINGS_BACKUP_KEY)) ?? { ...DEFAULT_USER_SETTINGS }
  );
}

export function saveUserSettings(
  settings: UserSettings,
  storage: KeyValueStorage | null = getDefaultStorage(),
): UserSettings {
  const clean = sanitizeUserSettings(settings);
  if (!storage) return clean;
  try {
    const prev = storage.getItem(SETTINGS_STORAGE_KEY);
    if (prev) {
      storage.setItem(SETTINGS_BACKUP_KEY, prev);
    }
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Storage quota or restricted iframe — fail silently without interrupting gameplay
  }
  return clean;
}

/**
 * Perceptual volume curve (audio-design skill): squares the 0..1 slider so mid-range
 * adjustments sound smooth and 0 is true silence.
 */
export function perceptualGain(slider01: number): number {
  const clamped = clamp(slider01, 0, 1);
  if (clamped <= 0.001) return 0;
  return clamped * clamped;
}

/**
 * Frame-rate-independent exponential smoothing (camera-systems skill):
 * `current + (target - current) * (1 - exp(-rate * dt))` produces consistent lag at 30fps and 144fps.
 */
export function dampValue(current: number, target: number, rate: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-Math.max(0, rate) * dt);
  return current + (target - current) * alpha;
}

/**
 * Smooth harmonic camera shake (game-feel skill): summed irrational-ratio sines under
 * decaying trauma^2 envelope, scaled by accessibility cameraShakeScale (0..1).
 * Never buzzes like per-frame Math.random().
 */
export function computeHarmonicShake(
  trauma: number,
  timeSec: number,
  shakeScale = 1.0,
): { x: number; y: number; pitch: number; roll: number } {
  const t = clamp(trauma, 0, 1);
  const scale = clamp(shakeScale, 0, 1);
  const amp = t * t * scale;
  if (amp <= 0.0001) {
    return { x: 0, y: 0, pitch: 0, roll: 0 };
  }
  const x = (Math.sin(timeSec * 37.3) * 0.65 + Math.sin(timeSec * 61.7 + 1.1) * 0.35) * amp * 0.095;
  const y = (Math.cos(timeSec * 43.1 + 0.5) * 0.65 + Math.sin(timeSec * 71.3 + 2.4) * 0.35) * amp * 0.085;
  const pitch = (Math.sin(timeSec * 29.7 + 1.9) * 0.7 + Math.cos(timeSec * 53.3) * 0.3) * amp * 0.055;
  const roll = (Math.cos(timeSec * 23.9 + 0.8) * 0.7 + Math.sin(timeSec * 47.9) * 0.3) * amp * 0.045;
  return { x, y, pitch, roll };
}

/**
 * Radial deadzone + response curve for virtual thumbstick / analog sticks (input-systems skill).
 * Eliminates drift near center and gives smooth fine control near edges.
 */
export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone = 0.14,
  exponent = 1.45,
): { x: number; y: number; magnitude: number } {
  const mag = Math.hypot(rawX, rawY);
  if (!Number.isFinite(mag) || mag <= deadzone) {
    return { x: 0, y: 0, magnitude: 0 };
  }
  const clampedMag = Math.min(1, mag);
  const normalized = (clampedMag - deadzone) / Math.max(0.001, 1 - deadzone);
  const curved = Math.pow(normalized, exponent);
  const nx = rawX / mag;
  const ny = rawY / mag;
  return {
    x: nx * curved,
    y: ny * curved,
    magnitude: curved,
  };
}

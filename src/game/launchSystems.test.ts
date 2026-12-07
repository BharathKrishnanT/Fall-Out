import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USER_SETTINGS,
  SETTINGS_BACKUP_KEY,
  SETTINGS_STORAGE_KEY,
  SETTINGS_VERSION,
  applyRadialDeadzone,
  computeHarmonicShake,
  dampValue,
  loadUserSettings,
  perceptualGain,
  sanitizeUserSettings,
  saveUserSettings,
  type KeyValueStorage,
} from './settings';
import {
  CAREER_BACKUP_KEY,
  CAREER_STORAGE_KEY,
  CAREER_SAVE_VERSION,
  createInitialCareerProfile,
  loadCareerProfile,
  recordRunOutcome,
  saveCareerProfile,
} from './saveSystem';
import {
  detectMobileDevice,
  evaluateMobilePrompt,
  isMobileUserAgentString,
} from './mobilePolicy';

function createMemoryStorage(): KeyValueStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Launch Settings, Audio Curve, Camera Damping & Game Feel', () => {
  it('saves, loads, backs up, and recovers from corrupted settings JSON', () => {
    const store = createMemoryStorage();
    const custom = {
      ...DEFAULT_USER_SETTINGS,
      masterVolume: 0.6,
      sfxVolume: 0.75,
      fov: 82,
      invertY: true,
      quality: 'balanced' as const,
      cameraShakeScale: 0.25,
      reducedFlash: true,
    };

    saveUserSettings(custom, store);
    // Second write populates .bak with previous good state
    saveUserSettings({ ...custom, fov: 78 }, store);
    assert.ok(store.getItem(SETTINGS_BACKUP_KEY));

    const loaded = loadUserSettings(store);
    assert.equal(loaded.fov, 78);
    assert.equal(loaded.invertY, true);
    assert.equal(loaded.quality, 'balanced');
    assert.equal(loaded.reducedFlash, true);

    // Corrupt primary key -> should recover cleanly from .bak
    store.setItem(SETTINGS_STORAGE_KEY, '{corrupt json!!!');
    const recovered = loadUserSettings(store);
    assert.equal(recovered.fov, 82);
    assert.equal(recovered.masterVolume, 0.6);
  });

  it('refuses future settings versions and clamps out-of-range values', () => {
    const future = sanitizeUserSettings({ version: SETTINGS_VERSION + 5, fov: 120 });
    assert.deepEqual(future, DEFAULT_USER_SETTINGS);

    const clamped = sanitizeUserSettings({
      version: SETTINGS_VERSION,
      fov: 150,
      masterVolume: -4,
      lookSensitivity: 99,
      cameraShakeScale: 3,
      quality: 'ultra_invalid',
    });
    assert.equal(clamped.fov, 90);
    assert.equal(clamped.masterVolume, 0);
    assert.equal(clamped.lookSensitivity, 2.5);
    assert.equal(clamped.cameraShakeScale, 1);
    assert.equal(clamped.quality, 'auto');
  });

  it('computes perceptual squared gain with true silence at 0', () => {
    assert.equal(perceptualGain(0), 0);
    assert.equal(perceptualGain(-0.2), 0);
    assert.ok(Math.abs(perceptualGain(0.5) - 0.25) < 1e-6);
    assert.equal(perceptualGain(1), 1);
  });

  it('produces frame-rate-independent exponential damping at 30fps vs 144fps', () => {
    let val30 = 0;
    for (let i = 0; i < 30; i++) val30 = dampValue(val30, 100, 6, 1 / 30);

    let val144 = 0;
    for (let i = 0; i < 144; i++) val144 = dampValue(val144, 100, 6, 1 / 144);

    assert.ok(Math.abs(val30 - val144) < 0.05, `Expected consistent damping: 30fps=${val30} vs 144fps=${val144}`);
  });

  it('computes smooth harmonic shake and respects 0% accessibility scale', () => {
    const disabled = computeHarmonicShake(1.0, 2.5, 0);
    assert.deepEqual(disabled, { x: 0, y: 0, pitch: 0, roll: 0 });

    const active = computeHarmonicShake(0.9, 1.23, 1.0);
    assert.ok(Math.hypot(active.x, active.y) > 0.001);

    const half = computeHarmonicShake(0.9, 1.23, 0.5);
    assert.ok(Math.abs(half.x - active.x * 0.5) < 1e-6);
  });

  it('applies radial deadzone cleanly to virtual thumbstick input', () => {
    const inside = applyRadialDeadzone(0.05, -0.08, 0.14);
    assert.deepEqual(inside, { x: 0, y: 0, magnitude: 0 });

    const edge = applyRadialDeadzone(1, 0, 0.14);
    assert.ok(Math.abs(edge.x - 1) < 1e-6);
    assert.equal(edge.y, 0);

    const mid = applyRadialDeadzone(0, 0.6, 0.14, 1.45);
    assert.ok(mid.y > 0 && mid.y < 0.6);
  });
});

describe('Career Save System', () => {
  it('tracks best extraction times per route, run totals, and recovers from .bak', () => {
    const store = createMemoryStorage();
    let profile = createInitialCareerProfile();

    const run1 = recordRunOutcome(profile, {
      victory: true,
      escapeMode: 'truck',
      playMode: 'bots',
      elapsedSec: 342.4,
      breakersRepaired: 3,
    });
    assert.equal(run1.isNewRecord, true);
    assert.equal(run1.nextProfile.totalRuns, 1);
    assert.equal(run1.nextProfile.totalEscapes, 1);
    assert.equal(run1.nextProfile.bestEscapeTimeSec.truck, 342.4);
    profile = saveCareerProfile(run1.nextProfile, store);

    const run2 = recordRunOutcome(profile, {
      victory: true,
      escapeMode: 'truck',
      playMode: 'solo',
      elapsedSec: 289.2,
      breakersRepaired: 3,
    });
    assert.equal(run2.isNewRecord, true);
    assert.equal(run2.nextProfile.bestEscapeTimeSec.truck, 289.2);
    profile = saveCareerProfile(run2.nextProfile, store);

    const run3 = recordRunOutcome(profile, {
      victory: false,
      escapeMode: 'helicopter',
      playMode: 'bots',
      elapsedSec: 120,
      breakersRepaired: 2,
    });
    assert.equal(run3.isNewRecord, false);
    assert.equal(run3.nextProfile.totalRuns, 3);
    assert.equal(run3.nextProfile.totalEscapes, 2);
    assert.equal(run3.nextProfile.bestEscapeTimeSec.helicopter, null);

    // Corrupt primary save -> recovers prior backup cleanly
    store.setItem(CAREER_STORAGE_KEY, 'not-json');
    const recovered = loadCareerProfile(store);
    assert.equal(recovered.version, CAREER_SAVE_VERSION);
    assert.ok(store.getItem(CAREER_BACKUP_KEY));
    assert.equal(recovered.bestEscapeTimeSec.truck, 342.4);
  });
});

describe('Mobile Fullscreen Landscape Prompt Policy', () => {
  it('never prompts desktop browsers', () => {
    const res = evaluateMobilePrompt({
      isTouchCapable: false,
      isCoarsePointer: false,
      isMobileUserAgent: false,
      viewportWidth: 1440,
      viewportHeight: 900,
      isFullscreen: false,
      dismissedForSession: false,
    });
    assert.equal(res.isMobile, false);
    assert.equal(res.shouldShowPrompt, false);
    assert.equal(res.shouldShowTouchControls, false);
  });

  it('prompts mobile visitors in portrait non-fullscreen mode on arrival', () => {
    assert.equal(isMobileUserAgentString('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
    const res = evaluateMobilePrompt({
      isTouchCapable: true,
      isCoarsePointer: true,
      isMobileUserAgent: true,
      viewportWidth: 390,
      viewportHeight: 844,
      isFullscreen: false,
      dismissedForSession: false,
    });
    assert.equal(res.isMobile, true);
    assert.equal(res.isPortrait, true);
    assert.equal(res.shouldShowPrompt, true);
    assert.equal(res.reason, 'portrait_and_fullscreen');
    assert.equal(res.shouldShowTouchControls, true);
  });

  it('prompts mobile visitors in landscape if not yet fullscreen, and clears once fullscreen landscape', () => {
    const nonFs = evaluateMobilePrompt({
      isTouchCapable: true,
      isCoarsePointer: true,
      isMobileUserAgent: true,
      viewportWidth: 844,
      viewportHeight: 390,
      isFullscreen: false,
      dismissedForSession: false,
    });
    assert.equal(nonFs.shouldShowPrompt, true);
    assert.equal(nonFs.reason, 'fullscreen_only');

    const fsLandscape = evaluateMobilePrompt({
      isTouchCapable: true,
      isCoarsePointer: true,
      isMobileUserAgent: true,
      viewportWidth: 844,
      viewportHeight: 390,
      isFullscreen: true,
      dismissedForSession: false,
    });
    assert.equal(fsLandscape.shouldShowPrompt, false);
    assert.equal(fsLandscape.reason, 'none');
  });

  it('respects session dismissal on mobile', () => {
    const dismissed = evaluateMobilePrompt({
      isTouchCapable: true,
      isCoarsePointer: true,
      isMobileUserAgent: true,
      viewportWidth: 390,
      viewportHeight: 844,
      isFullscreen: false,
      dismissedForSession: true,
    });
    assert.equal(dismissed.shouldShowPrompt, false);
    assert.equal(detectMobileDevice({
      isTouchCapable: true,
      isCoarsePointer: true,
      isMobileUserAgent: true,
      viewportWidth: 390,
      viewportHeight: 844,
    }), true);
  });
});

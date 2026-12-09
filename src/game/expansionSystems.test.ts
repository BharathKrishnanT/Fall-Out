import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_CONFIGS,
  DOOR_WELD_STRENGTH,
  MUTATOR_CONFIGS,
  computeEscalationState,
  computeFlashlightFlickerMult,
  createInitialTacticalInventory,
  getDailyRunPreset,
  projectToRadar,
  resolveDoorWeldSlam,
} from './tacticalAndModes';
import { LORE_ENTRIES, getLoreEntryById } from './lore';
import { pollGamepadInput, type GamepadLike } from './gamepad';
import { getRecipesForMode } from './rules';
import {
  CAREER_SAVE_VERSION,
  createInitialCareerProfile,
  recordRunOutcome,
  sanitizeCareerProfile,
  unlockLoreEntry,
} from './saveSystem';

describe('Difficulty Presets, Mutators & Daily Run', () => {
  it('scales radiation drain, creature lethality, and starter meds across Standard, Hardcore, Nightmare', () => {
    assert.equal(DIFFICULTY_CONFIGS.standard.radiationDrainMult, 1.0);
    assert.ok(DIFFICULTY_CONFIGS.hardcore.radiationDrainMult > DIFFICULTY_CONFIGS.standard.radiationDrainMult);
    assert.ok(DIFFICULTY_CONFIGS.nightmare.radiationDrainMult > DIFFICULTY_CONFIGS.hardcore.radiationDrainMult);
    assert.ok(DIFFICULTY_CONFIGS.nightmare.creatureDamageMult > DIFFICULTY_CONFIGS.hardcore.creatureDamageMult);
    assert.ok(DIFFICULTY_CONFIGS.nightmare.holdoutDurationSec > DIFFICULTY_CONFIGS.standard.holdoutDurationSec);
    assert.equal(createInitialTacticalInventory('standard').flares, 1);
    assert.equal(createInitialTacticalInventory('nightmare').flares, 0);
  });

  it('produces deterministic date-seeded Daily Run presets', () => {
    const dayA1 = getDailyRunPreset('2026-12-07');
    const dayA2 = getDailyRunPreset('2026-12-07');
    const dayB = getDailyRunPreset('2026-12-08');
    assert.deepEqual(dayA1, dayA2);
    assert.equal(dayA1.runConfig.dailyDate, '2026-12-07');
    assert.ok(dayA1.runConfig.mutators.length >= 1);
    assert.ok(
      dayA1.escapeMode !== dayB.escapeMode ||
        dayA1.codeName !== dayB.codeName ||
        dayA1.runConfig.mutators.join(',') !== dayB.runConfig.mutators.join(','),
      'Adjacent dates should vary preset configuration',
    );
    assert.ok(MUTATOR_CONFIGS.permanent_blizzard.label.length > 0);
  });

  it('flickers flashlight intensity only when Blind Flashlight Flicker mutator is enabled', () => {
    assert.equal(computeFlashlightFlickerMult(6.5, false), 1.0);
    const dimmed = computeFlashlightFlickerMult(6.6, true);
    assert.ok(dimmed < 0.2, `Expected strong surge dim at t=6.6, got ${dimmed}`);
  });
});

describe('Progressive Escalation & Tactical Gear Logic', () => {
  it('advances smoothly from Phase 0 -> Phase 1 -> Phase 2 Surge -> Phase 3 Holdout', () => {
    const p0 = computeEscalationState(0, 0, false);
    const p1 = computeEscalationState(1, 0, false);
    const p2Surge = computeEscalationState(2, 15, false);
    const p2Post = computeEscalationState(2, 0, false);
    const p3 = computeEscalationState(3, 0, true);

    assert.equal(p0.phase, 0);
    assert.equal(p1.phase, 1);
    assert.ok(p1.speedMult > p0.speedMult);
    assert.equal(p2Surge.phase, 2);
    assert.equal(p2Surge.surgeActive, true);
    assert.ok(p2Surge.speedMult > p2Post.speedMult);
    assert.equal(p3.phase, 3);
    assert.ok(p3.detectMult > p2Post.detectMult);
  });

  it('requires 4 heavy anomaly slams to breach a freshly welded steel door', () => {
    let strength = DOOR_WELD_STRENGTH;
    for (let slam = 1; slam <= 3; slam++) {
      const res = resolveDoorWeldSlam(strength);
      assert.equal(res.breached, false);
      assert.equal(res.remainingStrength, DOOR_WELD_STRENGTH - slam);
      strength = res.remainingStrength;
    }
    const finalSlam = resolveDoorWeldSlam(strength);
    assert.equal(finalSlam.breached, true);
    assert.equal(finalSlam.remainingStrength, 0);
  });

  it('includes Flare, Acoustic Decoy, and Door Welder in workshop recipes for all escape modes', () => {
    for (const mode of ['truck', 'helicopter', 'railway'] as const) {
      const ids = getRecipesForMode(mode).map((r) => r.id);
      assert.ok(ids.includes('tactical_flare'));
      assert.ok(ids.includes('acoustic_decoy'));
      assert.ok(ids.includes('door_welder'));
    }
  });
});

describe('Diegetic CRT Tactical Radar Projection', () => {
  it('projects target straight ahead to top of radar (-ny) and target to right to +nx', () => {
    // Player at origin facing North (-Z, yaw = 0)
    const ahead = projectToRadar(0, 0, 0, 0, -30, 60);
    assert.ok(Math.abs(ahead.nx) < 1e-6);
    assert.ok(Math.abs(ahead.ny - -0.5) < 1e-6);
    assert.equal(ahead.clamped, false);

    const right = projectToRadar(0, 0, 0, 30, 0, 60);
    assert.ok(Math.abs(right.nx - 0.5) < 1e-6);
    assert.ok(Math.abs(right.ny) < 1e-6);

    // Distant target clamps cleanly to radar rim (radius 0.94)
    const far = projectToRadar(0, 0, 0, 0, -200, 60);
    assert.equal(far.clamped, true);
    assert.ok(Math.abs(Math.hypot(far.nx, far.ny) - 0.94) < 1e-5);
  });
});

describe('Lore Archive & Career Save v1->v2 Migration', () => {
  it('provides 8 unique Pripyat lore entries and migrates v1 saves losslessly', () => {
    assert.equal(LORE_ENTRIES.length, 8);
    assert.ok(getLoreEntryById('lore_01_turbine_shift'));

    const legacyV1 = {
      version: 1,
      totalRuns: 5,
      totalEscapes: 2,
      bestEscapeTimeSec: { truck: 310.5, helicopter: null, railway: 412.0 },
      highestBreakersRepaired: 3,
      lastEscapeMode: 'railway',
      lastPlayMode: 'solo',
    };

    const migrated = sanitizeCareerProfile(legacyV1);
    assert.equal(migrated.version, CAREER_SAVE_VERSION);
    assert.equal(migrated.bestEscapeByDifficulty.standard.truck, 310.5);
    assert.equal(migrated.bestEscapeByDifficulty.standard.railway, 412.0);
    assert.equal(migrated.bestEscapeByDifficulty.hardcore.truck, null);

    // Unlock lore & record hardcore daily run
    const unlocked = unlockLoreEntry(migrated, 'lore_02_workshop_welder');
    assert.equal(unlocked.newlyUnlocked, true);
    assert.deepEqual(unlocked.nextProfile.unlockedLoreIds, ['lore_02_workshop_welder']);

    const dup = unlockLoreEntry(unlocked.nextProfile, 'lore_02_workshop_welder');
    assert.equal(dup.newlyUnlocked, false);

    const hardcoreRun = recordRunOutcome(unlocked.nextProfile, {
      victory: true,
      escapeMode: 'truck',
      playMode: 'bots',
      elapsedSec: 275.4,
      breakersRepaired: 3,
      difficulty: 'hardcore',
      dailyDate: '2026-12-07',
    });
    assert.equal(hardcoreRun.isNewRecord, true);
    assert.equal(hardcoreRun.nextProfile.bestEscapeByDifficulty.hardcore.truck, 275.4);
    assert.equal(hardcoreRun.nextProfile.bestEscapeByDifficulty.standard.truck, 310.5);
    assert.deepEqual(hardcoreRun.nextProfile.dailyCompletedDates, ['2026-12-07']);
    assert.ok(createInitialCareerProfile().version === CAREER_SAVE_VERSION);
  });
});

describe('Web Gamepad API Polling & Edge Detection', () => {
  it('filters stick drift inside deadzone and fires single-frame edge actions', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[0] = { pressed: true, value: 1 }; // A -> Interact
    buttons[2] = { pressed: true, value: 1 }; // X -> Flare
    buttons[8] = { pressed: true, value: 1 }; // View -> Radar
    buttons[10] = { pressed: true, value: 1 }; // L3 -> Sprint

    const pad: GamepadLike = {
      connected: true,
      axes: [0.05, -0.85, 0.7, -0.05], // LS_X inside deadzone, LS_Y forward, RS_X right
      buttons,
    };

    const frame1 = pollGamepadInput(pad, [], 1.0, false);
    assert.equal(frame1.connected, true);
    assert.ok(frame1.moveForward > 0.5);
    assert.ok(frame1.lookDeltaX > 0.3);
    assert.equal(frame1.sprint, true);
    assert.equal(frame1.justPressed.interact, true);
    assert.equal(frame1.justPressed.throwFlare, true);
    assert.equal(frame1.justPressed.toggleRadar, true);

    // Holding same buttons on frame 2 must NOT re-trigger edge actions
    const frame2 = pollGamepadInput(pad, frame1.nextButtons, 1.0, false);
    assert.equal(frame2.justPressed.interact, false);
    assert.equal(frame2.justPressed.throwFlare, false);
    assert.equal(frame2.justPressed.toggleRadar, false);
    assert.equal(frame2.sprint, true);
  });
});

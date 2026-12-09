import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyToolBreachWear,
  computeAdaptiveModifiers,
  computeDetectorReading,
  computeEncumbranceState,
  computeRunCreditsEarned,
  consumePsyBlockPill,
  createInitialAdaptiveStalkerState,
  createInitialBioScanVaults,
  createInitialGearWearState,
  createInitialOperatorRigState,
  createInitialPsySanityState,
  evaluateSideContracts,
  evaluateSleeperWake,
  getEncumbranceMovementModifiers,
  performFieldMaintenance,
  recordPlayerHabit,
  selectRunLayoutAndContracts,
  stepBioScanVault,
  stepGearWear,
  stepOperatorRig,
  stepPsySanity,
  triggerOperatorRig,
} from './peerHorrorSystems';
import { createInitialCareerProfile, purchaseCareerUpgrade, recordRunOutcome } from './saveSystem';

test('Adaptive Stalker Learning AI adapts to locker hiding, flares, and door welds', () => {
  let ai = createInitialAdaptiveStalkerState();
  assert.equal(computeAdaptiveModifiers(ai).checksLockers, false);

  ai = recordPlayerHabit(ai, 'locker_hide');
  ai = recordPlayerHabit(ai, 'locker_hide');
  assert.equal(ai.lockerHides, 2);
  assert.equal(computeAdaptiveModifiers(ai).checksLockers, true);
  assert.equal(ai.activeAdaptationLabel, 'LOCKER SWEEPS ACTIVE');

  ai = recordPlayerHabit(ai, 'flare_throw');
  ai = recordPlayerHabit(ai, 'flare_throw');
  ai = recordPlayerHabit(ai, 'flare_throw');
  assert.equal(computeAdaptiveModifiers(ai).flankOnFlare, true);
  assert.equal(computeAdaptiveModifiers(ai).flareDurationMult, 0.55);

  ai = recordPlayerHabit(ai, 'door_weld');
  ai = recordPlayerHabit(ai, 'door_weld');
  assert.equal(computeAdaptiveModifiers(ai).weldBreachDamage, 2);
});

test('Psy-Emission Sanity erodes under blowout/mimic stress and recovers with Psy-Block', () => {
  let psy = createInitialPsySanityState(1);
  for (let i = 0; i < 6; i++) {
    psy = stepPsySanity(psy, {
      dt: 1,
      blowoutActive: true,
      blowoutSheltered: false,
      mimicAlertActive: true,
      deepReactorZone: true,
      nearAwakeSleeper: false,
      indoorLitSafe: false,
      creatureDist: 10,
    });
  }
  assert.ok(psy.stability < 35);
  assert.ok(psy.hallucinationIntensity > 0.3);

  const pill = consumePsyBlockPill(psy);
  assert.equal(pill.used, true);
  assert.equal(pill.next.psyBlockPills, 0);
  assert.ok(pill.next.stability > psy.stability + 40);
});

test('Dormant Sleeper Nests stay asleep in dark crouch but wake on flashlight beam or loud noise', () => {
  const quietDark = evaluateSleeperWake({
    distMeters: 6,
    noiseLevel: 24,
    flashlightOn: false,
    facingAlignmentDot: 0.99,
    alreadyAwake: false,
  });
  assert.equal(quietDark.shouldWake, false);

  const litBeam = evaluateSleeperWake({
    distMeters: 8,
    noiseLevel: 20,
    flashlightOn: true,
    facingAlignmentDot: 0.92,
    alreadyAwake: false,
  });
  assert.equal(litBeam.shouldWake, true);
  assert.equal(litBeam.reason, 'flashlight');

  const loudSprint = evaluateSleeperWake({
    distMeters: 10,
    noiseLevel: 78,
    flashlightOn: false,
    facingAlignmentDot: -0.5,
    alreadyAwake: false,
  });
  assert.equal(loudSprint.shouldWake, true);
  assert.equal(loudSprint.reason, 'noise');
});

test('Operator Rigs fire on cooldown and respect permanent Career Armory upgrades', () => {
  const baseRig = createInitialOperatorRigState('engineer', []);
  assert.equal(baseRig.maxCooldownSec, 36);
  const upgRig = createInitialOperatorRigState('engineer', ['rig_arc_capacitor']);
  assert.equal(upgRig.maxCooldownSec, 24);
  assert.equal(upgRig.upgraded, true);

  const fired = triggerOperatorRig(upgRig);
  assert.equal(fired.fired, true);
  assert.equal(fired.next.cooldownSec, 24);
  assert.equal(triggerOperatorRig(fired.next).fired, false);

  const cooled = stepOperatorRig(fired.next, 25);
  assert.equal(cooled.cooldownSec, 0);
  assert.equal(triggerOperatorRig(cooled).fired, true);
});

test('Synchronized Bio-Scan Vaults progress faster with a squadmate and decay when abandoned', () => {
  const vault = createInitialBioScanVaults()[0];
  const soloStep = stepBioScanVault(vault, true, false, 2.0);
  const coopStep = stepBioScanVault(vault, true, true, 2.0);
  assert.ok(coopStep.next.progressSec > soloStep.next.progressSec);

  const done = stepBioScanVault(coopStep.next, true, true, 4.0);
  assert.equal(done.justCompleted, true);
  assert.equal(done.next.completed, true);
});

test('Tiered Echo vs Veles Detector computes player-relative target positions and extended Veles range', () => {
  const targets = [
    { id: 'art1', kind: 'artifact' as const, x: 0, z: -34 }, // 34m directly North (-Z)
    { id: 'slp1', kind: 'sleeper' as const, x: 6, z: 0 }, // 6m East (+X)
  ];

  const echo = computeDetectorReading(0, 0, 0, true, 'echo', targets);
  assert.equal(echo.targets.length, 1); // 34m artifact outside Echo 26m range

  const veles = computeDetectorReading(0, 0, 0, true, 'veles', targets);
  assert.equal(veles.targets.length, 2);
  assert.equal(veles.nearestTargetKind, 'sleeper');
  assert.equal(veles.nearestTargetDist, 6);
});

test('Encumbrance weight tiers, Contraband Greed multiplier, and Heavy Load Harness', () => {
  const heavy = computeEncumbranceState({
    craftedPartsCount: 2,
    contrabandCount: 2,
    salvageCount: 6,
    hasHeavyHarness: false,
  });
  assert.equal(heavy.tier, 'overburdened');
  assert.equal(heavy.greedMultiplier, 1.7);
  assert.ok(getEncumbranceMovementModifiers(heavy.tier).speedMult < 0.85);

  const harnessed = computeEncumbranceState({
    craftedPartsCount: 2,
    contrabandCount: 2,
    salvageCount: 6,
    hasHeavyHarness: true,
  });
  assert.equal(harnessed.maxWeightKg, 40);
  assert.equal(harnessed.tier, 'heavy');
});

test('Randomized Sector Layouts, Bonus Contracts, and Career Armory upgrade purchases', () => {
  const run = selectRunLayoutAndContracts(20261208);
  assert.equal(run.contracts.length, 3);

  const evaluated = evaluateSideContracts(
    [
      { id: 'zero_lockers', title: 'No Lockers', description: '', rewardCredits: 110, completed: false, failed: false },
      { id: 'hauler_two_cores', title: 'Greed', description: '', rewardCredits: 140, completed: false, failed: false },
    ],
    {
      lockerHides: 0,
      contrabandCount: 2,
      bioScansCompleted: 1,
      psyStability: 80,
      sleepersWoken: 0,
      ownedArtifactsCount: 2,
      victory: true,
    },
  );
  assert.equal(evaluated.every((c) => c.completed), true);

  const credits = computeRunCreditsEarned({
    victory: true,
    difficulty: 'hardcore',
    breakersRepaired: 3,
    contrabandCount: 2,
    completedContracts: evaluated,
  });
  assert.ok(credits >= 600);

  let profile = createInitialCareerProfile();
  profile = recordRunOutcome(profile, {
    victory: true,
    escapeMode: 'truck',
    playMode: 'solo',
    elapsedSec: 210,
    breakersRepaired: 3,
    creditsEarned: credits,
  }).nextProfile;

  const buy = purchaseCareerUpgrade(profile, 'gear_veles_blueprint');
  assert.equal(buy.ok, true);
  assert.equal(buy.nextProfile.unlockedUpgrades.includes('gear_veles_blueprint'), true);
  assert.equal(buy.nextProfile.extractionCredits, credits - 220);
});

test('Field Equipment Wear degrades in storms/breaches and restores via Maintenance Kit or Workshop Bench', () => {
  let wear = createInitialGearWearState(false);
  wear = stepGearWear(wear, {
    dt: 20,
    weather: 'fallout_storm',
    blowoutActive: true,
    flashlightOn: true,
    gasMaskEquipped: true,
    hasReinforcedSeals: false,
  });
  wear = applyToolBreachWear(wear, false, 30);
  assert.ok(wear.flashlightCondition < 90);
  assert.ok(wear.breachToolsCondition <= 70);

  const fieldFix = performFieldMaintenance(wear, false);
  assert.equal(fieldFix.repaired, true);
  assert.equal(fieldFix.next.flashlightCondition, 100);
  assert.equal(fieldFix.next.repairKits, 0);
});

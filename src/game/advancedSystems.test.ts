import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OPERATOR_CLASSES,
  ZONE_HAZARDS,
  advanceBreakerRelay,
  checkBoltDischargesHazard,
  computePlayerNoiseLevel,
  crackGasMaskVisor,
  createBreakerMinigame,
  createInitialGasMask,
  createInitialStealthState,
  createSafeMinigame,
  evaluateHazardContact,
  evaluateSafeDialAttempt,
  stepBreathHold,
  stepGasMask,
  swapGasMaskFilter,
  type ZoneHazardRuntime,
} from './operatorAndSurvival';
import { createInitialCareerProfile, mergeCareerProfiles, recordRunOutcome, unlockLoreEntry } from './saveSystem';

describe('Liquidator Operator Classes & GP-5 Gas Mask', () => {
  it('configures distinct perks for Engineer, Medic, and Scout', () => {
    assert.equal(OPERATOR_CLASSES.engineer.breakerSteps, 3);
    assert.equal(OPERATOR_CLASSES.engineer.extraDoorWelders, 1);
    assert.equal(OPERATOR_CLASSES.medic.firstAidHealBonus, 20);
    assert.equal(OPERATOR_CLASSES.medic.extraFirstAid, 1);
    assert.equal(OPERATOR_CLASSES.scout.radarRange, 108);
    assert.ok(OPERATOR_CLASSES.scout.footstepNoiseMult < 0.7);
  });

  it('reduces radiation drain while GP-5 mask is active, drains filter, swaps spare filter, and cracks on impact', () => {
    let mask = createInitialGasMask('engineer');
    assert.equal(mask.spareFilters, 2);
    mask = { ...mask, equipped: true };
    const step = stepGasMask(mask, 'fallout_storm', true, 10);
    assert.equal(step.radiationProtectionMult, 0.58);
    assert.ok(step.mask.filterPct < 100);
    assert.ok(step.mask.condensation > 0);

    const cracked = crackGasMaskVisor(step.mask);
    assert.equal(cracked.crackLevel, 1);

    const swapped = swapGasMaskFilter(cracked);
    assert.equal(swapped.swapped, true);
    assert.equal(swapped.mask.filterPct, 100);
    assert.equal(swapped.mask.spareFilters, 1);
  });
});

describe('Environmental Anomalies (Electro-Arc & Vortex) & Steel Bolts', () => {
  it('spikes Geiger CPM, deals hazard damage/pull, and discharges cleanly when hit by a thrown Steel Bolt', () => {
    const runtimes: ZoneHazardRuntime[] = ZONE_HAZARDS.map((h) => ({ ...h, dischargedTimer: 0 }));
    const electro = runtimes[0];
    const contact = evaluateHazardContact(electro.x + 0.5, electro.z, runtimes);
    assert.equal(contact.triggered?.id, electro.id);
    assert.ok(contact.damage > 0);
    assert.ok(contact.geigerBoost > 100);

    const discharged = checkBoltDischargesHazard(electro.x + 0.4, electro.z, runtimes);
    assert.equal(discharged?.id, electro.id);
    assert.ok((discharged?.dischargedTimer ?? 0) >= 8);

    const afterDischarge = evaluateHazardContact(electro.x + 0.5, electro.z, runtimes);
    assert.equal(afterDischarge.triggered, null);
  });
});

describe('Physical Lockers, Breath-Hold & Acoustic Stealth', () => {
  it('scales footstep noise by stance/class/weather and silences noise while holding breath until gasp', () => {
    const sprintNoise = computePlayerNoiseLevel({
      horizontalSpeed: 7.4,
      sprinting: true,
      crouched: false,
      hidingInLocker: false,
      holdingBreath: false,
      flashlightOn: true,
      operatorClass: 'engineer',
      weather: 'mist',
      recentImpulseNoise: 0,
    });
    const scoutCrouch = computePlayerNoiseLevel({
      horizontalSpeed: 2.2,
      sprinting: false,
      crouched: true,
      hidingInLocker: false,
      holdingBreath: false,
      flashlightOn: false,
      operatorClass: 'scout',
      weather: 'ash_blizzard',
      recentImpulseNoise: 0,
    });
    assert.ok(sprintNoise > 75);
    assert.ok(scoutCrouch < 20);

    let stealth = { ...createInitialStealthState(), hidingLockerId: 'locker_workshop' };
    const holding = stepBreathHold(stealth, true, 1.0);
    assert.equal(holding.stealth.holdingBreath, true);
    assert.equal(holding.gasped, false);

    // Exhaust breath -> triggers audible gasp
    const exhausted = stepBreathHold(holding.stealth, true, 10.0);
    assert.equal(exhausted.gasped, true);
    assert.equal(exhausted.stealth.breathPct, 0);
  });
});

describe('Real-Time Breaker Relay & Safe Dial Mini-Games', () => {
  it('completes 3-step engineer breaker sequence and resets on wrong switch', () => {
    const mg = createBreakerMinigame(0, 'engineer', 42);
    assert.equal(mg.kind, 'breaker');
    if (mg.kind !== 'breaker') return;
    assert.equal(mg.sequence.length, 3);

    const wrong = advanceBreakerRelay(mg.sequence, 0, (mg.sequence[0] % 4) + 1);
    assert.equal(wrong.reset, true);
    assert.equal(wrong.nextIndex, 0);

    let stepIdx = 0;
    let done = false;
    for (const sw of mg.sequence) {
      const res = advanceBreakerRelay(mg.sequence, stepIdx, sw);
      stepIdx = res.nextIndex;
      done = res.completed;
    }
    assert.equal(done, true);
  });

  it('unlocks Soviet armored safe when all 3 dial numbers are matched within tolerance', () => {
    const mg = createSafeMinigame('safe_1', 'Test Vault', 101);
    assert.equal(mg.kind, 'safe');
    if (mg.kind !== 'safe') return;

    const miss = evaluateSafeDialAttempt(mg.combination, 0, (mg.combination[0] + 15) % 60, 2);
    assert.equal(miss.matched, false);

    let idx = 0;
    let unlocked = false;
    for (const target of mg.combination) {
      const hit = evaluateSafeDialAttempt(mg.combination, idx, (target + 1) % 60, 2);
      assert.equal(hit.matched, true);
      idx = hit.nextIndex;
      unlocked = hit.completed;
    }
    assert.equal(unlocked, true);
  });
});

describe('Cross-Device Cloud Career Sync Merge', () => {
  it('merges local and cloud career profiles losslessly keeping fastest times and union of lore/daily runs', () => {
    let local = createInitialCareerProfile();
    local = recordRunOutcome(local, {
      victory: true,
      escapeMode: 'truck',
      playMode: 'bots',
      elapsedSec: 320,
      breakersRepaired: 3,
      difficulty: 'standard',
      dailyDate: '2026-12-08',
      operatorClass: 'scout',
    }).nextProfile;
    local = unlockLoreEntry(local, 'lore_01_turbine_shift').nextProfile;

    let cloud = createInitialCareerProfile();
    cloud = recordRunOutcome(cloud, {
      victory: true,
      escapeMode: 'truck',
      playMode: 'solo',
      elapsedSec: 275,
      breakersRepaired: 3,
      difficulty: 'standard',
      dailyDate: '2026-12-07',
      operatorClass: 'engineer',
    }).nextProfile;
    cloud = unlockLoreEntry(cloud, 'lore_07_substation_surge').nextProfile;

    const merged = mergeCareerProfiles(local, cloud);
    assert.equal(merged.bestEscapeByDifficulty.standard.truck, 275);
    assert.deepEqual(new Set(merged.unlockedLoreIds), new Set(['lore_01_turbine_shift', 'lore_07_substation_surge']));
    assert.deepEqual(merged.dailyCompletedDates, ['2026-12-07', '2026-12-08']);
  });
});

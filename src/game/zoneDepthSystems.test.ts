import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BANDAGE_CHANNEL_SEC,
  MAX_EQUIPPED_ARTIFACTS,
  buildMimicRadioTransmission,
  computeArtifactModifiers,
  computeBloodScentBonus,
  computeGridPowerEffects,
  createInitialBandageState,
  evaluateRadioSignal,
  stepBandageChannel,
  toggleArtifactOnBelt,
} from './zoneDepthSystems';

describe('Sector 4 Zone Depth Systems (Artifacts, R-105 Radio, Grid Routing, Bandaging & Mimic)', () => {
  it('calculates Radioactive Zone Artifact belt perks, radiation tradeoff, and 2-slot cap', () => {
    const owned = ['cherenkov_shard', 'lead_sponge', 'static_core'] as const;
    let belt = toggleArtifactOnBelt([...owned], [], 'cherenkov_shard');
    belt = toggleArtifactOnBelt([...owned], belt, 'static_core');
    assert.equal(belt.length, MAX_EQUIPPED_ARTIFACTS);

    // Equipping a 3rd rotates the oldest off the 2-slot belt
    belt = toggleArtifactOnBelt([...owned], belt, 'lead_sponge');
    assert.deepEqual(belt, ['static_core', 'lead_sponge']);

    const mods = computeArtifactModifiers(['cherenkov_shard', 'static_core']);
    assert.ok(mods.staminaRegenMult > 1.5);
    assert.ok(mods.electroDamageMult < 0.5);
    assert.ok(mods.radSicknessPerSec > 1.0);

    // Balancing with Lead Sponge mitigates radiation bleed and silences footsteps
    const balanced = computeArtifactModifiers(['lead_sponge', 'static_core']);
    assert.ok(balanced.noiseMult < 0.65);
    assert.ok(balanced.radSicknessPerSec < 0.35);
  });

  it('locks R-105 Field Radio onto Safe Codes (104.2), Patrol Intel (114.8), and Mi-8 Supply Drop (121.5)', () => {
    const staticNoise = evaluateRadioSignal(109.5);
    assert.equal(staticNoise.locked, false);
    assert.equal(staticNoise.channel, null);

    const safeLock = evaluateRadioSignal(104.2);
    assert.equal(safeLock.locked, true);
    assert.equal(safeLock.channel?.id, 'safe_codes');
    assert.equal(safeLock.signalStrength, 1);

    const dropLock = evaluateRadioSignal(121.6);
    assert.equal(dropLock.locked, true);
    assert.equal(dropLock.channel?.id, 'mi8_drop');
  });

  it('routes Substation Power cleanly between Floodlights, Door Mag-Locks, and Extraction Overcharge', () => {
    const offline = computeGridPowerEffects('evac_overcharge', 0);
    assert.equal(offline.active, false);
    assert.equal(offline.holdoutDurationMult, 1.0);

    const flood = computeGridPowerEffects('floodlights', 1);
    assert.equal(flood.active, true);
    assert.ok(flood.stalkerFloodlightSpeedMult < 0.85);
    assert.ok(flood.floodlightBoost > 1.3);

    const locks = computeGridPowerEffects('mag_locks', 2);
    assert.equal(locks.magLocksEngaged, true);

    const evac = computeGridPowerEffects('evac_overcharge', 3);
    assert.equal(evac.holdoutDurationMult, 0.7);
  });

  it('channels 2.5s Field Bandaging cleanly, cancels if sprinting, and boosts blood-scent tracking while bleeding', () => {
    const bleedingState = { ...createInitialBandageState(), active: true, bleeding: true };
    const scentWhileBleeding = computeBloodScentBonus(true);
    assert.ok(scentWhileBleeding.stalkerDetectionBonusMeters >= 10);

    // Sprinting aborts bandage channel
    const aborted = stepBandageChannel(bleedingState, 0.5, true);
    assert.equal(aborted.cancelled, true);
    assert.equal(aborted.next.active, false);
    assert.equal(aborted.next.bleeding, true);

    // Holding steady completes bandaging and clears bleeding scent
    const mid = stepBandageChannel(bleedingState, 1.2, false);
    assert.equal(mid.completed, false);
    assert.equal(mid.next.active, true);

    const done = stepBandageChannel(mid.next, BANDAGE_CHANNEL_SEC, false);
    assert.equal(done.completed, true);
    assert.equal(done.next.active, false);
    assert.equal(done.next.bleeding, false);
    assert.equal(computeBloodScentBonus(false).stalkerDetectionBonusMeters, 0);
  });

  it('builds distorted Acoustic Mimic fake squadmate radio lures', () => {
    const lure = buildMimicRadioTransmission(['Sgt. Volkov', 'Dr. Kovalenko'], 26.4, 1);
    assert.equal(lure.fakeSenderName, 'Dr. Kovalenko [STATIC]');
    assert.equal(lure.claimedDistanceMeters, 26);
    assert.ok(lure.text.length > 10);
  });
});

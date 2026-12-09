import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BADGE_META,
  TACTICAL_PING_CALLOUTS,
  appendBlackBoxPoint,
  computeFluorescentBallastFlicker,
  crankDynamoFlashlight,
  createInitialBlackBoxTelemetry,
  createInitialBlowoutState,
  evaluateEarnedBadges,
  pruneExpiredPings,
  resolveContextualPing,
  stepBlowoutCycle,
} from './immersionSystems';
import { createInitialCareerProfile, mergeCareerProfiles, recordRunOutcome } from './saveSystem';

describe('Blowout Emissions, Hand-Crank Dynamo, Tactical Pings & Liquidator Badges', () => {
  it('transitions Blowout cleanly from calm -> warning -> active (sheltered vs exposed) -> recovering -> calm', () => {
    let state = createInitialBlowoutState('standard');
    assert.equal(state.phase, 'calm');

    // Trigger warning
    const warn = stepBlowoutCycle(state, state.timerSec + 0.1, false, 'standard');
    assert.equal(warn.next.phase, 'warning');
    assert.equal(warn.sirenStarted, true);
    assert.equal(warn.exposedDamage, 0);

    // Trigger active wave while exposed outdoors
    const activeExposed = stepBlowoutCycle(warn.next, warn.next.timerSec + 0.1, false, 'standard');
    assert.equal(activeExposed.next.phase, 'active');
    assert.equal(activeExposed.waveStarted, true);
    assert.ok(activeExposed.exposedDamage > 0);

    // Sheltered indoors takes zero blowout damage
    const activeSheltered = stepBlowoutCycle(activeExposed.next, 1.0, true, 'standard');
    assert.equal(activeSheltered.exposedDamage, 0);
    assert.equal(activeSheltered.next.sheltered, true);

    // End wave -> recovering -> calm
    const recovering = stepBlowoutCycle(activeSheltered.next, activeSheltered.next.timerSec + 0.1, true, 'standard');
    assert.equal(recovering.next.phase, 'recovering');
    assert.equal(recovering.waveEnded, true);

    const calmAgain = stepBlowoutCycle(recovering.next, recovering.next.timerSec + 0.1, true, 'standard');
    assert.equal(calmAgain.next.phase, 'calm');
  });

  it('recharges flashlight via hand-crank dynamo with noise spike and cadence cooldown', () => {
    const first = crankDynamoFlashlight(12, 0);
    assert.equal(first.cranked, true);
    assert.equal(first.nextBattery, 34);
    assert.ok(first.noiseSpike >= 70);
    assert.ok(first.nextCooldown > 0);

    const blocked = crankDynamoFlashlight(first.nextBattery, first.nextCooldown);
    assert.equal(blocked.cranked, false);
    assert.equal(blocked.noiseSpike, 0);
  });

  it('snaps contextual 3D pings to breakers, doorways, safes, and hazards with exact callout labels', () => {
    assert.equal(TACTICAL_PING_CALLOUTS.breach.callout, 'Cover Me');
    assert.equal(TACTICAL_PING_CALLOUTS.objective.callout, 'Fix Breaker');
    assert.equal(TACTICAL_PING_CALLOUTS.danger.callout, 'Anomaly Here');
    assert.equal(TACTICAL_PING_CALLOUTS.regroup.callout, 'Regroup');

    const candidates = [
      { x: -18, z: 8, kind: 'objective' as const, label: 'Fix Breaker — Breaker #1' },
      { x: 10, z: -4, kind: 'danger' as const, label: 'Anomaly Here — Electro-Arc' },
      { x: -4, z: 16, kind: 'breach' as const, label: 'Cover Me — Workshop Doorway' },
    ];

    const snapped = resolveContextualPing(-16, 10, candidates, 7.5);
    assert.equal(snapped.kind, 'objective');
    assert.equal(snapped.label, 'Fix Breaker — Breaker #1');

    const snappedDoor = resolveContextualPing(-3, 15, candidates, 7.5);
    assert.equal(snappedDoor.kind, 'breach');
    assert.equal(snappedDoor.label, 'Cover Me — Workshop Doorway');

    const fallback = resolveContextualPing(40, 40, candidates, 7.5);
    assert.equal(fallback.kind, 'regroup');
    assert.equal(fallback.label, 'REGROUP HERE');

    const pruned = pruneExpiredPings(
      [
        { id: '1', kind: 'danger', label: 'A', x: 0, y: 0, z: 0, senderName: 'You', createdAt: 0, expiresAt: 500 },
        { id: '2', kind: 'regroup', label: 'B', x: 1, y: 0, z: 1, senderName: 'You', createdAt: 100, expiresAt: 2000 },
      ],
      1000,
    );
    assert.equal(pruned.length, 1);
    assert.equal(pruned[0].id, '2');
  });

  it('simulates Soviet indoor fluorescent ballast starter flicker when breakers flip', () => {
    assert.equal(computeFluorescentBallastFlicker(10, null, 0), 0);
    const starting = computeFluorescentBallastFlicker(10.4, 10.0, 1.2);
    assert.ok(starting >= 0.1 && starting <= 1.2);
    const steady = computeFluorescentBallastFlicker(15.0, 10.0, 0);
    assert.ok(steady >= 0.45 && steady <= 1.0);
  });

  it('records Black Box path samples, evaluates Liquidator Badges (including Nightmare Survivor), and merges them across cloud profiles', () => {
    assert.equal(BADGE_META.ghost_of_pripyat.label, 'Ghost of Pripyat');
    assert.equal(BADGE_META.tesla_tactician.label, 'Tesla Tactician');
    assert.equal(BADGE_META.nightmare_liquidator.label, 'Nightmare Survivor');

    let bb = createInitialBlackBoxTelemetry(0, 26);
    bb = appendBlackBoxPoint(bb, 0.5, 25.8, 0.5); // too close, ignored
    assert.equal(bb.path.length, 1);
    bb = appendBlackBoxPoint(bb, 5, 20, 3);
    assert.equal(bb.path.length, 2);

    const badges = evaluateEarnedBadges({
      victory: true,
      difficulty: 'nightmare',
      elapsedSec: 210,
      hitsTaken: 0,
      electroStuns: 2,
      blowoutsSurvived: 1,
      totalUnlockedLore: 8,
    });
    assert.deepEqual(badges.sort(), [
      'ghost_of_pripyat',
      'nightmare_liquidator',
      'pripyat_archivist',
      'speed_evac',
      'storm_shelter',
      'tesla_tactician',
    ]);

    const local = recordRunOutcome(createInitialCareerProfile(), {
      victory: true,
      escapeMode: 'truck',
      playMode: 'solo',
      elapsedSec: 210,
      breakersRepaired: 3,
      difficulty: 'nightmare',
      earnedBadges: ['ghost_of_pripyat', 'speed_evac'],
    }).nextProfile;

    const cloud = recordRunOutcome(createInitialCareerProfile(), {
      victory: true,
      escapeMode: 'helicopter',
      playMode: 'bots',
      elapsedSec: 320,
      breakersRepaired: 3,
      difficulty: 'standard',
      earnedBadges: ['tesla_tactician'],
    }).nextProfile;

    const merged = mergeCareerProfiles(local, cloud);
    assert.deepEqual(merged.unlockedBadges.sort(), [
      'ghost_of_pripyat',
      'speed_evac',
      'tesla_tactician',
    ]);
  });
});

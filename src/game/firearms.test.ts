import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIREARM_SPECS,
  MUTANT_MAX_HP,
  applyMutantDamage,
  buildWeaponsHudSnapshot,
  canFireEquipped,
  computeShotDamage,
  consumeShotAmmo,
  createInitialArsenalState,
  createInitialLockerWeaponStashes,
  cycleEquippedFirearm,
  pickupLockerStash,
  startReload,
  stepArsenalTimers,
} from './firearms';

test('Locker stashes supply authentic Soviet firearms with strictly limited ammo and stack duplicate ammo', () => {
  const stashes = createInitialLockerWeaponStashes();
  assert.equal(stashes.length, 5);

  let arsenal = createInitialArsenalState();
  assert.equal(canFireEquipped(arsenal).reason, 'no_weapon');

  const first = pickupLockerStash(arsenal, stashes[0]); // Makarov PM 8 + 8
  assert.equal(first.pickedUpNewGun, true);
  assert.equal(first.nextArsenal.equippedId, 'makarov_pm');
  assert.equal(first.nextArsenal.slots.makarov_pm?.magAmmo, 8);
  assert.equal(first.nextArsenal.slots.makarov_pm?.reserveAmmo, 8);

  // Picking up a second Makarov locker adds scarce rounds to reserve instead of duplicating slot
  const dup = pickupLockerStash(first.nextArsenal, stashes[3]);
  assert.equal(dup.pickedUpNewGun, false);
  assert.equal(dup.nextArsenal.slots.makarov_pm?.magAmmo, 8);
  assert.equal(dup.nextArsenal.slots.makarov_pm?.reserveAmmo, 8 + 20);

  // Picking up TOZ-34 switches equipped weapon and allows cycling
  const sg = pickupLockerStash(dup.nextArsenal, stashes[1]);
  assert.equal(sg.nextArsenal.equippedId, 'toz34_shotgun');
  const cycled = cycleEquippedFirearm(sg.nextArsenal, 1);
  assert.equal(cycled.equippedId, 'makarov_pm');
});

test('Firing consumes limited magazine ammo, enforces cooldown, and reloads cleanly from reserve', () => {
  const stashes = createInitialLockerWeaponStashes();
  let arsenal = pickupLockerStash(createInitialArsenalState(), stashes[1]).nextArsenal; // TOZ-34: 2/4

  // Shot 1
  let shot = consumeShotAmmo(arsenal);
  assert.equal(shot.spec?.id, 'toz34_shotgun');
  arsenal = shot.nextArsenal;
  assert.equal(arsenal.slots.toz34_shotgun?.magAmmo, 1);
  assert.equal(canFireEquipped(arsenal).reason, 'cooldown');

  // Step past fire cooldown
  arsenal = stepArsenalTimers(arsenal, 0.6).nextArsenal;
  assert.equal(canFireEquipped(arsenal).ok, true);

  // Shot 2 empties the 2-shell chamber
  arsenal = consumeShotAmmo(arsenal).nextArsenal;
  arsenal = stepArsenalTimers(arsenal, 0.6).nextArsenal;
  assert.equal(arsenal.slots.toz34_shotgun?.magAmmo, 0);
  assert.equal(canFireEquipped(arsenal).reason, 'empty');

  // Reload pulls 2 shells from reserve (4 -> 2)
  const rel = startReload(arsenal);
  assert.equal(rel.started, true);
  arsenal = rel.nextArsenal;
  assert.equal(canFireEquipped(arsenal).reason, 'reloading');

  const done = stepArsenalTimers(arsenal, FIREARM_SPECS.toz34_shotgun.reloadDurationSec + 0.05);
  assert.equal(done.reloadCompleted, true);
  assert.equal(done.nextArsenal.slots.toz34_shotgun?.magAmmo, 2);
  assert.equal(done.nextArsenal.slots.toz34_shotgun?.reserveAmmo, 2);
});

test('Ballistic damage falloff, critical hits, and lethal mutant elimination work accurately', () => {
  const closeBuckshot = computeShotDamage('toz34_shotgun', 5, false);
  const farBuckshot = computeShotDamage('toz34_shotgun', 24, false);
  const critBuckshot = computeShotDamage('toz34_shotgun', 5, true);
  const outOfRange = computeShotDamage('toz34_shotgun', 40, false);

  assert.ok(closeBuckshot > farBuckshot);
  assert.ok(critBuckshot > closeBuckshot);
  assert.equal(outOfRange, 0);

  // Kill a Knuckle Crawler (110 HP) in one close-range TOZ-34 blast
  let hp = MUTANT_MAX_HP.crawler;
  const hit = applyMutantDamage(hp, closeBuckshot);
  assert.equal(hit.nextHp, 0);
  assert.equal(hit.killed, true);

  // Already-dead mutant cannot be killed twice
  const deadHit = applyMutantDamage(0, 50);
  assert.equal(deadHit.killed, false);

  // HUD snapshot accurately tracks remaining mutants
  const hud = buildWeaponsHudSnapshot(createInitialArsenalState(), 3, 4);
  assert.equal(hud.mutantsRemaining, 3);
  assert.equal(hud.mutantsTotal, 4);
});

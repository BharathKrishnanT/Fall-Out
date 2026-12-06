import test from 'node:test';
import assert from 'node:assert/strict';
import { Terrain3DStorage } from './terrain3d';

test('Terrain3DStorage provides finite continuous heights across expanded 440m Exclusion Zone', () => {
  const storage = new Terrain3DStorage({ worldSize: 440, gridResolution: 225 });
  const coords: Array<[number, number]> = [
    [0, 26], // Player spawn
    [0, 0], // Center courtyard
    [-34, -6], // West truck zone
    [34, -12], // Raised helipad terrace
    [0, -42], // Sunken railway trench
    [-72, -44], // New NW Fuel Depot Bunker pad
    [72, -44], // New NE Cooling Control House pad
    [-74, 42], // New West Quarantine Garage pad
    [74, 42], // New East Relay Annex pad
    [0, 68], // Southern Evacuation Highway
    [165, 145], // Far Red Forest ridge
  ];
  for (const [x, z] of coords) {
    const h = storage.getHeightAt(x, z);
    assert.ok(Number.isFinite(h), `Height at (${x},${z}) should be finite`);
    const n = storage.getNormalAt(x, z);
    const len = Math.hypot(n.x, n.y, n.z);
    assert.ok(Math.abs(len - 1) < 0.01, `Normal at (${x},${z}) should be unit length`);
    assert.ok(n.y > 0.3, `Normal Y at (${x},${z}) should point upward`);
  }
});

test('Terrain3DStorage grades inner & outer playable pads and raises surrounding Exclusion Zone ridges', () => {
  const storage = new Terrain3DStorage({ worldSize: 440, gridResolution: 225 });

  // Spawn avenue & extended southern highway are graded level asphalt
  const spawn = storage.sample(0, 26);
  assert.ok(Math.abs(spawn.height) < 0.25, `Spawn should be nearly level, got ${spawn.height}`);
  assert.ok(spawn.asphaltWeight > 0.5, `Spawn should be on paved asphalt road, got ${spawn.asphaltWeight}`);

  const southHwy = storage.sample(0, 68);
  assert.ok(Math.abs(southHwy.height) < 0.35, `Southern highway should be graded level, got ${southHwy.height}`);
  assert.ok(southHwy.asphaltWeight > 0.45, `Southern highway should be asphalt, got ${southHwy.asphaltWeight}`);

  // New outer enterable building pads are graded concrete
  const nwDepot = storage.sample(-72, -44);
  assert.ok(Math.abs(nwDepot.height - 0.15) < 0.35, `NW Depot pad should be flat concrete, got ${nwDepot.height}`);
  assert.ok(nwDepot.concreteWeight > 0.45, 'NW Depot pad should have concrete splat weight');

  const eastAnnex = storage.sample(74, 42);
  assert.ok(Math.abs(eastAnnex.height - 0.1) < 0.35, `East Annex pad should be flat concrete, got ${eastAnnex.height}`);

  // East Helipad is a raised terrace (~1.15m)
  const helipad = storage.sample(34, -12);
  assert.ok(helipad.height > 0.85, `Helipad terrace should be elevated, got ${helipad.height}`);
  assert.ok(helipad.concreteWeight > 0.5, 'Helipad terrace should have concrete splat weight');

  // Underground Railway approach is excavated into an earthen cut (< -0.5m)
  const railCut = storage.sample(0, -42);
  assert.ok(railCut.height < -0.5, `Railway approach should be sunken, got ${railCut.height}`);

  // Outer Exclusion Zone valley ridges rise significantly above yard level (> 4m)
  const outerRidge = storage.getHeightAt(165, -155);
  assert.ok(outerRidge > 3.5, `Outer Red Forest valley hills should rise above courtyard, got ${outerRidge}`);
});

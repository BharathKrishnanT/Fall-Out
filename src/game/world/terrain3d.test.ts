import test from 'node:test';
import assert from 'node:assert/strict';
import { Terrain3DStorage } from './terrain3d';

test('Terrain3DStorage provides finite continuous heights across expanded 620m Exclusion Zone', () => {
  const storage = new Terrain3DStorage({ worldSize: 620, gridResolution: 257 });
  const coords: Array<[number, number]> = [
    [0, 26], // Player spawn
    [-11.5, 18.2], // Sector 4 Crafting Workshop pad
    [0, 0], // Center courtyard
    [-34, -6], // West truck zone
    [34, -12], // Raised helipad terrace
    [0, -42], // Sunken railway trench
    [-72, -44], // Mid-ring NW Fuel Depot Bunker pad
    [72, -44], // Mid-ring NE Cooling Control House pad
    [-74, 42], // Mid-ring West Quarantine Garage pad
    [74, 42], // Mid-ring East Relay Annex pad
    [-118, -74], // Far-outer NW Duga Telemetry pad
    [118, -74], // Far-outer NE Pripyat Waterworks pad
    [-116, 86], // Far-outer SW Armored Motor Depot pad
    [116, 86], // Far-outer SE Freight Rail Shed pad
    [0, 96], // Extended Southern Evacuation Highway
    [235, -225], // Far Red Forest ridge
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

test('Terrain3DStorage grades inner, workshop, and far-outer playable pads and raises surrounding Exclusion Zone ridges', () => {
  const storage = new Terrain3DStorage();

  assert.ok(storage.worldSize >= 600, `Default worldSize should be expanded (>=600m), got ${storage.worldSize}`);

  // Spawn avenue & Crafting Workshop pad are graded level
  const spawn = storage.sample(0, 26);
  assert.ok(Math.abs(spawn.height) < 0.25, `Spawn should be nearly level, got ${spawn.height}`);
  assert.ok(spawn.asphaltWeight > 0.5, `Spawn should be on paved asphalt road, got ${spawn.asphaltWeight}`);

  const workshop = storage.sample(-11.5, 18.2);
  assert.ok(Math.abs(workshop.height) < 0.25, `Crafting Workshop pad should be level, got ${workshop.height}`);
  assert.ok(workshop.concreteWeight > 0.45, `Crafting Workshop pad should be concrete, got ${workshop.concreteWeight}`);

  const southHwy = storage.sample(0, 88);
  assert.ok(Math.abs(southHwy.height) < 0.35, `Extended southern highway should be graded level, got ${southHwy.height}`);
  assert.ok(southHwy.asphaltWeight > 0.45, `Extended southern highway should be asphalt, got ${southHwy.asphaltWeight}`);

  // Far-outer enterable building pads are graded concrete
  const farNw = storage.sample(-118, -74);
  assert.ok(Math.abs(farNw.height - 0.6) < 0.35, `Far NW Telemetry pad should be flat concrete, got ${farNw.height}`);
  assert.ok(farNw.concreteWeight > 0.45, 'Far NW Telemetry pad should have concrete splat weight');

  const farSe = storage.sample(116, 86);
  assert.ok(Math.abs(farSe.height - 0.3) < 0.35, `Far SE Rail Yard pad should be flat concrete, got ${farSe.height}`);

  // East Helipad is a raised terrace (~1.15m)
  const helipad = storage.sample(34, -12);
  assert.ok(helipad.height > 0.85, `Helipad terrace should be elevated, got ${helipad.height}`);
  assert.ok(helipad.concreteWeight > 0.5, 'Helipad terrace should have concrete splat weight');

  // Underground Railway approach is excavated into an earthen cut (< -0.5m)
  const railCut = storage.sample(0, -42);
  assert.ok(railCut.height < -0.5, `Railway approach should be sunken, got ${railCut.height}`);

  // Outer Exclusion Zone valley ridges rise significantly above yard level (> 4m)
  const outerRidge = storage.getHeightAt(235, -225);
  assert.ok(outerRidge > 3.5, `Outer Red Forest valley hills should rise above courtyard, got ${outerRidge}`);
});

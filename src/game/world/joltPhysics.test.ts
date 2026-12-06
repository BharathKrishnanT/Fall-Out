import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FacilityPhysicsWorld,
  SectorAiDirector,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  canCreatureOpenDoor,
} from './physicsAndAi';
import { CREATURE_PACK_SPECS } from './characters';
import { createAshPhysicsState, stepAshPhysics } from './ashPhysics';

test('JoltPhysics WASM loads, blocks closed doors & walls, opens doorways, and pushes dynamic crates', async () => {
  const world = new FacilityPhysicsWorld(0, 4, () => 0);
  await world.readyPromise;
  assert.equal(world.isJoltActive(), true, 'JoltPhysics WASM should be active');

  // Add a wall with a doorway centered at x=0, z=0 (left & right jambs + closed door)
  world.addStaticBox({ x: -2.2, y: 1.5, z: 0, hx: 1.2, hy: 1.5, hz: 0.25 });
  world.addStaticBox({ x: 2.2, y: 1.5, z: 0, hx: 1.2, hy: 1.5, hz: 0.25 });
  world.addDoorCollider('test_door', { x: 0, y: 1.35, z: 0, hx: 1.0, hy: 1.35, hz: 0.1 });

  // Try walking north (-Z) into the closed door for 1.5s
  for (let i = 0; i < 90; i++) {
    world.step(1 / 60, 0, -5.0);
  }
  assert.ok(
    world.playerBody.position.z > 0.35,
    `Closed door in JoltPhysics should block player (got z=${world.playerBody.position.z})`,
  );

  // Swing the door open by 90 degrees around left hinge (-1, 0) -> door center moves to (-1, -1)
  world.updateDoorTransform('test_door', -1.0, 1.35, -1.0, Math.PI / 2);

  // Now walk north (-Z) straight through the open doorway!
  for (let i = 0; i < 90; i++) {
    world.step(1 / 60, 0, -5.0);
  }
  assert.ok(
    world.playerBody.position.z < -1.5,
    `Open door in JoltPhysics should let player pass inside (got z=${world.playerBody.position.z})`,
  );

  // Place a dynamic crate directly ahead of the player and push into it
  const crateMesh = new THREE.Object3D();
  const startCrateZ = world.playerBody.position.z - 1.2;
  world.addDynamicProp({
    id: 'test_crate',
    kind: 'crate',
    x: world.playerBody.position.x,
    z: startCrateZ,
    hx: 0.4,
    hy: 0.4,
    hz: 0.4,
    mass: 14,
    mesh: crateMesh,
  });

  for (let i = 0; i < 60; i++) {
    world.step(1 / 60, 0, -4.5);
  }
  const pushedPos = world.getDynamicPropPosition('test_crate')!;
  assert.ok(
    pushedPos.z < startCrateZ - 0.3,
    `JoltPhysics dynamic crate should be pushed forward by player (start=${startCrateZ}, after=${pushedPos.z})`,
  );

  world.dispose();
});

test('JoltPhysics applies real rigid-body collision to creatures, dynamic rubble, and expanded arena bounds', async () => {
  const world = new FacilityPhysicsWorld(72, 68, () => 0);
  await world.readyPromise;
  assert.equal(world.isJoltActive(), true);

  // Player can move freely in the expanded outer Sector 4 (up to +-98 x +-94)
  for (let i = 0; i < 60; i++) {
    world.step(1 / 60, 6.0, 4.0);
  }
  assert.ok(world.playerBody.position.x > 75 && world.playerBody.position.x <= WORLD_MAX_X);
  assert.ok(world.playerBody.position.z > 70 && world.playerBody.position.z <= WORLD_MAX_Z);

  // Register a closed building door at (10, 0) and a creature trying to charge through it
  world.addDoorCollider('bunker_door', { x: 10, y: 1.4, z: 0, hx: 1.4, hy: 1.4, hz: 0.14 });
  world.addCreatureBody('creature_wraith', 10, 3.0, 0.7, 160);

  const velMap = new Map<string, { vx: number; vz: number }>();
  velMap.set('creature_wraith', { vx: 0, vz: -5.5 });
  for (let i = 0; i < 90; i++) {
    world.step(1 / 60, 0, 0, velMap);
  }
  const blockedPos = world.getCreaturePosition('creature_wraith')!;
  assert.ok(
    blockedPos.z > 0.55,
    `Closed kinematic door must physically block creature rigid body (got z=${blockedPos.z})`,
  );

  // Place a dynamic concrete rubble chunk in front of a charging creature and confirm creature shoves it
  const rubbleMesh = new THREE.Object3D();
  world.addCreatureBody('creature_goliath', -20, 4.0, 0.78, 220);
  world.addDynamicProp({
    id: 'test_rubble',
    kind: 'rubble',
    x: -20,
    z: 2.0,
    hx: 0.36,
    hy: 0.24,
    hz: 0.3,
    mass: 14,
    mesh: rubbleMesh,
  });

  velMap.set('creature_goliath', { vx: 0, vz: -5.5 });
  for (let i = 0; i < 60; i++) {
    world.step(1 / 60, 0, 0, velMap, { x: 2.5, z: 0 });
  }
  const rubbleAfter = world.getDynamicPropPosition('test_rubble')!;
  assert.ok(
    rubbleAfter.z < 1.3,
    `Charging creature rigid body must physically push dynamic rubble (got z=${rubbleAfter.z})`,
  );

  world.dispose();
});

test('Exclusive door-opening rule: ONLY Flayed Goliath can open closed building doors', () => {
  // Verify pure spec & helper invariant
  const doorBreachers = CREATURE_PACK_SPECS.filter((c) => c.canOpenDoors);
  assert.equal(doorBreachers.length, 1, 'Exactly ONE creature in the pack should be able to open doors');
  assert.equal(doorBreachers[0].archetype, 'flayed_goliath');
  assert.equal(canCreatureOpenDoor('flayed_goliath'), true);
  assert.equal(canCreatureOpenDoor('spike_wraith'), false);
  assert.equal(canCreatureOpenDoor('crawler'), false);
  assert.equal(canCreatureOpenDoor('jaw_fiend'), false);

  // Verify live SectorAiDirector enforcement when all creatures stand right beside a closed door
  const director = new SectorAiDirector([], false, CREATURE_PACK_SPECS);
  const doorX = 0;
  const doorZ = 0;
  for (const c of director.creatures) {
    c.vehicle.position.set(doorX, 0, doorZ + 1.8);
    c.state = 'investigate';
  }

  const breachedBy: string[] = [];
  director.update(
    1 / 60,
    new THREE.Vector3(doorX, 0, doorZ - 3.0), // Player hiding just inside building behind closed door
    'alive',
    true,
    0,
    [false, false, false],
    [],
    new THREE.Vector3(0, 0, -40),
    () => {},
    () => {},
    () => {},
    'mist',
    600,
    undefined,
    [{ id: 'door_pump_house', buildingName: 'Central Pumping Station', x: doorX, z: doorZ, isOpen: false }],
    (creature, doorId) => {
      breachedBy.push(`${creature.archetype}:${doorId}`);
    },
  );

  assert.deepEqual(
    breachedBy,
    ['flayed_goliath:door_pump_house'],
    'Only Flayed Goliath should trigger onCreatureOpenDoor',
  );
});

test('Ash 3D Physics applies gravity, blizzard wind drift, roof/wall collision, ground settling, and wake kick-up', () => {
  const state = createAshPhysicsState(4, 0, 0);
  // Particle 0: falling freely in open air under ash blizzard wind
  state.positions[0] = 0;
  state.positions[1] = 10;
  state.positions[2] = 0;
  state.velocities[0] = 0;
  state.velocities[1] = 0;
  state.velocities[2] = 0;
  state.settledTimer[0] = 0;

  // Particle 1: falling straight onto a building roof at y=5 (center y=2.5, hy=2.5)
  state.positions[3] = 20;
  state.positions[4] = 5.05;
  state.positions[5] = 0;
  state.velocities[3] = 0;
  state.velocities[4] = -3.0;
  state.velocities[5] = 0;
  state.settledTimer[1] = 0;

  // Particle 2: settled on ground at (5, 0.04, 0), about to be kicked up by sprinting player wake
  state.positions[6] = 5.4;
  state.positions[7] = 0.04;
  state.positions[8] = 0;
  state.velocities[6] = 0;
  state.velocities[7] = 0;
  state.velocities[8] = 0;
  state.settledTimer[2] = 2.0;

  // Particle 3: low above ground, should settle onto ground y=0
  state.positions[9] = -10;
  state.positions[10] = 0.05;
  state.positions[11] = 0;
  state.velocities[9] = 0;
  state.velocities[10] = -2.5;
  state.velocities[11] = 0;
  state.settledTimer[3] = 0;

  state.drag[0] = 2.0;

  const obstacles = [{ x: 20, y: 2.5, z: 0, hx: 4, hy: 2.5, hz: 4 }];
  const wakeActors = [{ x: 5.0, y: 1.0, z: 0, vx: 7.0, vz: 0, radius: 0.7 }];

  for (let i = 0; i < 45; i++) {
    stepAshPhysics(state, 1 / 60, 'ash_blizzard', 0, 0, () => 0, obstacles, wakeActors);
  }

  // Particle 0 drifted downwind (+X) and fell downward
  assert.ok(state.positions[0] > 0.3, `Ash should drift laterally with blizzard wind (got x=${state.positions[0]})`);
  assert.ok(state.positions[1] < 10.0, `Ash should descend under gravity (got y=${state.positions[1]})`);

  // Particle 1 landed & settled on roof top (~5.03), never falling inside building
  assert.ok(
    state.positions[4] >= 4.95,
    `Ash should settle on building roof instead of falling indoors (got y=${state.positions[4]})`,
  );

  // Particle 2 was kicked upward off the ground by the sprinting player wake!
  assert.ok(
    state.positions[7] > 0.2,
    `Moving actor wake should kick settled ash back into the air (got y=${state.positions[7]})`,
  );

  // Particle 3 settled cleanly onto Terrain3D ground (y >= 0.03)
  assert.ok(
    state.positions[10] >= 0.03 && state.settledTimer[3] > 0,
    `Ash hitting Terrain3D ground should settle (got y=${state.positions[10]}, settled=${state.settledTimer[3]})`,
  );
});

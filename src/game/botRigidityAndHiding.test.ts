import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FacilityPhysicsWorld,
  SectorAiDirector,
  findNearestShelterDoor,
  isPointInsideDoorShelter,
  type DoorStateQuery,
} from './world/physicsAndAi';
import { interpretSquadCommand } from './rules';

test('FacilityPhysicsWorld.resolveActorMotion stops bots from passing through walls and closed doors, then allows passage when door opens', () => {
  const physics = new FacilityPhysicsWorld(0, 20);
  // Left & right front wall flanking a 2m doorway at z = 0
  physics.addStaticBox({ x: -3, y: 2, z: 0, hx: 2.0, hy: 2.0, hz: 0.24, rotY: 0 });
  physics.addStaticBox({ x: 3, y: 2, z: 0, hx: 2.0, hy: 2.0, hz: 0.24, rotY: 0 });
  // Closed hinged steel door blocking the doorway at (0, 1.3, 0)
  physics.addDoorCollider('door_bunker', { x: 0, y: 1.3, z: 0, hx: 1.0, hy: 1.3, hz: 0.12, rotY: 0 });

  // Attempt to move a bot straight through the solid left wall (x=-3, z=1.5 -> z=-1.5)
  const hitWall = physics.resolveActorMotion(-3, 1.5, -3, -1.5, 0.48);
  assert.equal(hitWall.collided, true);
  assert.ok(hitWall.z > 0.4, `Bot must stay outside wall (got z=${hitWall.z})`);

  // Attempt to move a bot straight through the CLOSED door at x=0 (z=1.2 -> z=-1.2)
  const hitDoor = physics.resolveActorMotion(0, 1.2, 0, -1.2, 0.48);
  assert.equal(hitDoor.collided, true);
  assert.ok(hitDoor.z > 0.3, `Bot must be blocked by closed door (got z=${hitDoor.z})`);

  // Swing door 90 degrees inward around left hinge (-1, 0) -> door leaf now lies along x=-1, z=-1
  physics.updateDoorTransform('door_bunker', -1.0, 1.3, -1.0, Math.PI / 2);

  // Bot can now walk cleanly through the open doorway center (x=0.15)
  const throughOpen = physics.resolveActorMotion(0.15, 1.2, 0.15, -1.2, 0.48);
  assert.ok(throughOpen.z < -0.5, `Bot should pass through open doorway (got z=${throughOpen.z})`);
  physics.dispose();
});

test('Squad bot approaches building door when threatened, opens door, hides inside, closes door behind them, then re-opens door to exit when safe', () => {
  const ai = new SectorAiDirector(
    [],
    true,
    [
      {
        id: 'creature_wraith',
        archetype: 'spike_wraith',
        name: 'Rebar Wraith',
        spawnX: 12,
        spawnZ: 8,
        patrolSpeed: 2.0,
        chaseSpeed: 3.0,
        lungeSpeed: 5.0,
        damage: 40,
        canOpenDoors: false,
      },
    ],
    1,
  );

  const bot = ai.bots[0];
  bot.vehicle.position.set(0, 0, 5.5);

  const door: DoorStateQuery = {
    id: 'door_relay',
    buildingName: 'West Relay Bunker',
    x: 0,
    z: 2.5,
    isOpen: false,
    currentAngle: 0,
    outsideX: 0,
    outsideZ: 4.3,
    insideX: 0,
    insideZ: -0.5,
    buildingCenterX: 0,
    buildingCenterZ: 0,
    interiorHalfW: 2.8,
    interiorHalfD: 2.2,
    buildingYaw: 0,
  };

  const doorEvents: Array<{ open: boolean; phase: string }> = [];
  const playerPos = new THREE.Vector3(-45, 0, -45);
  const breakers: [boolean, boolean, boolean] = [true, true, true];
  const escapePos = new THREE.Vector3(-34, 0, -6);

  // Phase A: Creature close by (10m away) -> bot runs to doorway, opens door, enters room, closes door behind them, and hides!
  for (let step = 0; step < 90; step++) {
    ai.creatures[0].vehicle.position.set(10, 0, 8);
    // Simulate smooth door swing when toggled
    const targetAngle = door.isOpen ? 1.6 : 0;
    door.currentAngle = (door.currentAngle ?? 0) + (targetAngle - (door.currentAngle ?? 0)) * 0.35;

    ai.update(
      0.1,
      playerPos,
      'alive',
      false,
      0,
      breakers,
      [],
      escapePos,
      () => {},
      () => {},
      () => {},
      'mist',
      600,
      undefined,
      [door],
      undefined,
      undefined,
      undefined,
      undefined,
      5.5,
      [],
      undefined,
      undefined,
      (_b, _doorId, shouldOpen) => {
        door.isOpen = shouldOpen;
        doorEvents.push({ open: shouldOpen, phase: bot.hidePhase });
      },
    );
  }

  assert.ok(
    doorEvents.some((e) => e.open === true),
    'Bot should open the closed steel door to enter the building',
  );
  assert.ok(
    doorEvents.some((e) => e.open === false),
    'Bot should close the steel door behind them after entering the building',
  );
  assert.equal(door.isOpen, false, 'Door should be shut while bot is hiding inside');
  assert.equal(bot.hidePhase, 'hiding', 'Bot should settle into hiding phase indoors');
  assert.equal(
    isPointInsideDoorShelter(bot.vehicle.position.x, bot.vehicle.position.z, door),
    true,
    'Bot position must be inside the shelter room',
  );

  // Phase B: Creature leaves area (50m away) -> after hideTimer elapses, bot opens door and exits cleanly!
  doorEvents.length = 0;
  for (let step = 0; step < 110; step++) {
    ai.creatures[0].vehicle.position.set(55, 0, 55);
    const targetAngle = door.isOpen ? 1.6 : 0;
    door.currentAngle = (door.currentAngle ?? 0) + (targetAngle - (door.currentAngle ?? 0)) * 0.35;

    ai.update(
      0.1,
      playerPos,
      'alive',
      false,
      0,
      breakers,
      [],
      escapePos,
      () => {},
      () => {},
      () => {},
      'mist',
      600,
      undefined,
      [door],
      undefined,
      undefined,
      undefined,
      undefined,
      5.5,
      [],
      undefined,
      undefined,
      (_b, _doorId, shouldOpen) => {
        door.isOpen = shouldOpen;
        doorEvents.push({ open: shouldOpen, phase: bot.hidePhase });
      },
    );
  }

  assert.ok(
    doorEvents.some((e) => e.open === true),
    'Bot should re-open the closed door to exit the building once the threat has passed',
  );
  assert.equal(bot.hidePhase, 'none', 'Bot should finish exiting and resume mission');
  assert.ok(findNearestShelterDoor(0, 6, 40, 40, [door]) !== null);
});

test('interpretSquadCommand recognizes hide indoors and cover orders', () => {
  const res = interpretSquadCommand('Squad, hide inside the bunker and close the door!');
  assert.equal(res.directive, 'hide_indoors');
});

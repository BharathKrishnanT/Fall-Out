import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ESCAPE_MODE_INFO,
  RECIPES,
  checkEscapeReady,
  craftRecipe,
  createEmptyInventory,
} from '../rules';
import type { EscapeMode, ResourceId } from '../types';
import {
  SectorAiDirector,
  buildVisionOccluders,
  hasCreatureLineOfSight,
  segmentIntersectsObb2D,
  type VisionOccluder,
} from './physicsAndAi';

test('2D OBB sightline raycast accurately blocks vision through walls & closed doors and opens when door opens', () => {
  const wall: VisionOccluder = { x: 0, z: 0, hx: 4, hz: 0.4, rotY: 0, kind: 'wall' };
  assert.equal(segmentIntersectsObb2D(0, 6, 0, -6, wall), true, 'Wall should block line of sight');
  assert.equal(segmentIntersectsObb2D(-8, 6, -8, -6, wall), false, 'Clear path beside wall should have LOS');

  // Rotated wall at 45 degrees
  const diagWall: VisionOccluder = { x: 0, z: 0, hx: 3, hz: 0.3, rotY: Math.PI / 4, kind: 'wall' };
  assert.equal(segmentIntersectsObb2D(-4, -4, 4, 4, diagWall), true, 'Diagonal wall blocks perpendicular ray');
  assert.equal(segmentIntersectsObb2D(-6, 5, 6, 5, diagWall), false, 'Ray clear of diagonal wall passes');

  // Door closed vs open via buildVisionOccluders
  const closedOccluders = buildVisionOccluders(
    [],
    [{ id: 'door_1', x: 0, z: 0, hx: 0.8, hz: 0.15, rotY: 0, isOpen: false }],
  );
  assert.equal(hasCreatureLineOfSight(0, 4, 0, -4, closedOccluders), false, 'Closed door must block creature sight');

  const openOccluders = buildVisionOccluders(
    [],
    [{ id: 'door_1', x: 0, z: 0, hx: 0.8, hz: 0.15, rotY: 0, isOpen: true }],
  );
  assert.equal(hasCreatureLineOfSight(0, 4, 0, -4, openOccluders), true, 'Open door allows clear line of sight');
});

test('creature chases player while in sight, searches outside closed room door when player hides, then gives up and leaves', () => {
  const ai = new SectorAiDirector(
    [],
    false,
    [
      {
        id: 'creature_wraith',
        archetype: 'spike_wraith',
        name: 'Rebar Wraith',
        spawnX: 0,
        spawnZ: 12,
        patrolSpeed: 3.4,
        chaseSpeed: 5.0,
        lungeSpeed: 8.6,
        damage: 45,
        canOpenDoors: false,
      },
    ],
    0,
  );
  const wraith = ai.creatures[0];

  // Room at z = 0..6 (walls around x=-4..4, z=-6..0, doorway at x=0, z=0)
  const roomWalls = [
    { x: -2.6, y: 2, z: 0, hx: 1.8, hy: 2, hz: 0.3 }, // front-left wall
    { x: 2.6, y: 2, z: 0, hx: 1.8, hy: 2, hz: 0.3 },  // front-right wall
    { x: 0, y: 2, z: -6, hx: 4.4, hy: 2, hz: 0.3 },   // back wall
    { x: -4.2, y: 2, z: -3, hx: 0.3, hy: 2, hz: 3.2 },
    { x: 4.2, y: 2, z: -3, hx: 0.3, hy: 2, hz: 3.2 },
  ];

  let lostSightEvents = 0;
  let gaveUpEvents = 0;
  let strikes = 0;

  const openDoorOccluders = buildVisionOccluders(roomWalls, [
    { id: 'door_bunker', x: 0, z: 0, hx: 0.8, hz: 0.15, rotY: 0, isOpen: true },
  ]);
  const closedDoorOccluders = buildVisionOccluders(roomWalls, [
    { id: 'door_bunker', x: 0, z: 0, hx: 0.8, hz: 0.15, rotY: 0, isOpen: false },
  ]);
  const closedDoorQuery = [{ id: 'door_bunker', buildingName: 'Control Bunker', x: 0, z: 0, isOpen: false }];

  // Phase 1: Player stands in open doorway (x=0, z=1.5) in clear sight of Wraith (x=0, z=12)
  for (let i = 0; i < 10; i++) {
    ai.update(
      0.1,
      new THREE.Vector3(0, 0, 1.5),
      'alive',
      true,
      0,
      [false, false, false],
      [],
      new THREE.Vector3(0, 0, -40),
      () => { strikes++; },
      () => {},
      () => {},
      'mist',
      700,
      undefined,
      [{ id: 'door_bunker', buildingName: 'Control Bunker', x: 0, z: 0, isOpen: true }],
      undefined,
      undefined,
      undefined,
      undefined,
      5.5,
      openDoorOccluders,
      () => { lostSightEvents++; },
      () => { gaveUpEvents++; },
    );
  }

  assert.equal(wraith.hasSightOfTarget, true, 'Creature must see player while unobstructed');
  assert.equal(wraith.state, 'investigate', 'Creature actively chases player in sight');
  assert.ok(wraith.lastSeenZ !== null && Math.abs(wraith.lastSeenZ - 1.5) < 0.1, 'Creature records last-seen spot');

  // Phase 2: Player ducks inside room (x=0, z=-3) and CLOSES the steel door!
  let sawScanningPhase = false;
  let sawHeadSweep = false;
  let leftArea = false;

  for (let i = 0; i < 140; i++) {
    ai.update(
      0.1,
      new THREE.Vector3(0, 0, -3),
      'alive',
      false,
      0,
      [false, false, false],
      [],
      new THREE.Vector3(0, 0, -40),
      () => { strikes++; },
      () => {},
      () => {},
      'mist',
      700,
      undefined,
      closedDoorQuery,
      undefined,
      undefined,
      undefined,
      undefined,
      5.5,
      closedDoorOccluders,
      () => { lostSightEvents++; },
      () => { gaveUpEvents++; },
    );

    if (wraith.searchPhase === 'scanning_last_seen') {
      sawScanningPhase = true;
      if (Math.abs(wraith.scanYawOffset) > 0.2) sawHeadSweep = true;
    }
    if (wraith.searchPhase === 'leaving' || (wraith.state as string) === 'retreat') {
      leftArea = true;
      break;
    }
  }

  assert.equal(strikes, 0, 'Creature must NEVER strike hidden player through a closed door');
  assert.equal(lostSightEvents, 1, 'Creature should fire lost-sight callback once when door closes');
  assert.equal(sawScanningPhase, true, 'Creature should arrive at last-seen area and scan');
  assert.equal(sawHeadSweep, true, 'Creature should sweep head/body left & right while scanning');
  assert.equal(gaveUpEvents, 1, 'Creature should give up searching after timer expires');
  assert.equal(leftArea, true, 'Creature should leave the area after failing to find hidden player');
  assert.equal(wraith.lastSeenX, null, 'Last-seen memory should be cleared when creature gives up');
});

test('creature chases player around a building corner, searches where player was last seen, and leaves', () => {
  const ai = new SectorAiDirector(
    [],
    false,
    [
      {
        id: 'creature_crawler',
        archetype: 'crawler',
        name: 'Knuckle Crawler',
        spawnX: -12,
        spawnZ: 8,
        patrolSpeed: 3.4,
        chaseSpeed: 5.4,
        lungeSpeed: 9.0,
        damage: 40,
        canOpenDoors: false,
      },
    ],
    0,
  );
  const crawler = ai.creatures[0];

  // Solid building block centered at (0, 0), spanning x: -5..5, z: -5..5
  const buildingBlock: VisionOccluder[] = [{ x: 0, z: 0, hx: 5, hz: 5, rotY: 0, kind: 'wall' }];

  // Step 1: Player visible at corner (-2, 8)
  for (let i = 0; i < 6; i++) {
    ai.update(
      0.1,
      new THREE.Vector3(-2, 0, 8),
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
      700,
      undefined,
      [],
      undefined,
      undefined,
      undefined,
      undefined,
      5.5,
      buildingBlock,
    );
  }
  assert.equal(crawler.hasSightOfTarget, true);
  const rememberedX = crawler.lastSeenX!;
  const rememberedZ = crawler.lastSeenZ!;
  assert.ok(Math.abs(rememberedX - -2) < 0.1 && Math.abs(rememberedZ - 8) < 0.1);

  // Step 2: Player sprints around the far side of the building to (8, -6) — sight broken by building!
  let gaveUp = false;
  for (let i = 0; i < 140; i++) {
    ai.update(
      0.1,
      new THREE.Vector3(8, 0, -6),
      'alive',
      false,
      0,
      [false, false, false],
      [],
      new THREE.Vector3(0, 0, -40),
      () => {},
      () => {},
      () => {},
      'mist',
      700,
      undefined,
      [],
      undefined,
      undefined,
      undefined,
      undefined,
      5.5,
      buildingBlock,
      undefined,
      () => { gaveUp = true; },
    );
    if (gaveUp) break;
  }

  assert.equal(gaveUp, true, 'Crawler should search the building corner where player was last seen and then leave');
  assert.equal(crawler.state, 'retreat', 'Crawler enters retreat/leaving state after giving up');
  assert.equal(crawler.hasSightOfTarget, false);
});

test('all 3 Escape Route Modes (truck, helicopter, railway) are fully craftable and winnable from standard yard loot', () => {
  // Standard outdoor yard crate pool matching ChernobylEngine.ts
  const yardLootPool: Array<Array<{ res: ResourceId; qty: number }>> = [
    [{ res: 'lead_sheet', qty: 2 }, { res: 'steel_plate', qty: 2 }],
    [{ res: 'copper_wire', qty: 2 }, { res: 'welding_rod', qty: 2 }],
    [{ res: 'circuit_board', qty: 2 }, { res: 'battery_pack', qty: 1 }],
    [{ res: 'fuel_cell', qty: 2 }, { res: 'lead_sheet', qty: 1 }],
    [{ res: 'turbine_bearing', qty: 2 }, { res: 'steel_plate', qty: 2 }],
    [{ res: 'circuit_board', qty: 2 }, { res: 'copper_wire', qty: 2 }],
    [{ res: 'battery_pack', qty: 2 }, { res: 'fuel_cell', qty: 1 }],
    [{ res: 'turbine_bearing', qty: 1 }, { res: 'welding_rod', qty: 2 }],
  ];

  const modes: EscapeMode[] = ['truck', 'helicopter', 'railway'];
  for (const mode of modes) {
    let inv = createEmptyInventory();
    for (const crate of yardLootPool) {
      for (const item of crate) {
        inv[item.res] = (inv[item.res] ?? 0) + item.qty;
      }
    }

    const reqParts = ESCAPE_MODE_INFO[mode].requiredParts;
    assert.equal(reqParts.length, 3, `${mode} must require 3 crafted parts`);

    for (const partId of reqParts) {
      const recipe = RECIPES.find((r) => r.id === partId);
      assert.ok(recipe, `Recipe missing for ${partId}`);
      const res = craftRecipe(recipe, inv);
      assert.equal(res.ok, true, `Should be able to craft ${partId} for ${mode} mode`);
      inv = res.inventory;
    }

    const notYetReady = checkEscapeReady(mode, [true, true, false], reqParts);
    assert.equal(notYetReady.ready, false, `${mode} cannot win with only 2/3 power breakers`);

    const ready = checkEscapeReady(mode, [true, true, true], reqParts);
    assert.equal(ready.ready, true, `${mode} must be ready to win once 3/3 breakers and 3/3 parts are done`);
  }
});

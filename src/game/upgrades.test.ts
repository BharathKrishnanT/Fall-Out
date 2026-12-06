import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeSafeThirdPersonCameraPos,
  resolveSweptRigidMotion,
  type PhysicsObstacle,
} from './world/physicsAndAi';
import { CREATURE_MODEL_MANIFEST } from './world/characters';
import { SFX_MANIFEST } from './audio';
import {
  ENDING_CUTSCENES,
  getActiveCutsceneCaption,
  isVictoryEnding,
  resolveGameOverEndingKind,
  resolveVictoryEndingKind,
} from './endingCutscenes';
import type { EndingKind } from './types';

test('resolveSweptRigidMotion prevents high-speed tunneling through a 0.42m building wall', () => {
  const wall: PhysicsObstacle = {
    x: 0,
    y: 2.0,
    z: 10,
    hx: 5.0,
    hy: 2.2,
    hz: 0.27, // 0.42m wall + 0.06m padding per side
    rotY: 0,
  };

  // Simulate extreme sprint jump trying to jump straight across the wall from z = 11.2 to z = 8.4 in one tick
  const resolved = resolveSweptRigidMotion(0, 11.2, 0, 8.4, 0.56, 0.52, [wall], []);
  assert.equal(resolved.collided, true);
  assert.ok(
    resolved.z >= wall.z + wall.hz + 0.5,
    `Player must stay strictly outside the wall (z=${resolved.z.toFixed(3)})`,
  );
});

test('resolveSweptRigidMotion blocks closed doorway and allows walking through once door swings open', () => {
  const leftWall: PhysicsObstacle = { x: -3.0, y: 2.0, z: 0, hx: 1.9, hy: 2.2, hz: 0.27, rotY: 0 };
  const rightWall: PhysicsObstacle = { x: 3.0, y: 2.0, z: 0, hx: 1.9, hy: 2.2, hz: 0.27, rotY: 0 };
  const closedDoor = { x: 0, y: 1.35, z: 0, hx: 1.05, hy: 1.35, hz: 0.14, rotY: 0 };

  // Closed door blocks movement from z = 1.2 -> z = -0.8
  const blocked = resolveSweptRigidMotion(0, 1.2, 0, -0.8, 0.56, 0.52, [leftWall, rightWall], [closedDoor]);
  assert.equal(blocked.collided, true);
  assert.ok(blocked.z > 0.5, `Closed door must block entry (z=${blocked.z.toFixed(3)})`);

  // Once door swings 90 deg open around hinge at x = -1.05, center moves to (-1.05, 1.05) with rotY = Math.PI/2
  const openDoor = { x: -1.05, y: 1.35, z: 1.05, hx: 1.05, hy: 1.35, hz: 0.14, rotY: Math.PI / 2 };
  const passed = resolveSweptRigidMotion(0, 1.0, 0, -0.8, 0.56, 0.52, [leftWall, rightWall], [openDoor]);
  assert.ok(passed.z < -0.5, `Open doorway should allow clean passage (z=${passed.z.toFixed(3)})`);
});

test('resolveSweptRigidMotion holds firm at rotated building corner seams', () => {
  const rot = 0.42;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const wallA: PhysicsObstacle = { x: 0, y: 2.0, z: 0, hx: 4.0, hy: 2.2, hz: 0.27, rotY: rot };
  const wallB: PhysicsObstacle = {
    x: 4.0 * cos,
    y: 2.0,
    z: -4.0 * sin,
    hx: 0.27,
    hy: 2.2,
    hz: 4.0,
    rotY: rot,
  };

  // Push diagonally toward corner seam from outside
  const outsideX = 4.6 * cos + 1.4 * sin;
  const outsideZ = -4.6 * sin + 1.4 * cos;
  const insideTargetX = 3.2 * cos - 1.2 * sin;
  const insideTargetZ = -3.2 * sin - 1.2 * cos;

  const res = resolveSweptRigidMotion(outsideX, outsideZ, insideTargetX, insideTargetZ, 0.56, 0.52, [wallA, wallB], []);
  assert.equal(res.collided, true);
  assert.notEqual(res.x, insideTargetX);
});

test('computeSafeThirdPersonCameraPos pulls camera in front of intervening wall', () => {
  const wall: PhysicsObstacle = { x: 0, y: 2.0, z: 2.0, hx: 6.0, hy: 2.2, hz: 0.27, rotY: 0 };
  const safe = computeSafeThirdPersonCameraPos(0, 0.4, 0, 3.8, [wall], []);
  assert.ok(safe.z < wall.z - wall.hz, `Camera must pull in front of wall (z=${safe.z.toFixed(3)})`);
  assert.ok(safe.z > 0.4, 'Camera should still stay behind player pivot');
});

test('all 4 real 3D creature model files in CREATURE_MODEL_MANIFEST exist on disk', () => {
  const entries = Object.entries(CREATURE_MODEL_MANIFEST);
  assert.equal(entries.length, 4);
  for (const [archetype, spec] of entries) {
    const rel = spec.url.replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', rel);
    assert.ok(fs.existsSync(fullPath), `Missing 3D creature model for ${archetype}: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 100_000, `Creature model ${archetype} is unexpectedly small (${stat.size} bytes)`);
  }
});

test('all 27 real recorded SFX files in SFX_MANIFEST exist on disk', () => {
  const entries = Object.entries(SFX_MANIFEST);
  assert.equal(entries.length, 27);
  for (const [key, url] of entries) {
    const rel = url.replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', rel);
    assert.ok(fs.existsSync(fullPath), `Missing SFX file for ${key}: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 1000, `SFX file ${key} is unexpectedly small (${stat.size} bytes)`);
  }
});

test('ending cutscenes cover all 5 endings with timed captions and correct outcomes', () => {
  assert.equal(resolveVictoryEndingKind('truck'), 'victory_truck');
  assert.equal(resolveVictoryEndingKind('helicopter'), 'victory_helicopter');
  assert.equal(resolveVictoryEndingKind('railway'), 'victory_railway');
  assert.equal(resolveGameOverEndingKind('creature'), 'gameover_creature');
  assert.equal(resolveGameOverEndingKind('radiation'), 'gameover_radiation');

  const allEndings: EndingKind[] = [
    'victory_truck',
    'victory_helicopter',
    'victory_railway',
    'gameover_creature',
    'gameover_radiation',
  ];

  for (const kind of allEndings) {
    const spec = ENDING_CUTSCENES[kind];
    assert.ok(spec.durationSec >= 5.5 && spec.durationSec <= 9.0);
    assert.equal(isVictoryEnding(kind), kind.startsWith('victory_'));
    const capStart = getActiveCutsceneCaption(kind, 0.05);
    const capMid = getActiveCutsceneCaption(kind, 0.5);
    const capEnd = getActiveCutsceneCaption(kind, 0.92);
    assert.ok(capStart.text.length > 10);
    assert.notEqual(capStart.text, capMid.text);
    assert.notEqual(capMid.text, capEnd.text);
  }
});

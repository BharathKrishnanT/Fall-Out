import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  ESCAPE_MODE_INFO,
  getCompassBearing,
  getPlayModeRules,
} from '../rules';
import {
  IMPORTED_ASSET_MANIFEST,
  buildSector4AssetPlacements,
  type ImportedAssetId,
} from './assetLoader';
import {
  SectorAiDirector,
  selectCreatureTarget,
  type CreatureTargetCandidate,
} from './physicsAndAi';

test('all 23 imported Poly Haven 3D glTF assets and external buffer/texture URIs exist on disk', () => {
  const assetIds = Object.keys(IMPORTED_ASSET_MANIFEST) as ImportedAssetId[];
  assert.equal(assetIds.length, 23, 'Expected 23 imported photogrammetry models');

  const publicDir = path.resolve(process.cwd(), 'public');
  let missingCount = 0;

  for (const id of assetIds) {
    const relUrl = IMPORTED_ASSET_MANIFEST[id].url.replace(/^\//, '');
    const gltfPath = path.join(publicDir, relUrl);
    assert.ok(fs.existsSync(gltfPath), `Missing glTF file for ${id}: ${gltfPath}`);

    const gltf = JSON.parse(fs.readFileSync(gltfPath, 'utf8')) as {
      buffers?: Array<{ uri?: string }>;
      images?: Array<{ uri?: string }>;
    };
    const baseDir = path.dirname(gltfPath);
    for (const buf of gltf.buffers ?? []) {
      if (buf.uri && !buf.uri.startsWith('data:')) {
        const uriPath = path.join(baseDir, buf.uri);
        if (!fs.existsSync(uriPath)) missingCount += 1;
      }
    }
    for (const img of gltf.images ?? []) {
      if (img.uri && !img.uri.startsWith('data:')) {
        const uriPath = path.join(baseDir, img.uri);
        if (!fs.existsSync(uriPath)) missingCount += 1;
      }
    }
  }

  assert.equal(missingCount, 0, 'Every glTF buffer and PBR texture URI must exist locally');

  const sampleAnchors = [
    {
      buildingId: 'b_control',
      buildingName: 'Control Bunker',
      floorY: 0,
      benchTopPos: new THREE.Vector3(-16, 0.9, 10),
      safePos: new THREE.Vector3(-12, 0, 10),
      safeRotY: 0,
      boxPos: new THREE.Vector3(-14, 0, 8),
      boxRotY: 0,
      itemPos1: new THREE.Vector3(-15, 0.9, 9),
      itemPos2: new THREE.Vector3(-13, 0.9, 9),
      propPos: new THREE.Vector3(-14, 0, 11),
    },
    {
      buildingId: 'b_substation',
      buildingName: 'Substation',
      floorY: 0,
      benchTopPos: new THREE.Vector3(16, 0.9, -12),
      safePos: new THREE.Vector3(12, 0, -12),
      safeRotY: 0,
      boxPos: new THREE.Vector3(14, 0, -14),
      boxRotY: 0,
      itemPos1: new THREE.Vector3(15, 0.9, -13),
      itemPos2: new THREE.Vector3(13, 0.9, -13),
      propPos: new THREE.Vector3(14, 0, -11),
    },
    {
      buildingId: 'b_bunker',
      buildingName: 'Medical Bunker',
      floorY: 0,
      benchTopPos: new THREE.Vector3(0, 0.9, -20),
      safePos: new THREE.Vector3(-2, 0, -20),
      safeRotY: 0,
      boxPos: new THREE.Vector3(2, 0, -22),
      boxRotY: 0,
      itemPos1: new THREE.Vector3(-1, 0.9, -21),
      itemPos2: new THREE.Vector3(1, 0.9, -21),
      propPos: new THREE.Vector3(0, 0, -19),
    },
    {
      buildingId: 'crafting_workshop',
      buildingName: 'Sector 4 Crafting Workshop',
      floorY: 0,
      benchTopPos: new THREE.Vector3(-11.5, 0.9, 18.2),
      safePos: new THREE.Vector3(-13.5, 0, 17.2),
      safeRotY: 0.45,
      boxPos: new THREE.Vector3(-9.5, 0, 17.2),
      boxRotY: 0.45,
      itemPos1: new THREE.Vector3(-12.5, 0.9, 18.2),
      itemPos2: new THREE.Vector3(-10.5, 0.9, 18.2),
      propPos: new THREE.Vector3(-11.5, 0, 19.6),
    },
  ];
  const placements = buildSector4AssetPlacements(sampleAnchors);
  assert.ok(placements.length >= 45, `Expected rich prop dressing, found ${placements.length}`);
  for (const id of assetIds) {
    assert.ok(
      placements.some((p) => p.assetId === id),
      `Asset ${id} should be placed at least once in Sector 4`,
    );
  }
});

test('selectCreatureTarget distributes 4 creatures across player, bots, and remote operators instead of dogpiling local player', () => {
  const candidates: CreatureTargetCandidate[] = [
    { id: 'local_player', kind: 'player', name: 'You', x: 0, z: 20, status: 'alive', noisy: true },
    { id: 'bot_volkov', kind: 'bot', name: 'Sgt. Volkov', x: 3, z: 18, status: 'alive', noisy: true },
    { id: 'bot_kovalenko', kind: 'bot', name: 'Dr. Kovalenko', x: -4, z: 19, status: 'alive', noisy: false },
    { id: 'remote_alpha', kind: 'remote', name: 'Operator-2', x: 2, z: 22, status: 'alive', noisy: true },
  ];

  // Simulate 4 creatures spawning around the squad and choosing targets sequentially
  const claimedCounts = new Map<string, number>();
  const creatureSpawns = [
    { id: 'c1', x: 0, z: 10, currentTargetId: null },
    { id: 'c2', x: 5, z: 12, currentTargetId: null },
    { id: 'c3', x: -6, z: 12, currentTargetId: null },
    { id: 'c4', x: 4, z: 28, currentTargetId: null },
  ];

  const chosenIds: string[] = [];
  for (const creature of creatureSpawns) {
    const picked = selectCreatureTarget(
      creature,
      candidates,
      26,
      0,
      claimedCounts,
    );
    assert.ok(picked, 'Creature must find a valid living target');
    chosenIds.push(picked.target.id);
    claimedCounts.set(picked.target.id, (claimedCounts.get(picked.target.id) ?? 0) + 1);
  }

  const uniqueTargets = new Set(chosenIds);
  assert.ok(
    uniqueTargets.size >= 3,
    `Expected creatures to split across >=3 squad members, got: ${chosenIds.join(', ')}`,
  );
  assert.ok(
    chosenIds.some((id) => id !== 'local_player'),
    'Creatures must target bots or remote teammates, not only the local player',
  );
});

test('selectCreatureTarget skips dead operators and favors closer living bots over distant local player', () => {
  const candidates: CreatureTargetCandidate[] = [
    { id: 'local_player', kind: 'player', name: 'You', x: -35, z: 35, status: 'alive', noisy: false },
    { id: 'bot_dead', kind: 'bot', name: 'Fallen', x: 1, z: 1, status: 'dead', noisy: false },
    { id: 'bot_petrenko', kind: 'bot', name: 'Eng. Petrenko', x: 4, z: 2, status: 'alive', noisy: false },
  ];

  const picked = selectCreatureTarget(
    { id: 'c1', x: 0, z: 0, currentTargetId: null },
    candidates,
    26,
    0,
    new Map(),
  );
  assert.ok(picked);
  assert.equal(picked.target.id, 'bot_petrenko');
});

test('SectorAiDirector spawns correct bot counts per mode and supports injuring & reviving bots', () => {
  const soloAi = new SectorAiDirector([], false, undefined, 0);
  assert.equal(soloAi.bots.length, 0, 'Solo mode should have 0 bots');

  const partialMpAi = new SectorAiDirector([], true, undefined, 2);
  assert.equal(partialMpAi.bots.length, 2, '2P online + backfill should spawn 2 bots');

  const fullCoopAi = new SectorAiDirector([], true, undefined, 3);
  assert.equal(fullCoopAi.bots.length, 3, 'Co-op + Bots should spawn 3 bots');
  const volkov = fullCoopAi.bots[0];
  volkov.status = 'injured';
  volkov.health = 15;
  volkov.bleedoutTimer = 30;

  const revived = fullCoopAi.reviveBot(volkov.id);
  assert.ok(revived, 'reviveBot should return the revived SquadBotAgent');
  assert.equal(volkov.status, 'alive');
  assert.ok(volkov.health >= 65);
  assert.equal(volkov.bleedoutTimer, 0);
});

test('PlayMode rules, EscapeMode zones, and compass bearings are consistent', () => {
  const solo = getPlayModeRules('solo', 1, true);
  assert.equal(solo.botCount, 0);
  assert.ok(solo.radiationTimeSec > 720, 'Solo mode should grant extra radiation buffer');
  assert.equal(solo.startingFirstAid, 2);

  const bots = getPlayModeRules('bots', 1, true);
  assert.equal(bots.botCount, 3);
  assert.equal(bots.radiationTimeSec, 720);

  const mpWithBots = getPlayModeRules('multiplayer', 2, true);
  assert.equal(mpWithBots.botCount, 2);

  const mpHumansOnly = getPlayModeRules('multiplayer', 2, false);
  assert.equal(mpHumansOnly.botCount, 0);

  assert.equal(ESCAPE_MODE_INFO.railway.zoneName, 'North Reactor Tunnel D-4');
  assert.ok(ESCAPE_MODE_INFO.railway.position.z < 0, 'Railway tunnel is north (-Z)');

  assert.equal(getCompassBearing(0, 26, 0, -42), 'N');
  assert.equal(getCompassBearing(0, -6, -34, -6), 'W');
  assert.equal(getCompassBearing(0, -12, 34, -12), 'E');
});

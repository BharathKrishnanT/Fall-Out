import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  CREATURE_ANIMATION_MANIFEST,
  mapMotionBoneToCreatureBone,
  retargetMotionClipToRig,
  selectCreatureAnimSlot,
} from './world/characters';
import { VEHICLE_MODEL_MANIFEST } from './world/models';
import { IMPORTED_ASSET_MANIFEST } from './world/assetLoader';
import { CRAFTING_WORKSHOP_LOCATION, isWithinCraftingWorkshop } from './rules';
import { WORLD_MAX_X, WORLD_MAX_Z, WORLD_MIN_X, WORLD_MIN_Z } from './world/physicsAndAi';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

function assetPath(url: string): string {
  return path.join(PUBLIC_ROOT, url.replace(/^\//, ''));
}

test('All downloaded 3D vehicle, creature motion, and workshop PBR assets exist on disk with valid headers', () => {
  // 3 standalone PBR 3D extraction vehicle GLBs (Truck, Helicopter, Train)
  for (const [mode, spec] of Object.entries(VEHICLE_MODEL_MANIFEST)) {
    const file = assetPath(spec.url);
    assert.ok(fs.existsSync(file), `Vehicle 3D asset missing for ${mode}: ${spec.url}`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.byteLength > 50_000, `Vehicle GLB ${mode} unexpectedly small (${buf.byteLength} bytes)`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `Vehicle ${mode} must be valid binary glTF`);
  }

  // 10 creature skeletal motion GLBs (walk, chase, sprint, attack, search, idle, roar)
  for (const [motionId, url] of Object.entries(CREATURE_ANIMATION_MANIFEST)) {
    const file = assetPath(url);
    assert.ok(fs.existsSync(file), `Creature motion GLB missing for ${motionId}: ${url}`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.byteLength > 10_000, `Creature motion GLB ${motionId} unexpectedly small`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `Motion ${motionId} must be valid binary glTF`);
  }

  // 8 new Poly Haven workshop & spare-parts GLTFs
  const workshopIds = [
    'old_drill_press',
    'bench_vice_01',
    'metal_tool_chest',
    'metal_toolbox',
    'adjustable_wrench',
    'metal_jerrycan_green',
    'medical_box',
    'old_military_crate',
  ] as const;
  for (const id of workshopIds) {
    const spec = IMPORTED_ASSET_MANIFEST[id];
    const file = assetPath(spec.url);
    assert.ok(fs.existsSync(file), `Workshop/spares GLTF missing for ${id}: ${spec.url}`);
    const json = JSON.parse(fs.readFileSync(file, 'utf8')) as { asset?: { version?: string } };
    assert.equal(json.asset?.version, '2.0', `${id} must be glTF 2.0`);
  }
});

test('Creature motion retargeting maps humanoid motion bones to Mixamo and custom Goliath skeletons', () => {
  const mixamoBones = [
    'mixamorig:Hips',
    'mixamorig:Spine1',
    'mixamorig:Head',
    'mixamorig:LeftArm',
    'mixamorig:RightForeArm',
    'mixamorig:LeftUpLeg',
    'mixamorig:RightFoot',
  ];
  assert.equal(mapMotionBoneToCreatureBone('pelvis', mixamoBones), 'mixamorig:Hips');
  assert.equal(mapMotionBoneToCreatureBone('upperarm_l', mixamoBones), 'mixamorig:LeftArm');
  assert.equal(mapMotionBoneToCreatureBone('lowerarm_r', mixamoBones), 'mixamorig:RightForeArm');
  assert.equal(mapMotionBoneToCreatureBone('thigh_l', mixamoBones), 'mixamorig:LeftUpLeg');

  const goliathBones = [
    'Master_Fantasmico_01',
    'Spine1_02',
    'Spine2_03',
    'Neck_04',
    'L_Arm_06',
    'R_Forearm_030',
    'L_UpLeg_019',
    'R_Foot_025',
  ];
  assert.equal(mapMotionBoneToCreatureBone('pelvis', goliathBones), 'Master_Fantasmico_01');
  assert.equal(mapMotionBoneToCreatureBone('upperarm_l', goliathBones), 'L_Arm_06');
  assert.equal(mapMotionBoneToCreatureBone('lowerarm_r', goliathBones), 'R_Forearm_030');
  assert.equal(mapMotionBoneToCreatureBone('foot_r', goliathBones), 'R_Foot_025');

  // Verify retargetMotionClipToRig produces valid quaternion tracks and skips root position
  const dstRoot = new THREE.Group();
  for (const name of ['mixamorig:Hips', 'mixamorig:LeftArm', 'mixamorig:RightArm']) {
    const bone = new THREE.Bone();
    bone.name = name;
    dstRoot.add(bone);
  }

  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6, 0.2, 0));
  const clip = new THREE.AnimationClip('chase', 0.5, [
    new THREE.VectorKeyframeTrack('pelvis.position', [0, 0.5], [0, 1, 0, 0, 1.2, 1]),
    new THREE.QuaternionKeyframeTrack(
      'pelvis.quaternion',
      [0, 0.5],
      [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w],
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperarm_l.quaternion',
      [0, 0.5],
      [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w],
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperarm_r.quaternion',
      [0, 0.5],
      [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w],
    ),
  ]);

  const retargeted = retargetMotionClipToRig(clip, dstRoot, 'chase_retargeted');
  assert.ok(retargeted, 'Retargeted clip should not be null');
  assert.equal(retargeted.tracks.length, 3, 'Root position track should be stripped while keeping bone rotations');
  assert.ok(retargeted.tracks.every((t) => !t.name.endsWith('.position')), 'No position tracks should remain');
  assert.ok(retargeted.tracks.some((t) => t.name === 'mixamorig:LeftArm.quaternion'));
});

test('selectCreatureAnimSlot selects distinct walk, chase, search, and attack slots', () => {
  assert.equal(selectCreatureAnimSlot('patrol', 'none', 1.8), 'walk');
  assert.equal(selectCreatureAnimSlot('patrol', 'none', 0.05), 'idle');
  assert.equal(selectCreatureAnimSlot('investigate', 'moving_to_last_seen', 4.6), 'run');
  assert.equal(selectCreatureAnimSlot('investigate', 'scanning_last_seen', 0.4), 'search');
  assert.equal(selectCreatureAnimSlot('windup', 'none', 1.0), 'windup');
  assert.equal(selectCreatureAnimSlot('lunge', 'none', 6.5), 'lunge');
});

test('Map Crafting Workshop enforces proximity and world bounds reflect expanded map', () => {
  assert.equal(isWithinCraftingWorkshop(0, 26), false, 'Player spawn should be outside the Crafting Workshop');
  assert.equal(
    isWithinCraftingWorkshop(CRAFTING_WORKSHOP_LOCATION.x, CRAFTING_WORKSHOP_LOCATION.z),
    true,
    'Workshop center must be inside Crafting Workshop interact radius',
  );
  assert.equal(
    isWithinCraftingWorkshop(CRAFTING_WORKSHOP_LOCATION.x + 2, CRAFTING_WORKSHOP_LOCATION.z - 2),
    true,
    'Inside Workshop building must allow crafting',
  );
  assert.equal(
    isWithinCraftingWorkshop(CRAFTING_WORKSHOP_LOCATION.x + 15, CRAFTING_WORKSHOP_LOCATION.z),
    false,
    'Far outside Workshop must block remote crafting',
  );

  // Expanded map bounds verification
  assert.ok(WORLD_MAX_X >= 145 && WORLD_MIN_X <= -145, 'X world bounds should be expanded to +-148m');
  assert.ok(WORLD_MAX_Z >= 140 && WORLD_MIN_Z <= -138, 'Z world bounds should be expanded to +-140m');
});

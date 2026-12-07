import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  QUALITY_PRESETS,
  createPerformanceGovernor,
  quantizeShadowFocus,
  stepPerformanceGovernor,
} from './performance';
import { mergeStaticMeshesByMaterial } from './world/meshMerge';

test('PerformanceGovernor downgrades quality smoothly on sustained slow frames and upgrades on headroom', () => {
  const gov = createPerformanceGovernor('high');
  assert.equal(gov.tier, 'high');

  // Cooldown suppresses premature switches during initial shader/GLB warmup
  for (let i = 0; i < 40; i++) {
    const res = stepPerformanceGovernor(gov, 0.04); // 40ms frame (25 FPS)
    if (i < 30) {
      assert.equal(res.changed, false);
    }
  }

  // Sustained 38ms frames after cooldown should step down from high -> balanced
  let steppedToBalanced = false;
  for (let i = 0; i < 80; i++) {
    const res = stepPerformanceGovernor(gov, 0.038);
    if (res.changed && res.preset.tier === 'balanced') {
      steppedToBalanced = true;
      assert.equal(res.preset.enableBloom, false);
      assert.ok(res.preset.maxPixelRatio < QUALITY_PRESETS.high.maxPixelRatio);
      break;
    }
  }
  assert.equal(steppedToBalanced, true, 'Governor should step down to balanced on sustained < 40 FPS');

  // Continued 40ms frames should step down from balanced -> performance (direct WebGL pass)
  let steppedToPerformance = false;
  for (let i = 0; i < 120; i++) {
    const res = stepPerformanceGovernor(gov, 0.04);
    if (res.changed && res.preset.tier === 'performance') {
      steppedToPerformance = true;
      assert.equal(res.preset.enablePostProcessing, false);
      assert.equal(res.preset.maxPixelRatio, 1.0);
      break;
    }
  }
  assert.equal(steppedToPerformance, true, 'Governor should step down to performance if lag persists');

  // Sustained fast frames (8ms = 125 FPS) over 16s should recover performance -> balanced -> high
  let recoveredToBalanced = false;
  let recoveredToHigh = false;
  for (let i = 0; i < 2000; i++) {
    const res = stepPerformanceGovernor(gov, 0.008);
    if (res.changed && res.preset.tier === 'balanced') recoveredToBalanced = true;
    if (res.changed && res.preset.tier === 'high') {
      recoveredToHigh = true;
      break;
    }
  }
  assert.equal(recoveredToBalanced, true, 'Governor should recover back to balanced on sustained fast frames');
  assert.equal(recoveredToHigh, true, 'Governor should recover back to high on sustained headroom');
});

test('quantizeShadowFocus snaps world shadow focus to stable texel-aligned steps', () => {
  const a = quantizeShadowFocus(12.01, -18.02, 84, 1024);
  const b = quantizeShadowFocus(12.05, -18.06, 84, 1024);
  assert.equal(a.x, b.x, 'Small sub-step camera motion must not shift quantized shadow X');
  assert.equal(a.z, b.z, 'Small sub-step camera motion must not shift quantized shadow Z');

  const far = quantizeShadowFocus(48.0, -52.0, 84, 1024);
  assert.ok(Math.abs(far.x - 48.0) <= 0.5, 'Quantized X stays closely centered on player');
  assert.ok(Math.abs(far.z - -52.0) <= 0.5, 'Quantized Z stays closely centered on player');
});

test('mergeStaticMeshesByMaterial collapses static building meshes while preserving excluded door pivots and hitProxies', () => {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: 0x666666 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x333333 });

  // 8 static walls sharing matA + 4 static trims sharing matB inside nested rotated groups
  const bldg = new THREE.Group();
  bldg.position.set(10, 0, -5);
  bldg.rotation.y = 0.4;
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 0.4), matA);
    m.position.set(i * 2, 1.5, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    bldg.add(m);
  }
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2, 6), matB);
    m.position.set(i, 1, 1);
    bldg.add(m);
  }

  // Excluded dynamic door pivot + invisible hitProxy
  const doorPivot = new THREE.Group();
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, 0.12), matA);
  doorMesh.castShadow = true;
  doorMesh.receiveShadow = true;
  doorPivot.add(doorMesh);
  bldg.add(doorPivot);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.userData = { interactId: 'test_door' };
  bldg.add(hitProxy);

  root.add(bldg);

  const res = mergeStaticMeshesByMaterial(root, new Set<THREE.Object3D>([doorPivot]));
  assert.equal(res.sourceMeshCount, 12, 'All 12 static meshes should be merged');
  assert.equal(res.mergedMeshCount, 2, '12 static meshes should collapse into 2 material buckets');
  assert.equal(res.collapsedDrawCalls, 10, 'Should eliminate 10 draw calls');
  assert.equal(doorPivot.children.length, 1, 'Excluded dynamic door pivot must remain intact');
  assert.equal(hitProxy.parent, bldg, 'Invisible interactable hitProxy must remain untouched');
});

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface MergeStaticResult {
  sourceMeshCount: number;
  mergedMeshCount: number;
  collapsedDrawCalls: number;
}

/**
 * Collapses static THREE.Mesh children under `root` into material-grouped merged BufferGeometries
 * using Three.js BufferGeometryUtils.mergeGeometries.
 *
 * Safely skips:
 * - InstancedMesh and SkinnedMesh
 * - Objects in `excludeObjects` (e.g. animated door pivots, vault wheels, lid pivots, hitProxies)
 * - Invisible meshes or meshes with `userData.interactId`
 * - Multi-material (array) meshes
 * - Single-mesh buckets (no unnecessary cloning)
 */
export function mergeStaticMeshesByMaterial(
  root: THREE.Object3D,
  excludeObjects?: Set<THREE.Object3D>,
): MergeStaticResult {
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const localToRoot = new THREE.Matrix4();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, Bucket>();
  const matIds = new WeakMap<THREE.Material, number>();
  let nextMatId = 1;

  const getMatId = (mat: THREE.Material): number => {
    let id = matIds.get(mat);
    if (!id) {
      id = nextMatId++;
      matIds.set(mat, id);
    }
    return id;
  };

  // Traverse while skipping entire excluded subtrees
  const visit = (obj: THREE.Object3D) => {
    if (excludeObjects?.has(obj)) return;
    if (!obj.visible) return;

    const mesh = obj as THREE.Mesh;
    if (
      mesh.isMesh &&
      !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh &&
      !(mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh
    ) {
      const mat = mesh.material;
      if (
        !Array.isArray(mat) &&
        mat &&
        mat.visible !== false &&
        !mesh.userData?.interactId &&
        mesh.geometry &&
        mesh.geometry.getAttribute('position')
      ) {
        const key = `${getMatId(mat)}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow: mesh.castShadow,
            receiveShadow: mesh.receiveShadow,
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(mesh);
      }
    }

    for (let i = 0; i < obj.children.length; i++) {
      visit(obj.children[i]);
    }
  };

  visit(root);

  let sourceMeshCount = 0;
  let mergedMeshCount = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const anyHasUv = bucket.meshes.some((m) => !!m.geometry.getAttribute('uv'));
    const preparedGeoms: THREE.BufferGeometry[] = [];
    const mergedSources: THREE.Mesh[] = [];

    for (const mesh of bucket.meshes) {
      const src = mesh.geometry;
      const nonIndexed = src.index ? src.toNonIndexed() : src.clone();
      if (!nonIndexed.getAttribute('normal')) {
        nonIndexed.computeVertexNormals();
      }
      const posAttr = nonIndexed.getAttribute('position');
      if (!posAttr || posAttr.count === 0) {
        nonIndexed.dispose();
        continue;
      }

      if (anyHasUv && !nonIndexed.getAttribute('uv')) {
        nonIndexed.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2),
        );
      }

      // Normalize attribute keys strictly to ['position', 'normal', ('uv')] so mergeGeometries never fails
      for (const attrName of Object.keys(nonIndexed.attributes)) {
        if (attrName === 'position' || attrName === 'normal') continue;
        if (attrName === 'uv' && anyHasUv) continue;
        nonIndexed.deleteAttribute(attrName);
      }

      localToRoot.multiplyMatrices(rootInverse, mesh.matrixWorld);
      nonIndexed.applyMatrix4(localToRoot);
      preparedGeoms.push(nonIndexed);
      mergedSources.push(mesh);
    }

    if (preparedGeoms.length < 2) {
      for (const g of preparedGeoms) g.dispose();
      continue;
    }

    const mergedGeo = mergeGeometries(preparedGeoms, false);
    for (const g of preparedGeoms) g.dispose();

    if (!mergedGeo) continue;

    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.matrixAutoUpdate = false;
    mergedMesh.updateMatrix();
    root.add(mergedMesh);

    for (const srcMesh of mergedSources) {
      srcMesh.parent?.remove(srcMesh);
    }

    sourceMeshCount += mergedSources.length;
    mergedMeshCount += 1;
  }

  return {
    sourceMeshCount,
    mergedMeshCount,
    collapsedDrawCalls: Math.max(0, sourceMeshCount - mergedMeshCount),
  };
}

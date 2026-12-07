import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { MaterialLibrary } from './textures';
import { addContactShadow } from './models';
import { mergeStaticMeshesByMaterial } from './meshMerge';

export type CreatureArchetype = 'crawler' | 'spike_wraith' | 'jaw_fiend' | 'flayed_goliath';

export type CreatureAnimSlot = 'idle' | 'walk' | 'run' | 'search' | 'windup' | 'lunge';

export type CreatureMotionAssetId =
  | 'rest_pose'
  | 'idle'
  | 'walk'
  | 'walk_heavy'
  | 'walk_stealth'
  | 'walk_shamble'
  | 'stalk'
  | 'chase'
  | 'run_stealth'
  | 'sprint'
  | 'attack_claw'
  | 'attack_slam'
  | 'heavy_slam'
  | 'jump_attack'
  | 'door_breach'
  | 'roar'
  | 'search_listen'
  | 'search_prowl'
  | 'search_look';

/**
 * Verified local manifest of 19 CC0 Mesh2Motion skeletal motion GLB files in /public/assets/models/animations/
 * providing exact bind rest-pose + dedicated walking, heavy lumbering, stealth stalking, chasing/sprinting,
 * attacking (claw/slam/jump-pounce/door-breach/roar), and searching (listen/prowl/look-around) clips.
 */
export const CREATURE_ANIMATION_MANIFEST: Record<CreatureMotionAssetId, string> = {
  rest_pose: '/assets/models/animations/creature_rest_pose.glb',
  idle: '/assets/models/animations/creature_idle.glb',
  walk: '/assets/models/animations/creature_walk.glb',
  walk_heavy: '/assets/models/animations/creature_walk_heavy.glb',
  walk_stealth: '/assets/models/animations/creature_walk_stealth.glb',
  walk_shamble: '/assets/models/animations/creature_walk_shamble.glb',
  stalk: '/assets/models/animations/creature_stalk.glb',
  chase: '/assets/models/animations/creature_chase.glb',
  run_stealth: '/assets/models/animations/creature_run_stealth.glb',
  sprint: '/assets/models/animations/creature_sprint.glb',
  attack_claw: '/assets/models/animations/creature_attack_claw.glb',
  attack_slam: '/assets/models/animations/creature_attack_slam.glb',
  heavy_slam: '/assets/models/animations/creature_heavy_slam.glb',
  jump_attack: '/assets/models/animations/creature_jump_attack.glb',
  door_breach: '/assets/models/animations/creature_door_breach.glb',
  roar: '/assets/models/animations/creature_roar.glb',
  search_listen: '/assets/models/animations/creature_search_listen.glb',
  search_prowl: '/assets/models/animations/creature_search_prowl.glb',
  search_look: '/assets/models/animations/creature_search_look.glb',
};

export interface CreatureModelSpec {
  url: string;
  targetHeight: number;
  tintHex: number;
  eyeHex: number;
  roughnessFloor: number;
  addRebarCrown?: boolean;
  yawOffset?: number;
  clips: Record<CreatureAnimSlot, string>;
  /** External motion GLBs retargeted with bind-pose world-space similarity transforms onto the creature's skeleton. */
  externalMotionClips?: Partial<Record<CreatureAnimSlot, CreatureMotionAssetId>>;
}

/**
 * Verified local manifest of 4 high-realism PBR skeletally rigged 3D horror creature GLB models
 * in /public/assets/models/creatures/, with full Albedo + Normal + Roughness maps and
 * 1-to-1 UE/Mesh2Motion skeletal hierarchies for anatomically realistic movement.
 */
export const CREATURE_MODEL_MANIFEST: Record<CreatureArchetype, CreatureModelSpec> = {
  crawler: {
    url: '/assets/models/creatures/creep_crawler.glb',
    targetHeight: 1.78,
    tintHex: 0xc8b2b2,
    eyeHex: 0xe6e09e,
    roughnessFloor: 0.56,
    clips: {
      idle: 'Idle1_Action',
      walk: 'Walk1_Action',
      run: 'Walk2_Action',
      search: 'Sniff_Action',
      windup: 'Roar_Action',
      lunge: 'Bite_Action',
    },
  },
  spike_wraith: {
    url: '/assets/models/creatures/rebar_wraith_pbr.glb',
    targetHeight: 2.28,
    tintHex: 0x9c8276,
    eyeHex: 0xff5a36,
    roughnessFloor: 0.58,
    addRebarCrown: true,
    clips: {
      idle: 'Idle',
      walk: 'Walk',
      run: 'Run',
      search: 'Listen',
      windup: 'Scream',
      lunge: 'Attack',
    },
    externalMotionClips: {
      walk: 'walk_shamble',
      run: 'chase',
      search: 'search_look',
      windup: 'roar',
      lunge: 'attack_claw',
    },
  },
  jaw_fiend: {
    url: '/assets/models/creatures/maw_fiend_pbr.glb',
    targetHeight: 1.98,
    tintHex: 0xb49688,
    eyeHex: 0xffb84d,
    roughnessFloor: 0.52,
    clips: {
      idle: 'IdleAlert',
      walk: 'CrouchWalk',
      run: 'Run',
      search: 'IdleAlert',
      windup: 'AttackPunch',
      lunge: 'Attack',
    },
    externalMotionClips: {
      idle: 'idle',
      walk: 'walk_stealth',
      run: 'run_stealth',
      search: 'search_prowl',
      windup: 'roar',
      lunge: 'jump_attack',
    },
  },
  flayed_goliath: {
    url: '/assets/models/creatures/flayed_goliath_pbr.glb',
    targetHeight: 2.76,
    tintHex: 0xb85c4e,
    eyeHex: 0xff3322,
    roughnessFloor: 0.36,
    clips: {
      idle: 'Walk',
      walk: 'Walk',
      run: 'Walk',
      search: 'TouchWindow',
      windup: 'Scream',
      lunge: 'Grab',
    },
    externalMotionClips: {
      idle: 'idle',
      walk: 'walk_heavy',
      run: 'chase',
      search: 'search_look',
      windup: 'roar',
      lunge: 'heavy_slam',
    },
  },
};

/**
 * Pure bone-name mapper from CC0 Mesh2Motion humanoid animation clips (pelvis, spine_01..03,
 * upperarm_l/r, thigh_l/r, etc.) onto exact UE/Mesh2Motion PBR rigs, Mixamo rigs, or custom skeletons.
 */
const SOURCE_BONE_PATTERNS: Record<string, RegExp[]> = {
  pelvis: [/^pelvis$/i, /mixamorig:?hips/i, /^master_fantasmico/i, /^hips/i],
  spine_01: [/^spine_01$/i, /mixamorig:?spine(?![\d])/i, /^spine1_/i],
  spine_02: [/^spine_02$/i, /mixamorig:?spine1/i, /^spine2_/i],
  spine_03: [/^spine_03$/i, /mixamorig:?spine2/i, /^spine3_/i],
  neck_01: [/^neck_01$/i, /mixamorig:?neck/i, /^neck/i],
  head: [/^head$/i, /mixamorig:?head(?!top)/i, /^head(?!_leaf|top)/i],
  clavicle_l: [/^clavicle_l$/i, /mixamorig:?leftshoulder/i, /^l_shoulder/i],
  upperarm_l: [/^upperarm_l$/i, /mixamorig:?leftarm/i, /^l_arm/i],
  lowerarm_l: [/^lowerarm_l$/i, /mixamorig:?leftforearm/i, /^l_forearm/i],
  hand_l: [/^hand_l$/i, /mixamorig:?lefthand(?!(thumb|index|middle|ring|pinky))/i, /^l_hand/i],
  clavicle_r: [/^clavicle_r$/i, /mixamorig:?rightshoulder/i, /^r_shoulder/i],
  upperarm_r: [/^upperarm_r$/i, /mixamorig:?rightarm/i, /^r_arm/i],
  lowerarm_r: [/^lowerarm_r$/i, /mixamorig:?rightforearm/i, /^r_forearm/i],
  hand_r: [/^hand_r$/i, /mixamorig:?righthand(?!(thumb|index|middle|ring|pinky))/i, /^r_hand/i],
  thigh_l: [/^thigh_l$/i, /mixamorig:?leftupleg/i, /^l_thigh/i, /^l_upleg/i],
  calf_l: [/^calf_l$/i, /mixamorig:?leftleg/i, /^l_calf/i, /^l_shin/i],
  foot_l: [/^foot_l$/i, /mixamorig:?leftfoot/i, /^l_foot/i],
  ball_l: [/^ball_l$/i, /mixamorig:?lefttoebase/i],
  thigh_r: [/^thigh_r$/i, /mixamorig:?rightupleg/i, /^r_thigh/i, /^r_upleg/i],
  calf_r: [/^calf_r$/i, /mixamorig:?rightleg/i, /^r_calf/i, /^r_shin/i],
  foot_r: [/^foot_r$/i, /mixamorig:?rightfoot/i, /^r_foot/i],
  ball_r: [/^ball_r$/i, /mixamorig:?righttoebase/i],
};

export function mapMotionBoneToCreatureBone(
  sourceBoneName: string,
  targetBoneNames: string[],
): string | null {
  const key = sourceBoneName.toLowerCase();
  const patterns = SOURCE_BONE_PATTERNS[key];
  if (!patterns) return null;
  for (const rx of patterns) {
    const match = targetBoneNames.find((name) => rx.test(name));
    if (match) return match;
  }
  return null;
}

/**
 * Pure helper: converts a creature's AI behavior state + search phase + speed into the
 * exact skeletal animation slot (idle, walk, run/chase, search, windup/roar, lunge/attack).
 */
export function selectCreatureAnimSlot(
  state: 'patrol' | 'investigate' | 'windup' | 'lunge' | 'retreat',
  searchPhase: 'none' | 'moving_to_last_seen' | 'scanning_last_seen' | 'leaving',
  speed: number,
): CreatureAnimSlot {
  if (state === 'lunge') return 'lunge';
  if (state === 'windup') return 'windup';
  if (searchPhase === 'scanning_last_seen') return 'search';
  if (state === 'investigate' || speed > 4.2) return 'run';
  if (speed > 0.35) return 'walk';
  return 'idle';
}

/**
 * World-space bind-pose similarity retargeting:
 * When `sourceRestRoot` (Mesh2Motion rest-pose skeleton) is provided, transforms every bone's
 * motion through exact bind-pose world quaternions:
 *   qWorldDelta(t) = (qSrcParentWorld0 * qSrcLocal(t)) * qSrcWorld0^-1
 *   qDstLocal(t)   = qDstParentWorld0^-1 * qWorldDelta(t) * qDstWorld0
 * This guarantees anatomically true limb axes (zero arm twist or sideways leg swing) across
 * both native UE/Mesh2Motion PBR horror rigs and Mixamo rigs, strips X/Z root drift, and
 * calls `.optimize()` to eliminate redundant keyframes for high FPS.
 */
export function retargetMotionClipToRig(
  sourceClip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  clipName: string,
  motionStrength = 0.92,
  sourceRestRoot?: THREE.Object3D | null,
): THREE.AnimationClip | null {
  targetRoot.updateMatrixWorld(true);
  const boneMap = new Map<string, THREE.Object3D>();
  targetRoot.traverse((obj) => {
    if (obj.name) {
      boneMap.set(obj.name, obj);
    }
  });

  const srcBoneMap = new Map<string, THREE.Object3D>();
  if (sourceRestRoot) {
    sourceRestRoot.updateMatrixWorld(true);
    sourceRestRoot.traverse((obj) => {
      if (obj.name) srcBoneMap.set(obj.name.toLowerCase(), obj);
    });
  }

  const targetBoneNames = Array.from(boneMap.keys());
  const tracks: THREE.KeyframeTrack[] = [];

  const qSrc0Inv = new THREE.Quaternion();
  const qSrcT = new THREE.Quaternion();
  const qDelta = new THREE.Quaternion();
  const qIdentity = new THREE.Quaternion();
  const qOut = new THREE.Quaternion();
  const qSrcWorld0 = new THREE.Quaternion();
  const qSrcWorld0Inv = new THREE.Quaternion();
  const qSrcParentWorld0 = new THREE.Quaternion();
  const qDstWorld0 = new THREE.Quaternion();
  const qDstParentWorld0Inv = new THREE.Quaternion();
  const qWorldDelta = new THREE.Quaternion();

  for (const track of sourceClip.tracks) {
    if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue;
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const rawBone = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    if (prop !== 'quaternion') continue;

    const targetName = mapMotionBoneToCreatureBone(rawBone, targetBoneNames);
    if (!targetName) continue;
    const targetBone = boneMap.get(targetName);
    if (!targetBone) continue;

    const vals = track.values;
    if (vals.length < 4) continue;

    const srcBone = srcBoneMap.get(rawBone.toLowerCase()) ?? null;
    const isRootBone = rawBone.toLowerCase() === 'pelvis';
    const boneWeight = isRootBone ? Math.min(0.85, motionStrength) : motionStrength;
    const outValues = new Float32Array(vals.length);

    if (srcBone) {
      // Exact bind-pose world-space similarity transform (eliminates local-axis mismatch!)
      srcBone.getWorldQuaternion(qSrcWorld0).normalize();
      qSrcWorld0Inv.copy(qSrcWorld0).invert();
      if (srcBone.parent) {
        srcBone.parent.getWorldQuaternion(qSrcParentWorld0).normalize();
      } else {
        qSrcParentWorld0.identity();
      }

      targetBone.getWorldQuaternion(qDstWorld0).normalize();
      if (targetBone.parent) {
        targetBone.parent.getWorldQuaternion(qDstParentWorld0Inv).normalize().invert();
      } else {
        qDstParentWorld0Inv.identity();
      }

      for (let i = 0; i < vals.length; i += 4) {
        qSrcT.set(vals[i], vals[i + 1], vals[i + 2], vals[i + 3]).normalize();
        // World-space rotation delta from bind pose
        qWorldDelta.copy(qSrcParentWorld0).multiply(qSrcT).multiply(qSrcWorld0Inv).normalize();
        if (boneWeight < 0.999) {
          qWorldDelta.slerp(qIdentity, 1 - boneWeight).normalize();
        }
        // Convert world delta cleanly into target bone's local coordinate frame
        qOut.copy(qDstParentWorld0Inv).multiply(qWorldDelta).multiply(qDstWorld0).normalize();
        outValues[i] = qOut.x;
        outValues[i + 1] = qOut.y;
        outValues[i + 2] = qOut.z;
        outValues[i + 3] = qOut.w;
      }
    } else {
      // Fallback relative-delta retargeting when no source bind skeleton is supplied
      qSrc0Inv.set(vals[0], vals[1], vals[2], vals[3]).normalize().invert();
      const restQuat = targetBone.quaternion.clone().normalize();
      const fallbackWeight = isRootBone ? Math.min(0.45, motionStrength * 0.55) : motionStrength;
      for (let i = 0; i < vals.length; i += 4) {
        qSrcT.set(vals[i], vals[i + 1], vals[i + 2], vals[i + 3]).normalize();
        qDelta.copy(qSrc0Inv).multiply(qSrcT).normalize();
        if (fallbackWeight < 0.999) {
          qDelta.slerp(qIdentity, 1 - fallbackWeight).normalize();
        }
        qOut.copy(restQuat).multiply(qDelta).normalize();
        outValues[i] = qOut.x;
        outValues[i + 1] = qOut.y;
        outValues[i + 2] = qOut.z;
        outValues[i + 3] = qOut.w;
      }
    }

    tracks.push(new THREE.QuaternionKeyframeTrack(`${targetName}.quaternion`, track.times.slice(), outValues));
  }

  if (tracks.length < 3) return null;
  const clip = new THREE.AnimationClip(clipName, sourceClip.duration, tracks);
  clip.optimize();
  return clip;
}

const creatureGltfLoader = new GLTFLoader();
creatureGltfLoader.setMeshoptDecoder(MeshoptDecoder);
const creatureGltfCache = new Map<string, Promise<GLTF | null>>();

function loadCreatureGltfCached(url: string): Promise<GLTF | null> {
  const existing = creatureGltfCache.get(url);
  if (existing) return existing;
  const promise = new Promise<GLTF | null>((resolve) => {
    creatureGltfLoader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null),
    );
  });
  creatureGltfCache.set(url, promise);
  return promise;
}

export interface CreatureSpec {
  id: string;
  archetype: CreatureArchetype;
  name: string;
  spawnX: number;
  spawnZ: number;
  patrolSpeed: number;
  chaseSpeed: number;
  lungeSpeed: number;
  damage: number;
  /** Exclusively true for a single anomaly (Flayed Goliath) capable of forcing closed doors open. */
  canOpenDoors: boolean;
}

export const CREATURE_PACK_SPECS: CreatureSpec[] = [
  {
    id: 'creature_wraith',
    archetype: 'spike_wraith',
    name: 'Rebar Wraith',
    spawnX: -10,
    spawnZ: -20,
    patrolSpeed: 3.4,
    chaseSpeed: 5.0,
    lungeSpeed: 8.6,
    damage: 45,
    canOpenDoors: false,
  },
  {
    id: 'creature_crawler',
    archetype: 'crawler',
    name: 'Knuckle Crawler',
    spawnX: -46,
    spawnZ: -16,
    patrolSpeed: 4.1,
    chaseSpeed: 5.6,
    lungeSpeed: 9.2,
    damage: 40,
    canOpenDoors: false,
  },
  {
    id: 'creature_fiend',
    archetype: 'jaw_fiend',
    name: 'Maw Fiend',
    spawnX: 46,
    spawnZ: -20,
    patrolSpeed: 4.3,
    chaseSpeed: 5.9,
    lungeSpeed: 9.6,
    damage: 45,
    canOpenDoors: false,
  },
  {
    id: 'creature_goliath',
    archetype: 'flayed_goliath',
    name: 'Flayed Goliath',
    spawnX: 14,
    spawnZ: -34,
    patrolSpeed: 3.2,
    chaseSpeed: 4.8,
    lungeSpeed: 8.2,
    damage: 50,
    canOpenDoors: true,
  },
];

export interface HazmatSuitVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
  flashlightLensMat: THREE.MeshStandardMaterial;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
}

export interface CreatureVisual {
  archetype: CreatureArchetype;
  group: THREE.Group;
  fallbackGroup?: THREE.Group;
  modelRoot?: THREE.Object3D;
  lodHighMesh?: THREE.Object3D | null;
  lodLowMesh?: THREE.Object3D | null;
  animAccumDt?: number;
  mixer?: THREE.AnimationMixer;
  actions?: Partial<Record<CreatureAnimSlot, THREE.AnimationAction>>;
  activeActionSlot?: CreatureAnimSlot;
  modelLoaded?: boolean;
  retargetedMotionCount?: number;
  rigHeadBone?: THREE.Object3D | null;
  rigJawBone?: THREE.Object3D | null;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  torso: THREE.Object3D;
  headGroup: THREE.Object3D;
  jawPivot: THREE.Object3D | null;
  accentMat: THREE.MeshStandardMaterial;
  baseTorsoY: number;
}

/**
 * Derives a true Sobel tangent-space Normal Map and Roughness Map from a procedural canvas
 * so character hazmat fabric and creature anatomy catch realistic rim lighting and specular wet glints.
 */
function deriveCharacterPbrMaps(
  sourceCanvas: HTMLCanvasElement,
  strength: number,
  minRough: number,
  maxRough: number,
  repeat = 1,
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const srcCtx = sourceCanvas.getContext('2d');
  const srcData = srcCtx ? srcCtx.getImageData(0, 0, w, h).data : new Uint8ClampedArray(w * h * 4);

  const luma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    luma[i] = (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');

  if (nCtx && rCtx) {
    const nImg = nCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const sample = (x: number, y: number) => luma[((y + h) % h) * w + ((x + w) % w)];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const c = sample(x, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const nx = -dX;
        const ny = -dY;
        const nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);

        const p = (y * w + x) * 4;
        nImg.data[p] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        nImg.data[p + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        nImg.data[p + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        nImg.data[p + 3] = 255;

        const rv = Math.round((minRough + (1 - c) * (maxRough - minRough)) * 255);
        rImg.data[p] = rv;
        rImg.data[p + 1] = rv;
        rImg.data[p + 2] = rv;
        rImg.data[p + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
  }

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeat, repeat);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat, repeat);

  return { normalMap, roughnessMap };
}

/**
 * Generates procedural crinkled Tyvek/PVC suit fold heightmap + Sobel normal/roughness maps
 * for glossy yellow protective hazmat fabric.
 */
function createSuitCreaseMaps(): {
  heightTex: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    // Broad PVC jacket folds
    for (let i = 0; i < 85; i++) {
      const x1 = Math.random() * size;
      const y1 = Math.random() * size;
      const len = 28 + Math.random() * 88;
      const ang = (Math.random() - 0.5) * 1.5;
      const grad = ctx.createLinearGradient(x1, y1, x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
      grad.addColorStop(0, 'rgba(128,128,128,0)');
      grad.addColorStop(0.45, i % 2 === 0 ? 'rgba(232,232,232,0.52)' : 'rgba(34,34,34,0.52)');
      grad.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4 + Math.random() * 8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
      ctx.stroke();
    }
    // Fine micro-weave & crease highlights
    for (let i = 0; i < 140; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.16)' : 'rgba(48,48,48,0.18)';
      ctx.fillRect(x, y, 2 + Math.random() * 14, 1.5);
    }
  }
  const heightTex = new THREE.CanvasTexture(canvas);
  heightTex.wrapS = THREE.RepeatWrapping;
  heightTex.wrapT = THREE.RepeatWrapping;
  heightTex.repeat.set(2, 2);

  const { normalMap, roughnessMap } = deriveCharacterPbrMaps(canvas, 2.2, 0.24, 0.56, 2);
  return { heightTex, normalMap, roughnessMap };
}

/**
 * Generates organic mottled flesh / bruised skin / charred muscle albedo + Sobel normal/roughness PBR maps.
 */
function createOrganicFleshPbr(
  baseHex: string,
  veinHex: string,
  blotchHex: string,
  normalStrength: number,
  minRough: number,
  maxRough: number,
): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Mottled bruising & striated organic patches
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = i % 2 === 0 ? blotchHex : veinHex;
      ctx.globalAlpha = 0.14 + Math.random() * 0.28;
      const rx = Math.random() * size;
      const ry = Math.random() * size;
      const rad = 3 + Math.random() * 18;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad, rad * (0.35 + Math.random() * 0.9), Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine sinew / muscle fiber striations & scar veins
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 240; i++) {
      ctx.globalAlpha = 0.28;
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(
        x + (Math.random() - 0.5) * 14,
        y + 8 + Math.random() * 12,
        x + (Math.random() - 0.5) * 18,
        y + 16 + Math.random() * 14,
        x + (Math.random() - 0.5) * 22,
        y + 24 + Math.random() * 20,
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const { normalMap, roughnessMap } = deriveCharacterPbrMaps(canvas, normalStrength, minRough, maxRough, 1);
  return { map, normalMap, roughnessMap };
}

/**
 * Shared character material cache so multiple suits & creatures share GPU resources efficiently.
 */
export interface CharacterMaterialBank {
  yellowSuit: THREE.MeshStandardMaterial;
  seamBlueGrey: THREE.MeshStandardMaterial;
  visorGasket: THREE.MeshStandardMaterial;
  visorSlate: THREE.MeshStandardMaterial;
  rubberBlack: THREE.MeshStandardMaterial;
  badgeDark: THREE.MeshStandardMaterial;
  tankAlloy: THREE.MeshStandardMaterial;
  crawlerFlesh: THREE.MeshStandardMaterial;
  wraithCharred: THREE.MeshStandardMaterial;
  wraithSkull: THREE.MeshStandardMaterial;
  wraithCloth: THREE.MeshStandardMaterial;
  rebarRust: THREE.MeshStandardMaterial;
  fiendBoneSkin: THREE.MeshStandardMaterial;
  flayedMuscle: THREE.MeshStandardMaterial;
  flayedBlood: THREE.MeshStandardMaterial;
  eyePale: THREE.MeshStandardMaterial;
  eyeHollow: THREE.MeshStandardMaterial;
  teethIvory: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createCharacterMaterialBank(): CharacterMaterialBank {
  const suitMaps = createSuitCreaseMaps();
  const crawlerPbr = createOrganicFleshPbr('#7d6c6d', '#51282c', '#584e52', 2.6, 0.52, 0.86);
  const wraithPbr = createOrganicFleshPbr('#4f241c', '#260e0a', '#703527', 3.0, 0.34, 0.72);
  const clothPbr = createOrganicFleshPbr('#988870', '#54493a', '#726350', 2.4, 0.78, 0.96);
  const fiendPbr = createOrganicFleshPbr('#897165', '#4c2921', '#5a473e', 2.8, 0.56, 0.88);
  const flayedPbr = createOrganicFleshPbr('#823d29', '#4a100d', '#a36446', 3.6, 0.24, 0.62);

  const textures = [
    suitMaps.heightTex,
    suitMaps.normalMap,
    suitMaps.roughnessMap,
    crawlerPbr.map,
    crawlerPbr.normalMap,
    crawlerPbr.roughnessMap,
    wraithPbr.map,
    wraithPbr.normalMap,
    wraithPbr.roughnessMap,
    clothPbr.map,
    clothPbr.normalMap,
    clothPbr.roughnessMap,
    fiendPbr.map,
    fiendPbr.normalMap,
    fiendPbr.roughnessMap,
    flayedPbr.map,
    flayedPbr.normalMap,
    flayedPbr.roughnessMap,
  ];

  // Signature glossy amber-yellow protective hazmat suit (standard PBR avoids expensive dual-lobe clearcoat BRDF)
  const yellowSuit = new THREE.MeshStandardMaterial({
    color: 0xe0a320,
    normalMap: suitMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: suitMaps.roughnessMap,
    roughness: 0.34,
    metalness: 0.08,
    envMapIntensity: 1.2,
  });

  const seamBlueGrey = new THREE.MeshStandardMaterial({
    color: 0x7e9eb3,
    roughness: 0.48,
    metalness: 0.12,
  });

  const visorGasket = new THREE.MeshStandardMaterial({
    color: 0x5c666e,
    roughness: 0.62,
    metalness: 0.16,
  });

  const visorSlate = new THREE.MeshStandardMaterial({
    color: 0x5f778a,
    roughness: 0.12,
    metalness: 0.36,
    envMapIntensity: 1.45,
  });

  const rubberBlack = new THREE.MeshStandardMaterial({
    color: 0x191d22,
    normalMap: suitMaps.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.52,
    metalness: 0.14,
  });

  const badgeDark = new THREE.MeshStandardMaterial({
    color: 0x1e2730,
    roughness: 0.36,
    metalness: 0.4,
  });

  const tankAlloy = new THREE.MeshStandardMaterial({
    color: 0x768186,
    roughness: 0.38,
    metalness: 0.72,
  });

  const crawlerFlesh = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: crawlerPbr.map,
    normalMap: crawlerPbr.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: crawlerPbr.roughnessMap,
    roughness: 0.74,
    metalness: 0.06,
  });

  const wraithCharred = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wraithPbr.map,
    normalMap: wraithPbr.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: wraithPbr.roughnessMap,
    roughness: 0.54,
    metalness: 0.16,
  });

  const wraithSkull = new THREE.MeshStandardMaterial({
    color: 0xc2b8a8,
    normalMap: fiendPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.74,
    metalness: 0.05,
  });

  const wraithCloth = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: clothPbr.map,
    normalMap: clothPbr.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: clothPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const rebarRust = new THREE.MeshStandardMaterial({
    color: 0x45271d,
    roughness: 0.68,
    metalness: 0.64,
  });

  const fiendBoneSkin = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fiendPbr.map,
    normalMap: fiendPbr.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: fiendPbr.roughnessMap,
    roughness: 0.74,
    metalness: 0.08,
  });

  const flayedMuscle = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: flayedPbr.map,
    normalMap: flayedPbr.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: flayedPbr.roughnessMap,
    roughness: 0.36,
    metalness: 0.12,
    envMapIntensity: 1.15,
  });

  const flayedBlood = new THREE.MeshStandardMaterial({
    color: 0x5c110d,
    normalMap: flayedPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.2,
    metalness: 0.18,
    envMapIntensity: 1.35,
  });

  const eyePale = new THREE.MeshStandardMaterial({
    color: 0xebe8c8,
    emissive: 0xd1cc88,
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });

  const eyeHollow = new THREE.MeshStandardMaterial({
    color: 0x060505,
    roughness: 0.96,
    metalness: 0.0,
  });

  const teethIvory = new THREE.MeshStandardMaterial({
    color: 0xd9d0ba,
    roughness: 0.36,
    metalness: 0.06,
  });

  const allMats = [
    yellowSuit,
    seamBlueGrey,
    visorGasket,
    visorSlate,
    rubberBlack,
    badgeDark,
    tankAlloy,
    crawlerFlesh,
    wraithCharred,
    wraithSkull,
    wraithCloth,
    rebarRust,
    fiendBoneSkin,
    flayedMuscle,
    flayedBlood,
    eyePale,
    eyeHollow,
    teethIvory,
  ];

  return {
    yellowSuit,
    seamBlueGrey,
    visorGasket,
    visorSlate,
    rubberBlack,
    badgeDark,
    tankAlloy,
    crawlerFlesh,
    wraithCharred,
    wraithSkull,
    wraithCloth,
    rebarRust,
    fiendBoneSkin,
    flayedMuscle,
    flayedBlood,
    eyePale,
    eyeHollow,
    teethIvory,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMats.forEach((m) => m.dispose());
    },
  };
}

/**
 * PLAYER & SQUADMATE MODEL (Faithful to User Ref Images 1–4):
 * Glossy creased yellow protective hazmat suit with Sobel normal/roughness folds,
 * full rounded yellow hood with side studs, grey rubber-gasketed slate visor with central breather bar,
 * twin blue-grey center front seam strips, chest dosimeter badge, oxygen scrubber backpack + hose,
 * shoulder patches, matte black rubber gloves & boots, and tactical Soviet flashlight in right hand.
 */
export function buildYellowHazmatOperator(
  mats: MaterialLibrary,
  cMats: CharacterMaterialBank,
  statusAccentHex = 0x52d68a,
): HazmatSuitVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.75);

  const bodyGroup = new THREE.Group();

  // Articulated legs: yellow creased trousers with knee pleats tucked cleanly into matte black rubber boots
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.16, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.128, 0.44, 14), cMats.yellowSuit);
    thigh.position.y = -0.2;
    thigh.castShadow = true;

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), cMats.yellowSuit);
    kneePad.scale.set(1.0, 0.72, 1.08);
    kneePad.position.set(0, -0.4, 0.025);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.114, 0.25, 14), cMats.yellowSuit);
    shin.position.y = -0.49;

    const bootCollar = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.022, 8, 14), cMats.rubberBlack);
    bootCollar.rotation.x = Math.PI / 2;
    bootCollar.position.y = -0.57;

    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.094, 0.28, 12), cMats.rubberBlack);
    bootShaft.position.y = -0.7;
    bootShaft.castShadow = true;

    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.105, 0.3), cMats.rubberBlack);
    bootFoot.position.set(0, -0.81, 0.055);
    bootFoot.castShadow = true;

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), cMats.rubberBlack);
    bootToe.scale.set(1.0, 0.62, 1.15);
    bootToe.position.set(0, -0.81, 0.175);

    legPivot.add(thigh, kneePad, shin, bootCollar, bootShaft, bootFoot, bootToe);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Pelvis / hip block & cinched elastic yellow waistband
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.275, 0.25, 14), cMats.yellowSuit);
  hips.scale.set(1.12, 1, 0.78);
  hips.position.set(0, 0.88, 0);

  const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.048, 10, 18), cMats.yellowSuit);
  waistBand.rotation.x = Math.PI / 2;
  waistBand.scale.set(1.15, 0.78, 1);
  waistBand.position.set(0, 0.99, 0);

  // Torso jacket (relaxed, creased glossy yellow silhouette)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.235, 0.57, 16), cMats.yellowSuit);
  torso.scale.set(1.14, 1, 0.76);
  torso.position.set(0, 1.26, 0);
  torso.castShadow = true;

  // Compact Chernobyl SCBA oxygen scrubber pack on upper back (enhances silhouette in 3P mode!)
  const packShell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), cMats.badgeDark);
  packShell.position.set(0, 1.28, -0.25);
  packShell.castShadow = true;
  const oxyCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.34, 12), cMats.tankAlloy);
  oxyCylinder.position.set(-0.075, 1.27, -0.32);
  const oxyCylinder2 = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.34, 12), cMats.tankAlloy);
  oxyCylinder2.position.set(0.075, 1.27, -0.32);
  const packValve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.08, 8), cMats.rubberBlack);
  packValve.position.set(0, 1.48, -0.3);
  const hoseArch = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 14, Math.PI * 0.95), cMats.rubberBlack);
  hoseArch.rotation.y = Math.PI / 2;
  hoseArch.position.set(0.11, 1.54, -0.2);

  // Twin vertical pale blue-grey sealed seam strips down center front chest & fly (Ref Image 3)
  for (const xStrip of [-0.048, 0.048]) {
    const chestStrip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.54, 0.025), cMats.seamBlueGrey);
    chestStrip.position.set(xStrip, 1.25, 0.215);
    const flyStrip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.025), cMats.seamBlueGrey);
    flyStrip.position.set(xStrip, 0.87, 0.21);
    bodyGroup.add(chestStrip, flyStrip);
  }
  const flyCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.024, 0.025), cMats.seamBlueGrey);
  flyCap.position.set(0, 0.76, 0.21);

  // Left-chest dark dosimeter radiation badge (Ref Image 3)
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, 0.038), cMats.badgeDark);
  badge.position.set(0.145, 1.28, 0.22);
  const badgeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 10), cMats.seamBlueGrey);
  badgeLens.rotation.x = Math.PI / 2;
  badgeLens.position.set(0.145, 1.29, 0.236);

  const flashlightLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffd78a,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  // Articulated arms: bulky creased yellow sleeves + elbow pleats + shoulder patches + black rubber gauntlet gloves
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.34, 1.44, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), cMats.yellowSuit);
    shoulder.castShadow = true;

    // Blue-grey shoulder insignia patch (Ref Image 3)
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.095, 0.095), cMats.seamBlueGrey);
    patch.position.set(side * 0.125, -0.02, 0);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.094, 0.34, 12), cMats.yellowSuit);
    upperArm.position.set(side * 0.04, -0.18, 0.02);
    upperArm.rotation.z = side * 0.14;
    upperArm.castShadow = true;

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.094, 10, 8), cMats.yellowSuit);
    elbow.position.set(side * 0.06, -0.34, 0.035);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.074, 0.26, 12), cMats.yellowSuit);
    forearm.position.set(side * 0.07, -0.43, 0.095);
    forearm.rotation.x = -0.38;

    const gloveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.064, 0.14, 10), cMats.rubberBlack);
    gloveCuff.position.set(side * 0.07, -0.57, 0.155);
    gloveCuff.rotation.x = -0.38;

    const gloveHand = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.13, 0.068), cMats.rubberBlack);
    gloveHand.position.set(side * 0.07, -0.68, 0.195);
    gloveHand.rotation.x = -0.38;

    armPivot.add(shoulder, patch, upperArm, elbow, forearm, gloveCuff, gloveHand);

    // Mount heavy Soviet steel tactical flashlight in right hand (visible in 3P & on squadmates!)
    if (side === 1) {
      const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.24, 10), mats.darkSteel);
      torchBody.rotation.x = Math.PI / 2 - 0.15;
      torchBody.position.set(0.07, -0.68, 0.28);
      const torchHead = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.06, 10), mats.rustMetal);
      torchHead.rotation.x = Math.PI / 2 - 0.15;
      torchHead.position.set(0.07, -0.66, 0.41);
      const torchLens = new THREE.Mesh(new THREE.CircleGeometry(0.036, 10), flashlightLensMat);
      torchLens.position.set(0.07, -0.656, 0.442);
      armPivot.add(torchBody, torchHead, torchLens);
    }

    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Full enclosed rounded yellow hazmat hood + neck collar inside articulated headGroup
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);

  const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.22, 0.15, 14), cMats.yellowSuit);
  const hoodMain = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), cMats.yellowSuit);
  hoodMain.scale.set(0.96, 1.13, 1.06);
  hoodMain.position.set(0, 0.19, -0.01);
  hoodMain.castShadow = true;

  // Two tiny grey side-vent studs on each side of the hood (Ref Image 2)
  for (const side of [-1, 1]) {
    for (const yOff of [0.17, 0.23]) {
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.034, 8), cMats.visorGasket);
      stud.rotation.z = Math.PI / 2;
      stud.position.set(side * 0.212, yOff, 0.02);
      headGroup.add(stud);
    }
  }

  // Thick grey molded rubber visor gasket bezel + recessed slate visor + central vertical breather slot (Ref Image 3)
  const visorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.265, 0.075), cMats.visorGasket);
  visorBezel.position.set(0, 0.19, 0.18);
  const visorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.215, 0.062), cMats.visorSlate);
  visorGlass.position.set(0, 0.19, 0.196);
  const centerBreather = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.078, 0.026), cMats.rubberBlack);
  centerBreather.position.set(0, 0.19, 0.228);

  headGroup.add(neckCollar, hoodMain, visorBezel, visorGlass, centerBreather);

  // Subtle status LED dot on chest badge + backpack top so players can spot injured teammates immediately
  const statusMat = new THREE.MeshStandardMaterial({
    color: statusAccentHex,
    emissive: statusAccentHex,
    emissiveIntensity: 1.8,
    roughness: 0.28,
  });
  const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), statusMat);
  statusLed.position.set(-0.15, 1.38, 0.215);
  const backStatusLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), statusMat);
  backStatusLed.position.set(0, 1.54, -0.3);

  bodyGroup.add(
    leftLeg,
    rightLeg,
    hips,
    waistBand,
    torso,
    packShell,
    oxyCylinder,
    oxyCylinder2,
    packValve,
    hoseArch,
    flyCap,
    badge,
    badgeLens,
    leftArm,
    rightArm,
    headGroup,
    statusLed,
    backStatusLed,
  );
  mergeStaticMeshesByMaterial(leftLeg);
  mergeStaticMeshesByMaterial(rightLeg);
  mergeStaticMeshesByMaterial(leftArm);
  mergeStaticMeshesByMaterial(rightArm);
  mergeStaticMeshesByMaterial(headGroup);
  mergeStaticMeshesByMaterial(bodyGroup, new Set<THREE.Object3D>([leftLeg, rightLeg, leftArm, rightArm, headGroup]));

  group.add(bodyGroup);

  return { group, bodyGroup, headGroup, statusMat, flashlightLensMat, leftLeg, rightLeg, leftArm, rightArm };
}

/**
 * First-person Player Viewmodel: Yellow protective hazmat sleeve + matte black rubber glove
 * gripping the heavy Soviet tactical flashlight at the lower-right corner of the viewport.
 */
export function buildFirstPersonHazmatArm(
  mats: MaterialLibrary,
  cMats: CharacterMaterialBank,
): { group: THREE.Group; lensMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.084, 0.44, 14), cMats.yellowSuit);
  sleeve.rotation.x = Math.PI / 2 - 0.18;
  sleeve.rotation.z = 0.22;
  sleeve.position.set(0.06, -0.05, 0.14);

  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.36), cMats.seamBlueGrey);
  seam.position.set(0.02, 0.015, 0.14);
  seam.rotation.y = -0.15;

  const gloveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.11, 12), cMats.rubberBlack);
  gloveCuff.rotation.x = Math.PI / 2 - 0.18;
  gloveCuff.position.set(0.01, -0.01, -0.06);

  const fist = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.086, 0.115), cMats.rubberBlack);
  fist.position.set(0, -0.01, -0.13);

  const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.26, 12), mats.darkSteel);
  torchBody.rotation.x = Math.PI / 2;
  torchBody.position.set(-0.005, 0.022, -0.15);

  const torchHead = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.03, 0.065, 12), mats.rustMetal);
  torchHead.rotation.x = Math.PI / 2;
  torchHead.position.set(-0.005, 0.022, -0.29);

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffd68a,
    emissiveIntensity: 2.3,
    roughness: 0.14,
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), lensMat);
  lens.rotation.y = Math.PI;
  lens.position.set(-0.005, 0.022, -0.324);

  group.add(sleeve, seam, gloveCuff, fist, torchBody, torchHead, lens);
  group.position.set(0.32, -0.27, -0.36);

  return { group, lensMat };
}

/**
 * CREATURE 1: Knuckle Crawler Mutant (Faithful to User Ref Image 5)
 * Hunched pale bruised-flesh quadrupedal stalker with enormous elongated front arms,
 * muscular shoulders, elbow joints, huge clawed hands, bulbous furrowed brow skull,
 * pale glowing eyes, and hinged snapping toothed grimace.
 */
function buildCrawlerMutant(mats: MaterialLibrary, cMats: CharacterMaterialBank): CreatureVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.4);

  const torso = new THREE.Group();
  torso.position.set(0, 1.15, 0.1);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 0.94, 14), cMats.crawlerFlesh);
  chest.rotation.x = 0.88;
  chest.position.set(0, 0.15, 0.18);
  chest.castShadow = true;
  torso.add(chest);

  // Muscular hunched shoulder deltoids & spine ridge
  for (const side of [-1, 1]) {
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), cMats.crawlerFlesh);
    deltoid.scale.set(1.05, 0.92, 1.15);
    deltoid.position.set(side * 0.36, 0.34, 0.42);
    torso.add(deltoid);
  }
  for (let v = 0; v < 5; v++) {
    const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), cMats.crawlerFlesh);
    ridge.position.set(0, 0.32 - v * 0.08, 0.3 - v * 0.13);
    torso.add(ridge);
  }

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), cMats.crawlerFlesh);
  pelvis.position.set(0, -0.14, -0.26);
  torso.add(pelvis);

  // Articulated bulbous furrowed bald head + hinged snapping underbite jaw
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.48, 0.64);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.3, 10), cMats.crawlerFlesh);
  neck.rotation.x = 0.65;
  neck.position.set(0, -0.08, -0.08);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), cMats.crawlerFlesh);
  skull.scale.set(0.88, 1.2, 0.98);
  skull.position.set(0, 0.1, 0.08);
  skull.castShadow = true;

  const browCrease = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.25, 0.09), cMats.eyeHollow);
  browCrease.position.set(0, 0.2, 0.28);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.03, 0.1);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.16, 0.26), cMats.crawlerFlesh);
  jaw.position.set(0, -0.07, 0.06);
  const mouthSlit = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.065, 0.08), cMats.eyeHollow);
  mouthSlit.position.set(0, 0.02, 0.18);
  jawPivot.add(jaw, mouthSlit);

  for (let t = -3; t <= 3; t++) {
    const lowerTooth = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.048, 4), cMats.teethIvory);
    lowerTooth.position.set(t * 0.036, 0.025, 0.21);
    jawPivot.add(lowerTooth);
    const upperTooth = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.042, 4), cMats.teethIvory);
    upperTooth.rotation.x = Math.PI;
    upperTooth.position.set(t * 0.035, 0.015, 0.3);
    headGroup.add(upperTooth);
  }

  const accentMat = cMats.eyePale.clone();
  for (const xEye of [-0.088, 0.088]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), cMats.eyeHollow);
    socket.position.set(xEye, 0.06, 0.27);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), accentMat);
    eye.position.set(xEye, 0.06, 0.308);
    headGroup.add(socket, eye);
  }

  headGroup.add(neck, skull, browCrease, jawPivot);
  torso.add(headGroup);

  // Enormous elongated knuckle-walking front arms reaching down to the ground
  const makeLongArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.45, 0.28, 0.42);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.082, 0.94, 12), cMats.crawlerFlesh);
    upper.position.set(side * 0.26, -0.34, 0.12);
    upper.rotation.z = side * 0.52;
    upper.rotation.x = -0.22;
    upper.castShadow = true;

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), cMats.crawlerFlesh);
    elbowJoint.position.set(side * 0.48, -0.68, 0.2);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.066, 1.06, 12), cMats.crawlerFlesh);
    forearm.position.set(side * 0.46, -1.03, 0.35);
    forearm.rotation.z = -side * 0.14;
    forearm.rotation.x = -0.25;
    forearm.castShadow = true;

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.34), cMats.crawlerFlesh);
    palm.position.set(side * 0.44, -1.36, 0.53);
    pivot.add(upper, elbowJoint, forearm, palm);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.29, 6), cMats.eyeHollow);
      claw.rotation.x = Math.PI / 2 + 0.35;
      claw.position.set(side * 0.44 + c * 0.078, -1.38, 0.74);
      pivot.add(claw);
    }
    return pivot;
  };
  const leftArm = makeLongArm(-1);
  const rightArm = makeLongArm(1);
  torso.add(leftArm, rightArm);
  group.add(torso);

  // Bent crouched hind legs
  const makeHindLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.98, -0.2);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.092, 0.62, 12), cMats.crawlerFlesh);
    thigh.position.set(0, -0.26, 0.14);
    thigh.rotation.x = -0.5;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), cMats.crawlerFlesh);
    knee.position.set(0, -0.48, 0.26);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.66, 10), cMats.crawlerFlesh);
    shin.position.set(0, -0.72, 0.02);
    shin.rotation.x = 0.42;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.28), cMats.crawlerFlesh);
    foot.position.set(0, -0.94, 0.18);
    pivot.add(thigh, knee, shin, foot);
    return pivot;
  };
  const leftLeg = makeHindLeg(-1);
  const rightLeg = makeHindLeg(1);
  group.add(leftLeg, rightLeg);

  return {
    archetype: 'crawler',
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    headGroup,
    jawPivot,
    accentMat,
    baseTorsoY: 1.15,
  };
}

/**
 * CREATURE 2: Rebar Spike Wraith (Faithful to User Ref Images 6 & 7)
 * Tall charred dark-brown emaciated torso, exposed pale skeletal ribcage & sternum,
 * ghostly pale skull with black sockets & hinged chattering jaw, iconic radial burst of
 * 56 jagged bent iron rebar spikes erupting from back/shoulders/head, and tattered khaki cloth wrap.
 */
function buildSpikeWraith(mats: MaterialLibrary, cMats: CharacterMaterialBank): CreatureVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.1);

  const torso = new THREE.Group();
  torso.position.set(0, 1.38, 0);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.18, 0.74, 14), cMats.wraithCharred);
  chest.scale.set(1.12, 1, 0.72);
  chest.position.y = 0.34;
  chest.castShadow = true;
  torso.add(chest);

  // Exposed sternum + skeletal ribcage arcing across front chest
  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.05), cMats.wraithSkull);
  sternum.position.set(0, 0.37, 0.2);
  torso.add(sternum);

  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.235 - i * 0.014, 0.022, 6, 14, Math.PI * 1.12),
      cMats.wraithSkull,
    );
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI * 0.06;
    rib.position.set(0, 0.15 + i * 0.088, 0.05);
    torso.add(rib);
  }

  // Articulated pale skull head with sunken black sockets & hinged chattering jaw (Ref Image 7)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.86, 0.04);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 12), cMats.wraithSkull);
  skull.scale.set(0.86, 1.18, 0.96);
  skull.position.set(0, 0.05, 0);
  skull.castShadow = true;

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.06, 0.02);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.135, 0.16), cMats.wraithSkull);
  jaw.position.set(0, -0.05, 0.03);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.08, 0.085), cMats.eyeHollow);
  mouth.position.set(0, -0.03, 0.1);
  jawPivot.add(jaw, mouth);

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff5a36,
    emissive: 0xd9381e,
    emissiveIntensity: 1.7,
    roughness: 0.22,
  });
  for (const xEye of [-0.06, 0.06]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), cMats.eyeHollow);
    socket.position.set(xEye, 0.05, 0.145);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), accentMat);
    ember.position.set(xEye, 0.05, 0.175);
    headGroup.add(socket, ember);
  }
  headGroup.add(skull, jawPivot);
  torso.add(headGroup);

  // ICONIC RADIAL BURST OF 56 JAGGED RUSTY IRON REBAR SPIKES erupting out of back, shoulders & skull!
  const spikeGeo = new THREE.CylinderGeometry(0.01, 0.022, 1.0, 5);
  const concreteChipGeo = new THREE.DodecahedronGeometry(0.038, 0);
  for (let i = 0; i < 56; i++) {
    const t = i / 56;
    const angle = -Math.PI * 0.88 + t * Math.PI * 1.76 + Math.sin(i * 5.7) * 0.2;
    const len = 0.56 + ((i * 19) % 11) * 0.092;
    const spike = new THREE.Mesh(spikeGeo, cMats.rebarRust);
    spike.scale.set(1, len, 1);

    const originY = 0.44 + Math.cos(angle) * 0.36;
    const originX = Math.sin(angle) * 0.18;
    const dirX = Math.sin(angle);
    const dirY = Math.cos(angle) * 0.86 + 0.14;
    const dirZ = -0.32 - ((i * 7) % 5) * 0.09;

    const tipX = originX + dirX * len * 0.48;
    const tipY = originY + dirY * len * 0.48;
    const tipZ = -0.1 + dirZ * len * 0.42;

    spike.position.set(tipX, tipY, tipZ);
    spike.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dirX, dirY, dirZ).normalize(),
    );
    torso.add(spike);

    // Occasional concrete chunk still welded to the rebar spike from the Reactor 4 blast
    if (i % 7 === 0) {
      const chip = new THREE.Mesh(concreteChipGeo, mats.concrete);
      chip.position.set(originX + dirX * len * 0.72, originY + dirY * len * 0.72, -0.1 + dirZ * len * 0.62);
      torso.add(chip);
    }
  }

  // Gaunt glossy dark-brown arms with elongated bony claws
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.62, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.46, 10), cMats.wraithCharred);
    upper.position.set(side * 0.05, -0.22, 0);
    upper.rotation.z = side * 0.16;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.46, 10), cMats.wraithCharred);
    lower.position.set(side * 0.11, -0.64, 0.06);
    lower.rotation.x = -0.18;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.18, 0.09), cMats.wraithCharred);
    hand.position.set(side * 0.12, -0.92, 0.1);
    pivot.add(upper, lower, hand);
    for (let f = -1; f <= 1; f++) {
      const finger = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.12, 4), cMats.wraithCharred);
      finger.rotation.x = Math.PI;
      finger.position.set(side * 0.12 + f * 0.022, -1.05, 0.12);
      pivot.add(finger);
    }
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);

  // Tattered khaki ragged cloth skirt + hanging torn strips draped around waist (Ref Images 6 & 7)
  const waistWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.275, 0.26, 14), cMats.wraithCloth);
  waistWrap.scale.set(1.08, 1, 0.82);
  waistWrap.position.y = -0.1;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.295, 0.94, 14, 1, true), cMats.wraithCloth);
  skirt.scale.set(1.05, 1, 0.84);
  skirt.position.y = -0.66;
  skirt.castShadow = true;
  torso.add(waistWrap, skirt);

  for (let s = 0; s < 5; s++) {
    const ang = (s / 5) * Math.PI * 2;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34 + (s % 2) * 0.14, 0.02), cMats.wraithCloth);
    strip.position.set(Math.cos(ang) * 0.28, -1.12, Math.sin(ang) * 0.23);
    strip.rotation.y = -ang;
    torso.add(strip);
  }
  group.add(torso);

  // Bare dark gaunt lower legs & feet peeking out beneath tattered cloth
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.12, 1.24, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.052, 1.18, 10), cMats.wraithCharred);
    leg.position.y = -0.6;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.065, 0.25), cMats.wraithCharred);
    foot.position.set(0, -1.21, 0.07);
    pivot.add(leg, foot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  return {
    archetype: 'spike_wraith',
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    headGroup,
    jawPivot,
    accentMat,
    baseTorsoY: 1.38,
  };
}

/**
 * CREATURE 3: Maw Fiend (Faithful to User Ref Image 8)
 * Crouched skeletal pale-brown horror with huge hinged gaping vertical jaw packed with 18 needle fangs,
 * two cavernous black eye sockets with deep ember sparks, long splayed clawed arms, and raptor legs.
 */
function buildJawFiend(mats: MaterialLibrary, cMats: CharacterMaterialBank): CreatureVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.35);

  const torso = new THREE.Group();
  torso.position.set(0, 1.05, 0);

  const spineBody = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.2, 0.8, 10), cMats.fiendBoneSkin);
  spineBody.rotation.x = 0.72;
  spineBody.position.set(0, 0.14, 0.05);
  spineBody.castShadow = true;
  torso.add(spineBody);

  // Articulated skull head with cavernous black sockets & wide hinged needle-fanged maw (Ref Image 8)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.36, 0.42);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), cMats.fiendBoneSkin);
  cranium.scale.set(1.04, 0.92, 1.14);
  cranium.position.set(0, 0.08, 0.04);

  const mawCavern = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.46, 10), cMats.eyeHollow);
  mawCavern.rotation.x = -Math.PI / 2 + 0.35;
  mawCavern.position.set(0, -0.09, 0.16);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.1, 0.08);
  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.36), cMats.fiendBoneSkin);
  lowerJaw.rotation.x = 0.56;
  lowerJaw.position.set(0, -0.12, 0.1);
  jawPivot.add(lowerJaw);

  // Lower fang arc attached to hinged jawPivot so it snaps open wide!
  for (let f = 0; f < 9; f++) {
    const a = -Math.PI * 0.85 + (f / 8) * Math.PI * 0.7;
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.1, 4), cMats.teethIvory);
    fang.position.set(Math.cos(a) * 0.135, -0.14 + Math.sin(a) * 0.04, 0.24);
    jawPivot.add(fang);
  }
  // Upper fang arc fixed to cranium
  for (let f = 0; f < 9; f++) {
    const a = Math.PI * 0.15 + (f / 8) * Math.PI * 0.7;
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.1, 4), cMats.teethIvory);
    fang.rotation.x = Math.PI;
    fang.position.set(Math.cos(a) * 0.14, -0.02 + Math.sin(a) * 0.06, 0.29);
    headGroup.add(fang);
  }

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xffd27d,
    emissive: 0xff9d2e,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  for (const xEye of [-0.11, 0.11]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), cMats.eyeHollow);
    socket.position.set(xEye, 0.13, 0.25);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), accentMat);
    spark.position.set(xEye, 0.13, 0.32);
    headGroup.add(socket, spark);
  }

  headGroup.add(cranium, mawCavern, jawPivot);
  torso.add(headGroup);

  // Long skeletal predatory arms with elbow spikes & 3 huge splayed bone talons
  const makeClawArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 0.3, 0.25);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.062, 0.8, 8), cMats.fiendBoneSkin);
    upper.position.set(side * 0.28, -0.22, 0.15);
    upper.rotation.z = side * 0.72;
    const elbowSpur = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 5), cMats.teethIvory);
    elbowSpur.rotation.z = side * -0.9;
    elbowSpur.position.set(side * 0.56, -0.44, 0.22);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.88, 8), cMats.fiendBoneSkin);
    lower.position.set(side * 0.58, -0.68, 0.36);
    lower.rotation.z = side * 0.25;
    lower.rotation.x = -0.45;
    pivot.add(upper, elbowSpur, lower);

    for (let c = -1; c <= 1; c++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.38, 5), cMats.teethIvory);
      talon.rotation.x = Math.PI / 2 + 0.2;
      talon.rotation.z = c * 0.28;
      talon.position.set(side * 0.64 + c * 0.088, -0.96, 0.67);
      pivot.add(talon);
    }
    return pivot;
  };
  const leftArm = makeClawArm(-1);
  const rightArm = makeClawArm(1);
  torso.add(leftArm, rightArm);
  group.add(torso);

  // Crouched raptor legs with 3 clawed toes
  const makeRaptorLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 0.92, -0.15);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.078, 0.6, 8), cMats.fiendBoneSkin);
    thigh.position.set(0, -0.22, 0.14);
    thigh.rotation.x = -0.62;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.68, 8), cMats.fiendBoneSkin);
    shin.position.set(0, -0.66, 0.0);
    shin.rotation.x = 0.45;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.32), cMats.fiendBoneSkin);
    foot.position.set(0, -0.89, 0.18);
    pivot.add(thigh, shin, foot);
    for (let t = -1; t <= 1; t++) {
      const toeClaw = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.14, 4), cMats.teethIvory);
      toeClaw.rotation.x = Math.PI / 2;
      toeClaw.position.set(t * 0.06, -0.9, 0.36);
      pivot.add(toeClaw);
    }
    return pivot;
  };
  const leftLeg = makeRaptorLeg(-1);
  const rightLeg = makeRaptorLeg(1);
  group.add(leftLeg, rightLeg);

  return {
    archetype: 'jaw_fiend',
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    headGroup,
    jawPivot,
    accentMat,
    baseTorsoY: 1.05,
  };
}

/**
 * CREATURE 4: Flayed Goliath (Faithful to User Ref Images 9 & 10)
 * Towering 2.75m tall raw-muscle humanoid with glossy wet clearcoat crimson sheen,
 * muscular deltoids, prominent curved exposed ribs, hollow dark visceral cavity,
 * 13 protruding dorsal vertebrae down its back, and blood-soaked forearms & lower legs.
 * Exclusively capable of prying open closed Sector 4 doors!
 */
function buildFlayedGoliath(mats: MaterialLibrary, cMats: CharacterMaterialBank): CreatureVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.25);

  const torso = new THREE.Group();
  torso.position.set(0, 1.56, 0);

  const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.23, 0.92, 14), cMats.flayedMuscle);
  upperTorso.scale.set(1.24, 1, 0.7);
  upperTorso.position.y = 0.46;
  upperTorso.castShadow = true;
  torso.add(upperTorso);

  // Broad muscular deltoid caps
  for (const side of [-1, 1]) {
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), cMats.flayedMuscle);
    shoulderCap.scale.set(1.1, 0.9, 1.0);
    shoulderCap.position.set(side * 0.44, 0.82, 0);
    torso.add(shoulderCap);
  }

  // Hollowed dark sunken visceral abdominal cavity (Ref Image 9)
  const gutCavity = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.17), cMats.flayedBlood);
  gutCavity.position.set(0, 0.22, 0.16);
  torso.add(gutCavity);

  // Prominent curved exposed rib bars across chest
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.28 - i * 0.012, 0.024, 6, 14, Math.PI * 1.15),
      cMats.flayedMuscle,
    );
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI * 0.08;
    rib.scale.set(1.15, 0.75, 1);
    rib.position.set(0, 0.36 + i * 0.084, 0.05);
    torso.add(rib);
  }

  // Prominent 13-segment dorsal vertebral spine column down the ENTIRE back (Ref Image 10)
  for (let v = 0; v < 13; v++) {
    const vertebra = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.06, 0.105), cMats.flayedBlood);
    vertebra.position.set(0, 0.02 + v * 0.076, -0.23);
    torso.add(vertebra);
  }
  for (const side of [-1, 1]) {
    const scapula = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.085, 0.085), cMats.flayedBlood);
    scapula.position.set(side * 0.23, 0.74, -0.21);
    scapula.rotation.z = side * -0.18;
    torso.add(scapula);
  }

  // Articulated scarred bald head with glowing crimson eyes & grimacing jaw
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.08, 0.02);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), cMats.flayedMuscle);
  head.scale.set(0.84, 1.25, 0.98);
  head.position.set(0, 0.06, 0);
  head.castShadow = true;

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.06, 0.04);
  const goliathJaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.18), cMats.flayedBlood);
  goliathJaw.position.set(0, -0.04, 0.05);
  jawPivot.add(goliathJaw);

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff3c2b,
    emissive: 0xd61e12,
    emissiveIntensity: 2.0,
    roughness: 0.22,
  });
  for (const xEye of [-0.058, 0.058]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), cMats.eyeHollow);
    socket.position.set(xEye, 0.08, 0.155);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), accentMat);
    eye.position.set(xEye, 0.08, 0.18);
    headGroup.add(socket, eye);
  }

  headGroup.add(head, jawPivot);
  torso.add(headGroup);

  // Long sinewy arms with blood-soaked lower forearms & clawed fingers
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.48, 0.8, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.072, 0.58, 12), cMats.flayedMuscle);
    upper.position.set(side * 0.1, -0.26, 0);
    upper.rotation.z = side * 0.3;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.6, 12), cMats.flayedBlood);
    lower.position.set(side * 0.22, -0.8, 0.05);
    lower.rotation.z = side * 0.15;
    lower.castShadow = true;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 5), cMats.flayedBlood);
    claw.rotation.x = Math.PI;
    claw.position.set(side * 0.26, -1.19, 0.08);
    pivot.add(upper, lower, claw);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);
  group.add(torso);

  // Tall muscular legs with crimson blood-stained shins & feet (Ref Image 9)
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 1.52, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.094, 0.74, 12), cMats.flayedMuscle);
    thigh.position.y = -0.35;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.068, 0.76, 12), cMats.flayedBlood);
    shin.position.y = -1.06;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.078, 0.3), cMats.flayedBlood);
    foot.position.set(0, -1.48, 0.08);
    pivot.add(thigh, shin, foot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  return {
    archetype: 'flayed_goliath',
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    headGroup,
    jawPivot,
    accentMat,
    baseTorsoY: 1.56,
  };
}

/**
 * Factory creating any of the 4 Chernobyl horror creature visuals, wrapping the fallback
 * procedural anatomy inside fallbackGroup so real GLB/GLTF models swap in seamlessly.
 */
export function buildCreatureModel(
  archetype: CreatureArchetype,
  mats: MaterialLibrary,
  cMats: CharacterMaterialBank,
): CreatureVisual {
  let built: Omit<CreatureVisual, 'fallbackGroup'> & { fallbackGroup?: THREE.Group };
  switch (archetype) {
    case 'crawler':
      built = buildCrawlerMutant(mats, cMats);
      break;
    case 'spike_wraith':
      built = buildSpikeWraith(mats, cMats);
      break;
    case 'jaw_fiend':
      built = buildJawFiend(mats, cMats);
      break;
    case 'flayed_goliath':
      built = buildFlayedGoliath(mats, cMats);
      break;
  }

  // Wrap existing fallback geometry inside fallbackGroup (preserving contact shadow on root group)
  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = `fallback_${archetype}`;
  const existingChildren = [...built.group.children];
  // Child 0 is the grounded contact shadow disc; keep it on root group
  for (let i = 1; i < existingChildren.length; i++) {
    fallbackGroup.add(existingChildren[i]);
  }
  built.group.add(fallbackGroup);
  built.fallbackGroup = fallbackGroup;
  built.modelLoaded = false;

  return built as CreatureVisual;
}

/**
 * Asynchronously loads and mounts the real skeletally rigged 3D GLB/GLTF creature model
 * from CREATURE_MODEL_MANIFEST, normalizes its real-world height to ground Y=0, applies
 * dark Chernobyl survival-horror material grading, and binds AnimationMixer clips.
 */
export async function hydrateCreatureWithRealModel(
  vis: CreatureVisual,
  mats: MaterialLibrary,
  cMats: CharacterMaterialBank,
  isSoftwareGl: boolean,
): Promise<boolean> {
  const spec = CREATURE_MODEL_MANIFEST[vis.archetype];
  const [gltf, restGltf] = await Promise.all([
    loadCreatureGltfCached(spec.url),
    spec.externalMotionClips ? loadCreatureGltfCached(CREATURE_ANIMATION_MANIFEST.rest_pose) : Promise.resolve(null),
  ]);
  if (!gltf) return false;

  const cloned = SkeletonUtils.clone(gltf.scene);
  const tintColor = new THREE.Color(spec.tintHex);
  let lodHighMesh: THREE.Object3D | null = null;
  let lodLowMesh: THREE.Object3D | null = null;

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    // Detect paired HighPoly / LowPoly LOD meshes inside the same GLB (never render both at once!)
    if (/^highpoly$/i.test(mesh.name)) {
      lodHighMesh = mesh;
      mesh.visible = !isSoftwareGl;
    } else if (/^lowpoly$/i.test(mesh.name)) {
      lodLowMesh = mesh;
      mesh.visible = isSoftwareGl;
    }

    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const processMat = (m: THREE.Material): THREE.Material => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      if ('color' in mat && mat.color) {
        mat.color.multiply(tintColor);
      }
      if ('roughness' in mat) {
        mat.roughness = Math.max(spec.roughnessFloor, mat.roughness ?? 0.65);
      }
      if ('metalness' in mat) {
        mat.metalness = Math.min(0.25, mat.metalness ?? 0.1);
      }
      if ('envMapIntensity' in mat) {
        mat.envMapIntensity = 1.05;
      }
      // Enhance dedicated MonsterEyes material with eerie Chernobyl bioluminescence
      if (/monstereyes/i.test(mat.name)) {
        mat.emissive = new THREE.Color(spec.eyeHex);
        mat.emissiveIntensity = 2.4;
      }
      if (isSoftwareGl) {
        if ('normalMap' in mat) mat.normalMap = null;
        if ('roughnessMap' in mat) mat.roughnessMap = null;
        if ('metalnessMap' in mat) mat.metalnessMap = null;
        if ('aoMap' in mat) mat.aoMap = null;
      }
      mat.needsUpdate = true;
      return mat;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(processMat);
    } else if (mesh.material) {
      mesh.material = processMat(mesh.material);
    }
  });

  // Measure unscaled model bounds & normalize so feet rest flush at y = 0 at exact targetHeight
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const measuredH = Math.max(0.25, size.y);
  const scaleFactor = spec.targetHeight / measuredH;

  const modelRoot = new THREE.Group();
  modelRoot.name = `real_model_${vis.archetype}`;
  cloned.scale.setScalar(scaleFactor);
  cloned.position.set(
    -center.x * scaleFactor,
    -box.min.y * scaleFactor,
    -center.z * scaleFactor,
  );
  if (spec.yawOffset) {
    cloned.rotation.y = spec.yawOffset;
  }
  modelRoot.add(cloned);

  // Capture head & jaw bones on real rig for expressive scanning, glowing eyes & jaw-snap overlays
  let rigHeadBone: THREE.Object3D | null = null;
  let rigJawBone: THREE.Object3D | null = null;
  let rigSpineBone: THREE.Object3D | null = null;
  cloned.traverse((obj) => {
    if (!rigHeadBone && /(^head$|mixamorig:?head(?!top))/i.test(obj.name)) {
      rigHeadBone = obj;
    }
    if (!rigJawBone && /^jaw$/i.test(obj.name)) {
      rigJawBone = obj;
    }
    if (!rigSpineBone && /^(spine_03|spine_02|mixamorig:?spine2)/i.test(obj.name)) {
      rigSpineBone = obj;
    }
  });

  // Iconic rusted rebar burst on Rebar Wraith using a single InstancedMesh (1 draw call instead of 36!)
  if (spec.addRebarCrown) {
    const spikeCount = 28;
    const spikeGeo = new THREE.CylinderGeometry(0.009, 0.02, 1.0, 5);
    const spikeInst = new THREE.InstancedMesh(spikeGeo, cMats.rebarRust, spikeCount);
    spikeInst.castShadow = false;
    spikeInst.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let i = 0; i < spikeCount; i++) {
      const t = i / spikeCount;
      const angle = -Math.PI * 0.82 + t * Math.PI * 1.64 + Math.sin(i * 4.3) * 0.16;
      const len = 0.45 + ((i * 13) % 9) * 0.075;
      dir.set(Math.sin(angle), Math.cos(angle) * 0.78 + 0.16, -0.34).normalize();
      dummy.position.copy(dir).multiplyScalar(len * 0.48);
      dummy.quaternion.setFromUnitVectors(up, dir);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      spikeInst.setMatrixAt(i, dummy.matrix);
    }
    spikeInst.instanceMatrix.needsUpdate = true;
    spikeInst.position.set(0, spec.targetHeight * 0.72, -0.06);
    modelRoot.add(spikeInst);
  }

  // Bind skeletal AnimationMixer & map both native GLB clips and world-space retargeted Mesh2Motion clips
  const mixer = new THREE.AnimationMixer(cloned);
  const actions: Partial<Record<CreatureAnimSlot, THREE.AnimationAction>> = {};
  const availableClips = (gltf.animations ?? []).map((c) => {
    const clonedClip = c.clone();
    clonedClip.optimize();
    return clonedClip;
  });

  const findClip = (desiredName: string): THREE.AnimationClip | undefined => {
    const exact = availableClips.find((c) => c.name === desiredName);
    if (exact) return exact;
    const lower = desiredName.toLowerCase();
    return availableClips.find((c) => c.name.toLowerCase().includes(lower));
  };

  // Load any external CC0 Mesh2Motion skeletal motion clips specified for this creature archetype in parallel
  const extEntries = spec.externalMotionClips
    ? (Object.entries(spec.externalMotionClips) as Array<[CreatureAnimSlot, CreatureMotionAssetId]>)
    : [];
  const loadedExt = await Promise.all(
    extEntries.map(async ([slot, motionId]) => {
      const motionGltf = await loadCreatureGltfCached(CREATURE_ANIMATION_MANIFEST[motionId]);
      return { slot, motionId, clip: motionGltf?.animations?.[0] ?? null };
    }),
  );

  let retargetedCount = 0;
  const retargetedBySlot = new Map<CreatureAnimSlot, THREE.AnimationClip>();
  const sourceRestRoot = restGltf?.scene ?? null;
  const motionStrength = vis.archetype === 'flayed_goliath' ? 0.92 : 0.95;
  for (const item of loadedExt) {
    if (!item.clip) continue;
    const retargeted = retargetMotionClipToRig(
      item.clip,
      cloned,
      `${vis.archetype}_${item.slot}_${item.motionId}`,
      motionStrength,
      sourceRestRoot,
    );
    if (retargeted) {
      retargetedBySlot.set(item.slot, retargeted);
      retargetedCount++;
    }
  }

  for (const slot of ['idle', 'walk', 'run', 'search', 'windup', 'lunge'] as CreatureAnimSlot[]) {
    const clip = retargetedBySlot.get(slot) ?? findClip(spec.clips[slot]) ?? availableClips[0];
    if (clip) {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      actions[slot] = action;
    }
  }

  const initialAction = actions.walk ?? actions.idle;
  if (initialAction) {
    initialAction.play();
    vis.activeActionSlot = actions.walk ? 'walk' : 'idle';
  }

  vis.modelRoot = modelRoot;
  vis.lodHighMesh = lodHighMesh;
  vis.lodLowMesh = lodLowMesh;
  vis.animAccumDt = 0;
  vis.mixer = mixer;
  vis.actions = actions;
  vis.modelLoaded = true;
  vis.retargetedMotionCount = retargetedCount;
  vis.rigHeadBone = rigHeadBone;
  vis.rigJawBone = rigJawBone;
  if (vis.fallbackGroup) vis.fallbackGroup.visible = false;
  vis.group.add(modelRoot);
  return true;
}

/**
 * Steps either the loaded skeletal GLB/GLTF AnimationMixer with smooth state crossfading,
 * automatic HighPoly/LowPoly LOD switching & distance animation throttling,
 * or the instant procedural fallback anatomy while models finish streaming in.
 */
export function updateCreatureVisualAnimation(
  vis: CreatureVisual,
  dt: number,
  state: 'patrol' | 'investigate' | 'windup' | 'lunge' | 'retreat',
  searchPhase: 'none' | 'moving_to_last_seen' | 'scanning_last_seen' | 'leaving',
  speed: number,
  elapsedSec: number,
  seedOffset: number,
  scanYawOffset: number,
  distToCameraSq = 0,
  isSoftwareGl = false,
) {
  vis.accentMat.emissiveIntensity =
    state === 'windup' ? 5.2 : state === 'lunge' ? 4.2 : searchPhase === 'scanning_last_seen' ? 3.1 : 1.9;

  if (vis.modelLoaded && vis.mixer && vis.actions) {
    // Switch HighPoly / LowPoly LOD mesh cleanly by camera distance (34m threshold)
    if (vis.lodHighMesh && vis.lodLowMesh) {
      const useLow = isSoftwareGl || distToCameraSq > 34 * 34;
      vis.lodHighMesh.visible = !useLow;
      vis.lodLowMesh.visible = useLow;
    }

    const desiredSlot = selectCreatureAnimSlot(state, searchPhase, speed);

    if (desiredSlot !== vis.activeActionSlot) {
      const prev = vis.activeActionSlot ? vis.actions[vis.activeActionSlot] : undefined;
      const next = vis.actions[desiredSlot] ?? vis.actions.walk ?? vis.actions.idle;
      if (next && next !== prev) {
        const fadeDuration = desiredSlot === 'lunge' || desiredSlot === 'windup' ? 0.14 : 0.26;
        next.reset().setEffectiveTimeScale(desiredSlot === 'lunge' ? 1.38 : desiredSlot === 'run' ? 1.2 : 1.0);
        next.setEffectiveWeight(1);
        next.play();
        if (prev) {
          prev.crossFadeTo(next, fadeDuration, false);
        }
      }
      vis.activeActionSlot = desiredSlot;
    }

    const active = vis.activeActionSlot ? vis.actions[vis.activeActionSlot] : undefined;
    if (active) {
      const rate =
        desiredSlot === 'lunge'
          ? 1.4
          : desiredSlot === 'windup'
            ? 1.2
            : desiredSlot === 'search'
              ? 0.92
              : desiredSlot === 'run'
                ? Math.max(1.05, speed / 3.9)
                : desiredSlot === 'walk'
                  ? Math.max(0.82, speed / 3.1)
                  : 1.0;
      active.timeScale = rate;
    }

    // Distance-based skeletal animation update rate: full 60Hz within 46m, 20Hz beyond 46m
    const stepInterval = distToCameraSq > 46 * 46 ? 0.05 : 0;
    vis.animAccumDt = (vis.animAccumDt ?? 0) + dt;
    if (vis.animAccumDt >= stepInterval) {
      vis.mixer.update(vis.animAccumDt);
      vis.animAccumDt = 0;
    }

    // Expressive per-state posture, forward chase hunch, searching head sweep & jaw snap
    if (vis.modelRoot) {
      const targetY =
        state === 'windup'
          ? -0.1
          : state === 'lunge'
            ? 0.06
            : searchPhase === 'scanning_last_seen'
              ? -0.04
              : 0;
      const targetPitch =
        state === 'lunge'
          ? 0.18
          : desiredSlot === 'run'
            ? 0.1
            : state === 'windup'
              ? -0.08
              : searchPhase === 'scanning_last_seen'
                ? 0.06
                : 0;
      vis.modelRoot.position.y = THREE.MathUtils.damp(vis.modelRoot.position.y, targetY, 10, dt);
      vis.modelRoot.rotation.x = THREE.MathUtils.damp(vis.modelRoot.rotation.x, targetPitch, 9, dt);
      vis.modelRoot.rotation.z =
        state === 'windup'
          ? Math.sin(elapsedSec * 22 + seedOffset) * 0.055
          : THREE.MathUtils.damp(vis.modelRoot.rotation.z, 0, 8, dt);
      vis.modelRoot.rotation.y =
        searchPhase === 'scanning_last_seen' ? scanYawOffset * 0.28 : THREE.MathUtils.damp(vis.modelRoot.rotation.y, 0, 8, dt);
    }

    if (vis.rigHeadBone && searchPhase === 'scanning_last_seen') {
      vis.rigHeadBone.rotation.y += scanYawOffset * 0.36;
    }
    if (vis.rigJawBone && (state === 'windup' || state === 'lunge')) {
      vis.rigJawBone.rotation.z += 0.32 + Math.abs(Math.sin(elapsedSec * 18)) * 0.2;
    }
    return;
  }

  // Instant procedural fallback anatomy animation before GLB resolves
  const stride = elapsedSec * (state === 'lunge' ? 12.5 : state === 'investigate' ? 8.0 : 5.2);
  const amp =
    searchPhase === 'scanning_last_seen'
      ? 0.04
      : vis.archetype === 'crawler' || vis.archetype === 'jaw_fiend'
        ? 0.65
        : 0.48;
  vis.leftLeg.rotation.x = Math.sin(stride) * amp;
  vis.rightLeg.rotation.x = -Math.sin(stride) * amp;
  vis.leftArm.rotation.x = -Math.sin(stride) * (amp * 0.9) - (state === 'windup' ? 1.05 : 0);
  vis.rightArm.rotation.x = Math.sin(stride) * (amp * 0.9) - (state === 'windup' ? 1.05 : 0);
  vis.torso.position.y = state === 'windup' ? vis.baseTorsoY - 0.24 : vis.baseTorsoY;

  if (vis.jawPivot) {
    const jawTarget =
      state === 'windup'
        ? 0.58
        : state === 'lunge'
          ? 0.48 + Math.sin(elapsedSec * 22) * 0.14
          : 0.06 + Math.abs(Math.sin(elapsedSec * 3.1 + seedOffset)) * 0.08;
    vis.jawPivot.rotation.x = THREE.MathUtils.damp(vis.jawPivot.rotation.x, jawTarget, 12, dt);
  }
  vis.headGroup.rotation.z =
    state === 'windup' ? Math.sin(elapsedSec * 26) * 0.12 : Math.sin(elapsedSec * 2.2 + seedOffset) * 0.06;
}

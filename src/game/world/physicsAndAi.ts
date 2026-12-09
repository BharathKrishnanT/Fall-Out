import * as THREE from 'three';
import initJolt from 'jolt-physics';
import type JoltNS from 'jolt-physics';
import * as YUKA from 'yuka';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import type { BotDirective, PlayerHealthStatus, WeatherType } from '../types';
import {
  INCHARACTER_PROFILES,
  computeBehaviorModifiers,
  createInitialPsychState,
  generateAmbientCallout,
  stepCharacterPsychology,
  type CharacterPsychState,
  type InCharacterProfile,
} from '../characterPsychology';
import { MUTANT_MAX_HP } from '../firearms';

// Patch Three.js prototypes once with gk-johnson/three-mesh-bvh accelerated BVH raycasting
let bvhPatched = false;
export function ensureBvhPatched() {
  if (bvhPatched) return;
  THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
  THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
  bvhPatched = true;
}

export const WORLD_MIN_X = -148;
export const WORLD_MAX_X = 148;
export const WORLD_MIN_Z = -140;
export const WORLD_MAX_Z = 142;

export function canCreatureOpenDoor(
  archetype: 'crawler' | 'spike_wraith' | 'jaw_fiend' | 'flayed_goliath',
): boolean {
  return archetype === 'flayed_goliath';
}

export interface PhysicsObstacle {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  rotY?: number;
}

export interface DynamicPropSpec {
  id: string;
  kind: 'barrel' | 'crate' | 'rubble';
  x: number;
  y?: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  mass: number;
  mesh: THREE.Object3D;
}

export interface DoorStateQuery {
  id: string;
  buildingName: string;
  x: number;
  z: number;
  isOpen: boolean;
  currentAngle?: number;
  outsideX?: number;
  outsideZ?: number;
  insideX?: number;
  insideZ?: number;
  buildingCenterX?: number;
  buildingCenterZ?: number;
  interiorHalfW?: number;
  interiorHalfD?: number;
  buildingYaw?: number;
}

export function isPointInsideDoorShelter(x: number, z: number, door: DoorStateQuery): boolean {
  if (
    door.buildingCenterX === undefined ||
    door.buildingCenterZ === undefined ||
    door.interiorHalfW === undefined ||
    door.interiorHalfD === undefined
  ) {
    if (door.insideX !== undefined && door.insideZ !== undefined) {
      return Math.hypot(x - door.insideX, z - door.insideZ) < 1.8;
    }
    return false;
  }
  const rot = door.buildingYaw ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const dx = x - door.buildingCenterX;
  const dz = z - door.buildingCenterZ;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= door.interiorHalfW && Math.abs(lz) <= door.interiorHalfD;
}

export function findNearestShelterDoor(
  bx: number,
  bz: number,
  creatureX: number,
  creatureZ: number,
  doors: DoorStateQuery[],
  maxRange = 36,
): DoorStateQuery | null {
  let best: DoorStateQuery | null = null;
  let bestScore = Infinity;
  for (const door of doors) {
    if (door.outsideX === undefined || door.outsideZ === undefined || door.insideX === undefined || door.insideZ === undefined) {
      continue;
    }
    const distBotToDoor = Math.hypot(door.outsideX - bx, door.outsideZ - bz);
    if (distBotToDoor > maxRange) continue;
    const distCreatureToDoor = Math.hypot(door.outsideX - creatureX, door.outsideZ - creatureZ);
    // Avoid sprinting straight into a creature standing right on the doorway unless already inside
    const inside = isPointInsideDoorShelter(bx, bz, door);
    if (!inside && distCreatureToDoor < 3.6 && distCreatureToDoor < distBotToDoor) continue;
    const safetyBias = Math.max(0, 12 - distCreatureToDoor) * 1.4;
    const score = (inside ? 0 : distBotToDoor) + safetyBias;
    if (score < bestScore) {
      bestScore = score;
      best = door;
    }
  }
  return best;
}

type JoltModule = typeof JoltNS;

let cachedJoltPromise: Promise<JoltModule> | null = null;
let cachedJoltModule: JoltModule | null = null;

/**
 * Loads the official jrouwe/JoltPhysics WASM engine once and caches the module.
 */
export function loadJoltPhysics(): Promise<JoltModule> {
  if (cachedJoltModule) return Promise.resolve(cachedJoltModule);
  if (!cachedJoltPromise) {
    cachedJoltPromise = initJolt().then((mod) => {
      cachedJoltModule = mod;
      return mod;
    });
  }
  return cachedJoltPromise;
}

const LAYER_NON_MOVING = 0;
const LAYER_MOVING = 1;
const NUM_OBJECT_LAYERS = 2;
const NUM_BROAD_PHASE_LAYERS = 2;

const PLAYER_RADIUS = 0.52;
const WALL_SKIN_MARGIN = 0.025;

interface StoredDoorBody {
  id: string;
  hx: number;
  hy: number;
  hz: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  bodyId: JoltNS.BodyID | null;
}

interface StoredDynamicProp {
  spec: DynamicPropSpec;
  bodyId: JoltNS.BodyID | null;
  pos: THREE.Vector3;
}

interface StoredCreatureBody {
  id: string;
  radius: number;
  mass: number;
  x: number;
  y: number;
  z: number;
  bodyId: JoltNS.BodyID | null;
}

/**
 * Pure 2D OBB-vs-circle pushout used only during the brief ~30ms window
 * before JoltPhysics WASM finishes asynchronous hydration.
 */
function resolveCircleVsBox2D(
  px: number,
  pz: number,
  radius: number,
  obs: { x: number; z: number; hx: number; hz: number; rotY?: number },
): { x: number; z: number } {
  const rot = obs.rotY ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const dx = px - obs.x;
  const dz = pz - obs.z;
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;

  const clampedX = Math.max(-obs.hx, Math.min(obs.hx, localX));
  const clampedZ = Math.max(-obs.hz, Math.min(obs.hz, localZ));
  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) return { x: px, z: pz };

  let pushLocalX = 0;
  let pushLocalZ = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushLocalX = (diffX / dist) * overlap;
    pushLocalZ = (diffZ / dist) * overlap;
  } else {
    const penX = obs.hx - Math.abs(localX);
    const penZ = obs.hz - Math.abs(localZ);
    if (penX < penZ) {
      pushLocalX = (localX >= 0 ? 1 : -1) * (penX + radius);
    } else {
      pushLocalZ = (localZ >= 0 ? 1 : -1) * (penZ + radius);
    }
  }

  return {
    x: px + (pushLocalX * cos + pushLocalZ * sin),
    z: pz + (-pushLocalX * sin + pushLocalZ * cos),
  };
}

/**
 * Exact 2D ray-vs-rotated-OBB entry parameter t in [0, 1] (null if no hit).
 * Matches Three.js Y-rotation convention used across Sector 4 buildings and doors.
 */
function segmentHitObbT(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obs: { x: number; z: number; hx: number; hz: number; rotY?: number },
  inflate: number,
): number | null {
  const rot = obs.rotY ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);

  const dax = ax - obs.x;
  const daz = az - obs.z;
  const lax = dax * cos - daz * sin;
  const laz = dax * sin + daz * cos;

  const dbx = bx - obs.x;
  const dbz = bz - obs.z;
  const lbx = dbx * cos - dbz * sin;
  const lbz = dbx * sin + dbz * cos;

  const dx = lbx - lax;
  const dz = lbz - laz;
  const ex = obs.hx + inflate;
  const ez = obs.hz + inflate;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (lax < -ex || lax > ex) return null;
  } else {
    let t1 = (-ex - lax) / dx;
    let t2 = (ex - lax) / dx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (laz < -ez || laz > ez) return null;
  } else {
    let t1 = (-ez - laz) / dz;
    let t2 = (ez - laz) / dz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin;
}

/**
 * Unbreakable swept-segment + multi-pass rigid OBB solver that guarantees
 * neither players nor creatures can ever tunnel through or clip across thin walls or closed doors.
 */
export function resolveSweptRigidMotion(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  actorY: number,
  actorRadius: number,
  staticObstacles: PhysicsObstacle[],
  doors: Iterable<{ x: number; y: number; z: number; hx: number; hy: number; hz: number; rotY: number }>,
): { x: number; z: number; collided: boolean } {
  const doorList = Array.isArray(doors) ? doors : Array.from(doors);
  let rx = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, nextX));
  let rz = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, nextZ));
  let collided = false;

  const moveDist = Math.hypot(rx - prevX, rz - prevZ);
  // 1. Continuous anti-tunneling sweep along (prev -> next) if displacement is significant
  if (moveDist > 0.04) {
    let earliestT = 1.0;
    const sweepInflate = actorRadius * 0.55;
    for (const obs of staticObstacles) {
      if (actorY + 1.35 < obs.y - obs.hy || actorY - actorRadius > obs.y + obs.hy) continue;
      const hitT = segmentHitObbT(prevX, prevZ, rx, rz, obs, sweepInflate);
      if (hitT !== null && hitT > 0.001 && hitT < earliestT) {
        earliestT = hitT;
      }
    }
    for (const door of doorList) {
      if (actorY + 1.35 < door.y - door.hy || actorY - actorRadius > door.y + door.hy) continue;
      const hitT = segmentHitObbT(prevX, prevZ, rx, rz, door, sweepInflate);
      if (hitT !== null && hitT > 0.001 && hitT < earliestT) {
        earliestT = hitT;
      }
    }
    if (earliestT < 1.0) {
      const safeT = Math.max(0, earliestT * 0.9);
      const hitX = prevX + (rx - prevX) * safeT;
      const hitZ = prevZ + (rz - prevZ) * safeT;
      // Only allow remaining slide distance capped below actorRadius * 0.35 so actors can slide smoothly without crossing thin walls/doors
      const remX = rx - hitX;
      const remZ = rz - hitZ;
      const remLen = Math.hypot(remX, remZ);
      const maxSlide = actorRadius * 0.3;
      const scale = remLen > maxSlide ? maxSlide / remLen : 1.0;
      rx = hitX + remX * scale;
      rz = hitZ + remZ * scale;
      collided = true;
    }
  }

  // 2. Iterative 4-pass rigid OBB penetration pushout (solves corners & T-junctions cleanly)
  const rigidRadius = actorRadius + WALL_SKIN_MARGIN;
  for (let iter = 0; iter < 4; iter++) {
    let anyPush = false;
    for (const obs of staticObstacles) {
      if (actorY + 1.35 < obs.y - obs.hy || actorY - actorRadius > obs.y + obs.hy) continue;
      const pushed = resolveCircleVsBox2D(rx, rz, rigidRadius, obs);
      if (Math.abs(pushed.x - rx) > 1e-5 || Math.abs(pushed.z - rz) > 1e-5) {
        rx = pushed.x;
        rz = pushed.z;
        anyPush = true;
        collided = true;
      }
    }
    for (const door of doorList) {
      if (actorY + 1.35 < door.y - door.hy || actorY - actorRadius > door.y + door.hy) continue;
      const pushed = resolveCircleVsBox2D(rx, rz, rigidRadius, door);
      if (Math.abs(pushed.x - rx) > 1e-5 || Math.abs(pushed.z - rz) > 1e-5) {
        rx = pushed.x;
        rz = pushed.z;
        anyPush = true;
        collided = true;
      }
    }
    if (!anyPush) break;
  }

  // 3. Final anti-tunneling guard: if the final resolved position is still on the far side of any wall/door from prev, clamp back
  if (Math.hypot(rx - prevX, rz - prevZ) > 0.04) {
    for (const obs of staticObstacles) {
      if (obs.hy < 1.0) continue; // Tall walls/buildings only
      if (actorY + 1.35 < obs.y - obs.hy || actorY - actorRadius > obs.y + obs.hy) continue;
      const t = segmentHitObbT(prevX, prevZ, rx, rz, obs, 0.04);
      if (t !== null && t > 0.01 && t < 0.99) {
        rx = prevX;
        rz = prevZ;
        collided = true;
        break;
      }
    }
    for (const door of doorList) {
      if (actorY + 1.35 < door.y - door.hy || actorY - actorRadius > door.y + door.hy) continue;
      const t = segmentHitObbT(prevX, prevZ, rx, rz, door, 0.04);
      if (t !== null && t > 0.01 && t < 0.99) {
        rx = prevX;
        rz = prevZ;
        collided = true;
        break;
      }
    }
  }

  return {
    x: Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, rx)),
    z: Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, rz)),
    collided,
  };
}

/**
 * Spring-arm camera wall collision so third-person camera never clips behind building walls or closed doors.
 */
export function computeSafeThirdPersonCameraPos(
  pivotX: number,
  pivotZ: number,
  desiredX: number,
  desiredZ: number,
  staticObstacles: PhysicsObstacle[],
  doors: Iterable<{ x: number; z: number; hx: number; hz: number; rotY: number }>,
): { x: number; z: number } {
  let bestT = 1.0;
  for (const obs of staticObstacles) {
    if (obs.hy < 1.05) continue;
    const t = segmentHitObbT(pivotX, pivotZ, desiredX, desiredZ, obs, 0.24);
    if (t !== null && t < bestT) bestT = t;
  }
  for (const door of doors) {
    const t = segmentHitObbT(pivotX, pivotZ, desiredX, desiredZ, door, 0.22);
    if (t !== null && t < bestT) bestT = t;
  }
  if (bestT < 1.0) {
    const safeT = Math.max(0.18, bestT - 0.08);
    return {
      x: pivotX + (desiredX - pivotX) * safeT,
      z: pivotZ + (desiredZ - pivotZ) * safeT,
    };
  }
  return { x: desiredX, z: desiredZ };
}

/**
 * Real jrouwe/JoltPhysics WASM 3D rigid-body & object collision engine for Sector 4:
 * - Static oriented box colliders for hollow enterable buildings, walls, vehicles, safes & crates
 * - Kinematic hinged door colliders that physically block when closed & sweep open when toggled
 * - Dynamic rigid-body crates and industrial barrels that collide with the player & walls
 * - Smooth Terrain3D slope-conforming player sphere collider
 */
export class FacilityPhysicsWorld {
  public playerBody: { position: { x: number; y: number; z: number } };
  private heightQuery: (x: number, z: number) => number;

  // Pending / registered geometry mirrored so Jolt hydrates seamlessly once WASM resolves
  private staticObstacles: PhysicsObstacle[] = [];
  private doors = new Map<string, StoredDoorBody>();
  private dynamicProps: StoredDynamicProp[] = [];
  private creatures = new Map<string, StoredCreatureBody>();

  // JoltPhysics WASM runtime handles
  private jolt: JoltModule | null = null;
  private joltInterface: JoltNS.JoltInterface | null = null;
  private bodyInterface: JoltNS.BodyInterface | null = null;
  private playerBodyId: JoltNS.BodyID | null = null;
  private staticBodyIds: JoltNS.BodyID[] = [];
  private disposed = false;

  // Reusable WASM scratch objects (allocated once per world, destroyed in dispose())
  private scratchVel: JoltNS.Vec3 | null = null;
  private scratchPos: JoltNS.RVec3 | null = null;
  private scratchQuat: JoltNS.Quat | null = null;
  private scratchAxisY: JoltNS.Vec3 | null = null;

  public readyPromise: Promise<void>;

  constructor(spawnX: number, spawnZ: number, heightQuery?: (x: number, z: number) => number) {
    this.heightQuery = heightQuery ?? (() => 0);
    const startGroundY = this.heightQuery(spawnX, spawnZ);
    this.playerBody = {
      position: { x: spawnX, y: startGroundY + 0.56, z: spawnZ },
    };

    if (cachedJoltModule) {
      this.initializeJoltWorld(cachedJoltModule);
      this.readyPromise = Promise.resolve();
    } else {
      this.readyPromise = loadJoltPhysics()
        .then((mod) => {
          if (!this.disposed) {
            this.initializeJoltWorld(mod);
          }
        })
        .catch(() => {
          // Keep deterministic AABB fallback active if WASM is unavailable
        });
    }
  }

  public isJoltActive(): boolean {
    return Boolean(this.joltInterface && this.bodyInterface && this.playerBodyId);
  }

  private initializeJoltWorld(Jolt: JoltModule) {
    this.jolt = Jolt;

    // 1. Configure JoltPhysics object & broadphase collision layers
    const settings = new Jolt.JoltSettings();
    const objectFilter = new Jolt.ObjectLayerPairFilterTable(NUM_OBJECT_LAYERS);
    objectFilter.EnableCollision(LAYER_NON_MOVING, LAYER_MOVING);
    objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);

    const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(NUM_OBJECT_LAYERS, NUM_BROAD_PHASE_LAYERS);
    const bpNonMoving = new Jolt.BroadPhaseLayer(0);
    const bpMoving = new Jolt.BroadPhaseLayer(1);
    bpInterface.MapObjectToBroadPhaseLayer(LAYER_NON_MOVING, bpNonMoving);
    bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, bpMoving);
    Jolt.destroy(bpNonMoving);
    Jolt.destroy(bpMoving);

    settings.mObjectLayerPairFilter = objectFilter;
    settings.mBroadPhaseLayerInterface = bpInterface;
    settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
      bpInterface,
      NUM_BROAD_PHASE_LAYERS,
      objectFilter,
      NUM_OBJECT_LAYERS,
    );
    settings.mMaxBodies = 2048;
    settings.mMaxBodyPairs = 4096;
    settings.mMaxContactConstraints = 4096;

    this.joltInterface = new Jolt.JoltInterface(settings);
    Jolt.destroy(settings);

    const physicsSystem = this.joltInterface.GetPhysicsSystem();
    const gravity = new Jolt.Vec3(0, -18, 0);
    physicsSystem.SetGravity(gravity);
    Jolt.destroy(gravity);

    this.bodyInterface = physicsSystem.GetBodyInterface();

    // Pre-allocate scratch math handles to avoid per-frame WASM heap churn
    this.scratchVel = new Jolt.Vec3(0, 0, 0);
    this.scratchPos = new Jolt.RVec3(0, 0, 0);
    this.scratchQuat = new Jolt.Quat(0, 0, 0, 1);
    this.scratchAxisY = new Jolt.Vec3(0, 1, 0);

    // 2. Safety catch floor well beneath the deepest terrain depression across expanded 440m zone
    this.createJoltBoxBody(0, -10, 0, 230, 1.0, 230, 0, Jolt.EMotionType_Static, LAYER_NON_MOVING);

    // 3. Create Jolt Dynamic Sphere body for player (locked rotation, zero gravity factor -> terrain height follow)
    const sphereSettings = new Jolt.SphereShapeSettings(PLAYER_RADIUS);
    const sphereResult = sphereSettings.Create();
    const sphereShape = sphereResult.Get();
    const startPos = new Jolt.RVec3(
      this.playerBody.position.x,
      this.playerBody.position.y,
      this.playerBody.position.z,
    );
    const ident = Jolt.Quat.prototype.sIdentity();
    const playerSettings = new Jolt.BodyCreationSettings(
      sphereShape,
      startPos,
      ident,
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING,
    );
    playerSettings.mAllowedDOFs =
      Jolt.EAllowedDOFs_TranslationX |
      Jolt.EAllowedDOFs_TranslationY |
      Jolt.EAllowedDOFs_TranslationZ;
    playerSettings.mFriction = 0.0;
    playerSettings.mRestitution = 0.0;
    playerSettings.mLinearDamping = 0.05;
    playerSettings.mGravityFactor = 0.0;
    playerSettings.mAllowSleeping = false;
    if ('EMotionQuality_LinearCast' in Jolt) {
      playerSettings.mMotionQuality = Jolt.EMotionQuality_LinearCast;
    }
    playerSettings.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    playerSettings.mMassPropertiesOverride.mMass = 75;

    const pBody = this.bodyInterface.CreateBody(playerSettings);
    this.playerBodyId = pBody.GetID();
    this.bodyInterface.AddBody(this.playerBodyId, Jolt.EActivation_Activate);

    Jolt.destroy(playerSettings);
    Jolt.destroy(startPos);
    Jolt.destroy(sphereSettings);

    // 4. Hydrate all previously registered static boxes, kinematic doors, and dynamic props
    for (const obs of this.staticObstacles) {
      const id = this.createJoltBoxBody(
        obs.x,
        obs.y,
        obs.z,
        obs.hx,
        obs.hy,
        obs.hz,
        obs.rotY ?? 0,
        Jolt.EMotionType_Static,
        LAYER_NON_MOVING,
      );
      if (id) this.staticBodyIds.push(id);
    }

    for (const door of this.doors.values()) {
      door.bodyId = this.createJoltBoxBody(
        door.x,
        door.y,
        door.z,
        door.hx,
        door.hy,
        door.hz,
        door.rotY,
        Jolt.EMotionType_Kinematic,
        LAYER_NON_MOVING,
      );
    }

    for (const prop of this.dynamicProps) {
      prop.bodyId = this.createJoltDynamicPropBody(prop.spec, prop.pos);
    }

    for (const creature of this.creatures.values()) {
      creature.bodyId = this.createJoltCreatureBody(creature);
    }

    // Expose live JoltPhysics active attribute for verification
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.physics = 'jolt';
    }
  }

  private createJoltBoxBody(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    rotY: number,
    motionType: JoltNS.EMotionType,
    layer: number,
  ): JoltNS.BodyID | null {
    if (!this.jolt || !this.bodyInterface) return null;
    const Jolt = this.jolt;
    const halfExt = new Jolt.Vec3(Math.max(0.05, hx), Math.max(0.05, hy), Math.max(0.05, hz));
    const shapeSettings = new Jolt.BoxShapeSettings(halfExt);
    const shape = shapeSettings.Create().Get();
    const pos = new Jolt.RVec3(x, y, z);
    const halfAngle = rotY * 0.5;
    const rot = new Jolt.Quat(0, Math.sin(halfAngle), 0, Math.cos(halfAngle));
    const creation = new Jolt.BodyCreationSettings(shape, pos, rot, motionType, layer);
    creation.mFriction = 0.25;
    creation.mRestitution = 0.0;

    const body = this.bodyInterface.CreateBody(creation);
    const id = body.GetID();
    this.bodyInterface.AddBody(
      id,
      motionType === Jolt.EMotionType_Static ? Jolt.EActivation_DontActivate : Jolt.EActivation_Activate,
    );

    Jolt.destroy(creation);
    Jolt.destroy(rot);
    Jolt.destroy(pos);
    Jolt.destroy(shapeSettings);
    Jolt.destroy(halfExt);
    return id;
  }

  private createJoltDynamicPropBody(spec: DynamicPropSpec, posVec: THREE.Vector3): JoltNS.BodyID | null {
    if (!this.jolt || !this.bodyInterface) return null;
    const Jolt = this.jolt;

    let shapeSettings: JoltNS.ConvexShapeSettings;
    let halfExt: JoltNS.Vec3 | null = null;
    if (spec.kind === 'barrel') {
      shapeSettings = new Jolt.CylinderShapeSettings(spec.hy, spec.hx);
    } else {
      halfExt = new Jolt.Vec3(spec.hx, spec.hy, spec.hz);
      shapeSettings = new Jolt.BoxShapeSettings(halfExt);
    }
    const shape = shapeSettings.Create().Get();
    const pos = new Jolt.RVec3(posVec.x, posVec.y, posVec.z);
    const rot = Jolt.Quat.prototype.sIdentity();
    const creation = new Jolt.BodyCreationSettings(
      shape,
      pos,
      rot,
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING,
    );
    creation.mFriction = 0.55;
    creation.mRestitution = 0.12;
    creation.mLinearDamping = 0.5;
    creation.mAngularDamping = 0.65;
    creation.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    creation.mMassPropertiesOverride.mMass = spec.mass;

    const body = this.bodyInterface.CreateBody(creation);
    const id = body.GetID();
    this.bodyInterface.AddBody(id, Jolt.EActivation_Activate);

    Jolt.destroy(creation);
    Jolt.destroy(pos);
    Jolt.destroy(shapeSettings);
    if (halfExt) Jolt.destroy(halfExt);
    return id;
  }

  private createJoltCreatureBody(creature: StoredCreatureBody): JoltNS.BodyID | null {
    if (!this.jolt || !this.bodyInterface) return null;
    const Jolt = this.jolt;
    const sphereSettings = new Jolt.SphereShapeSettings(creature.radius);
    const shape = sphereSettings.Create().Get();
    const pos = new Jolt.RVec3(creature.x, creature.y, creature.z);
    const ident = Jolt.Quat.prototype.sIdentity();
    const creation = new Jolt.BodyCreationSettings(
      shape,
      pos,
      ident,
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING,
    );
    creation.mAllowedDOFs =
      Jolt.EAllowedDOFs_TranslationX |
      Jolt.EAllowedDOFs_TranslationY |
      Jolt.EAllowedDOFs_TranslationZ;
    creation.mFriction = 0.0;
    creation.mRestitution = 0.05;
    creation.mLinearDamping = 0.08;
    creation.mGravityFactor = 0.0;
    creation.mAllowSleeping = false;
    if ('EMotionQuality_LinearCast' in Jolt) {
      creation.mMotionQuality = Jolt.EMotionQuality_LinearCast;
    }
    creation.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    creation.mMassPropertiesOverride.mMass = creature.mass;

    const body = this.bodyInterface.CreateBody(creation);
    const id = body.GetID();
    this.bodyInterface.AddBody(id, Jolt.EActivation_Activate);

    Jolt.destroy(creation);
    Jolt.destroy(pos);
    Jolt.destroy(sphereSettings);
    return id;
  }

  public addStaticBox(obs: PhysicsObstacle) {
    this.staticObstacles.push(obs);
    if (this.jolt && this.bodyInterface) {
      const id = this.createJoltBoxBody(
        obs.x,
        obs.y,
        obs.z,
        obs.hx,
        obs.hy,
        obs.hz,
        obs.rotY ?? 0,
        this.jolt.EMotionType_Static,
        LAYER_NON_MOVING,
      );
      if (id) this.staticBodyIds.push(id);
    }
  }

  public addDoorCollider(id: string, obs: PhysicsObstacle) {
    const entry: StoredDoorBody = {
      id,
      x: obs.x,
      y: obs.y,
      z: obs.z,
      hx: obs.hx,
      hy: obs.hy,
      hz: obs.hz,
      rotY: obs.rotY ?? 0,
      bodyId: null,
    };
    if (this.jolt && this.bodyInterface) {
      entry.bodyId = this.createJoltBoxBody(
        entry.x,
        entry.y,
        entry.z,
        entry.hx,
        entry.hy,
        entry.hz,
        entry.rotY,
        this.jolt.EMotionType_Kinematic,
        LAYER_NON_MOVING,
      );
    }
    this.doors.set(id, entry);
  }

  public updateDoorTransform(id: string, x: number, y: number, z: number, rotY: number) {
    const door = this.doors.get(id);
    if (!door) return;
    door.x = x;
    door.y = y;
    door.z = z;
    door.rotY = rotY;
    if (this.jolt && this.bodyInterface && door.bodyId && this.scratchPos && this.scratchQuat) {
      const halfAngle = rotY * 0.5;
      this.scratchPos.Set(x, y, z);
      this.scratchQuat.Set(0, Math.sin(halfAngle), 0, Math.cos(halfAngle));
      this.bodyInterface.SetPositionAndRotation(
        door.bodyId,
        this.scratchPos,
        this.scratchQuat,
        this.jolt.EActivation_Activate,
      );
    }
  }

  public addDynamicProp(spec: DynamicPropSpec) {
    const gy = spec.y !== undefined ? spec.y : this.heightQuery(spec.x, spec.z) + spec.hy;
    const pos = new THREE.Vector3(spec.x, gy, spec.z);
    const stored: StoredDynamicProp = { spec, bodyId: null, pos };
    if (this.jolt && this.bodyInterface) {
      stored.bodyId = this.createJoltDynamicPropBody(spec, pos);
    }
    this.dynamicProps.push(stored);
  }

  public addCreatureBody(id: string, x: number, z: number, radius = 0.72, mass = 165) {
    const gy = this.heightQuery(x, z) + radius;
    const stored: StoredCreatureBody = {
      id,
      radius,
      mass,
      x,
      y: gy,
      z,
      bodyId: null,
    };
    if (this.jolt && this.bodyInterface) {
      stored.bodyId = this.createJoltCreatureBody(stored);
    }
    this.creatures.set(id, stored);
  }

  public getCreaturePosition(id: string): { x: number; y: number; z: number } | null {
    const found = this.creatures.get(id);
    return found ? { x: found.x, y: found.y, z: found.z } : null;
  }

  public getDynamicPropPosition(id: string): THREE.Vector3 | null {
    const found = this.dynamicProps.find((p) => p.spec.id === id);
    return found ? found.pos.clone() : null;
  }

  public getClosedDoorObstacles(): Iterable<{ x: number; z: number; hx: number; hz: number; rotY: number }> {
    return this.doors.values();
  }

  /**
   * Unbreakable rigid wall + kinematic door collision resolver for AI squad bots
   * so bots can never pass through building walls, vehicles, breakers, or closed doors.
   */
  public resolveActorMotion(
    prevX: number,
    prevZ: number,
    nextX: number,
    nextZ: number,
    actorRadius = 0.48,
  ): { x: number; z: number; collided: boolean } {
    const actorY = this.heightQuery(nextX, nextZ) + actorRadius;
    return resolveSweptRigidMotion(
      prevX,
      prevZ,
      nextX,
      nextZ,
      actorY,
      actorRadius,
      this.staticObstacles,
      this.doors.values(),
    );
  }

  public teleportPlayer(x: number, y: number, z: number) {
    this.playerBody.position.x = x;
    this.playerBody.position.y = y;
    this.playerBody.position.z = z;
    if (this.jolt && this.bodyInterface && this.playerBodyId && this.scratchPos && this.scratchVel) {
      this.scratchPos.Set(x, y, z);
      this.bodyInterface.SetPosition(this.playerBodyId, this.scratchPos, this.jolt.EActivation_Activate);
      this.scratchVel.Set(0, 0, 0);
      this.bodyInterface.SetLinearVelocity(this.playerBodyId, this.scratchVel);
    }
  }

  public teleportCreature(id: string, x: number, z: number) {
    const found = this.creatures.get(id);
    if (!found) return;
    found.x = x;
    found.z = z;
    if (this.jolt && this.bodyInterface && found.bodyId && this.scratchPos && this.scratchVel) {
      this.scratchPos.Set(x, -12, z);
      this.bodyInterface.SetPosition(found.bodyId, this.scratchPos, this.jolt.EActivation_DontActivate);
      this.scratchVel.Set(0, 0, 0);
      this.bodyInterface.SetLinearVelocity(found.bodyId, this.scratchVel);
    }
  }

  public step(
    dt: number,
    moveVx: number,
    moveVz: number,
    creatureVelocities?: Map<string, { vx: number; vz: number }>,
    windImpulse?: { x: number; z: number },
  ) {
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);

    if (
      this.jolt &&
      this.joltInterface &&
      this.bodyInterface &&
      this.playerBodyId &&
      this.scratchVel &&
      this.scratchPos
    ) {
      // 1. Drive player velocity in JoltPhysics (terrain slope elevation smoothly managed below)
      this.scratchVel.Set(moveVx, 0, moveVz);
      this.bodyInterface.SetLinearVelocity(this.playerBodyId, this.scratchVel);
      this.bodyInterface.ActivateBody(this.playerBodyId);

      // 2. Drive Anomaly Creature rigid-body velocities in JoltPhysics so walls, closed doors & crates collide physically
      if (creatureVelocities) {
        for (const [cid, cBody] of this.creatures.entries()) {
          if (!cBody.bodyId) continue;
          const vel = creatureVelocities.get(cid);
          this.scratchVel.Set(vel ? vel.vx : 0, 0, vel ? vel.vz : 0);
          this.bodyInterface.SetLinearVelocity(cBody.bodyId, this.scratchVel);
          this.bodyInterface.ActivateBody(cBody.bodyId);
        }
      }

      // 3. Apply weather storm wind gusts to dynamic objects (barrels, crates, rubble)
      if (windImpulse && (Math.abs(windImpulse.x) > 0.05 || Math.abs(windImpulse.z) > 0.05)) {
        for (const prop of this.dynamicProps) {
          if (!prop.bodyId) continue;
          const curVel = this.bodyInterface.GetLinearVelocity(prop.bodyId);
          const windScale = (14 / Math.max(10, prop.spec.mass)) * clampedDt;
          this.scratchVel.Set(
            curVel.GetX() + windImpulse.x * windScale,
            curVel.GetY(),
            curVel.GetZ() + windImpulse.z * windScale,
          );
          this.bodyInterface.SetLinearVelocity(prop.bodyId, this.scratchVel);
        }
      }

      // 4. Step the JoltPhysics WASM solver with high sub-step fidelity for solid wall rigidity
      const prevPx = this.playerBody.position.x;
      const prevPz = this.playerBody.position.z;
      const prevCreaturePos = new Map<string, { x: number; z: number }>();
      for (const [cid, cBody] of this.creatures.entries()) {
        prevCreaturePos.set(cid, { x: cBody.x, z: cBody.z });
      }

      const collisionSteps = Math.max(2, Math.min(6, Math.ceil(clampedDt * 120)));
      this.joltInterface.Step(clampedDt, collisionSteps);

      // 5. Read resolved player position, enforce swept rigid OBB containment (zero wall clipping!), and sync back to Jolt
      const pPos = this.bodyInterface.GetPosition(this.playerBodyId);
      let px = pPos.GetX();
      let py = pPos.GetY();
      let pz = pPos.GetZ();

      const rigidPlayer = resolveSweptRigidMotion(
        prevPx,
        prevPz,
        px,
        pz,
        py,
        PLAYER_RADIUS,
        this.staticObstacles,
        this.doors.values(),
      );
      const clampedX = rigidPlayer.x;
      const clampedZ = rigidPlayer.z;
      const groundY = this.heightQuery(clampedX, clampedZ);
      const targetY = groundY + 0.56;
      const smoothAlpha = 1 - Math.exp(-18 * clampedDt);
      const nextY = py + (targetY - py) * smoothAlpha;

      if (Math.abs(clampedX - px) > 0.0005 || Math.abs(clampedZ - pz) > 0.0005 || Math.abs(nextY - py) > 0.0005) {
        this.scratchPos.Set(clampedX, nextY, clampedZ);
        this.bodyInterface.SetPosition(this.playerBodyId, this.scratchPos, this.jolt.EActivation_Activate);
        if (rigidPlayer.collided) {
          // Dampen velocity along wall normal so Jolt never re-penetrates on next tick
          this.scratchVel.Set((clampedX - prevPx) / clampedDt, 0, (clampedZ - prevPz) / clampedDt);
          this.bodyInterface.SetLinearVelocity(this.playerBodyId, this.scratchVel);
        }
        px = clampedX;
        py = nextY;
        pz = clampedZ;
      }

      this.playerBody.position.x = px;
      this.playerBody.position.y = py;
      this.playerBody.position.z = pz;

      // 6. Read resolved Anomaly Creature positions, enforce rigid wall/closed-door containment & ground to Terrain3D
      for (const cBody of this.creatures.values()) {
        if (!cBody.bodyId) continue;
        const cPos = this.bodyInterface.GetPosition(cBody.bodyId);
        const prevC = prevCreaturePos.get(cBody.id);
        const rigidC = resolveSweptRigidMotion(
          prevC ? prevC.x : cPos.GetX(),
          prevC ? prevC.z : cPos.GetZ(),
          cPos.GetX(),
          cPos.GetZ(),
          cPos.GetY(),
          cBody.radius,
          this.staticObstacles,
          this.doors.values(),
        );
        let cx = rigidC.x;
        let cy = cPos.GetY();
        let cz = rigidC.z;
        const cTargetY = this.heightQuery(cx, cz) + cBody.radius;
        const nextCy = cy + (cTargetY - cy) * smoothAlpha;
        if (Math.abs(cx - cPos.GetX()) > 0.0005 || Math.abs(cz - cPos.GetZ()) > 0.0005 || Math.abs(nextCy - cy) > 0.001) {
          this.scratchPos.Set(cx, nextCy, cz);
          this.bodyInterface.SetPosition(cBody.bodyId, this.scratchPos, this.jolt.EActivation_Activate);
          cy = nextCy;
        }
        cBody.x = cx;
        cBody.y = cy;
        cBody.z = cz;
      }

      // 7. Sync Jolt dynamic rigid-body props (barrels, crates & concrete rubble) back to Three.js meshes
      for (const prop of this.dynamicProps) {
        if (!prop.bodyId) continue;
        const bPos = this.bodyInterface.GetPosition(prop.bodyId);
        let bx = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, bPos.GetX()));
        let by = bPos.GetY();
        let bz = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, bPos.GetZ()));
        const bGroundY = this.heightQuery(bx, bz);
        const minCenterY = bGroundY + prop.spec.hy;

        if (by < minCenterY || bx !== bPos.GetX() || bz !== bPos.GetZ()) {
          by = Math.max(by, minCenterY);
          this.scratchPos.Set(bx, by, bz);
          this.bodyInterface.SetPosition(prop.bodyId, this.scratchPos, this.jolt.EActivation_DontActivate);
          const curVel = this.bodyInterface.GetLinearVelocity(prop.bodyId);
          if (curVel.GetY() < 0) {
            this.scratchVel.Set(curVel.GetX() * 0.85, 0, curVel.GetZ() * 0.85);
            this.bodyInterface.SetLinearVelocity(prop.bodyId, this.scratchVel);
          }
        }

        const bRot = this.bodyInterface.GetRotation(prop.bodyId);
        prop.pos.set(bx, by, bz);
        prop.spec.mesh.position.set(bx, by - prop.spec.hy, bz);
        prop.spec.mesh.quaternion.set(bRot.GetX(), bRot.GetY(), bRot.GetZ(), bRot.GetW());
      }
      return;
    }

    // Instant synchronous fallback while WASM loads (~20-50ms on cold boot) using identical swept rigid solver
    const prevPx = this.playerBody.position.x;
    const prevPz = this.playerBody.position.z;
    const rigidP = resolveSweptRigidMotion(
      prevPx,
      prevPz,
      prevPx + moveVx * clampedDt,
      prevPz + moveVz * clampedDt,
      this.playerBody.position.y,
      PLAYER_RADIUS,
      this.staticObstacles,
      this.doors.values(),
    );
    const groundY = this.heightQuery(rigidP.x, rigidP.z);
    const targetY = groundY + 0.56;
    const smoothAlpha = 1 - Math.exp(-18 * clampedDt);
    this.playerBody.position.x = rigidP.x;
    this.playerBody.position.z = rigidP.z;
    this.playerBody.position.y += (targetY - this.playerBody.position.y) * smoothAlpha;

    // Also resolve creatures against walls & closed doors during pre-WASM boot frames
    if (creatureVelocities) {
      for (const [cid, cBody] of this.creatures.entries()) {
        const vel = creatureVelocities.get(cid);
        const rigidC = resolveSweptRigidMotion(
          cBody.x,
          cBody.z,
          cBody.x + (vel ? vel.vx : 0) * clampedDt,
          cBody.z + (vel ? vel.vz : 0) * clampedDt,
          cBody.y,
          cBody.radius,
          this.staticObstacles,
          this.doors.values(),
        );
        cBody.x = rigidC.x;
        cBody.z = rigidC.z;
        cBody.y = this.heightQuery(rigidC.x, rigidC.z) + cBody.radius;
      }
    }
  }

  public dispose() {
    this.disposed = true;
    if (this.jolt && this.bodyInterface) {
      const Jolt = this.jolt;
      const removeAndDestroy = (id: JoltNS.BodyID | null) => {
        if (!id || !this.bodyInterface) return;
        if (this.bodyInterface.IsAdded(id)) {
          this.bodyInterface.RemoveBody(id);
        }
        this.bodyInterface.DestroyBody(id);
      };
      removeAndDestroy(this.playerBodyId);
      for (const id of this.staticBodyIds) removeAndDestroy(id);
      for (const door of this.doors.values()) removeAndDestroy(door.bodyId);
      for (const prop of this.dynamicProps) removeAndDestroy(prop.bodyId);
      for (const creature of this.creatures.values()) removeAndDestroy(creature.bodyId);

      if (this.scratchVel) Jolt.destroy(this.scratchVel);
      if (this.scratchPos) Jolt.destroy(this.scratchPos);
      if (this.scratchQuat) Jolt.destroy(this.scratchQuat);
      if (this.scratchAxisY) Jolt.destroy(this.scratchAxisY);
      if (this.joltInterface) Jolt.destroy(this.joltInterface);
    }
    this.joltInterface = null;
    this.bodyInterface = null;
    this.playerBodyId = null;
    this.staticBodyIds = [];
    this.doors.clear();
    this.dynamicProps = [];
    this.creatures.clear();
  }
}

export type BotHidePhase = 'none' | 'approaching_door' | 'entering_room' | 'hiding' | 'exiting_room';

export interface SquadBotAgent {
  id: string;
  name: string;
  role: string;
  profile: InCharacterProfile;
  psych: CharacterPsychState;
  vehicle: YUKA.Vehicle;
  seek: YUKA.SeekBehavior;
  wander: YUKA.WanderBehavior;
  directive: BotDirective;
  health: number;
  status: PlayerHealthStatus;
  bleedoutTimer: number;
  downedCount: number;
  actionCooldown: number;
  calloutCooldown: number;
  targetPos: THREE.Vector3;
  hidePhase: BotHidePhase;
  hideDoorId: string | null;
  hideTimer: number;
  doorInteractCooldown: number;
  stuckTimer: number;
  lastProgressX: number;
  lastProgressZ: number;
}

export type StalkerState = 'patrol' | 'investigate' | 'windup' | 'lunge' | 'retreat';

export type CreatureSearchPhase = 'none' | 'moving_to_last_seen' | 'scanning_last_seen' | 'leaving';

export interface VisionOccluder {
  x: number;
  z: number;
  hx: number;
  hz: number;
  rotY?: number;
  kind?: 'wall' | 'door';
  doorId?: string;
}

/**
 * Exact 2D segment-vs-oriented-box (OBB) slab test matching Three.js Y-rotation convention:
 * local -> world: wx = cx + lx*cos(rotY) + lz*sin(rotY), wz = cz - lx*sin(rotY) + lz*cos(rotY)
 * world -> local: lx = dx*cos(rotY) - dz*sin(rotY),      lz = dx*sin(rotY) + dz*cos(rotY)
 */
export function segmentIntersectsObb2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: VisionOccluder,
): boolean {
  const rotY = box.rotY ?? 0;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);

  const dax = ax - box.x;
  const daz = az - box.z;
  const dbx = bx - box.x;
  const dbz = bz - box.z;

  const lax = dax * cos - daz * sin;
  const laz = dax * sin + daz * cos;
  const lbx = dbx * cos - dbz * sin;
  const lbz = dbx * sin + dbz * cos;

  const dx = lbx - lax;
  const dz = lbz - laz;

  // Small 0.08m seal margin prevents sightlines from leaking through doorway frame seams
  const pad = box.kind === 'door' ? 0.14 : 0.06;
  const ex = box.hx + pad;
  const ez = box.hz + pad;

  let tmin = 0.015;
  let tmax = 0.985;

  if (Math.abs(dx) < 1e-6) {
    if (lax < -ex || lax > ex) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (-ex - lax) * inv;
    let t2 = (ex - lax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (laz < -ez || laz > ez) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (-ez - laz) * inv;
    let t2 = (ez - laz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return tmax >= tmin;
}

/**
 * Returns true if the creature at (fromX, fromZ) has unobstructed visual line-of-sight
 * to (toX, toZ) without passing through any building wall or closed steel door.
 */
export function hasCreatureLineOfSight(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  occluders: VisionOccluder[],
): boolean {
  if (!occluders || occluders.length === 0) return true;
  for (let i = 0; i < occluders.length; i++) {
    if (segmentIntersectsObb2D(fromX, fromZ, toX, toZ, occluders[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Builds eye-level vision occluders from tall building walls (hy >= 1.1m) and currently closed doors.
 */
export function buildVisionOccluders(
  buildingColliders: PhysicsObstacle[],
  closedDoors: Array<{
    id: string;
    x: number;
    z: number;
    hx: number;
    hz: number;
    rotY: number;
    isOpen: boolean;
  }>,
  out: VisionOccluder[] = [],
): VisionOccluder[] {
  out.length = 0;
  for (let i = 0; i < buildingColliders.length; i++) {
    const c = buildingColliders[i];
    if (c.hy < 1.05) continue;
    out.push({
      x: c.x,
      z: c.z,
      hx: c.hx,
      hz: c.hz,
      rotY: c.rotY ?? 0,
      kind: 'wall',
    });
  }
  for (let i = 0; i < closedDoors.length; i++) {
    const d = closedDoors[i];
    if (d.isOpen) continue;
    out.push({
      x: d.x,
      z: d.z,
      hx: d.hx,
      hz: d.hz,
      rotY: d.rotY,
      kind: 'door',
      doorId: d.id,
    });
  }
  return out;
}

export interface CreatureTargetCandidate {
  id: string;
  kind: 'player' | 'bot' | 'remote';
  name: string;
  x: number;
  z: number;
  status: PlayerHealthStatus;
  noisy: boolean;
}

export interface CreatureAgent {
  id: string;
  archetype: 'crawler' | 'spike_wraith' | 'jaw_fiend' | 'flayed_goliath';
  name: string;
  vehicle: YUKA.Vehicle;
  seek: YUKA.SeekBehavior;
  wander: YUKA.WanderBehavior;
  state: StalkerState;
  timer: number;
  windupProgress: number;
  homeX: number;
  homeZ: number;
  patrolSpeed: number;
  chaseSpeed: number;
  lungeSpeed: number;
  damage: number;
  canOpenDoors: boolean;
  doorBreachCooldown: number;
  targetId: string | null;
  targetKind: 'player' | 'bot' | 'remote' | null;
  targetX: number;
  targetZ: number;
  /** True only when the creature currently has clear unobstructed sight to its target */
  hasSightOfTarget: boolean;
  /** World X/Z coordinates where the creature last visually saw a target */
  lastSeenX: number | null;
  lastSeenZ: number | null;
  lastSeenTargetId: string | null;
  /** Sub-state for chasing -> moving to last-seen -> scanning area -> leaving */
  searchPhase: CreatureSearchPhase;
  /** Countdown while scanning around the last-seen location before giving up and leaving */
  searchTimer: number;
  /** Maximum time spent traveling to a blocked/distant last-seen point before switching to scan */
  moveToLastSeenTimer: number;
  /** Oscillating head/body scan offset (radians) while searching last-seen position */
  scanYawOffset: number;
  /** Live mutant health points (0 = permanently killed this run) */
  hp: number;
  maxHp: number;
  dead: boolean;
  /** Brief hit-stagger flinch timer from high-caliber gunfire */
  staggerTimer: number;
}

/**
 * Pure multi-target visual selection heuristic for Chernobyl Anomaly Creatures:
 * Evaluates EVERY living operator (local player, AI squad bots, and online teammates) that is
 * within detection range AND in clear Line of Sight (not hidden behind building walls or closed doors).
 * Applies a pack-splitting crowding penalty so all 4 creatures hunt the entire squad.
 */
export function selectCreatureTarget(
  creature: { id: string; x: number; z: number; currentTargetId: string | null },
  candidates: CreatureTargetCandidate[],
  baseDetectRange: number,
  stealthBonus: number,
  claimedTargetCounts: Map<string, number>,
  occluders: VisionOccluder[] = [],
): { target: CreatureTargetCandidate; dist: number; detectRange: number } | null {
  let best: { target: CreatureTargetCandidate; dist: number; detectRange: number; score: number } | null = null;

  for (const cand of candidates) {
    if (cand.status === 'dead') continue;
    const dist = Math.hypot(cand.x - creature.x, cand.z - creature.z);
    const detectRange = (cand.noisy ? baseDetectRange + 8 : baseDetectRange) * (1 - stealthBonus * 0.45);
    if (dist > detectRange) continue;

    // Sightline check: walls and closed doors block visual acquisition so hiding in rooms or breaking sight works!
    if (occluders.length > 0 && !hasCreatureLineOfSight(creature.x, creature.z, cand.x, cand.z, occluders)) {
      continue;
    }

    const claimed = claimedTargetCounts.get(cand.id) ?? 0;
    const noiseBonus = cand.noisy ? -4.5 : 0;
    const stickyBonus = creature.currentTargetId === cand.id ? -2.5 : 0;
    const crowdingPenalty = claimed * 9.5;
    const injuredPenalty = cand.status === 'injured' ? 5.0 : 0;
    const score = dist + noiseBonus + stickyBonus + crowdingPenalty + injuredPenalty;

    if (!best || score < best.score) {
      best = { target: cand, dist, detectRange, score };
    }
  }

  return best ? { target: best.target, dist: best.dist, detectRange: best.detectRange } : null;
}

/**
 * Mugen87/yuka autonomous steering AI for the 4-creature Chernobyl Anomaly Pack
 * (Rebar Wraith, Knuckle Crawler, Maw Fiend, Flayed Goliath) and interactive InCharacter squadmate bots.
 */
export class SectorAiDirector {
  public entityManager = new YUKA.EntityManager();
  public creatures: CreatureAgent[] = [];
  public stalkerVehicle: YUKA.Vehicle;
  public stalkerState: StalkerState = 'patrol';
  public bots: SquadBotAgent[] = [];
  private obstacles: YUKA.GameEntity[] = [];
  private targetStrikeCooldowns = new Map<string, number>();

  constructor(
    obstaclePoints: Array<{ x: number; z: number; radius: number }>,
    spawnBots: boolean,
    creatureSpecs?: Array<{
      id: string;
      archetype: 'crawler' | 'spike_wraith' | 'jaw_fiend' | 'flayed_goliath';
      name: string;
      spawnX: number;
      spawnZ: number;
      patrolSpeed: number;
      chaseSpeed: number;
      lungeSpeed: number;
      damage: number;
      canOpenDoors?: boolean;
    }>,
    botCountOverride?: number,
  ) {
    for (const o of obstaclePoints) {
      const entity = new YUKA.GameEntity();
      entity.position.set(o.x, 0, o.z);
      entity.boundingRadius = o.radius;
      this.obstacles.push(entity);
    }

    const specs = creatureSpecs ?? [
      {
        id: 'creature_wraith',
        archetype: 'spike_wraith' as const,
        name: 'Rebar Wraith',
        spawnX: -10,
        spawnZ: -20,
        patrolSpeed: 3.4,
        chaseSpeed: 5.0,
        lungeSpeed: 8.6,
        damage: 45,
        canOpenDoors: false,
      },
    ];

    for (const c of specs) {
      const v = new YUKA.Vehicle();
      v.position.set(c.spawnX, 0, c.spawnZ);
      v.maxSpeed = c.patrolSpeed;
      v.maxForce = 12;
      v.boundingRadius = 1.0;

      const seek = new YUKA.SeekBehavior(new YUKA.Vector3(c.spawnX, 0, c.spawnZ));
      seek.active = false;
      const wander = new YUKA.WanderBehavior(1.4, 5.5, 2.5);
      wander.active = true;
      const avoid = new YUKA.ObstacleAvoidanceBehavior(this.obstacles);
      avoid.dBoxMinLength = 4.2;

      v.steering.add(seek);
      v.steering.add(wander);
      v.steering.add(avoid);
      this.entityManager.add(v);

      this.creatures.push({
        id: c.id,
        archetype: c.archetype,
        name: c.name,
        vehicle: v,
        seek,
        wander,
        state: 'patrol',
        timer: 0,
        windupProgress: 0,
        homeX: c.spawnX,
        homeZ: c.spawnZ,
        patrolSpeed: c.patrolSpeed,
        chaseSpeed: c.chaseSpeed,
        lungeSpeed: c.lungeSpeed,
        damage: c.damage,
        canOpenDoors: c.canOpenDoors ?? canCreatureOpenDoor(c.archetype),
        doorBreachCooldown: 0,
        targetId: null,
        targetKind: null,
        targetX: c.spawnX,
        targetZ: c.spawnZ,
        hasSightOfTarget: false,
        lastSeenX: null,
        lastSeenZ: null,
        lastSeenTargetId: null,
        searchPhase: 'none',
        searchTimer: 0,
        moveToLastSeenTimer: 0,
        scanYawOffset: 0,
        hp: MUTANT_MAX_HP[c.archetype] ?? 150,
        maxHp: MUTANT_MAX_HP[c.archetype] ?? 150,
        dead: false,
        staggerTimer: 0,
      });
    }

    this.stalkerVehicle = this.creatures[0].vehicle;

    const desiredBots = botCountOverride !== undefined ? Math.max(0, Math.min(3, botCountOverride)) : spawnBots ? 3 : 0;
    if (desiredBots > 0) {
      const botSpecs = [
        { id: 'bot_volkov', name: 'Sgt. Volkov', role: 'Pointman', x: -6.8, z: 20.5, directive: 'escort_player' as BotDirective },
        { id: 'bot_kovalenko', name: 'Dr. Kovalenko', role: 'Medic', x: 5.2, z: 23.0, directive: 'scavenge' as BotDirective },
        { id: 'bot_petrenko', name: 'Eng. Petrenko', role: 'Tech', x: -9.5, z: 12.5, directive: 'fix_power' as BotDirective },
      ].slice(0, desiredBots);

      for (const s of botSpecs) {
        const v = new YUKA.Vehicle();
        v.position.set(s.x, 0, s.z);
        v.maxSpeed = 4.6;
        v.maxForce = 10;
        v.boundingRadius = 0.7;

        const seek = new YUKA.SeekBehavior(new YUKA.Vector3(s.x, 0, s.z));
        const wander = new YUKA.WanderBehavior(1.0, 4.0, 2.0);
        wander.active = false;
        const avoid = new YUKA.ObstacleAvoidanceBehavior(this.obstacles);
        avoid.dBoxMinLength = 3.5;

        v.steering.add(seek);
        v.steering.add(wander);
        v.steering.add(avoid);
        this.entityManager.add(v);

        const profile = INCHARACTER_PROFILES[s.id] ?? INCHARACTER_PROFILES.bot_volkov;
        this.bots.push({
          id: s.id,
          name: s.name,
          role: s.role,
          profile,
          psych: createInitialPsychState(profile.id),
          vehicle: v,
          seek,
          wander,
          directive: s.directive,
          health: 100,
          status: 'alive',
          bleedoutTimer: 0,
          downedCount: 0,
          actionCooldown: 4 + Math.random() * 4,
          calloutCooldown: 8 + Math.random() * 6,
          targetPos: new THREE.Vector3(s.x, 0, s.z),
          hidePhase: 'none',
          hideDoorId: null,
          hideTimer: 0,
          doorInteractCooldown: 0,
          stuckTimer: 0,
          lastProgressX: s.x,
          lastProgressZ: s.z,
        });
      }
    }
  }

  private activePingTarget: {
    x: number;
    z: number;
    kind: 'danger' | 'objective' | 'regroup' | 'breach';
    label: string;
    expiresAt: number;
  } | null = null;

  public setTacticalPingTarget(
    ping: {
      x: number;
      z: number;
      kind: 'danger' | 'objective' | 'regroup' | 'breach';
      label: string;
      expiresAt: number;
    } | null,
  ) {
    this.activePingTarget = ping;
  }

  public setBotDirective(botId: string, directive: BotDirective) {
    const bot = this.bots.find((b) => b.id === botId);
    if (bot && bot.status !== 'dead') {
      bot.directive = directive;
    }
  }

  public setSquadDirective(directive: BotDirective) {
    for (const bot of this.bots) {
      if (bot.status === 'dead') continue;
      if (directive === 'revive_player' && bot.role === 'Medic') {
        bot.directive = 'revive_player';
      } else if (directive === 'fix_power' && bot.role === 'Tech') {
        bot.directive = 'fix_power';
      } else {
        bot.directive = directive;
      }
    }
  }

  /** Revives a downed/injured AI squad bot (called by local player [E] or another healthy Medic bot). */
  public reviveBot(botId: string): SquadBotAgent | null {
    const bot = this.bots.find((b) => b.id === botId);
    if (!bot || bot.status !== 'injured') return null;
    bot.status = 'alive';
    bot.health = 70;
    bot.bleedoutTimer = 0;
    bot.actionCooldown = 3.5;
    bot.psych = {
      ...bot.psych,
      trust: Math.min(100, bot.psych.trust + 12),
      stress: Math.max(0, bot.psych.stress - 16),
      mentalNote: 'Back on feet — owes squadmate',
    };
    return bot;
  }

  private getTargetCooldown(targetId: string): number {
    return this.targetStrikeCooldowns.get(targetId) ?? 0;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerStatus: PlayerHealthStatus,
    playerNoisy: boolean,
    stealthBonus: number,
    breakers: [boolean, boolean, boolean],
    breakerPositions: THREE.Vector3[],
    escapePos: THREE.Vector3,
    onStalkerStrike: (creature: CreatureAgent) => void,
    onStalkerTelegraph: (creature: CreatureAgent) => void,
    onBotAction: (bot: SquadBotAgent, action: 'revive' | 'breaker' | 'salvage', targetBot?: SquadBotAgent) => void,
    weather: WeatherType = 'mist',
    radiationTimeLeft = 600,
    onBotCallout?: (bot: SquadBotAgent, text: string) => void,
    doors?: DoorStateQuery[],
    onCreatureOpenDoor?: (creature: CreatureAgent, doorId: string, buildingName: string) => void,
    remoteTargets?: Array<{ id: string; name: string; x: number; z: number; status: PlayerHealthStatus; noisy: boolean }>,
    onCreatureStrikeBot?: (
      creature: CreatureAgent,
      bot: SquadBotAgent,
      outcome: 'wounded' | 'injured_downed' | 'killed',
    ) => void,
    onCreatureStrikeRemote?: (creature: CreatureAgent, remoteId: string, remoteName: string) => void,
    strikeCooldownSec = 5.5,
    visionOccluders: VisionOccluder[] = [],
    onCreatureLostSight?: (creature: CreatureAgent) => void,
    onCreatureGiveUpSearch?: (creature: CreatureAgent) => void,
    onBotToggleDoor?: (bot: SquadBotAgent, doorId: string, open: boolean, buildingName: string) => void,
    tacticalOpts?: {
      activeLures?: Array<{ id: string; kind: 'flare' | 'decoy'; x: number; z: number; radius: number }>;
      escalationSpeedMult?: number;
      escalationDetectMult?: number;
      holdoutTarget?: { x: number; z: number } | null;
      playerHiddenInLocker?: boolean;
      playerNoiseLevel?: number;
      stunnedCreatureIds?: Set<string>;
    },
  ): { stalkerDist: number; nearestCreature: CreatureAgent } {
    const speedMult = Math.max(0.7, Math.min(2.0, tacticalOpts?.escalationSpeedMult ?? 1.0));
    const baseDetectMult = Math.max(0.7, Math.min(2.0, tacticalOpts?.escalationDetectMult ?? 1.0));
    const activeLures = tacticalOpts?.activeLures ?? [];
    const holdoutTarget = tacticalOpts?.holdoutTarget ?? null;
    const playerHiddenInLocker = Boolean(tacticalOpts?.playerHiddenInLocker);
    const playerNoiseLevel = tacticalOpts?.playerNoiseLevel ?? (playerNoisy ? 68 : 28);
    const stunnedIds = tacticalOpts?.stunnedCreatureIds;
    const noiseFactor = 0.72 + (Math.max(0, Math.min(100, playerNoiseLevel)) / 100) * 0.56;
    const detectMult = Math.max(0.55, Math.min(2.2, baseDetectMult * noiseFactor));

    // Decrement all per-target strike cooldowns
    for (const [tid, cd] of this.targetStrikeCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this.targetStrikeCooldowns.delete(tid);
      else this.targetStrikeCooldowns.set(tid, next);
    }

    // Build complete list of ALL living/injured operator targets in Sector 4 (player + bots + remote online players)
    // A player quietly sealed inside a metal Hiding Locker (<25 noise) cannot be visually acquired!
    const allCandidates: CreatureTargetCandidate[] = [];
    if (!playerHiddenInLocker || playerNoiseLevel >= 25) {
      allCandidates.push({
        id: 'local_player',
        kind: 'player',
        name: 'You',
        x: playerPos.x,
        z: playerPos.z,
        status: playerStatus,
        noisy: playerNoisy || playerNoiseLevel >= 52,
      });
    }
    for (const bot of this.bots) {
      if (bot.status === 'dead') continue;
      const botSpeed = bot.vehicle.velocity.length();
      allCandidates.push({
        id: bot.id,
        kind: 'bot',
        name: bot.name,
        x: bot.vehicle.position.x,
        z: bot.vehicle.position.z,
        status: bot.status,
        noisy: bot.hidePhase !== 'hiding' && (botSpeed > 3.6 || bot.directive === 'fix_power'),
      });
    }
    if (remoteTargets) {
      for (const rt of remoteTargets) {
        if (rt.status === 'dead') continue;
        allCandidates.push({
          id: rt.id,
          kind: 'remote',
          name: rt.name,
          x: rt.x,
          z: rt.z,
          status: rt.status,
          noisy: rt.noisy,
        });
      }
    }

    // Track how many creatures are currently pursuing each target so pack members naturally split across squadmates
    const claimedTargetCounts = new Map<string, number>();

    let nearestCreature = this.creatures[0];
    let nearestDist = Infinity;

    for (const c of this.creatures) {
      if (c.dead) {
        c.vehicle.velocity.set(0, 0, 0);
        c.seek.active = false;
        c.wander.active = false;
        c.windupProgress = 0;
        c.hasSightOfTarget = false;
        continue;
      }

      c.timer = Math.max(0, c.timer - dt);
      c.doorBreachCooldown = Math.max(0, c.doorBreachCooldown - dt);
      c.staggerTimer = Math.max(0, c.staggerTimer - dt);
      const sx = c.vehicle.position.x;
      const sz = c.vehicle.position.z;
      const distToPlayer = Math.hypot(playerPos.x - sx, playerPos.z - sz);

      if (distToPlayer < nearestDist) {
        nearestDist = distToPlayer;
        nearestCreature = c;
      }

      // Electro-Arc stunned or ballistic-staggered creatures flinch in place and cannot chase/strike
      if ((stunnedIds && stunnedIds.has(c.id)) || c.staggerTimer > 0) {
        c.vehicle.velocity.set(0, 0, 0);
        c.seek.active = false;
        c.wander.active = false;
        c.windupProgress = 0;
        c.hasSightOfTarget = false;
        c.scanYawOffset = Math.sin(performance.now() * 0.032) * 0.65;
        continue;
      }

      // Visual sightline acquisition: only detects operators in range AND unobstructed by walls/closed doors!
      const selected =
        c.state === 'retreat'
          ? null
          : selectCreatureTarget(
              { id: c.id, x: sx, z: sz, currentTargetId: c.targetId },
              allCandidates,
              21 * detectMult,
              stealthBonus,
              claimedTargetCounts,
              visionOccluders,
            );

      // Check for active Flare / Acoustic Decoy lures within radius
      let nearestLure: { id: string; kind: 'flare' | 'decoy'; x: number; z: number; dist: number } | null = null;
      if (activeLures.length > 0 && c.state !== 'retreat') {
        for (const lure of activeLures) {
          const ld = Math.hypot(lure.x - sx, lure.z - sz);
          if (ld <= lure.radius && (!nearestLure || ld < nearestLure.dist)) {
            nearestLure = { ...lure, dist: ld };
          }
        }
      }

      // Check whether the creature currently has direct LOS to its locked target during windup/lunge
      let lockedTarget: CreatureTargetCandidate | null =
        c.targetId ? allCandidates.find((cand) => cand.id === c.targetId && cand.status !== 'dead') ?? null : null;
      const lockedTargetVisible =
        lockedTarget !== null &&
        hasCreatureLineOfSight(sx, sz, lockedTarget.x, lockedTarget.z, visionOccluders);

      let visibleTarget: CreatureTargetCandidate | null = null;
      if (c.state === 'windup' || c.state === 'lunge') {
        if (lockedTarget && lockedTargetVisible) {
          visibleTarget = lockedTarget;
        } else if (selected) {
          visibleTarget = selected.target;
        } else {
          // Player slammed a door shut or ducked behind a building mid-windup/lunge -> abort strike & search last-seen!
          c.windupProgress = 0;
          if (c.lastSeenX !== null && c.lastSeenZ !== null) {
            c.state = 'investigate';
          } else {
            c.state = 'patrol';
          }
        }
      } else if (selected) {
        visibleTarget = selected.target;
      }

      // Tactical Flare / Acoustic Decoy overrides distant pursuit (> 5.5m) to draw creatures away from buildings/breakers
      const lureOverridesTarget =
        nearestLure !== null &&
        c.state !== 'windup' &&
        c.state !== 'lunge' &&
        (!visibleTarget || Math.hypot(visibleTarget.x - sx, visibleTarget.z - sz) > 5.5);

      if (lureOverridesTarget) {
        visibleTarget = null;
      }

      const wasSeeing = c.hasSightOfTarget;
      const distToTarget = visibleTarget ? Math.hypot(visibleTarget.x - sx, visibleTarget.z - sz) : Infinity;

      if (visibleTarget && c.state !== 'retreat') {
        // Direct visual contact: remember exact last-seen position and actively pursue!
        c.hasSightOfTarget = true;
        c.targetId = visibleTarget.id;
        c.targetKind = visibleTarget.kind;
        c.targetX = visibleTarget.x;
        c.targetZ = visibleTarget.z;
        c.lastSeenX = visibleTarget.x;
        c.lastSeenZ = visibleTarget.z;
        c.lastSeenTargetId = visibleTarget.id;
        c.searchPhase = 'none';
        c.searchTimer = 0;
        c.moveToLastSeenTimer = 0;
        c.scanYawOffset = 0;
        claimedTargetCounts.set(visibleTarget.id, (claimedTargetCounts.get(visibleTarget.id) ?? 0) + 1);
      } else {
        c.hasSightOfTarget = false;
      }

      const targetCooldown = visibleTarget ? this.getTargetCooldown(visibleTarget.id) : 0;

      if (c.state === 'retreat') {
        c.seek.active = true;
        c.wander.active = false;
        c.scanYawOffset = 0;
        c.targetId = null;
        c.targetKind = null;
        c.vehicle.maxSpeed = (c.searchPhase === 'leaving' ? c.patrolSpeed * 1.15 : c.chaseSpeed * 1.12) * speedMult;
        if (c.timer <= 0) {
          c.state = 'patrol';
          c.searchPhase = 'none';
        }
      } else if (lureOverridesTarget && nearestLure) {
        c.state = 'investigate';
        c.targetId = null;
        c.targetKind = null;
        c.targetX = nearestLure.x;
        c.targetZ = nearestLure.z;
        c.lastSeenX = null;
        c.lastSeenZ = null;
        c.searchPhase = 'none';
        if (nearestLure.dist > 2.4) {
          c.seek.active = true;
          c.wander.active = false;
          c.seek.target.set(nearestLure.x, 0, nearestLure.z);
          c.vehicle.maxSpeed = c.chaseSpeed * 0.96 * speedMult;
          c.scanYawOffset = 0;
        } else {
          // Circle / fixate around the flare or acoustic decoy
          c.vehicle.velocity.set(0, 0, 0);
          c.seek.active = false;
          c.wander.active = false;
          c.scanYawOffset = Math.sin(performance.now() * 0.005) * 0.9;
        }
      } else if (c.state === 'windup' && visibleTarget) {
        c.vehicle.velocity.set(0, 0, 0);
        c.seek.active = false;
        c.wander.active = false;
        c.windupProgress = Math.min(1, c.windupProgress + dt / 0.65);
        if (c.windupProgress >= 1) {
          c.state = 'lunge';
          c.timer = 1.15;
          c.seek.target.set(visibleTarget.x, 0, visibleTarget.z);
          c.seek.active = true;
          c.vehicle.maxSpeed = c.lungeSpeed * speedMult;
        }
      } else if (c.state === 'lunge' && visibleTarget) {
        c.seek.target.set(visibleTarget.x, 0, visibleTarget.z);
        if (
          distToTarget < 2.35 &&
          visibleTarget.status !== 'dead' &&
          targetCooldown <= 0 &&
          hasCreatureLineOfSight(sx, sz, visibleTarget.x, visibleTarget.z, visionOccluders)
        ) {
          this.targetStrikeCooldowns.set(visibleTarget.id, strikeCooldownSec);

          if (visibleTarget.kind === 'player') {
            onStalkerStrike(c);
            for (const other of this.creatures) {
              if (other.dead) continue;
              const ox = other.vehicle.position.x;
              const oz = other.vehicle.position.z;
              if (Math.hypot(ox - visibleTarget.x, oz - visibleTarget.z) < 22) {
                const angle = Math.atan2(oz - visibleTarget.z, ox - visibleTarget.x) + (Math.random() - 0.5) * 0.8;
                other.seek.target.set(
                  Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, visibleTarget.x + Math.cos(angle) * 28)),
                  0,
                  Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, visibleTarget.z + Math.sin(angle) * 28)),
                );
                other.state = 'retreat';
                other.searchPhase = 'leaving';
                other.lastSeenX = null;
                other.lastSeenZ = null;
                other.lastSeenTargetId = null;
                other.timer = 8.0;
                other.windupProgress = 0;
              }
            }
          } else if (visibleTarget.kind === 'bot') {
            const hitBot = this.bots.find((b) => b.id === visibleTarget.id);
            if (hitBot && hitBot.status !== 'dead') {
              let outcome: 'wounded' | 'injured_downed' | 'killed' = 'wounded';
              if (hitBot.status === 'injured') {
                hitBot.health = 0;
                hitBot.status = 'dead';
                hitBot.bleedoutTimer = 0;
                outcome = 'killed';
              } else {
                const remaining = hitBot.health - Math.round(c.damage * 0.85);
                if (remaining > 0) {
                  hitBot.health = remaining;
                  outcome = 'wounded';
                } else if (hitBot.downedCount < 2) {
                  hitBot.health = 15;
                  hitBot.status = 'injured';
                  hitBot.bleedoutTimer = 55;
                  hitBot.downedCount += 1;
                  outcome = 'injured_downed';
                } else {
                  hitBot.health = 0;
                  hitBot.status = 'dead';
                  hitBot.bleedoutTimer = 0;
                  outcome = 'killed';
                }
              }
              hitBot.psych = {
                ...hitBot.psych,
                stress: Math.min(100, hitBot.psych.stress + 24),
                mentalNote: outcome === 'injured_downed' ? 'Downed — bleeding out!' : 'Struck by anomaly!',
              };
              onCreatureStrikeBot?.(c, hitBot, outcome);
            }
            const angle = Math.atan2(sz - visibleTarget.z, sx - visibleTarget.x) + (Math.random() - 0.5) * 0.9;
            c.seek.target.set(
              Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, visibleTarget.x + Math.cos(angle) * 24)),
              0,
              Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, visibleTarget.z + Math.sin(angle) * 24)),
            );
            c.state = 'retreat';
            c.searchPhase = 'leaving';
            c.lastSeenX = null;
            c.lastSeenZ = null;
            c.lastSeenTargetId = null;
            c.timer = 7.5;
            c.windupProgress = 0;
          } else if (visibleTarget.kind === 'remote') {
            onCreatureStrikeRemote?.(c, visibleTarget.id, visibleTarget.name);
            const angle = Math.atan2(sz - visibleTarget.z, sx - visibleTarget.x) + (Math.random() - 0.5) * 0.9;
            c.seek.target.set(
              Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, visibleTarget.x + Math.cos(angle) * 24)),
              0,
              Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, visibleTarget.z + Math.sin(angle) * 24)),
            );
            c.state = 'retreat';
            c.searchPhase = 'leaving';
            c.lastSeenX = null;
            c.lastSeenZ = null;
            c.lastSeenTargetId = null;
            c.timer = 7.0;
            c.windupProgress = 0;
          }
        } else if (c.timer <= 0) {
          c.state = 'investigate';
          c.timer = 3.0;
          c.windupProgress = 0;
        }
      } else if (visibleTarget && distToTarget < 6.2 && visibleTarget.status !== 'dead' && targetCooldown <= 0) {
        c.state = 'windup';
        c.windupProgress = 0;
        if (visibleTarget.kind === 'player' || distToPlayer < 26) {
          onStalkerTelegraph(c);
        }
      } else if (visibleTarget) {
        // Active line-of-sight pursuit!
        c.state = 'investigate';
        c.seek.active = true;
        c.wander.active = false;
        c.seek.target.set(visibleTarget.x, 0, visibleTarget.z);
        c.vehicle.maxSpeed = c.chaseSpeed * speedMult;
      } else if (c.lastSeenX !== null && c.lastSeenZ !== null) {
        // LINE OF SIGHT BROKEN (player hid in a room & closed the door, or ran around a building corner):
        // 1. Move to the exact spot where the target was last seen
        // 2. Look around left/right at that last-seen spot
        // 3. If still not seen, give up and leave the area!
        if (wasSeeing || c.searchPhase === 'none') {
          c.searchPhase = 'moving_to_last_seen';
          c.moveToLastSeenTimer = 6.5;
          c.searchTimer = 0;
          if (wasSeeing) {
            onCreatureLostSight?.(c);
          }
        }

        c.state = 'investigate';
        c.targetX = c.lastSeenX;
        c.targetZ = c.lastSeenZ;

        if (c.searchPhase === 'moving_to_last_seen') {
          c.moveToLastSeenTimer = Math.max(0, c.moveToLastSeenTimer - dt);
          const distToLastSeen = Math.hypot(c.lastSeenX - sx, c.lastSeenZ - sz);

          // Check if a closed door right in front of the creature blocks access to the last-seen room
          const blockedByClosedDoor =
            !c.canOpenDoors &&
            Boolean(
              doors?.some(
                (d) =>
                  !d.isOpen &&
                  Math.hypot(d.x - sx, d.z - sz) < 2.95 &&
                  Math.hypot(d.x - c.lastSeenX!, d.z - c.lastSeenZ!) < 8.5,
              ),
            );

          if (distToLastSeen < 2.35 || blockedByClosedDoor || c.moveToLastSeenTimer <= 0) {
            c.searchPhase = 'scanning_last_seen';
            c.searchTimer = 4.2;
            c.vehicle.velocity.set(0, 0, 0);
            c.seek.active = false;
            c.wander.active = false;
          } else {
            c.seek.active = true;
            c.wander.active = false;
            c.seek.target.set(c.lastSeenX, 0, c.lastSeenZ);
            c.vehicle.maxSpeed = c.chaseSpeed * 0.88 * speedMult;
          }
        } else if (c.searchPhase === 'scanning_last_seen') {
          c.vehicle.velocity.set(0, 0, 0);
          c.seek.active = false;
          c.wander.active = false;
          c.searchTimer = Math.max(0, c.searchTimer - dt);
          // Smooth left/right head & body scanning sweep at last-seen spot
          c.scanYawOffset = Math.sin((4.2 - c.searchTimer) * 2.9) * 1.05;

          if (c.searchTimer <= 0) {
            // Failed to spot hidden player -> give up search and leave the area!
            const fromX = c.lastSeenX;
            const fromZ = c.lastSeenZ;
            const distHomeFromLast = Math.hypot(c.homeX - fromX, c.homeZ - fromZ);
            let leaveX = c.homeX;
            let leaveZ = c.homeZ;
            if (distHomeFromLast < 22) {
              const awayAngle = Math.atan2(sz - fromZ, sx - fromX) + (Math.random() - 0.5) * 0.9;
              leaveX = Math.max(WORLD_MIN_X + 8, Math.min(WORLD_MAX_X - 8, fromX + Math.cos(awayAngle) * 28));
              leaveZ = Math.max(WORLD_MIN_Z + 8, Math.min(WORLD_MAX_Z - 8, fromZ + Math.sin(awayAngle) * 28));
            }

            c.lastSeenX = null;
            c.lastSeenZ = null;
            c.lastSeenTargetId = null;
            c.targetId = null;
            c.targetKind = null;
            c.scanYawOffset = 0;
            c.state = 'retreat';
            c.searchPhase = 'leaving';
            c.timer = 6.5;
            c.seek.target.set(leaveX, 0, leaveZ);
            c.seek.active = true;
            c.wander.active = false;
            onCreatureGiveUpSearch?.(c);
          }
        }
      } else if (holdoutTarget) {
        // Phase III Extraction Defense Holdout: anomalies converge on the active extraction zone!
        c.state = 'investigate';
        c.searchPhase = 'none';
        c.scanYawOffset = 0;
        c.targetId = null;
        c.targetKind = null;
        c.targetX = holdoutTarget.x;
        c.targetZ = holdoutTarget.z;
        const distHoldout = Math.hypot(holdoutTarget.x - sx, holdoutTarget.z - sz);
        if (distHoldout > 7.5) {
          c.seek.active = true;
          c.wander.active = false;
          c.seek.target.set(holdoutTarget.x, 0, holdoutTarget.z);
          c.vehicle.maxSpeed = c.chaseSpeed * 0.92 * speedMult;
        } else {
          c.seek.active = false;
          c.wander.active = true;
          c.vehicle.maxSpeed = c.patrolSpeed * 1.15 * speedMult;
        }
      } else {
        c.state = 'patrol';
        c.searchPhase = 'none';
        c.scanYawOffset = 0;
        c.targetId = null;
        c.targetKind = null;
        const distHome = Math.hypot(sx - c.homeX, sz - c.homeZ);
        if (distHome > 40) {
          c.seek.active = true;
          c.wander.active = false;
          c.seek.target.set(c.homeX, 0, c.homeZ);
        } else {
          c.seek.active = false;
          c.wander.active = true;
        }
        c.vehicle.maxSpeed = c.patrolSpeed * speedMult;
      }

      // Exclusive door-opening rule: ONLY Flayed Goliath (canOpenDoors === true) can pry open a closed door,
      // and ONLY when it actively saw someone enter that doorway (lastSeen near that door) or is directly chasing!
      if (c.canOpenDoors && c.state !== 'retreat' && c.doorBreachCooldown <= 0 && doors && doors.length > 0) {
        const hasHotTrail = c.hasSightOfTarget || (c.lastSeenX !== null && c.lastSeenZ !== null);
        if (hasHotTrail) {
          const trailX = c.hasSightOfTarget ? c.targetX : (c.lastSeenX ?? sx);
          const trailZ = c.hasSightOfTarget ? c.targetZ : (c.lastSeenZ ?? sz);
          for (const door of doors) {
            if (door.isOpen) continue;
            const distDoor = Math.hypot(door.x - sx, door.z - sz);
            const trailNearDoor = Math.hypot(door.x - trailX, door.z - trailZ) < 8.0;
            if (distDoor < 2.95 && trailNearDoor) {
              c.doorBreachCooldown = 4.5;
              onCreatureOpenDoor?.(c, door.id, door.buildingName);
              break;
            }
          }
        }
      }

      if (
        c.vehicle.position.x < WORLD_MIN_X + 6 ||
        c.vehicle.position.x > WORLD_MAX_X - 6 ||
        c.vehicle.position.z < WORLD_MIN_Z + 6 ||
        c.vehicle.position.z > WORLD_MAX_Z - 6
      ) {
        c.seek.active = true;
        c.seek.target.set(c.homeX, 0, c.homeZ);
      }
    }

    this.stalkerVehicle = nearestCreature.vehicle;
    this.stalkerState = nearestCreature.state;

    const breakersOnline = breakers.filter(Boolean).length;
    const injuredBot = this.bots.find((b) => b.status === 'injured') ?? null;

    // Update interactive Squad Bots driven by InCharacter Big Five psychology, room hiding, door control, and revives
    const availableDoors = doors ?? [];
    for (const bot of this.bots) {
      bot.actionCooldown = Math.max(0, bot.actionCooldown - dt);
      bot.calloutCooldown = Math.max(0, bot.calloutCooldown - dt);
      bot.doorInteractCooldown = Math.max(0, bot.doorInteractCooldown - dt);
      bot.hideTimer = Math.max(0, bot.hideTimer - dt);

      if (bot.status === 'dead') {
        bot.vehicle.velocity.set(0, 0, 0);
        bot.seek.active = false;
        bot.wander.active = false;
        bot.hidePhase = 'none';
        bot.hideDoorId = null;
        continue;
      }

      if (bot.status === 'injured') {
        bot.vehicle.velocity.set(0, 0, 0);
        bot.seek.active = false;
        bot.wander.active = false;
        bot.hidePhase = 'none';
        bot.bleedoutTimer = Math.max(0, bot.bleedoutTimer - dt);
        if (bot.calloutCooldown <= 0) {
          bot.calloutCooldown = 14;
          onBotCallout?.(bot, `I'm down! Bleeding out (${Math.ceil(bot.bleedoutTimer)}s) — need a revive [E]!`);
        }
        if (bot.bleedoutTimer <= 0) {
          bot.status = 'dead';
          bot.health = 0;
          onBotCallout?.(bot, `${bot.name}'s dosimeter flatlined...`);
        }
        continue;
      }

      const bx = bot.vehicle.position.x;
      const bz = bot.vehicle.position.z;

      let botNearestCreature = nearestCreature;
      let botDistToCreature = Infinity;
      for (const c of this.creatures) {
        if (c.dead) continue;
        const d = Math.hypot(c.vehicle.position.x - bx, c.vehicle.position.z - bz);
        if (d < botDistToCreature) {
          botDistToCreature = d;
          botNearestCreature = c;
        }
      }

      bot.psych = stepCharacterPsychology(bot.psych, bot.profile, dt, {
        botDistToCreature,
        weather,
        radiationTimeLeft,
        playerStatus,
        breakersOnline,
      });

      if (
        bot.calloutCooldown <= 0 &&
        bot.psych.emotionTier !== bot.psych.lastThresholdSpoken &&
        (bot.psych.emotionTier === 'panicked' ||
          bot.psych.emotionTier === 'protective' ||
          bot.psych.emotionTier === 'shaken')
      ) {
        bot.psych.lastThresholdSpoken = bot.psych.emotionTier;
        bot.calloutCooldown = 22;
        onBotCallout?.(
          bot,
          generateAmbientCallout(bot.profile, bot.psych.emotionTier, botNearestCreature.name, botDistToCreature),
        );
      }

      const mods = computeBehaviorModifiers(bot.psych, bot.profile, botDistToCreature, playerStatus);
      const effectiveDirective: BotDirective =
        mods.autonomousOverride ?? (playerStatus === 'injured' ? 'revive_player' : bot.directive);

      const currentShelterDoor = availableDoors.find((d) => isPointInsideDoorShelter(bx, bz, d)) ?? null;
      const shouldSeekShelter =
        availableDoors.length > 0 &&
        playerStatus !== 'injured' &&
        !injuredBot &&
        (effectiveDirective === 'hide_indoors' ||
          effectiveDirective === 'evade_anomaly' ||
          botDistToCreature < 16.5 ||
          ((bot.psych.emotionTier === 'panicked' || bot.psych.emotionTier === 'shaken') && botDistToCreature < 22));

      // Trigger indoor hiding state machine whenever threatened or ordered to hide
      if (bot.hidePhase === 'none' && shouldSeekShelter) {
        const chosenDoor =
          currentShelterDoor ??
          findNearestShelterDoor(
            bx,
            bz,
            botNearestCreature.vehicle.position.x,
            botNearestCreature.vehicle.position.z,
            availableDoors,
            34,
          );
        if (chosenDoor) {
          bot.hideDoorId = chosenDoor.id;
          bot.hidePhase = currentShelterDoor?.id === chosenDoor.id ? 'entering_room' : 'approaching_door';
          bot.hideTimer = 6.0;
          if (bot.calloutCooldown <= 0) {
            bot.calloutCooldown = 14;
            onBotCallout?.(bot, `Heading into ${chosenDoor.buildingName} for cover — watch the door!`);
          }
        }
      }

      // Emergency revive overrides hiding if player or teammate is downed
      if ((playerStatus === 'injured' || (injuredBot && injuredBot.id !== bot.id)) && bot.hidePhase !== 'none') {
        if (currentShelterDoor) {
          bot.hideDoorId = currentShelterDoor.id;
          bot.hidePhase = 'exiting_room';
        } else {
          bot.hidePhase = 'none';
          bot.hideDoorId = null;
        }
      }

      // Execute indoor hiding & door open/close state machine
      let handledByShelter = false;
      if (bot.hidePhase !== 'none' && bot.hideDoorId) {
        const door = availableDoors.find((d) => d.id === bot.hideDoorId);
        if (
          !door ||
          door.outsideX === undefined ||
          door.outsideZ === undefined ||
          door.insideX === undefined ||
          door.insideZ === undefined
        ) {
          bot.hidePhase = 'none';
          bot.hideDoorId = null;
        } else {
          handledByShelter = true;
          const distToDoor = Math.hypot(door.x - bx, door.z - bz);
          const distToOutside = Math.hypot(door.outsideX - bx, door.outsideZ - bz);
          const distToInside = Math.hypot(door.insideX - bx, door.insideZ - bz);
          const doorSwungOpen = door.isOpen && (door.currentAngle === undefined || Math.abs(door.currentAngle) > 0.42);

          if (bot.hidePhase === 'approaching_door') {
            bot.seek.active = true;
            bot.wander.active = false;
            bot.seek.target.set(door.outsideX, 0, door.outsideZ);
            bot.vehicle.maxSpeed = 5.4 * mods.speedMultiplier;

            if (distToDoor < 2.8 || distToOutside < 1.55) {
              if (!door.isOpen && bot.doorInteractCooldown <= 0) {
                bot.doorInteractCooldown = 1.2;
                onBotToggleDoor?.(bot, door.id, true, door.buildingName);
              }
              if (doorSwungOpen) {
                bot.hidePhase = 'entering_room';
              } else {
                // Wait cleanly outside doorway while steel door swings inward
                bot.vehicle.velocity.set(
                  bot.vehicle.velocity.x * 0.35,
                  0,
                  bot.vehicle.velocity.z * 0.35,
                );
              }
            }
          } else if (bot.hidePhase === 'entering_room') {
            bot.seek.active = true;
            bot.wander.active = false;
            bot.seek.target.set(door.insideX, 0, door.insideZ);
            bot.vehicle.maxSpeed = 4.9 * mods.speedMultiplier;

            if (!door.isOpen && !isPointInsideDoorShelter(bx, bz, door) && distToDoor < 2.8 && bot.doorInteractCooldown <= 0) {
              bot.doorInteractCooldown = 1.2;
              onBotToggleDoor?.(bot, door.id, true, door.buildingName);
            }

            if (distToInside < 1.5 || isPointInsideDoorShelter(bx, bz, door)) {
              if (door.isOpen && distToInside < 1.95 && bot.doorInteractCooldown <= 0) {
                bot.doorInteractCooldown = 1.6;
                onBotToggleDoor?.(bot, door.id, false, door.buildingName);
                if (bot.calloutCooldown <= 0) {
                  bot.calloutCooldown = 15;
                  onBotCallout?.(bot, `Inside ${door.buildingName} — door shut! Staying quiet until it leaves.`);
                }
              }
              if (distToInside < 1.55) {
                bot.hidePhase = 'hiding';
                bot.hideTimer = Math.max(bot.hideTimer, 5.5);
                bot.seek.active = false;
                bot.vehicle.velocity.set(0, 0, 0);
              }
            }
          } else if (bot.hidePhase === 'hiding') {
            bot.seek.active = false;
            bot.wander.active = false;
            bot.vehicle.velocity.set(0, 0, 0);

            // If a non-Goliath threat left the door open, shut it to block sightline
            if (door.isOpen && bot.doorInteractCooldown <= 0 && !(botNearestCreature.canOpenDoors && botDistToCreature < 7.5)) {
              bot.doorInteractCooldown = 2.0;
              onBotToggleDoor?.(bot, door.id, false, door.buildingName);
            }

            // If Flayed Goliath forces the door open and steps right onto the threshold, bolt out!
            const goliathBreaching =
              botNearestCreature.canOpenDoors && door.isOpen && botDistToCreature < 6.0;
            const safeToLeave =
              bot.hideTimer <= 0 &&
              botDistToCreature >= 15.5 &&
              effectiveDirective !== 'hide_indoors';

            if (goliathBreaching || safeToLeave) {
              bot.hidePhase = 'exiting_room';
            }
          } else if (bot.hidePhase === 'exiting_room') {
            bot.seek.active = true;
            bot.wander.active = false;
            bot.vehicle.maxSpeed = 4.9 * mods.speedMultiplier;

            if (isPointInsideDoorShelter(bx, bz, door)) {
              bot.seek.target.set(door.x, 0, door.z);
              if (!door.isOpen && distToDoor < 3.0 && bot.doorInteractCooldown <= 0) {
                bot.doorInteractCooldown = 1.2;
                onBotToggleDoor?.(bot, door.id, true, door.buildingName);
              }
              if (doorSwungOpen) {
                bot.seek.target.set(door.outsideX, 0, door.outsideZ);
              } else if (distToDoor < 2.2) {
                bot.vehicle.velocity.set(
                  bot.vehicle.velocity.x * 0.3,
                  0,
                  bot.vehicle.velocity.z * 0.3,
                );
              }
            } else {
              bot.seek.target.set(door.outsideX, 0, door.outsideZ);
              if (distToOutside < 1.35 || distToDoor > 2.2) {
                // Close door behind them if anomalies are still nearby in the yard
                if (door.isOpen && botDistToCreature < 28 && distToDoor < 3.4 && bot.doorInteractCooldown <= 0) {
                  bot.doorInteractCooldown = 1.5;
                  onBotToggleDoor?.(bot, door.id, false, door.buildingName);
                }
                bot.hidePhase = 'none';
                bot.hideDoorId = null;
                if (bot.directive === 'hide_indoors') {
                  bot.directive = bot.role === 'Tech' ? 'fix_power' : 'escort_player';
                }
              }
            }
          }
        }
      }

      if (!handledByShelter) {
        const pingActive = this.activePingTarget && this.activePingTarget.expiresAt > Date.now()
          ? this.activePingTarget
          : null;
        if (this.activePingTarget && !pingActive) {
          this.activePingTarget = null;
        }

        // Healthy Medic (or any healthy teammate if player isn't injured) rushes to revive an injured squad bot!
        if (injuredBot && injuredBot.id !== bot.id && playerStatus !== 'injured' && (bot.role === 'Medic' || botDistToCreature > 10)) {
          bot.seek.active = true;
          bot.wander.active = false;
          bot.seek.target.set(injuredBot.vehicle.position.x, 0, injuredBot.vehicle.position.z);
          bot.vehicle.maxSpeed = 5.5 * mods.speedMultiplier;
          if (
            Math.hypot(injuredBot.vehicle.position.x - bx, injuredBot.vehicle.position.z - bz) < 2.6 &&
            bot.actionCooldown <= 0
          ) {
            bot.actionCooldown = 6 * mods.actionCooldownScale;
            const revived = this.reviveBot(injuredBot.id);
            if (revived) {
              onBotAction(bot, 'revive', revived);
            }
          }
        } else if (pingActive && playerStatus !== 'injured') {
          // Immediate AI squadmate tactical response to player's 3D world-space ping
          const offsetAngle = bot.id === 'bot_volkov' ? 0.9 : bot.id === 'bot_kovalenko' ? -1.1 : 2.3;
          if (pingActive.kind === 'danger') {
            // Anomaly Here: steer wide around pinged hazard/creature coordinates
            const dx = bx - pingActive.x;
            const dz = bz - pingActive.z;
            const d = Math.max(0.1, Math.hypot(dx, dz));
            if (d < 17) {
              const tx = Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, bx + (dx / d) * 14));
              const tz = Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, bz + (dz / d) * 14));
              bot.seek.active = true;
              bot.wander.active = false;
              bot.seek.target.set(tx, 0, tz);
              bot.vehicle.maxSpeed = 5.4 * mods.speedMultiplier;
            } else {
              bot.seek.active = true;
              bot.wander.active = false;
              bot.seek.target.set(playerPos.x + Math.cos(offsetAngle) * 4, 0, playerPos.z + Math.sin(offsetAngle) * 4);
              bot.vehicle.maxSpeed = 4.6 * mods.speedMultiplier;
            }
          } else if (pingActive.kind === 'objective') {
            // Fix Breaker: push directly to pinged breaker and repair it
            bot.seek.active = true;
            bot.wander.active = false;
            bot.seek.target.set(pingActive.x + Math.cos(offsetAngle) * 1.4, 0, pingActive.z + Math.sin(offsetAngle) * 1.4);
            bot.vehicle.maxSpeed = 5.1 * mods.speedMultiplier;
            if (Math.hypot(pingActive.x - bx, pingActive.z - bz) < 3.4 && bot.actionCooldown <= 0) {
              bot.actionCooldown = 12 * mods.actionCooldownScale;
              onBotAction(bot, 'breaker');
            }
          } else if (pingActive.kind === 'breach') {
            // Cover Me: stack up on doorway / safe perimeter to cover player breach
            const tx = pingActive.x + Math.cos(offsetAngle) * 2.8;
            const tz = pingActive.z + Math.sin(offsetAngle) * 2.8;
            const d = Math.hypot(tx - bx, tz - bz);
            bot.seek.active = d > 1.8;
            bot.wander.active = false;
            bot.seek.target.set(tx, 0, tz);
            bot.vehicle.maxSpeed = 5.0 * mods.speedMultiplier;
          } else {
            // Regroup: rally tightly around pinged rally coordinates
            const tx = pingActive.x + Math.cos(offsetAngle) * 2.4;
            const tz = pingActive.z + Math.sin(offsetAngle) * 2.4;
            const d = Math.hypot(tx - bx, tz - bz);
            bot.seek.active = d > 1.9;
            bot.wander.active = false;
            bot.seek.target.set(tx, 0, tz);
            bot.vehicle.maxSpeed = 5.2 * mods.speedMultiplier;
          }
        } else if (effectiveDirective === 'evade_anomaly') {
          const dx = bx - botNearestCreature.vehicle.position.x;
          const dz = bz - botNearestCreature.vehicle.position.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          const tx = Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, bx + (dx / len) * 14));
          const tz = Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, bz + (dz / len) * 14));
          bot.seek.active = true;
          bot.wander.active = false;
          bot.seek.target.set(tx, 0, tz);
          bot.vehicle.maxSpeed = 5.4 * mods.speedMultiplier;
        } else if (effectiveDirective === 'revive_player') {
          bot.seek.active = true;
          bot.wander.active = false;
          bot.seek.target.set(playerPos.x, 0, playerPos.z);
          bot.vehicle.maxSpeed = 5.6 * mods.speedMultiplier;
          if (Math.hypot(playerPos.x - bx, playerPos.z - bz) < 2.6 && playerStatus === 'injured' && bot.actionCooldown <= 0) {
            bot.actionCooldown = 6 * mods.actionCooldownScale;
            onBotAction(bot, 'revive');
          }
        } else if (effectiveDirective === 'fix_power') {
          const offlineIdx = breakers.findIndex((b) => !b);
          if (offlineIdx !== -1 && breakerPositions[offlineIdx]) {
            const bp = breakerPositions[offlineIdx];
            bot.seek.active = true;
            bot.wander.active = false;
            bot.seek.target.set(bp.x, 0, bp.z);
            bot.vehicle.maxSpeed = 4.6 * mods.speedMultiplier;
            if (Math.hypot(bp.x - bx, bp.z - bz) < 3.0 && bot.actionCooldown <= 0) {
              bot.actionCooldown = 12 * mods.actionCooldownScale;
              onBotAction(bot, 'breaker');
            }
          } else {
            bot.directive = 'regroup_escape';
          }
        } else if (effectiveDirective === 'regroup_escape') {
          bot.seek.active = true;
          bot.wander.active = false;
          bot.seek.target.set(escapePos.x + 2, 0, escapePos.z + 2);
          bot.vehicle.maxSpeed = 4.9 * mods.speedMultiplier;
        } else if (effectiveDirective === 'escort_player') {
          const offsetAngle = bot.id === 'bot_volkov' ? 1.2 : bot.id === 'bot_kovalenko' ? -1.2 : 2.6;
          const tx = playerPos.x + Math.cos(offsetAngle) * mods.cohesionDistance;
          const tz = playerPos.z + Math.sin(offsetAngle) * mods.cohesionDistance;
          const dist = Math.hypot(tx - bx, tz - bz);
          bot.seek.active = dist > 2.2;
          bot.wander.active = false;
          bot.seek.target.set(tx, 0, tz);
          bot.vehicle.maxSpeed = (dist > 9 ? 5.5 : 4.2) * mods.speedMultiplier;
        } else {
          bot.seek.active = false;
          bot.wander.active = true;
          bot.vehicle.maxSpeed = 4.1 * mods.speedMultiplier;
          if (bot.actionCooldown <= 0) {
            bot.actionCooldown = 22 * mods.actionCooldownScale;
            onBotAction(bot, 'salvage');
          }
        }

        // General doorway interaction: if a bot is stuck inside a room or approaching a closed door toward its target, open it!
        if (availableDoors.length > 0 && bot.doorInteractCooldown <= 0) {
          for (const door of availableDoors) {
            const distToDoor = Math.hypot(door.x - bx, door.z - bz);
            if (distToDoor > 2.75) continue;
            const botInside = isPointInsideDoorShelter(bx, bz, door);
            const targetInside = bot.seek.active
              ? isPointInsideDoorShelter(bot.seek.target.x, bot.seek.target.z, door)
              : false;
            if (!door.isOpen && botInside !== targetInside) {
              bot.doorInteractCooldown = 1.4;
              onBotToggleDoor?.(bot, door.id, true, door.buildingName);
              break;
            }
          }
        }
      }

      bot.vehicle.position.x = Math.max(WORLD_MIN_X + 4, Math.min(WORLD_MAX_X - 4, bot.vehicle.position.x));
      bot.vehicle.position.z = Math.max(WORLD_MIN_Z + 4, Math.min(WORLD_MAX_Z - 4, bot.vehicle.position.z));
      bot.vehicle.position.y = 0;
    }

    this.entityManager.update(dt);
    for (const c of this.creatures) {
      c.vehicle.position.y = 0;
    }

    return { stalkerDist: nearestDist, nearestCreature };
  }
}

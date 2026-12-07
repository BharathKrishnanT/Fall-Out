import * as THREE from 'three';
import type { MaterialLibrary } from './textures';
import type { Terrain3DStorage } from './terrain3d';
import type { PhysicsObstacle } from './physicsAndAi';
import type { AshObstacleVolume } from './ashPhysics';
import { mergeStaticMeshesByMaterial } from './meshMerge';

export interface InteractiveDoorObject {
  id: string;
  buildingName: string;
  pivot: THREE.Group;
  hitProxy: THREE.Mesh;
  lampMat: THREE.MeshStandardMaterial;
  isOpen: boolean;
  currentAngle: number;
  openAngle: number;
  hingeWorldPos: THREE.Vector3;
  baseWorldYaw: number;
  leafWidth: number;
  leafHeight: number;
  leafThickness: number;
  leafCenterOffsetX: number; // local +X offset from hinge pivot to center of door leaf
  outsideApproachPos: THREE.Vector3; // world spot 1.85m outside doorway for clean approach
  insideHidePos: THREE.Vector3; // world spot safely inside room behind door for bot hiding
  buildingCenter: THREE.Vector3;
  interiorHalfW: number;
  interiorHalfD: number;
}

export interface InteriorPlacementAnchor {
  buildingId: string;
  buildingName: string;
  floorY: number;
  benchTopPos: THREE.Vector3;
  safePos: THREE.Vector3;
  safeRotY: number;
  boxPos: THREE.Vector3;
  boxRotY: number;
  itemPos1: THREE.Vector3;
  itemPos2: THREE.Vector3;
  propPos: THREE.Vector3;
}

export interface FacilityArchitectureResult {
  group: THREE.Group;
  colliders: PhysicsObstacle[];
  doors: InteractiveDoorObject[];
  interiorAnchors: InteriorPlacementAnchor[];
  aiAvoidanceZones: Array<{ x: number; z: number; radius: number }>;
  ashObstacles: AshObstacleVolume[];
}

function createBuildingMaterials() {
  const windowDark = new THREE.MeshStandardMaterial({
    color: 0x0d1215,
    roughness: 0.22,
    metalness: 0.72,
  });
  const windowAmber = new THREE.MeshStandardMaterial({
    color: 0xe69f42,
    emissive: 0xc9741c,
    emissiveIntensity: 1.25,
    roughness: 0.32,
    metalness: 0.2,
  });
  const windowCold = new THREE.MeshStandardMaterial({
    color: 0x5c8b99,
    emissive: 0x265d6e,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.35,
  });
  const corrugatedRoof = new THREE.MeshStandardMaterial({
    color: 0x454a4d,
    roughness: 0.68,
    metalness: 0.52,
  });
  const interiorWall = new THREE.MeshStandardMaterial({
    color: 0x5d6760, // Authentic Soviet institutional sage-grey plaster
    roughness: 0.88,
    metalness: 0.05,
  });
  const interiorFloor = new THREE.MeshStandardMaterial({
    color: 0x3b3f40,
    roughness: 0.78,
    metalness: 0.14,
  });
  const fluorescentGlow = new THREE.MeshStandardMaterial({
    color: 0xdff6ff,
    emissive: 0x8fd6f0,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const doorSteel = new THREE.MeshStandardMaterial({
    color: 0x3f4c52,
    roughness: 0.52,
    metalness: 0.72,
  });
  return {
    windowDark,
    windowAmber,
    windowCold,
    corrugatedRoof,
    interiorWall,
    interiorFloor,
    fluorescentGlow,
    doorSteel,
  };
}

/**
 * Helper to transform a local wall box inside a rotated/positioned building into a world-space PhysicsObstacle.
 */
function pushLocalCollider(
  colliders: PhysicsObstacle[],
  originX: number,
  originY: number,
  originZ: number,
  buildingRotY: number,
  lx: number,
  ly: number,
  lz: number,
  hx: number,
  hy: number,
  hz: number,
) {
  const cos = Math.cos(buildingRotY);
  const sin = Math.sin(buildingRotY);
  const wx = originX + lx * cos + lz * sin;
  const wz = originZ - lx * sin + lz * cos;
  colliders.push({
    x: wx,
    y: originY + ly,
    z: wz,
    hx,
    hy,
    hz,
    rotY: buildingRotY,
  });
}

function localToWorld(
  originX: number,
  originY: number,
  originZ: number,
  buildingRotY: number,
  lx: number,
  ly: number,
  lz: number,
): THREE.Vector3 {
  const cos = Math.cos(buildingRotY);
  const sin = Math.sin(buildingRotY);
  return new THREE.Vector3(
    originX + lx * cos + lz * sin,
    originY + ly,
    originZ - lx * sin + lz * cos,
  );
}

/**
 * Builds a truly hollow, enterable Chernobyl building shell with:
 * - Solid outer concrete walls & institutional inner walls
 * - Framed 2.2m x 2.75m open doorway on the +Z local face (rotated via rotY to face courtyard)
 * - Hinged openable industrial steel door + JoltPhysics kinematic door data
 * - Ceiling fluorescent bulkhead light strip + interior workbench, shelving, and Soviet control desk
 */
function buildEnterableBuilding(opts: {
  id: string;
  name: string;
  x: number;
  z: number;
  rotY: number;
  width: number;
  height: number;
  depth: number;
  style: 'shed' | 'pumphouse' | 'bunker' | 'substation' | 'workshop';
  mats: MaterialLibrary;
  bMats: ReturnType<typeof createBuildingMaterials>;
  terrain: Terrain3DStorage;
  colliders: PhysicsObstacle[];
  doors: InteractiveDoorObject[];
  interiorAnchors: InteriorPlacementAnchor[];
}): THREE.Group {
  const { id, name, x, z, rotY, width, height, depth, style, mats, bMats, terrain, colliders, doors, interiorAnchors } = opts;
  const baseY = terrain.getHeightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, baseY, z);
  group.rotation.y = rotY;

  const wallT = 0.42;
  const doorW = 2.2;
  const doorH = 2.75;
  const floorTopY = 0.08;

  // 1. Deep foundation skirt below ground (-2.6m) + flush interior concrete floor slab
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 2.7, depth + 0.5), mats.concreteDark);
  foundation.position.y = -1.35;
  foundation.receiveShadow = true;
  group.add(foundation);

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.14, depth - 0.1), bMats.interiorFloor);
  floorSlab.position.y = floorTopY - 0.07;
  floorSlab.receiveShadow = true;
  group.add(floorSlab);

  // Entry concrete threshold apron outside +Z doorway
  const stepApron = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.2, 0.12, 1.35), mats.concrete);
  stepApron.position.set(0, 0.02, depth / 2 + 0.55);
  stepApron.receiveShadow = true;
  group.add(stepApron);

  // 2. Back wall (-Z), Left wall (-X), Right wall (+X) — solid overlapping corner slabs + Jolt colliders!
  const wallMat = style === 'pumphouse' ? mats.rustMetal : mats.concrete;
  const wallPad = 0.06; // Extra physics rigidity pad so wall corners & slabs have zero seams

  // Back wall (-Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, wallT), wallMat);
  backWall.position.set(0, height / 2, -depth / 2 + wallT / 2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);
  pushLocalCollider(colliders, x, baseY, z, rotY, 0, height / 2, -depth / 2 + wallT / 2, width / 2 + wallPad, height / 2 + 0.5, wallT / 2 + wallPad);

  // Left wall (-X) — collider spans full depth so corners overlap cleanly with back & front walls
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, height, depth - wallT * 2), wallMat);
  leftWall.position.set(-width / 2 + wallT / 2, height / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);
  pushLocalCollider(colliders, x, baseY, z, rotY, -width / 2 + wallT / 2, height / 2, 0, wallT / 2 + wallPad, height / 2 + 0.5, depth / 2 + wallPad);

  // Right wall (+X) — collider spans full depth so corners overlap cleanly with back & front walls
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, height, depth - wallT * 2), wallMat);
  rightWall.position.set(width / 2 - wallT / 2, height / 2, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);
  pushLocalCollider(colliders, x, baseY, z, rotY, width / 2 - wallT / 2, height / 2, 0, wallT / 2 + wallPad, height / 2 + 0.5, depth / 2 + wallPad);

  // Front wall (+Z) split around centered doorway opening (-doorW/2 .. +doorW/2)
  const sideSegW = (width - doorW) / 2;
  const frontZ = depth / 2 - wallT / 2;

  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(sideSegW, height, wallT), wallMat);
  frontLeft.position.set(-(doorW / 2 + sideSegW / 2), height / 2, frontZ);
  frontLeft.castShadow = true;
  frontLeft.receiveShadow = true;
  group.add(frontLeft);
  pushLocalCollider(colliders, x, baseY, z, rotY, -(doorW / 2 + sideSegW / 2), height / 2, frontZ, sideSegW / 2 + 0.02, height / 2 + 0.5, wallT / 2 + wallPad);

  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(sideSegW, height, wallT), wallMat);
  frontRight.position.set(doorW / 2 + sideSegW / 2, height / 2, frontZ);
  frontRight.castShadow = true;
  frontRight.receiveShadow = true;
  group.add(frontRight);
  pushLocalCollider(colliders, x, baseY, z, rotY, doorW / 2 + sideSegW / 2, height / 2, frontZ, sideSegW / 2 + 0.02, height / 2 + 0.5, wallT / 2 + wallPad);

  // Upper header lintel above doorway (y = doorH .. height)
  const headerH = Math.max(0.55, height - doorH);
  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(doorW, headerH, wallT), wallMat);
  frontHeader.position.set(0, doorH + headerH / 2, frontZ);
  frontHeader.castShadow = true;
  group.add(frontHeader);

  // Heavy steel doorframe jambs + caution header stripe framing the walk-in entrance
  for (const jSide of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, doorH + 0.1, wallT + 0.14), mats.darkSteel);
    jamb.position.set(jSide * (doorW / 2 + 0.04), doorH / 2, frontZ);
    group.add(jamb);
  }
  const lintelBeam = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.45, 0.24, wallT + 0.22), mats.hazardStripe);
  lintelBeam.position.set(0, doorH + 0.1, frontZ + 0.06);
  group.add(lintelBeam);

  // Exterior rain canopy over entrance
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.1, 0.18, 1.35), mats.darkSteel);
  canopy.position.set(0, doorH + 0.32, depth / 2 + 0.55);
  canopy.rotation.x = 0.09;
  group.add(canopy);

  // Interior plaster liner panels on inner faces (offset 0.02m inward so zero Z-fighting)
  const backInner = new THREE.Mesh(new THREE.BoxGeometry(width - wallT * 2 - 0.06, height - 0.3, 0.04), bMats.interiorWall);
  backInner.position.set(0, height / 2, -depth / 2 + wallT + 0.03);
  group.add(backInner);

  // 3. Roof Deck + Interior Fluorescent Bulkhead Light Fixture
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(width + 0.55, 0.34, depth + 0.55), bMats.corrugatedRoof);
  roofDeck.position.y = height + 0.14;
  roofDeck.castShadow = true;
  group.add(roofDeck);

  // Interior ceiling fluorescent strip (gives clear visual read once door opens!)
  const fixtureHousing = new THREE.Mesh(new THREE.BoxGeometry(Math.min(3.2, width * 0.5), 0.12, 0.42), mats.darkSteel);
  fixtureHousing.position.set(0, height - 0.12, -0.2);
  const fixtureTube = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.9, width * 0.45), 0.08, 0.26), bMats.fluorescentGlow);
  fixtureTube.position.set(0, height - 0.2, -0.2);
  group.add(fixtureHousing, fixtureTube);

  // 4. Hinged Openable Industrial Steel Door (hinged on left inner edge at x = -doorW/2 + 0.06)
  const leafW = doorW - 0.12;
  const leafH = doorH - 0.08;
  const leafT = 0.14;
  const hingeLocalX = -doorW / 2 + 0.06;
  const hingeLocalZ = frontZ;

  const doorPivot = new THREE.Group();
  doorPivot.position.set(hingeLocalX, floorTopY, hingeLocalZ);

  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafT), bMats.doorSteel);
  doorLeaf.position.set(leafW / 2, leafH / 2, 0);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;
  doorPivot.add(doorLeaf);

  // Recessed armored viewport window + steel cross brace + push-bar handle on both faces
  const portFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, leafT + 0.04), mats.darkSteel);
  portFrame.position.set(leafW * 0.52, leafH * 0.68, 0);
  const portGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, leafT + 0.06), bMats.windowCold);
  portGlass.position.set(leafW * 0.52, leafH * 0.68, 0);
  const handleOut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.16), mats.hazardStripe);
  handleOut.position.set(leafW - 0.26, 1.12, leafT / 2 + 0.06);
  const handleIn = handleOut.clone();
  handleIn.position.z = -(leafT / 2 + 0.06);
  const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.12, 0.34, leafT + 0.03), mats.rustMetal);
  kickPlate.position.set(leafW / 2, 0.22, 0);
  doorPivot.add(portFrame, portGlass, handleOut, handleIn, kickPlate);

  // Door status indicator lamp mounted on exterior right jamb (amber = closed, green = open)
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xe6a12e,
    emissive: 0xd4831a,
    emissiveIntensity: 2.0,
    roughness: 0.25,
  });
  const doorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), lampMat);
  doorLamp.position.set(doorW / 2 + 0.22, 2.05, depth / 2 + 0.08);
  group.add(doorLamp);

  // Generous raycast proxy attached directly to doorPivot so you can open or close from outside & inside!
  const doorHitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(leafW + 0.3, leafH + 0.2, 0.72),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  doorHitProxy.position.set(leafW / 2, leafH / 2, 0);
  doorHitProxy.userData = { interactId: `door_${id}`, kind: 'door', buildingName: name };
  doorPivot.add(doorHitProxy);
  mergeStaticMeshesByMaterial(doorPivot, new Set<THREE.Object3D>([doorHitProxy]));
  group.add(doorPivot);

  const hingeWorldPos = localToWorld(x, baseY, z, rotY, hingeLocalX, floorTopY + leafH / 2, hingeLocalZ);
  const outsideApproachPos = localToWorld(x, baseY, z, rotY, 0, floorTopY, frontZ + 1.95);
  const insideHidePos = localToWorld(x, baseY, z, rotY, 0.15, floorTopY, -Math.min(0.65, depth * 0.12));
  const buildingCenter = new THREE.Vector3(x, baseY + floorTopY, z);
  doors.push({
    id: `door_${id}`,
    buildingName: name,
    pivot: doorPivot,
    hitProxy: doorHitProxy,
    lampMat,
    isOpen: false,
    currentAngle: 0,
    openAngle: 1.62, // Swings cleanly inward into the room so it never hits outdoor walkways!
    hingeWorldPos,
    baseWorldYaw: rotY,
    leafWidth: leafW,
    leafHeight: leafH,
    leafThickness: leafT,
    leafCenterOffsetX: leafW / 2,
    outsideApproachPos,
    insideHidePos,
    buildingCenter,
    interiorHalfW: Math.max(1.2, width / 2 - wallT - 0.3),
    interiorHalfD: Math.max(1.2, depth / 2 - wallT - 0.3),
  });

  // 5. Exterior Architectural Details per style
  const facadeWinY = Math.min(height * 0.62, 2.2);
  if (sideSegW > 1.8) {
    for (const sSign of [-1, 1]) {
      const winW = Math.min(2.2, sideSegW * 0.55);
      const win = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.05, 0.12), bMats.windowAmber);
      win.position.set(sSign * (doorW / 2 + sideSegW * 0.5), facadeWinY, depth / 2 + 0.03);
      group.add(win);
    }
  }
  // Keep hazard trim off the doorway opening by placing it only on back wall
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.26, 0.06), mats.hazardStripe);
  backTrim.position.set(0, 0.16, -depth / 2 - 0.02);
  group.add(backTrim);

  if (style === 'pumphouse') {
    for (const xTank of [-width * 0.36, width * 0.36]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 3.6, 12), mats.darkSteel);
      tank.position.set(xTank, 1.9, depth / 2 + 0.45);
      tank.castShadow = true;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.rustMetal);
      dome.position.set(xTank, 3.7, depth / 2 + 0.45);
      group.add(tank, dome);
    }
  } else if (style === 'substation' || style === 'bunker') {
    // Upper parapet, comms mast, and side cooling fins
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.45, depth + 0.4), mats.darkSteel);
    parapet.position.y = height + 0.4;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 3.8, 8), mats.darkSteel);
    mast.position.set(width * 0.32, height + 2.1, -depth * 0.2);
    group.add(parapet, mast);
    for (let f = -1; f <= 1; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.0, 0.2), mats.rustMetal);
      fin.position.set(width / 2 + 0.32, 1.4, f * 0.9);
      group.add(fin);
    }
  } else if (style === 'shed') {
    // Rooftop warning beacon & ventilation hood on Security Tool Shed
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), mats.rustMetal);
    vent.position.set(-1.1, height + 0.52, -0.6);
    const beaconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 8), mats.darkSteel);
    beaconPole.position.set(1.4, height + 0.95, 1.0);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), bMats.windowAmber);
    beacon.position.set(1.4, height + 1.65, 1.0);
    group.add(vent, beaconPole, beacon);
  } else if (style === 'workshop') {
    // Distinctive illuminated Sector 4 Crafting Workshop awning, amber sign bar, rooftop exhaust stack & dual beacons
    const awning = new THREE.Mesh(new THREE.BoxGeometry(width + 0.35, 0.18, 1.35), mats.darkSteel);
    awning.position.set(0, doorH + 0.45, depth / 2 + 0.62);
    awning.rotation.x = 0.12;
    const amberHeader = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.36, 0.14), bMats.windowAmber);
    amberHeader.position.set(0, height - 0.36, depth / 2 + 0.1);
    const headerFrame = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.48, 0.08), mats.hazardStripe);
    headerFrame.position.set(0, height - 0.36, depth / 2 + 0.04);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.2, 10), mats.rustMetal);
    stack.position.set(-width * 0.28, height + 1.1, -depth * 0.18);
    group.add(awning, headerFrame, amberHeader, stack);

    for (const bx of [-width * 0.34, width * 0.34]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.6, 8), mats.darkSteel);
      pole.position.set(bx, height + 0.95, depth * 0.34);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), bMats.windowAmber);
      orb.position.set(bx, height + 1.78, depth * 0.34);
      group.add(pole, orb);
    }
  }

  // 6. Furnished Interior Architecture: Heavy Steel Workbench (back-left), Shelving Rack (right wall), Control Console
  const benchW = Math.min(2.4, width * 0.36);
  const benchD = 0.85;
  const benchH = 0.92;
  const benchX = -width / 2 + wallT + benchW / 2 + 0.35;
  const benchZ = -depth / 2 + wallT + benchD / 2 + 0.25;

  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(benchW, 0.09, benchD), mats.rustMetal);
  benchTop.position.set(benchX, floorTopY + benchH - 0.045, benchZ);
  benchTop.receiveShadow = true;
  group.add(benchTop);
  for (const lx of [-benchW / 2 + 0.08, benchW / 2 - 0.08]) {
    for (const lz of [-benchD / 2 + 0.08, benchD / 2 - 0.08]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, benchH - 0.06, 0.09), mats.darkSteel);
      leg.position.set(benchX + lx, floorTopY + (benchH - 0.06) / 2, benchZ + lz);
      group.add(leg);
    }
  }
  pushLocalCollider(colliders, x, baseY, z, rotY, benchX, floorTopY + benchH / 2, benchZ, benchW / 2, benchH / 2, benchD / 2);

  // Wall shelving rack on right inner wall (+X)
  const rackX = width / 2 - wallT - 0.45;
  const rackZ = 0.15;
  const rackH = 2.05;
  for (const sz of [-0.85, 0.85]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, rackH, 0.07), mats.darkSteel);
    post.position.set(rackX, floorTopY + rackH / 2, rackZ + sz);
    group.add(post);
  }
  for (const sy of [0.55, 1.15, 1.75]) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.8), mats.rustMetal);
    plank.position.set(rackX, floorTopY + sy, rackZ);
    group.add(plank);
  }
  pushLocalCollider(colliders, x, baseY, z, rotY, rackX, floorTopY + 1.0, rackZ, 0.34, 1.0, 0.92);

  // Compute exact interior placement anchors in world space for tools, safes, locked boxes, and indoor items
  const safeLocalX = width / 2 - wallT - 1.15;
  const safeLocalZ = -depth / 2 + wallT + 0.95;
  const boxLocalX = -width / 2 + wallT + 1.15;
  const boxLocalZ = Math.min(0.45, depth * 0.12);
  const item2LocalX = rackX - 0.05;
  const item2LocalY = floorTopY + 1.19;
  const item2LocalZ = rackZ + 0.32;

  interiorAnchors.push({
    buildingId: id,
    buildingName: name,
    floorY: baseY + floorTopY,
    benchTopPos: localToWorld(x, baseY, z, rotY, benchX, floorTopY + benchH, benchZ),
    safePos: localToWorld(x, baseY, z, rotY, safeLocalX, floorTopY, safeLocalZ),
    safeRotY: rotY,
    boxPos: localToWorld(x, baseY, z, rotY, boxLocalX, floorTopY, boxLocalZ),
    boxRotY: rotY + Math.PI / 2,
    itemPos1: localToWorld(x, baseY, z, rotY, benchX + benchW * 0.28, floorTopY + benchH, benchZ),
    itemPos2: localToWorld(x, baseY, z, rotY, item2LocalX, item2LocalY, item2LocalZ),
    propPos: localToWorld(x, baseY, z, rotY, 0.25, floorTopY, -depth / 2 + wallT + 1.45),
  });

  return group;
}

/**
 * Reworked Reactor No. 4 "Object Shelter" Sarcophagus (north landmark)
 */
function buildReworkedReactor4(
  mats: MaterialLibrary,
  bMats: ReturnType<typeof createBuildingMaterials>,
): THREE.Group {
  const group = new THREE.Group();

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(54, 4.5, 28), mats.concreteDark);
  foundation.position.set(0, -1.8, 0);
  foundation.receiveShadow = true;
  group.add(foundation);

  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(48, 9.5, 24), mats.concrete);
  tier1.position.set(0, 4.75, 0);
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  group.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(38, 7.5, 18.5), mats.concreteDark);
  tier2.position.set(-1.5, 13.0, -1.2);
  tier2.castShadow = true;
  tier2.receiveShadow = true;
  group.add(tier2);

  const tier3 = new THREE.Mesh(new THREE.BoxGeometry(26, 6.0, 14), mats.concrete);
  tier3.position.set(-2.5, 19.5, -2.2);
  tier3.castShadow = true;
  group.add(tier3);

  const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(28.5, 1.1, 15.6), bMats.corrugatedRoof);
  roofPlate.position.set(-2.5, 23.0, -2.2);
  roofPlate.rotation.x = 0.08;
  group.add(roofPlate);

  for (let x = -14; x <= 10; x += 4.8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 16.4), mats.darkSteel);
    beam.position.set(x, 23.7, -2.2);
    beam.rotation.x = 0.08;
    group.add(beam);
  }

  for (let i = -21; i <= 21; i += 5.25) {
    const lowerRib = new THREE.Mesh(new THREE.BoxGeometry(1.05, 10.5, 2.4), mats.darkSteel);
    lowerRib.position.set(i, 5.2, 12.2);
    lowerRib.castShadow = true;
    group.add(lowerRib);

    if (Math.abs(i) <= 16) {
      const upperRib = new THREE.Mesh(new THREE.BoxGeometry(0.85, 8.0, 1.8), mats.rustMetal);
      upperRib.position.set(i, 13.2, 8.2);
      group.add(upperRib);
    }
  }

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 1.2), mats.concreteDark);
  doorFrame.position.set(-14, 2.6, 12.1);
  const blastLeaf = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.4, 0.5), mats.darkSteel);
  blastLeaf.position.set(-14, 2.2, 12.55);
  const hazardLint = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 1.3), mats.hazardStripe);
  hazardLint.position.set(-14, 5.1, 12.2);
  group.add(doorFrame, blastLeaf, hazardLint);

  for (let w = 0; w < 5; w++) {
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.4, 0.2),
      w % 2 === 0 ? bMats.windowAmber : bMats.windowDark,
    );
    win.position.set(5 + w * 4.0, 7.2, 12.05);
    group.add(win);
  }

  // Iconic Chernobyl VT-2 Red-and-White Vent Stack
  const stackGroup = new THREE.Group();
  stackGroup.position.set(17.5, 15.5, -2.0);
  const bandHeight = 4.4;
  for (let i = 0; i < 10; i++) {
    const rTop = 2.75 - i * 0.11;
    const rBot = 2.86 - i * 0.11;
    const mat = i % 2 === 0 ? mats.chimneyWhite : mats.chimneyRed;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, bandHeight, 16), mat);
    seg.position.y = bandHeight * 0.5 + i * bandHeight;
    seg.castShadow = true;
    stackGroup.add(seg);
  }
  for (const hCollar of [6, 14, 22, 32, bandHeight * 10]) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(2.75 - hCollar * 0.025, 0.22, 8, 20),
      mats.darkSteel,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = hCollar;
    stackGroup.add(collar);
  }
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2b,
    emissive: 0xff2200,
    emissiveIntensity: 3.4,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), beaconMat);
  beacon.position.y = bandHeight * 10 + 0.7;
  stackGroup.add(beacon);
  group.add(stackGroup);

  for (const zOff of [0, 3.2]) {
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-24, 1.5, 7 + zOff),
      new THREE.Vector3(-28.5, 6.2, 8.5 + zOff),
      new THREE.Vector3(-26, 12.8, 6 + zOff),
      new THREE.Vector3(-20, 14.5, 4 + zOff),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 20, 0.62, 10, false), mats.rustMetal);
    pipe.castShadow = true;
    group.add(pipe);
  }

  const glowMat = new THREE.MeshBasicMaterial({ color: 0x4cc7eb, transparent: true, opacity: 0.44 });
  const glowVent = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.4), glowMat);
  glowVent.position.set(-2.5, 19.2, 4.9);
  group.add(glowVent);
  for (let gx = -7.5; gx <= 2.5; gx += 1.6) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.35), mats.darkSteel);
    louver.position.set(gx, 19.2, 5.05);
    group.add(louver);
  }

  return group;
}

/**
 * Soviet Heavy Turbine Hall (north flank industrial backdrops)
 */
function buildTurbineHall(
  mats: MaterialLibrary,
  bMats: ReturnType<typeof createBuildingMaterials>,
  width: number,
  height: number,
  depth: number,
  mirrorSide: 1 | -1,
): THREE.Group {
  const group = new THREE.Group();

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 3.4, depth + 0.8), mats.concreteDark);
  foundation.position.y = -1.1;
  foundation.receiveShadow = true;
  group.add(foundation);

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mats.concrete);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  body.geometry.computeBoundsTree();
  group.add(body);

  const monitor = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 2.1, depth * 0.42), mats.concreteDark);
  monitor.position.set(0, height + 1.05, 0);
  monitor.castShadow = true;
  group.add(monitor);

  const monitorGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.9, depth * 0.44), bMats.windowCold);
  monitorGlass.position.set(0, height + 1.15, 0);
  group.add(monitorGlass);

  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.48, depth + 0.9), bMats.corrugatedRoof);
  roofDeck.position.y = height + 0.24;
  group.add(roofDeck);

  const bays = Math.max(4, Math.floor(width / 3.6));
  for (let i = 0; i <= bays; i++) {
    const px = -width / 2 + (i / bays) * width;
    for (const zSign of [-1, 1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.55, height + 0.4, 0.55), mats.darkSteel);
      pilaster.position.set(px, height / 2, zSign * (depth / 2 + 0.14));
      group.add(pilaster);
    }
  }

  for (let i = 0; i < bays; i++) {
    const cx = -width / 2 + ((i + 0.5) / bays) * width;
    const upperWin = new THREE.Mesh(
      new THREE.BoxGeometry((width / bays) * 0.72, 1.45, 0.16),
      i % 3 === 1 ? bMats.windowDark : bMats.windowAmber,
    );
    upperWin.position.set(cx, height * 0.72, depth / 2 + 0.06);
    group.add(upperWin);
  }

  const catwalkY = height * 0.54;
  const walkDeck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.16, 1.25), mats.darkSteel);
  walkDeck.position.set(-mirrorSide * width * 0.12, catwalkY, depth / 2 + 0.72);
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.08, 0.08), mats.rustMetal);
  railTop.position.set(-mirrorSide * width * 0.12, catwalkY + 1.0, depth / 2 + 1.3);
  group.add(walkDeck, railTop);

  for (const offset of [-width * 0.24, width * 0.28]) {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.75, 2.8, 12), mats.rustMetal);
    duct.position.set(offset, height + 1.6, -depth * 0.24);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.6, 12), mats.darkSteel);
    cap.position.set(offset, height + 3.15, -depth * 0.24);
    group.add(duct, cap);
  }

  const plinthBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.36, depth + 0.14), mats.hazardStripe);
  plinthBand.position.y = 0.22;
  group.add(plinthBand);

  return group;
}

/**
 * Elevated Steel Pipe Gantry Bridges spanning high above the courtyard walkways
 */
function buildPipeGantries(mats: MaterialLibrary, terrain: Terrain3DStorage): THREE.Group {
  const group = new THREE.Group();
  const phY = terrain.getHeightAt(0, -4);
  const spans: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-16, terrain.getHeightAt(-16, -10) + 5.8, -10), new THREE.Vector3(0, phY + 5.6, -4)],
    [new THREE.Vector3(0, phY + 5.6, -4), new THREE.Vector3(16, terrain.getHeightAt(16, -14) + 5.8, -14)],
  ];

  for (const [start, end] of spans) {
    const spanVec = new THREE.Vector3().subVectors(end, start);
    const len = spanVec.length();
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const yaw = Math.atan2(spanVec.x, spanVec.z);

    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.copy(mid);
    bridgeGroup.rotation.y = yaw;

    const girder = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, len), mats.darkSteel);
    bridgeGroup.add(girder);
    for (const xRail of [-0.72, 0.72]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, len), mats.darkSteel);
      rail.position.set(xRail, 0.5, 0);
      bridgeGroup.add(rail);
    }
    for (const xPipe of [-0.36, 0.36]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, len, 10), mats.rustMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(xPipe, 0.45, 0);
      bridgeGroup.add(pipe);
    }
    group.add(bridgeGroup);
  }
  return group;
}

function buildWatchtower(
  mats: MaterialLibrary,
  bMats: ReturnType<typeof createBuildingMaterials>,
): THREE.Group {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.0, 3.8), mats.concreteDark);
  base.position.y = -0.9;
  group.add(base);

  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-1.25, 1.25]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.2, 0.28), mats.darkSteel);
      leg.position.set(sx, 3.6, sz);
      group.add(leg);
    }
  }

  const booth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.7, 3.4), mats.concrete);
  booth.position.y = 8.4;
  booth.castShadow = true;
  const boothWin = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.95, 3.52), bMats.windowAmber);
  boothWin.position.y = 8.75;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 4.2), bMats.corrugatedRoof);
  roof.position.y = 9.95;
  const hazard = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.28, 3.55), mats.hazardStripe);
  hazard.position.y = 7.15;
  group.add(booth, boothWin, roof, hazard);

  return group;
}

/**
 * Builds the complete Sector 4 Chernobyl architectural complex with 6 hollow,
 * enterable interactive buildings (openable steel doors + furnished interiors),
 * exact JoltPhysics wall/barrier colliders, and Terrain3D grounding.
 */
export function buildReworkedFacilityArchitecture(
  mats: MaterialLibrary,
  terrain: Terrain3DStorage,
): FacilityArchitectureResult {
  const group = new THREE.Group();
  const bMats = createBuildingMaterials();
  const colliders: PhysicsObstacle[] = [];
  const doors: InteractiveDoorObject[] = [];
  const interiorAnchors: InteriorPlacementAnchor[] = [];
  const aiAvoidanceZones: Array<{ x: number; z: number; radius: number }> = [];
  const ashObstacles: AshObstacleVolume[] = [];

  // 1. Reactor No. 4 "Object Shelter" Sarcophagus (north landmark)
  const reactorY = terrain.getHeightAt(0, -60);
  const reactor = buildReworkedReactor4(mats, bMats);
  reactor.position.set(0, reactorY, -60);
  group.add(reactor);
  colliders.push({ x: 0, y: reactorY + 7.5, z: -60, hx: 24, hy: 9, hz: 12 });
  ashObstacles.push({ x: 0, y: reactorY + 11.5, z: -60, hx: 24.5, hy: 11.5, hz: 12.5 });
  aiAvoidanceZones.push({ x: 0, z: -60, radius: 24 });

  // 2. West & East Heavy Turbine Halls (north flank monuments)
  const westHallY = terrain.getHeightAt(-38, -28);
  const westHall = buildTurbineHall(mats, bMats, 18.5, 10.2, 14.5, 1);
  westHall.position.set(-38, westHallY, -28);
  group.add(westHall);
  colliders.push({ x: -38, y: westHallY + 5.1, z: -28, hx: 9.25, hy: 5.5, hz: 7.25 });
  ashObstacles.push({ x: -38, y: westHallY + 5.3, z: -28, hx: 9.5, hy: 5.4, hz: 7.5 });
  aiAvoidanceZones.push({ x: -38, z: -28, radius: 10.5 });

  const eastHallY = terrain.getHeightAt(38, -32);
  const eastHall = buildTurbineHall(mats, bMats, 17, 9.2, 14, -1);
  eastHall.position.set(38, eastHallY, -32);
  group.add(eastHall);
  colliders.push({ x: 38, y: eastHallY + 4.6, z: -32, hx: 8.5, hy: 5.0, hz: 7.0 });
  ashObstacles.push({ x: 38, y: eastHallY + 4.8, z: -32, hx: 8.8, hy: 4.9, hz: 7.2 });
  aiAvoidanceZones.push({ x: 38, z: -32, radius: 10.0 });

  // 3. FIFTEEN FULLY ENTERABLE INTERACTIVE BUILDINGS ACROSS THE EXPANDED 620m EXCLUSION ZONE
  const enterableSpecs: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    rotY: number;
    width: number;
    height: number;
    depth: number;
    style: 'shed' | 'pumphouse' | 'bunker' | 'substation' | 'workshop';
  }> = [
    // Dedicated Map Crafting Workshop right beside spawn on the west side of the approach plaza!
    {
      id: 'crafting_workshop',
      name: 'Sector 4 Crafting Workshop',
      x: -11.5,
      z: 18.2,
      rotY: 0.45, // Door faces South-East directly toward spawn (0, 26)
      width: 7.2,
      height: 4.2,
      depth: 6.4,
      style: 'workshop',
    },
    // Right beside spawn approach on the east so player immediately sees an openable building & indoor tools!
    {
      id: 'security_shed',
      name: 'Checkpoint Tool Booth',
      x: 8.2,
      z: 18.2,
      rotY: -0.45, // Door faces South-West directly toward spawn (0, 26)
      width: 5.8,
      height: 3.7,
      depth: 5.2,
      style: 'shed',
    },
    // Central Pumping Station directly dead-ahead of spawn
    {
      id: 'pump_house',
      name: 'Central Pumping Station',
      x: 0,
      z: -4,
      rotY: 0, // Door faces South (+Z) toward main avenue
      width: 7.4,
      height: 4.6,
      depth: 6.8,
      style: 'pumphouse',
    },
    // Mid-West Relay Bunker
    {
      id: 'mid_west_bunker',
      name: 'West Relay Bunker',
      x: -16,
      z: -10,
      rotY: 0, // Door faces South (+Z)
      width: 8.2,
      height: 5.0,
      depth: 7.2,
      style: 'bunker',
    },
    // Mid-East Relay Bunker
    {
      id: 'mid_east_bunker',
      name: 'East Relay Bunker',
      x: 16,
      z: -14,
      rotY: 0, // Door faces South (+Z)
      width: 8.2,
      height: 5.0,
      depth: 7.2,
      style: 'bunker',
    },
    // South-West Decon Substation
    {
      id: 'sw_substation',
      name: 'SW Decontamination Bay',
      x: -36,
      z: 22,
      rotY: Math.PI, // Door faces North (-Z) toward West Motor Pool
      width: 13.6,
      height: 5.4,
      depth: 10.6,
      style: 'substation',
    },
    // South-East Control Substation
    {
      id: 'se_substation',
      name: 'SE Control Substation',
      x: 36,
      z: 22,
      rotY: Math.PI, // Door faces North (-Z) toward East Helipad
      width: 13.6,
      height: 5.4,
      depth: 10.6,
      style: 'substation',
    },
    // MID-RING OUTER SECTOR BUILDINGS
    {
      id: 'nw_depot',
      name: 'NW Fuel Depot Bunker',
      x: -72,
      z: -44,
      rotY: 0.45,
      width: 11.2,
      height: 4.9,
      depth: 8.8,
      style: 'bunker',
    },
    {
      id: 'ne_cooling',
      name: 'NE Cooling Control House',
      x: 72,
      z: -44,
      rotY: -0.45,
      width: 11.2,
      height: 4.9,
      depth: 8.8,
      style: 'substation',
    },
    {
      id: 'west_garage',
      name: 'West Quarantine Garage',
      x: -74,
      z: 42,
      rotY: 1.15,
      width: 12.6,
      height: 5.2,
      depth: 9.6,
      style: 'pumphouse',
    },
    {
      id: 'east_hangar',
      name: 'East Relay Annex',
      x: 74,
      z: 42,
      rotY: -1.15,
      width: 12.6,
      height: 5.2,
      depth: 9.6,
      style: 'substation',
    },
    // FAR-OUTER EXPANDED INDUSTRIAL DISTRICTS (Expanded 620m Sector 4 Perimeter)
    {
      id: 'far_nw_radar',
      name: 'Duga Telemetry Station',
      x: -118,
      z: -74,
      rotY: 0.55,
      width: 12.2,
      height: 5.2,
      depth: 9.2,
      style: 'bunker',
    },
    {
      id: 'far_ne_waterworks',
      name: 'Pripyat Cooling Waterworks',
      x: 118,
      z: -74,
      rotY: -0.55,
      width: 12.2,
      height: 5.2,
      depth: 9.2,
      style: 'pumphouse',
    },
    {
      id: 'far_sw_motor_depot',
      name: 'SW Armored Motor Depot',
      x: -116,
      z: 86,
      rotY: 1.05,
      width: 13.4,
      height: 5.4,
      depth: 9.8,
      style: 'substation',
    },
    {
      id: 'far_se_rail_yard',
      name: 'SE Freight Rail Shed',
      x: 116,
      z: 86,
      rotY: -1.05,
      width: 13.4,
      height: 5.4,
      depth: 9.8,
      style: 'pumphouse',
    },
  ];

  for (const spec of enterableSpecs) {
    const bldg = buildEnterableBuilding({
      ...spec,
      mats,
      bMats,
      terrain,
      colliders,
      doors,
      interiorAnchors,
    });
    group.add(bldg);
    const by = terrain.getHeightAt(spec.x, spec.z);
    // Conservative world-aligned bounding volume so ash settles on roofs & deflects off exterior walls
    const cos = Math.abs(Math.cos(spec.rotY));
    const sin = Math.abs(Math.sin(spec.rotY));
    const boundHx = (spec.width * cos + spec.depth * sin) * 0.5 + 0.25;
    const boundHz = (spec.width * sin + spec.depth * cos) * 0.5 + 0.25;
    ashObstacles.push({
      x: spec.x,
      y: by + spec.height * 0.5 + 0.15,
      z: spec.z,
      hx: boundHx,
      hy: spec.height * 0.5 + 0.2,
      hz: boundHz,
    });
    aiAvoidanceZones.push({
      x: spec.x,
      z: spec.z,
      radius: Math.max(spec.width, spec.depth) * 0.56 + 1.0,
    });
  }

  // 4. Overhead Steel Pipe Gantries linking Mid-West, Pump House, and Mid-East
  group.add(buildPipeGantries(mats, terrain));

  // 5. Elevated Concrete Guard Watchtowers framing inner & expanded outer avenues
  const watchtowerCoords: Array<[number, number]> = [
    [-22, 34],
    [22, 34],
    [-62, 68],
    [62, 68],
    [-108, -104],
    [108, -104],
    [-108, 112],
    [108, 112],
  ];
  for (const [wx, wz] of watchtowerCoords) {
    const wy = terrain.getHeightAt(wx, wz);
    const tower = buildWatchtower(mats, bMats);
    tower.position.set(wx, wy, wz);
    group.add(tower);
    colliders.push({ x: wx, y: wy + 3.5, z: wz, hx: 1.9, hy: 4.0, hz: 1.9 });
    ashObstacles.push({ x: wx, y: wy + 5.0, z: wz, hx: 2.1, hy: 5.1, hz: 2.1 });
    aiAvoidanceZones.push({ x: wx, z: wz, radius: 2.8 });
  }

  // 6. Concrete Jersey Road Barriers (oriented JoltPhysics box colliders across inner & outer avenues)
  const barrierCoords: Array<[number, number, number]> = [
    [-5.8, 24.4, 0.18],
    [-16.8, 12.2, 0.4],
    [14, 12, -0.4],
    [-24, -4, Math.PI / 2],
    [24, -8, Math.PI / 2],
    [-10, -28, 0.25],
    [10, -28, -0.25],
    // Mid-ring road checkpoints
    [-9.5, 58, 0.12],
    [9.5, 58, -0.12],
    [-56, 8, Math.PI / 2],
    [56, 8, Math.PI / 2],
    [-54, -22, 0.35],
    [54, -22, -0.35],
    [-46, 54, 0.2],
    [46, 54, -0.2],
    // Far-outer ring checkpoints
    [-98, 2, Math.PI / 2],
    [98, 2, Math.PI / 2],
    [-10, 102, 0.1],
    [10, 102, -0.1],
    [-94, -48, 0.4],
    [94, -48, -0.4],
    [-92, 74, 0.28],
    [92, 74, -0.28],
  ];
  const barrierCount = barrierCoords.length;
  const barrierBaseInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.55, 0.72), mats.concreteDark, barrierCount);
  const barrierTopInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.15, 0.55, 0.36), mats.concrete, barrierCount);
  const barrierCapInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.18, 0.14, 0.38), mats.hazardStripe, barrierCount);
  barrierBaseInst.receiveShadow = true;
  barrierTopInst.receiveShadow = true;

  const instDummy = new THREE.Object3D();
  for (let i = 0; i < barrierCount; i++) {
    const [bx, bz, rot] = barrierCoords[i];
    const by = terrain.getHeightAt(bx, bz);
    instDummy.rotation.set(0, rot, 0);
    instDummy.scale.set(1, 1, 1);

    instDummy.position.set(bx, by + 0.22, bz);
    instDummy.updateMatrix();
    barrierBaseInst.setMatrixAt(i, instDummy.matrix);

    instDummy.position.set(bx, by + 0.72, bz);
    instDummy.updateMatrix();
    barrierTopInst.setMatrixAt(i, instDummy.matrix);

    instDummy.position.set(bx, by + 1.03, bz);
    instDummy.updateMatrix();
    barrierCapInst.setMatrixAt(i, instDummy.matrix);

    colliders.push({ x: bx, y: by + 0.55, z: bz, hx: 1.62, hy: 0.58, hz: 0.4, rotY: rot });
  }
  barrierBaseInst.computeBoundingSphere();
  barrierTopInst.computeBoundingSphere();
  barrierCapInst.computeBoundingSphere();
  group.add(barrierBaseInst, barrierTopInst, barrierCapInst);

  // 7. Instanced Terrain-Conforming Soviet Precast PO-2 Concrete Perimeter Fence Panels (Expanded +-152m x +-148m!)
  const panelGeo = new THREE.BoxGeometry(8, 3.2, 0.32);
  const postGeo = new THREE.BoxGeometry(0.42, 3.8, 0.42);
  const fenceEntries: Array<{ px: number; py: number; pz: number; rotY: number; postX: number; postZ: number }> = [];
  for (let x = -148; x <= 148; x += 8) {
    for (const z of [-146, 148]) {
      const fy = terrain.getHeightAt(x, z);
      fenceEntries.push({ px: x, py: fy, pz: z, rotY: 0, postX: x - 4, postZ: z });
    }
  }
  for (let z = -142; z <= 142; z += 8) {
    for (const x of [-152, 152]) {
      const fy = terrain.getHeightAt(x, z);
      fenceEntries.push({ px: x, py: fy, pz: z, rotY: Math.PI / 2, postX: x, postZ: z - 4 });
    }
  }
  const panelInst = new THREE.InstancedMesh(panelGeo, mats.concreteDark, fenceEntries.length);
  const postInst = new THREE.InstancedMesh(postGeo, mats.concrete, fenceEntries.length);
  for (let i = 0; i < fenceEntries.length; i++) {
    const f = fenceEntries[i];
    instDummy.scale.set(1, 1, 1);
    instDummy.position.set(f.px, f.py + 1.2, f.pz);
    instDummy.rotation.set(0, f.rotY, 0);
    instDummy.updateMatrix();
    panelInst.setMatrixAt(i, instDummy.matrix);

    instDummy.position.set(f.postX, f.py + 1.5, f.postZ);
    instDummy.rotation.set(0, 0, 0);
    instDummy.updateMatrix();
    postInst.setMatrixAt(i, instDummy.matrix);
  }
  panelInst.computeBoundingSphere();
  postInst.computeBoundingSphere();
  group.add(panelInst, postInst);

  // 8. Instanced Red Forest Dead Pines & Pripyat Boulders outside the expanded Sector 4 fence
  const treeCount = 190;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.36, 9.5, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 });
  const canopyGeo = new THREE.ConeGeometry(2.3, 6.8, 6);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.035;
    const dist = 164 + (i % 8) * 14;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const ty = terrain.getHeightAt(tx, tz);
    const scale = 0.85 + ((i * 23) % 35) / 100;

    dummy.position.set(tx, ty + 4.4 * scale, tz);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(((i % 5) - 2) * 0.025, angle, ((i % 7) - 3) * 0.02);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    tint.setHex(i % 2 === 0 ? 0x3b2c22 : 0x2f251e);
    trunks.setColorAt(i, tint);

    dummy.position.set(tx, ty + 8.6 * scale, tz);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);

    const canopyColors = [0x4c2d1f, 0x3f3322, 0x593421, 0x363a27];
    tint.setHex(canopyColors[i % canopyColors.length]);
    canopies.setColorAt(i, tint);
  }
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  const rockCount = 110;
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.05 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2 + 0.17;
    const rad = 154 + (i % 8) * 14;
    const rx = Math.cos(ang) * rad;
    const rz = Math.sin(ang) * rad;
    const ry = terrain.getHeightAt(rx, rz);
    const sx = 0.75 + ((i * 17) % 10) * 0.14;
    const sy = 0.48 + ((i * 11) % 8) * 0.09;
    const sz = 0.78 + ((i * 13) % 10) * 0.12;
    dummy.position.set(rx, ry + sy * 0.35, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(i * 0.5, i * 1.1, i * 0.3);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    tint.setHex(i % 2 === 0 ? 0x575852 : 0x454743);
    rocks.setColorAt(i, tint);
  }
  rocks.computeBoundingSphere();
  group.add(rocks);

  // Collapse ~940 static meshes (15 buildings, Reactor 4, Turbine Halls, Watchtowers, Pipe Gantries)
  // into ~14 material-grouped static draw calls while leaving dynamic interactive door pivots untouched
  const dynamicDoorRoots = new Set<THREE.Object3D>();
  const dynamicDoorObjects = new Set<THREE.Object3D>();
  for (const door of doors) {
    dynamicDoorRoots.add(door.pivot);
    door.pivot.traverse((child) => dynamicDoorObjects.add(child));
  }
  mergeStaticMeshesByMaterial(group, dynamicDoorRoots);

  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    if (dynamicDoorObjects.has(obj)) return;
    obj.matrixAutoUpdate = false;
  });

  return { group, colliders, doors, interiorAnchors, aiAvoidanceZones, ashObstacles };
}

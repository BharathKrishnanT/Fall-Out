import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { EscapeMode } from '../types';
import type { MaterialLibrary } from './textures';
import { mergeStaticMeshesByMaterial } from './meshMerge';

export interface VehicleModelSpec {
  url: string;
  targetLength: number;
  baseY: number;
  zOffset: number;
  tintHex: number;
  roughnessFloor: number;
  yawOffset?: number;
}

/**
 * Verified local manifest of 3 real standalone PBR 3D extraction vehicle GLB models
 * in /public/assets/models/vehicles/ (Truck, Helicopter, and Diesel Train Locomotive).
 */
export const VEHICLE_MODEL_MANIFEST: Record<EscapeMode, VehicleModelSpec> = {
  truck: {
    url: '/assets/models/vehicles/evac_truck.glb',
    targetLength: 8.2,
    baseY: 0.0,
    zOffset: 0.0,
    tintHex: 0x707760,
    roughnessFloor: 0.56,
    yawOffset: 0,
  },
  helicopter: {
    url: '/assets/models/vehicles/evac_helicopter.glb',
    targetLength: 13.4,
    baseY: 0.22,
    zOffset: -0.6,
    tintHex: 0x6f7868,
    roughnessFloor: 0.5,
    yawOffset: Math.PI,
  },
  railway: {
    url: '/assets/models/vehicles/evac_train.glb',
    targetLength: 9.4,
    baseY: 0.16,
    zOffset: 2.3,
    tintHex: 0x7e8784,
    roughnessFloor: 0.52,
    yawOffset: 0,
  },
};

const vehicleGltfLoader = new GLTFLoader();
vehicleGltfLoader.setMeshoptDecoder(MeshoptDecoder);
const vehicleGltfCache = new Map<string, Promise<GLTF | null>>();

function loadVehicleGltfCached(url: string): Promise<GLTF | null> {
  const existing = vehicleGltfCache.get(url);
  if (existing) return existing;
  const promise = new Promise<GLTF | null>((resolve) => {
    vehicleGltfLoader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null),
    );
  });
  vehicleGltfCache.set(url, promise);
  return promise;
}

/**
 * Helper to add a soft grounded radial contact shadow disc at y = 0.02
 */
export function addContactShadow(group: THREE.Group, mats: MaterialLibrary, radius: number) {
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);
}

/**
 * Composite Reactor No. 4 Sarcophagus + iconic Red/White Vent Chimney (North Landmark)
 */
export function buildReactorSarcophagus(mats: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();

  // Main stepped concrete monolith
  const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(44, 15, 22), mats.concrete);
  baseBlock.position.set(0, 7.5, 0);
  baseBlock.castShadow = true;
  baseBlock.receiveShadow = true;
  group.add(baseBlock);

  const upperTier = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 16), mats.concreteDark);
  upperTier.position.set(-2, 19.5, -1);
  upperTier.castShadow = true;
  upperTier.receiveShadow = true;
  group.add(upperTier);

  // Steel ribbed buttresses along facade
  for (let i = -18; i <= 18; i += 6) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, 15.5, 2.2), mats.darkSteel);
    rib.position.set(i, 7.75, 11.4);
    rib.castShadow = true;
    group.add(rib);
  }

  // Iconic Chernobyl red-and-white vent stack (composite stacked bands + collar rings)
  const stackGroup = new THREE.Group();
  stackGroup.position.set(16, 15, -2);
  const bandHeight = 4.6;
  for (let i = 0; i < 8; i++) {
    const rTop = 2.6 - i * 0.12;
    const rBot = 2.72 - i * 0.12;
    const mat = i % 2 === 0 ? mats.chimneyWhite : mats.chimneyRed;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, bandHeight, 16), mat);
    seg.position.y = bandHeight * 0.5 + i * bandHeight;
    seg.castShadow = true;
    stackGroup.add(seg);
  }
  const crown = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.25, 10, 20), mats.darkSteel);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = bandHeight * 8;
  stackGroup.add(crown);

  // Top aviation warning beacon (emissive red)
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2b,
    emissive: 0xff2200,
    emissiveIntensity: 3.0,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), beaconMat);
  beacon.position.y = bandHeight * 8 + 0.6;
  stackGroup.add(beacon);

  group.add(stackGroup);

  // Curved cooling pipe conduits on western side using TubeGeometry
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-22, 1.2, 10),
    new THREE.Vector3(-25, 5.5, 12),
    new THREE.Vector3(-22, 11, 10.5),
  ]);
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 18, 0.65, 10, false), mats.rustMetal);
  group.add(pipe);

  // Subtle Cherenkov breach fissure glow along upper roof vent
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x52c8e8, transparent: true, opacity: 0.42 });
  const glowVent = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), glowMat);
  glowVent.position.set(-2, 16.2, 7.15);
  group.add(glowVent);

  return group;
}

/**
 * Composite Power Breaker Substation (x3 across facility)
 */
export interface BreakerVisual {
  group: THREE.Group;
  lever: THREE.Mesh;
  lampMat: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
}

export function buildPowerBreaker(mats: MaterialLibrary, index: number): BreakerVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.8);

  // Concrete plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 1.5), mats.concreteDark);
  plinth.position.y = 0.15;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main rusted electrical cabinet
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 1.05), mats.rustMetal);
  cabinet.position.y = 1.45;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  group.add(cabinet);

  // Hazard caution apron
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.24, 1.08), mats.hazardStripe);
  strip.position.y = 0.42;
  group.add(strip);

  // Recessed steel meter panel
  const faceplate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 0.12), mats.darkSteel);
  faceplate.position.set(0, 1.75, 0.52);
  group.add(faceplate);

  // Heavy throw lever
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.14), mats.darkSteel);
  lever.position.set(0.32, 1.55, 0.68);
  lever.rotation.x = 0.65; // Down = OFF
  group.add(lever);

  // Conduit pipes rising out the top
  for (const xOff of [-0.45, 0.45]) {
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 8), mats.darkSteel);
    conduit.position.set(xOff, 3.2, -0.15);
    group.add(conduit);
  }

  // Indicator lamp
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xcc2b22,
    emissive: 0xcc2211,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), lampMat);
  lamp.position.set(-0.35, 2.35, 0.54);
  group.add(lamp);

  // Invisible slightly larger proxy mesh for crisp BVH raycast picking
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 2.9, 1.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.45;
  hitProxy.userData = { interactId: `breaker_${index}`, kind: 'breaker', index };
  group.add(hitProxy);
  mergeStaticMeshesByMaterial(group, new Set<THREE.Object3D>([lever, hitProxy]));

  return { group, lever, lampMat, hitProxy };
}

/**
 * Escape Vehicle 1: Composite Shielded KAMAZ-4310 Lead Transport Truck
 */
export interface EscapeVehicleVisual {
  group: THREE.Group;
  fallbackShell?: THREE.Group;
  realModelRoot?: THREE.Group;
  modelLoaded?: boolean;
  partMeshes: THREE.Object3D[];
  beaconMat: THREE.MeshStandardMaterial;
  rotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  heliAirframe?: THREE.Group;
  railcarGroup?: THREE.Group;
  blastDoor?: THREE.Mesh;
  hitProxy: THREE.Mesh;
}

export function buildShieldedTruck(mats: MaterialLibrary): EscapeVehicleVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 4.6);

  const fallbackShell = new THREE.Group();
  fallbackShell.name = 'fallback_truck_shell';

  // Chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.45, 7.6), mats.darkSteel);
  chassis.position.set(0, 1.05, 0);
  chassis.castShadow = true;
  fallbackShell.add(chassis);

  // Cab body
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.95, 2.3), mats.rustMetal);
  cab.position.set(0, 2.15, 2.4);
  cab.castShadow = true;
  cab.receiveShadow = true;
  fallbackShell.add(cab);

  // Windshield glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 0.12), mats.glassCanopy);
  windshield.position.set(0, 2.55, 3.56);
  fallbackShell.add(windshield);

  // Rear cargo shelter box
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.52, 2.15, 4.6), mats.rustMetal);
  cargo.position.set(0, 2.35, -1.35);
  cargo.castShadow = true;
  cargo.receiveShadow = true;
  fallbackShell.add(cargo);

  // Front hazard bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 0.42), mats.hazardStripe);
  bumper.position.set(0, 1.0, 3.85);
  fallbackShell.add(bumper);

  // 6 composite wheels (tire + recessed steel hub)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1d, roughness: 0.9, metalness: 0.05 });
  const tireGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.42, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.46, 10);
  hubGeo.rotateZ(Math.PI / 2);

  for (const zPos of [2.5, -0.9, -2.55]) {
    for (const xPos of [-1.25, 1.25]) {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.position.set(xPos, 0.62, zPos);
      tire.castShadow = true;
      fallbackShell.add(tire);
      const hub = new THREE.Mesh(hubGeo, mats.darkSteel);
      hub.position.set(xPos, 0.62, zPos);
      fallbackShell.add(hub);
    }
  }
  group.add(fallbackShell);

  // Dynamic craftable/installable upgrade parts (hidden until installed!)
  // Part 0: Lead-lined armored grille & side skirts
  const leadArmorGroup = new THREE.Group();
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 0.14), mats.darkSteel);
  frontGrille.position.set(0, 2.55, 3.68);
  const sideLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4, 4.5), mats.darkSteel);
  sideLeft.position.set(-1.35, 2.1, -1.35);
  const sideRight = sideLeft.clone();
  sideRight.position.x = 1.35;
  leadArmorGroup.add(frontGrille, sideLeft, sideRight);
  leadArmorGroup.visible = false;
  group.add(leadArmorGroup);

  // Part 1: Twin high-pressure diesel exhaust stacks & injector tank
  const dieselGroup = new THREE.Group();
  for (const xOff of [-1.15, 1.15]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.5, 10), mats.darkSteel);
    stack.position.set(xOff, 2.8, 1.15);
    dieselGroup.add(stack);
  }
  dieselGroup.visible = false;
  group.add(dieselGroup);

  // Part 2: Illuminated headlights & beacon
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xe6a12e,
    emissive: 0xe68a1c,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });
  const ignitionGroup = new THREE.Group();
  for (const xOff of [-0.85, 0.85]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), beaconMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(xOff, 1.48, 3.6);
    ignitionGroup.add(lamp);
  }
  const roofBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.3, 12), beaconMat);
  roofBeacon.position.set(0, 3.25, 2.5);
  ignitionGroup.add(roofBeacon);
  group.add(ignitionGroup);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 3.6, 8.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 1.8, 0);
  hitProxy.userData = { interactId: 'escape_truck', kind: 'escape', escapeMode: 'truck' };
  group.add(hitProxy);

  return { group, fallbackShell, partMeshes: [leadArmorGroup, dieselGroup, ignitionGroup], beaconMat, hitProxy };
}

/**
 * Escape Vehicle 2: Composite Mi-8 Evacuation Helicopter on East Concrete Helipad
 */
export function buildEvacHelicopter(mats: MaterialLibrary): EscapeVehicleVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 5.8);

  // Helipad concrete deck stays stationary while heliAirframe lifts off during ending cutscene
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.1, 0.22, 24), mats.concreteDark);
  pad.position.y = 0.11;
  pad.receiveShadow = true;
  group.add(pad);

  const heliAirframe = new THREE.Group();
  const fallbackShell = new THREE.Group();
  fallbackShell.name = 'fallback_helicopter_shell';

  // Tapered fuselage hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 6.4), mats.rustMetal);
  hull.position.set(0, 2.05, 0.4);
  hull.castShadow = true;
  hull.receiveShadow = true;
  fallbackShell.add(hull);

  // Rounded nose cockpit + glass canopy
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.9, 14), mats.rustMetal);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.85, 4.1);
  fallbackShell.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.glassCanopy);
  canopy.rotation.x = Math.PI / 2.2;
  canopy.position.set(0, 2.35, 3.8);
  fallbackShell.add(canopy);

  // Tail boom + vertical stabilizer + tail rotor
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.65, 5.8, 10), mats.rustMetal);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 2.4, -5.2);
  tailBoom.castShadow = true;
  fallbackShell.add(tailBoom);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 1.1), mats.hazardStripe);
  tailFin.position.set(0, 3.15, -7.8);
  fallbackShell.add(tailFin);

  // Landing gear struts + wheels
  for (const [x, z] of [
    [-1.4, -0.8],
    [1.4, -0.8],
    [0, 3.5],
  ]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 8), mats.darkSteel);
    strut.position.set(x, 0.75, z);
    fallbackShell.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12), mats.darkSteel);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.45, z);
    fallbackShell.add(wheel);
  }

  // Dynamic Part 0: Main 5-blade rotor assembly (fallback until real AW101 GLB mounts)
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, 3.65, 0.6);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.9, 12), mats.darkSteel);
  mast.position.y = -0.3;
  rotorGroup.add(mast);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 5.2), mats.darkSteel);
    blade.position.set(Math.sin(angle) * 2.6, 0.1, Math.cos(angle) * 2.6);
    blade.rotation.y = angle;
    rotorGroup.add(blade);
  }
  fallbackShell.add(rotorGroup);
  heliAirframe.add(fallbackShell);

  // Dynamic Part 1: Avionics radar dome & floodlights
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x3ad189,
    emissive: 0x22a868,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });
  const avionicsGroup = new THREE.Group();
  const radome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), mats.darkSteel);
  radome.position.set(0, 1.3, 4.9);
  const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), beaconMat);
  navLight.position.set(0, 3.9, -7.8);
  avionicsGroup.add(radome, navLight);
  avionicsGroup.visible = false;
  heliAirframe.add(avionicsGroup);

  // Dynamic Part 2: Twin external kerosene fuel pods
  const fuelGroup = new THREE.Group();
  for (const xOff of [-1.55, 1.55]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.8, 12), mats.hazardStripe);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(xOff, 1.5, 0.3);
    fuelGroup.add(pod);
  }
  fuelGroup.visible = false;
  heliAirframe.add(fuelGroup);
  group.add(heliAirframe);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 4.2, 9.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 2.0, 0);
  hitProxy.userData = { interactId: 'escape_helicopter', kind: 'escape', escapeMode: 'helicopter' };
  group.add(hitProxy);

  return {
    group,
    fallbackShell,
    partMeshes: [rotorGroup, avionicsGroup, fuelGroup],
    beaconMat,
    rotor: rotorGroup,
    heliAirframe,
    hitProxy,
  };
}

/**
 * Escape Vehicle 3: Secret Underground Railway Bunker Portal & Armored Draisine Railcar
 */
export function buildUndergroundRailway(mats: MaterialLibrary): EscapeVehicleVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 4.8);

  // Heavy concrete arched bunker entrance frame
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.2, 4.5), mats.concrete);
  leftPillar.position.set(-3.4, 2.6, -2.5);
  leftPillar.castShadow = true;
  const rightPillar = leftPillar.clone();
  rightPillar.position.x = 3.4;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.8, 4.6), mats.concreteDark);
  lintel.position.set(0, 5.8, -2.5);
  lintel.castShadow = true;
  const warningHeader = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.42, 4.7), mats.hazardStripe);
  warningHeader.position.set(0, 4.85, -2.5);
  group.add(leftPillar, rightPillar, lintel, warningHeader);

  // Dark recessed subterranean blast door
  const blastDoor = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.4, 0.5), mats.darkSteel);
  blastDoor.position.set(0, 2.2, -4.1);
  group.add(blastDoor);

  // Parallel steel railway tracks & wooden/concrete ties extending forward
  for (const xRail of [-0.9, 0.9]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 12.5), mats.darkSteel);
    rail.position.set(xRail, 0.1, 1.2);
    group.add(rail);
  }
  for (let z = -3.5; z <= 6.5; z += 1.0) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 0.26), mats.concreteDark);
    tie.position.set(0, 0.04, z);
    group.add(tie);
  }

  // Armored Motorized Locomotive / Draisine sitting on tracks (grouped for Tunnel D-4 ending cutscene acceleration)
  const railcarGroup = new THREE.Group();
  const fallbackShell = new THREE.Group();
  fallbackShell.name = 'fallback_railway_shell';
  const railcarBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 4.2), mats.darkSteel);
  railcarBase.position.set(0, 0.65, 2.2);
  railcarBase.castShadow = true;
  const railcarCab = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.65, 2.8), mats.rustMetal);
  railcarCab.position.set(0, 1.65, 2.1);
  railcarCab.castShadow = true;
  const railGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 0.12), mats.glassCanopy);
  railGlass.position.set(0, 1.95, 3.52);
  fallbackShell.add(railcarBase, railcarCab, railGlass);
  railcarGroup.add(fallbackShell);

  // Dynamic Part 0: Override terminal beacon
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x3ec2e0,
    emissive: 0x2299bb,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const overrideGroup = new THREE.Group();
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.6, 0.5), mats.darkSteel);
  terminal.position.set(-2.35, 0.8, 0.2);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), beaconMat);
  lamp.position.set(-2.35, 1.75, 0.2);
  overrideGroup.add(terminal, lamp);
  group.add(overrideGroup);

  // Dynamic Part 1: Copper Traction Drive Coil mounted on railcar roof
  const coilGroup = new THREE.Group();
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb86a3a, roughness: 0.3, metalness: 0.85 });
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 14), copperMat);
  coil.rotation.x = Math.PI / 2;
  coil.position.set(0, 2.75, 2.0);
  coilGroup.add(coil);
  coilGroup.visible = false;
  railcarGroup.add(coilGroup);
  group.add(railcarGroup);

  // Dynamic Part 2: Thermite breacher pack on blast door
  const chargeGroup = new THREE.Group();
  const chargeBox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.3), mats.hazardStripe);
  chargeBox.position.set(0, 1.8, -3.75);
  chargeGroup.add(chargeBox);
  chargeGroup.visible = false;
  group.add(chargeGroup);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 4.2, 8.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 2.0, 1.2);
  hitProxy.userData = { interactId: 'escape_railway', kind: 'escape', escapeMode: 'railway' };
  group.add(hitProxy);

  return {
    group,
    fallbackShell,
    partMeshes: [overrideGroup, coilGroup, chargeGroup],
    beaconMat,
    railcarGroup,
    blastDoor,
    hitProxy,
  };
}

/**
 * Asynchronously loads and mounts the real 3D GLB extraction vehicle model (Truck, Helicopter,
 * or Diesel Train Locomotive) from VEHICLE_MODEL_MANIFEST onto the EscapeVehicleVisual,
 * auto-normalizing orientation, real-world scale, ground seating, Chernobyl material grading,
 * and live spinning helicopter main/tail rotor references.
 */
export async function hydrateEscapeVehicleWithRealModel(
  mode: EscapeMode,
  visual: EscapeVehicleVisual,
  isSoftwareGl: boolean,
): Promise<boolean> {
  const spec = VEHICLE_MODEL_MANIFEST[mode];
  const gltf = await loadVehicleGltfCached(spec.url);
  if (!gltf) return false;

  const cloned = gltf.scene.clone(true);
  const tint = new THREE.Color(spec.tintHex);

  let foundMainRotor: THREE.Object3D | undefined;
  let foundTailRotor: THREE.Object3D | undefined;

  cloned.traverse((obj) => {
    if (mode === 'helicopter') {
      if (!foundMainRotor && /propell|main.*rotor/i.test(obj.name)) {
        foundMainRotor = obj;
      } else if (!foundTailRotor && /backrotor|tail.*rotor/i.test(obj.name)) {
        foundTailRotor = obj;
      }
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;

    const processMat = (m: THREE.Material): THREE.Material => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      if ('color' in mat && mat.color) {
        mat.color.multiply(tint);
      }
      if ('roughness' in mat) {
        mat.roughness = Math.max(spec.roughnessFloor, mat.roughness ?? 0.62);
      }
      if ('metalness' in mat) {
        mat.metalness = Math.min(0.65, mat.metalness ?? 0.25);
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

  // Auto-orient long axis along Z and seat flush on baseY
  const orientWrap = new THREE.Group();
  orientWrap.add(cloned);
  orientWrap.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(orientWrap);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  // If the model was authored X-forward (longer along X than Z), rotate 90° around Y so length aligns with Z
  if (rawSize.x > rawSize.z * 1.15) {
    cloned.rotation.y += Math.PI / 2;
  }
  if (spec.yawOffset) {
    cloned.rotation.y += spec.yawOffset;
  }

  orientWrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(orientWrap);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const longestHorizontal = Math.max(0.5, size.z, size.x);
  const scale = spec.targetLength / longestHorizontal;

  const realModelRoot = new THREE.Group();
  realModelRoot.name = `real_vehicle_${mode}`;
  orientWrap.scale.setScalar(scale);
  orientWrap.position.set(
    -center.x * scale,
    spec.baseY - box.min.y * scale,
    spec.zOffset - center.z * scale,
  );
  realModelRoot.add(orientWrap);

  // Mount inside the animated parent group (heliAirframe for liftoff, railcarGroup for Tunnel D-4 departure)
  const mountParent =
    mode === 'helicopter' && visual.heliAirframe
      ? visual.heliAirframe
      : mode === 'railway' && visual.railcarGroup
        ? visual.railcarGroup
        : visual.group;

  mountParent.add(realModelRoot);
  if (visual.fallbackShell) {
    visual.fallbackShell.visible = false;
  }
  if (foundMainRotor) {
    visual.rotor = foundMainRotor;
  }
  if (foundTailRotor) {
    visual.tailRotor = foundTailRotor;
  }
  visual.realModelRoot = realModelRoot;
  visual.modelLoaded = true;
  return true;
}

/**
 * Composite Anomaly Stalker Creature (2.6m tall gaunt irradiated predator)
 */
export interface StalkerVisual {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  torso: THREE.Object3D;
  coreMat: THREE.MeshStandardMaterial;
}

export function buildAnomalyStalker(mats: MaterialLibrary): StalkerVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.15);

  const fleshMat = new THREE.MeshStandardMaterial({
    color: 0x1e2123,
    roughness: 0.68,
    metalness: 0.18,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0x525754,
    roughness: 0.82,
    metalness: 0.08,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x62e8ff,
    emissive: 0x1fc4e8,
    emissiveIntensity: 2.8,
    roughness: 0.15,
  });

  // Articulated torso + hunch spine
  const torso = new THREE.Group();
  torso.position.set(0, 1.45, 0);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.35, 10), fleshMat);
  pelvis.position.y = -0.15;
  torso.add(pelvis);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.22, 0.82, 10), fleshMat);
  chest.position.set(0, 0.38, 0.08);
  chest.rotation.x = 0.24;
  chest.castShadow = true;
  torso.add(chest);

  // Ribcage plates & glowing Cherenkov core inside chest
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 1), coreMat);
  core.position.set(0, 0.42, 0.22);
  torso.add(core);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.28 - i * 0.02, 0.032, 6, 12, Math.PI * 1.4), boneMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0, 0.22 + i * 0.15, 0.12);
    torso.add(rib);
  }

  // Gaunt elongated head with pale glowing optics
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), fleshMat);
  head.scale.set(0.85, 1.25, 1.05);
  head.position.set(0, 0.96, 0.28);
  torso.add(head);

  for (const xEye of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), coreMat);
    eye.position.set(xEye, 0.98, 0.49);
    torso.add(eye);
  }

  // Elongated clawed arms
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.44, 0.72, 0.12);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.78, 8), fleshMat);
    upper.position.y = -0.36;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.85, 8), fleshMat);
    lower.position.set(0, -1.05, 0.18);
    lower.rotation.x = -0.35;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 6), boneMat);
    claw.rotation.x = Math.PI;
    claw.position.set(0, -1.52, 0.35);
    pivot.add(upper, lower, claw);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);
  group.add(torso);

  // Digitigrade legs
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 1.28, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.7, 8), fleshMat);
    thigh.position.set(0, -0.32, 0.08);
    thigh.rotation.x = -0.22;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.75, 8), fleshMat);
    shin.position.set(0, -0.92, -0.02);
    shin.rotation.x = 0.18;
    pivot.add(thigh, shin);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  return { group, leftLeg, rightLeg, leftArm, rightArm, torso, coreMat };
}

/**
 * Composite Soviet Hazmat Squadmate / Remote Multiplayer Operator
 */
export interface OperatorVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
}

export function buildHazmatOperator(mats: MaterialLibrary, accentHex: number): OperatorVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.7);

  const suitMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.84,
    metalness: 0.06,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: 0x202424,
    roughness: 0.65,
    metalness: 0.35,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x161818, roughness: 0.9, metalness: 0.1 });

  const bodyGroup = new THREE.Group();

  // Legs with armored knee-pads & heavy rubber decon boots
  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.86, 10), bootMat);
  leftLeg.position.set(-0.15, 0.43, 0);
  leftLeg.castShadow = true;
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.15;

  // Tapered hazmat jacket torso + tactical webbing belt
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.72, 10), suitMat);
  torso.scale.set(1.12, 1, 0.72);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.36), gearMat);
  belt.position.set(0, 0.88, 0);

  // Armored shoulder pauldrons & articulated arms
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), gearMat);
    shoulder.position.set(side * 0.33, 1.44, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.62, 8), suitMat);
    arm.position.set(side * 0.35, 1.14, 0.05);
    arm.rotation.x = -0.22;
    arm.castShadow = true;
    bodyGroup.add(shoulder, arm);
  }

  // Dual pressurized steel oxygen cylinders on backpack harness
  const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.12), gearMat);
  packFrame.position.set(0, 1.22, -0.22);
  for (const xTank of [-0.11, 0.11]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.52, 10), mats.darkSteel);
    tank.position.set(xTank, 1.24, -0.31);
    tank.castShadow = true;
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 8), mats.hazardStripe);
    valve.position.set(xTank, 1.52, -0.31);
    bodyGroup.add(tank, valve);
  }

  // Hooded gas-mask helmet, panoramic visor, and respirator filter canister
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.2, 10), suitMat);
  hood.position.set(0, 1.56, 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), gearMat);
  helmet.position.set(0, 1.72, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), mats.glassCanopy);
  visor.position.set(0, 1.73, 0.14);
  const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 10), mats.darkSteel);
  filter.rotation.x = Math.PI / 2;
  filter.position.set(0, 1.63, 0.21);

  const statusMat = new THREE.MeshStandardMaterial({
    color: 0x52d68a,
    emissive: 0x2fb368,
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });
  const shoulderBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), statusMat);
  shoulderBeacon.position.set(0.32, 1.56, -0.05);

  bodyGroup.add(leftLeg, rightLeg, torso, belt, packFrame, hood, helmet, visor, filter, shoulderBeacon);
  group.add(bodyGroup);

  return { group, bodyGroup, statusMat, leftLeg, rightLeg };
}

/**
 * Composite Supply Crate / Medical Locker Prop (lootable in world)
 */
export function buildLootCrate(
  mats: MaterialLibrary,
  id: string,
  kind: 'salvage' | 'medical',
): { group: THREE.Group; hitProxy: THREE.Mesh; indicatorMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.9);

  const boxMat = kind === 'medical'
    ? new THREE.MeshStandardMaterial({ color: 0xc2c6be, roughness: 0.55, metalness: 0.2 })
    : mats.rustMetal;

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.8), boxMat);
  base.position.y = 0.36;
  base.receiveShadow = true;
  group.add(base);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.86), mats.darkSteel);
  lid.position.y = 0.76;
  group.add(lid);

  const indicatorMat = new THREE.MeshStandardMaterial({
    color: kind === 'medical' ? 0xe0483e : 0xe3a832,
    emissive: kind === 'medical' ? 0xc43028 : 0xc48a1c,
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.88), indicatorMat);
  strip.position.y = 0.44;
  group.add(strip);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.4, 1.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.6;
  hitProxy.userData = { interactId: id, kind: 'loot', lootKind: kind };
  group.add(hitProxy);

  return { group, hitProxy, indicatorMat };
}

/**
 * Composite Sodium Industrial Floodlight Pylon
 */
export function buildFloodlightPylon(mats: MaterialLibrary): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.6, 8), mats.concreteDark);
  base.position.y = 0.3;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 9.2, 8), mats.darkSteel);
  pole.position.y = 4.8;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.18), mats.darkSteel);
  arm.position.set(0.7, 9.2, 0);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.45), mats.rustMetal);
  housing.position.set(1.35, 9.05, 0);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffc670,
    emissive: 0xffa638,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.32), bulbMat);
  bulb.position.set(1.35, 8.91, 0);
  group.add(base, pole, arm, housing, bulb);
  mergeStaticMeshesByMaterial(group);
  return { group, bulbMat };
}

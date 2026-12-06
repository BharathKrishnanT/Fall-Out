import * as THREE from 'three';
import type { ToolId } from '../types';
import type { MaterialLibrary } from './textures';
import { addContactShadow } from './models';

export interface ChainedBoxVisual {
  group: THREE.Group;
  lidPivot: THREE.Group;
  lockGroup: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
}

/**
 * Heavy Chained Steel Supply Box (9-part composite model) — requires Bolt Cutters to open.
 * Padlock & chains pop off when cut, and the hinged lid swings open to reveal interior salvage.
 */
export function buildChainedSupplyBox(mats: MaterialLibrary, id: string): ChainedBoxVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.0);

  const oliveSteel = new THREE.MeshStandardMaterial({
    color: 0x3b4437,
    roughness: 0.68,
    metalness: 0.45,
    bumpMap: mats.bumpMap,
    bumpScale: 0.025,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x202326,
    roughness: 0.45,
    metalness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd49b2a,
    emissive: 0x7c530c,
    emissiveIntensity: 0.55,
    roughness: 0.32,
    metalness: 0.85,
  });

  // Hollow-rimmed box walls so interior salvage is visible when lid opens
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.82), oliveSteel);
  floor.position.y = 0.06;
  const backW = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.62, 0.08), oliveSteel);
  backW.position.set(0, 0.4, -0.37);
  backW.castShadow = true;
  const frontW = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.62, 0.08), oliveSteel);
  frontW.position.set(0, 0.4, 0.37);
  frontW.castShadow = true;
  const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.7), oliveSteel);
  leftW.position.set(-0.57, 0.4, 0);
  const rightW = leftW.clone();
  rightW.position.x = 0.57;
  group.add(floor, backW, frontW, leftW, rightW);

  // Corner reinforcement steel ribs + hazard strip
  for (const sx of [-0.6, 0.6]) {
    for (const sz of [-0.4, 0.4]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), mats.darkSteel);
      corner.position.set(sx, 0.38, sz);
      group.add(corner);
    }
  }
  const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.04), mats.hazardStripe);
  frontStripe.position.set(0, 0.22, 0.42);
  group.add(frontStripe);

  // Interior salvage bundles sitting inside the chest
  const packMat = new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.4, metalness: 0.72 });
  const cellMat = new THREE.MeshStandardMaterial({
    color: 0x38b6d4,
    emissive: 0x155d70,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.5,
  });
  const innerPack1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.46), packMat);
  innerPack1.position.set(-0.24, 0.24, 0);
  const innerPack2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.38), cellMat);
  innerPack2.position.set(0.24, 0.26, 0.02);
  group.add(innerPack1, innerPack2);

  // Hinged Lid Pivot (rotates back smoothly when unlocked)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.72, -0.41);
  const lidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.14, 0.88), mats.darkSteel);
  lidPlate.position.set(0, 0.07, 0.41);
  lidPlate.castShadow = true;
  const lidHandle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.08), mats.rustMetal);
  lidHandle.position.set(0, 0.16, 0.72);
  lidPivot.add(lidPlate, lidHandle);
  group.add(lidPivot);

  // Heavy Chain Straps & Brass Padlock (removed once cut with Bolt Cutters)
  const lockGroup = new THREE.Group();
  for (const xStrap of [-0.34, 0.34]) {
    const chainBand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.94), chainMat);
    chainBand.position.set(xStrap, 0.44, 0);
    lockGroup.add(chainBand);
  }
  const hasp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.06), mats.darkSteel);
  hasp.position.set(0, 0.64, 0.44);
  const padlockBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.1), brassMat);
  padlockBody.position.set(0, 0.5, 0.48);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 12, Math.PI), chainMat);
  shackle.position.set(0, 0.61, 0.48);
  lockGroup.add(hasp, padlockBody, shackle);
  group.add(lockGroup);

  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0xe6a12e,
    emissive: 0xd4831a,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const statusTag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), indicatorMat);
  statusTag.position.set(0.45, 0.62, 0.43);
  group.add(statusTag);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 1.35, 1.35),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.55;
  hitProxy.userData = { interactId: id, kind: 'locked_box' };
  group.add(hitProxy);

  return { group, lidPivot, lockGroup, indicatorMat, hitProxy };
}

export interface ArmoredSafeVisual {
  group: THREE.Group;
  doorPivot: THREE.Group;
  wheelMesh: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
}

/**
 * Heavy Soviet Armored Vault Safe (10-part composite model) — requires Plasma Cutter to breach.
 * Spoked chrome vault wheel spins and thick steel door swings open to reveal rare extraction stash.
 */
export function buildArmoredVaultSafe(mats: MaterialLibrary, id: string): ArmoredSafeVisual {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.05);

  const vaultSteel = new THREE.MeshStandardMaterial({
    color: 0x262c30,
    roughness: 0.48,
    metalness: 0.78,
    bumpMap: mats.bumpMap,
    bumpScale: 0.02,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xb9c2c7,
    roughness: 0.22,
    metalness: 0.92,
  });

  // Heavy concrete base plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 1.08), mats.concreteDark);
  plinth.position.y = 0.07;
  group.add(plinth);

  // Hollow vault shell (top, bottom, back, left, right walls + interior steel shelf)
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 1.0), vaultSteel);
  bottom.position.set(0, 0.19, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.02), vaultSteel);
  top.position.set(0, 1.46, 0);
  top.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.32, 0.12), vaultSteel);
  back.position.set(0, 0.82, -0.44);
  back.castShadow = true;
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.32, 1.0), vaultSteel);
  left.position.set(-0.52, 0.82, 0);
  left.castShadow = true;
  const right = left.clone();
  right.position.x = 0.52;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.76), mats.darkSteel);
  shelf.position.set(0, 0.82, -0.06);
  group.add(bottom, top, back, left, right, shelf);

  // Rare high-value items sitting on the inner shelves
  const glowCoreMat = new THREE.MeshStandardMaterial({
    color: 0x3ec2e0,
    emissive: 0x1c94b0,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.6,
  });
  const medWhite = new THREE.MeshStandardMaterial({ color: 0xd9ddd6, roughness: 0.5, metalness: 0.15 });
  const upperItem = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.34), glowCoreMat);
  upperItem.position.set(-0.1, 0.97, -0.05);
  const lowerItem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.36), medWhite);
  lowerItem.position.set(0.12, 0.36, -0.05);
  const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.38), mats.chimneyRed);
  lowerBand.position.set(0.12, 0.36, -0.05);
  group.add(upperItem, lowerItem, lowerBand);

  // Hinged Armored Vault Door Pivot on front-left edge
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.5, 0.82, 0.48);

  const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.24, 0.14), vaultSteel);
  doorSlab.position.set(0.51, 0, 0);
  doorSlab.castShadow = true;
  doorPivot.add(doorSlab);

  // External hinge barrels on left edge
  for (const hy of [-0.38, 0.38]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10), chromeMat);
    hinge.position.set(0.0, hy, 0.07);
    doorPivot.add(hinge);
  }

  // Locking steel bolts visible along the opening right edge
  for (const by of [-0.32, 0, 0.32]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 8), chromeMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(1.02, by, -0.02);
    doorPivot.add(bolt);
  }

  // Rotating 4-spoke chrome combination wheel
  const wheelMesh = new THREE.Group();
  wheelMesh.position.set(0.56, 0.02, 0.12);
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.026, 8, 18), chromeMat);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10), chromeMat);
  hub.rotation.x = Math.PI / 2;
  wheelMesh.add(wheelRing, hub);
  for (let s = 0; s < 4; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6), chromeMat);
    spoke.rotation.z = (s * Math.PI) / 4;
    wheelMesh.add(spoke);
  }
  doorPivot.add(wheelMesh);

  // Combination dial + red/green status lock indicator
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), chromeMat);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.56, 0.34, 0.09);
  doorPivot.add(dial);

  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0xe64538,
    emissive: 0xd6281c,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), indicatorMat);
  led.position.set(0.84, 0.44, 0.09);
  doorPivot.add(led);

  const hazardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.1, 0.03), mats.hazardStripe);
  hazardTrim.position.set(0.51, -0.48, 0.08);
  doorPivot.add(hazardTrim);

  group.add(doorPivot);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.85, 1.5),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.85;
  hitProxy.userData = { interactId: id, kind: 'locked_safe' };
  group.add(hitProxy);

  return { group, doorPivot, wheelMesh, indicatorMat, hitProxy };
}

export interface ToolPickupVisual {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  glowMat: THREE.MeshStandardMaterial;
}

/**
 * Recognizable 3D Breaching Tool Pickup resting on an indoor workbench:
 * - bolt_cutters: Dual red-handled forged steel bolt shears
 * - plasma_cutter: Industrial amber plasma generator + canister + torch nozzle
 */
export function buildToolPickup(mats: MaterialLibrary, id: string, toolId: ToolId): ToolPickupVisual {
  const group = new THREE.Group();

  const glowMat = new THREE.MeshStandardMaterial({
    color: toolId === 'bolt_cutters' ? 0xf0a830 : 0x4ad8f5,
    emissive: toolId === 'bolt_cutters' ? 0xd47d14 : 0x19a3c4,
    emissiveIntensity: 1.9,
    roughness: 0.25,
  });

  // Subtle steel tool tray underneath so it pops clearly on dark workbenches
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.04, 0.54), mats.darkSteel);
  tray.position.y = 0.02;
  const beaconTrim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.025, 0.04), glowMat);
  beaconTrim.position.set(0, 0.045, 0.25);
  group.add(tray, beaconTrim);

  if (toolId === 'bolt_cutters') {
    const redGrip = new THREE.MeshStandardMaterial({ color: 0xc22b23, roughness: 0.55, metalness: 0.1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x899299, roughness: 0.32, metalness: 0.88 });

    // Dual splayed handles
    for (const side of [-1, 1]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.48, 8), mats.darkSteel);
      shaft.rotation.z = Math.PI / 2;
      shaft.rotation.y = side * 0.14;
      shaft.position.set(-0.14, 0.09, side * 0.075);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 8), redGrip);
      grip.rotation.z = Math.PI / 2;
      grip.rotation.y = side * 0.14;
      grip.position.set(-0.28, 0.09, side * 0.095);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.065), steelMat);
      jaw.rotation.y = -side * 0.18;
      jaw.position.set(0.24, 0.09, side * 0.032);
      group.add(shaft, grip, jaw);
    }
    const hingePlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.15), steelMat);
    hingePlate.position.set(0.12, 0.09, 0);
    group.add(hingePlate);
  } else {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd49b2a, roughness: 0.42, metalness: 0.55 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc97b42, roughness: 0.3, metalness: 0.85 });

    const unit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.26), bodyMat);
    unit.position.set(-0.12, 0.18, 0);
    unit.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.04), mats.darkSteel);
    handle.position.set(-0.12, 0.35, 0);
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 10), mats.darkSteel);
    canister.position.set(-0.16, 0.2, -0.18);
    const torchGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.24, 8), mats.darkSteel);
    torchGrip.rotation.z = Math.PI / 2;
    torchGrip.position.set(0.22, 0.12, 0.06);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.1, 8), copperMat);
    nozzle.rotation.z = -Math.PI / 2;
    nozzle.position.set(0.36, 0.12, 0.06);
    const arcTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glowMat);
    arcTip.position.set(0.42, 0.12, 0.06);
    group.add(unit, handle, canister, torchGrip, nozzle, arcTip);
  }

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.9, 0.95),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.26;
  hitProxy.userData = { interactId: id, kind: 'tool_pickup', toolId };
  group.add(hitProxy);

  return { group, hitProxy, glowMat };
}

export interface IndoorItemVisual {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  indicatorMat: THREE.MeshStandardMaterial;
}

/**
 * Loose scavenging items resting on desks, benches, and shelves inside buildings.
 */
export function buildIndoorItemPickup(
  mats: MaterialLibrary,
  id: string,
  itemKind: 'med_case' | 'iodine_pack' | 'tech_salvage',
): IndoorItemVisual {
  const group = new THREE.Group();

  const indicatorMat = new THREE.MeshStandardMaterial({
    color: itemKind === 'med_case' ? 0xef5348 : itemKind === 'iodine_pack' ? 0x52d68a : 0xd49b2a,
    emissive: itemKind === 'med_case' ? 0xb5241b : itemKind === 'iodine_pack' ? 0x1e9453 : 0xa36d12,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  if (itemKind === 'med_case') {
    const caseMat = new THREE.MeshStandardMaterial({ color: 0xd4d8d0, roughness: 0.45, metalness: 0.18 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.34), caseMat);
    box.position.y = 0.09;
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.05), indicatorMat);
    cross1.position.y = 0.19;
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.16), indicatorMat);
    cross2.position.y = 0.19;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), mats.darkSteel);
    handle.position.set(0, 0.1, 0.19);
    group.add(box, cross1, cross2, handle);
  } else if (itemKind === 'iodine_pack') {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.28), mats.darkSteel);
    tray.position.y = 0.02;
    group.add(tray);
    for (const bx of [-0.11, 0, 0.11]) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.18, 10), indicatorMat);
      bottle.position.set(bx, 0.12, 0);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 8), mats.darkSteel);
      cap.position.set(bx, 0.22, 0);
      group.add(bottle, cap);
    }
  } else {
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc2713a, roughness: 0.32, metalness: 0.82 });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0x265e3b, roughness: 0.48, metalness: 0.35 });
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 12), copperMat);
    spool.position.set(-0.14, 0.09, 0);
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.22), pcbMat);
    pcb.position.set(0.14, 0.02, 0.04);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.08), indicatorMat);
    chip.position.set(0.14, 0.06, 0.04);
    group.add(spool, pcb, chip);
  }

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.75, 0.85),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.22;
  hitProxy.userData = { interactId: id, kind: 'indoor_item' };
  group.add(hitProxy);

  return { group, hitProxy, indicatorMat };
}

/**
 * Pushable JoltPhysics Rigid-Body Props (industrial chemical barrels, wooden/steel cargo crates & concrete rubble blocks)
 */
export function buildDynamicPhysicsProp(
  mats: MaterialLibrary,
  kind: 'barrel' | 'crate' | 'rubble',
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'barrel') {
    const drumMat = new THREE.MeshStandardMaterial({
      color: 0x733a27,
      roughness: 0.62,
      metalness: 0.48,
      bumpMap: mats.bumpMap,
      bumpScale: 0.02,
    });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.96, 14), drumMat);
    drum.position.y = 0.48;
    drum.castShadow = true;
    drum.receiveShadow = true;
    const bandTop = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.025, 6, 16), mats.darkSteel);
    bandTop.rotation.x = Math.PI / 2;
    bandTop.position.y = 0.74;
    const bandBot = bandTop.clone();
    bandBot.position.y = 0.24;
    const hazard = new THREE.Mesh(new THREE.CylinderGeometry(0.346, 0.346, 0.16, 14), mats.hazardStripe);
    hazard.position.y = 0.48;
    group.add(drum, bandTop, bandBot, hazard);
  } else if (kind === 'rubble') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.56), mats.concreteDark);
    slab.position.y = 0.22;
    slab.castShadow = true;
    slab.receiveShadow = true;
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.38), mats.concrete);
    chunk.position.set(0.06, 0.48, -0.04);
    chunk.rotation.y = 0.28;
    const rebar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.88, 6), mats.rustMetal);
    rebar1.rotation.z = Math.PI / 2 + 0.14;
    rebar1.position.set(0.08, 0.24, 0.16);
    const rebar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.72, 6), mats.rustMetal);
    rebar2.rotation.z = Math.PI / 2 - 0.18;
    rebar2.position.set(-0.08, 0.3, -0.14);
    group.add(slab, chunk, rebar1, rebar2);
  } else {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x69543c,
      roughness: 0.86,
      metalness: 0.08,
      bumpMap: mats.bumpMap,
      bumpScale: 0.03,
    });
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), woodMat);
    core.position.y = 0.39;
    core.castShadow = true;
    core.receiveShadow = true;
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.84), mats.darkSteel);
    frameTop.position.y = 0.76;
    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.84), mats.darkSteel);
    frameBot.position.y = 0.045;
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.82), mats.rustMetal);
    diag.position.y = 0.39;
    group.add(core, frameTop, frameBot, diag);
  }

  return group;
}

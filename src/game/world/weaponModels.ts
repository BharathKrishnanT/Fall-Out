import * as THREE from 'three';
import type { FirearmId } from '../types';

export interface WeaponViewmodelRig {
  root: THREE.Group;
  models: Record<FirearmId, THREE.Group>;
  muzzleFlashMesh: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  muzzleAnchor: THREE.Object3D;
}

function makeWeaponMaterials() {
  const bluedSteel = new THREE.MeshStandardMaterial({
    color: 0x262b30,
    roughness: 0.34,
    metalness: 0.86,
  });
  const parkerizedSteel = new THREE.MeshStandardMaterial({
    color: 0x3b4045,
    roughness: 0.56,
    metalness: 0.72,
  });
  const bakelite = new THREE.MeshStandardMaterial({
    color: 0x8b3a22,
    roughness: 0.48,
    metalness: 0.08,
  });
  const walnut = new THREE.MeshStandardMaterial({
    color: 0x5c3620,
    roughness: 0.72,
    metalness: 0.04,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    roughness: 0.28,
    metalness: 0.9,
  });
  const tritium = new THREE.MeshStandardMaterial({
    color: 0x52f29b,
    emissive: 0x22c55e,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  return { bluedSteel, parkerizedSteel, bakelite, walnut, brass, tritium };
}

function buildMakarovModel(mats: ReturnType<typeof makeWeaponMaterials>): THREE.Group {
  const g = new THREE.Group();
  // Slide (Primary silhouette)
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.22), mats.bluedSteel);
  slide.position.set(0, 0.024, -0.02);
  g.add(slide);

  // Lower frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.17), mats.parkerizedSteel);
  frame.position.set(0, -0.004, 0.0);
  g.add(frame);

  // Barrel tip
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 10), mats.parkerizedSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.022, -0.14);
  g.add(barrel);

  // Bakelite angled pistol grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.056), mats.bakelite);
  grip.position.set(0, -0.06, 0.055);
  grip.rotation.x = 0.22;
  g.add(grip);

  // Trigger guard + trigger
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.048), mats.bluedSteel);
  guard.position.set(0, -0.028, 0.006);
  g.add(guard);

  // Rear & front glowing tritium sights
  const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008, 0.008), mats.tritium);
  rearL.position.set(-0.011, 0.048, 0.075);
  const rearR = rearL.clone();
  rearR.position.x = 0.011;
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.01, 0.008), mats.brass);
  frontSight.position.set(0, 0.049, -0.115);
  g.add(rearL, rearR, frontSight);

  g.userData.muzzleLocal = new THREE.Vector3(0, 0.024, -0.18);
  return g;
}

function buildToz34Model(mats: ReturnType<typeof makeWeaponMaterials>): THREE.Group {
  const g = new THREE.Group();
  // Over-under twin barrels (Primary silhouette)
  const topBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 12), mats.bluedSteel);
  topBarrel.rotation.x = Math.PI / 2;
  topBarrel.position.set(0, 0.03, -0.25);
  const botBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.55, 12), mats.bluedSteel);
  botBarrel.rotation.x = Math.PI / 2;
  botBarrel.position.set(0, 0.002, -0.245);
  g.add(topBarrel, botBarrel);

  // Ventilated sighting rib
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.52), mats.parkerizedSteel);
  rib.position.set(0, 0.046, -0.24);
  g.add(rib);

  // Brass bead sight
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 8), mats.brass);
  bead.position.set(0, 0.053, -0.51);
  g.add(bead);

  // Break-action steel receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.062, 0.14), mats.parkerizedSteel);
  receiver.position.set(0, 0.008, 0.075);
  g.add(receiver);

  // Walnut forend + buttstock
  const forend = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.042, 0.23), mats.walnut);
  forend.position.set(0, -0.012, -0.12);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.088, 0.24), mats.walnut);
  stock.position.set(0, -0.042, 0.23);
  stock.rotation.x = 0.16;
  g.add(forend, stock);

  // Break lever accent
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.055), mats.brass);
  lever.position.set(0, 0.042, 0.09);
  g.add(lever);

  g.userData.muzzleLocal = new THREE.Vector3(0, 0.022, -0.55);
  return g;
}

function buildAks74uModel(mats: ReturnType<typeof makeWeaponMaterials>): THREE.Group {
  const g = new THREE.Group();
  // Stamped steel receiver + dust cover
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.068, 0.26), mats.bluedSteel);
  receiver.position.set(0, 0.01, 0.0);
  const dustCover = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.022, 0.23), mats.parkerizedSteel);
  dustCover.position.set(0, 0.048, 0.01);
  g.add(receiver, dustCover);

  // Wooden Krinkov handguard + gas tube
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.14), mats.walnut);
  handguard.position.set(0, 0.014, -0.19);
  const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 10), mats.parkerizedSteel);
  gasTube.rotation.x = Math.PI / 2;
  gasTube.position.set(0, 0.044, -0.19);
  g.add(handguard, gasTube);

  // Short barrel + signature conical Krinkov muzzle booster
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 10), mats.bluedSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.016, -0.32);
  const booster = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.065, 10), mats.parkerizedSteel);
  booster.rotation.x = Math.PI / 2;
  booster.position.set(0, 0.016, -0.4);
  g.add(barrel, booster);

  // Curved Bakelite 5.45mm magazine
  const magUpper = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.058), mats.bakelite);
  magUpper.position.set(0, -0.072, -0.055);
  magUpper.rotation.x = -0.14;
  const magLower = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.095, 0.056), mats.bakelite);
  magLower.position.set(0, -0.155, -0.078);
  magLower.rotation.x = -0.34;
  g.add(magUpper, magLower);

  // Pistol grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.048), mats.bakelite);
  grip.position.set(0, -0.068, 0.08);
  grip.rotation.x = 0.26;
  g.add(grip);

  // Hooded front sight + rear glowing tritium notch
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.032, 0.016), mats.bluedSteel);
  frontPost.position.set(0, 0.052, -0.29);
  const rearGlow = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.008), mats.tritium);
  rearGlow.position.set(0, 0.064, 0.09);
  g.add(frontPost, rearGlow);

  g.userData.muzzleLocal = new THREE.Vector3(0, 0.018, -0.46);
  return g;
}

/**
 * Builds the first-person Soviet firearms viewmodel rig attached to the FPS camera.
 * Uses composite multi-part PBR groups with zero external asset dependencies.
 */
export function buildWeaponViewmodelRig(): WeaponViewmodelRig {
  const mats = makeWeaponMaterials();
  const root = new THREE.Group();
  root.position.set(0.24, -0.23, -0.44);
  root.visible = false;

  const models: Record<FirearmId, THREE.Group> = {
    makarov_pm: buildMakarovModel(mats),
    toz34_shotgun: buildToz34Model(mats),
    aks74u_carbine: buildAks74uModel(mats),
  };

  for (const id of Object.keys(models) as FirearmId[]) {
    models[id].visible = false;
    root.add(models[id]);
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.02, -0.4);
  root.add(muzzleAnchor);

  const flashGeo = new THREE.OctahedronGeometry(0.075, 0);
  flashGeo.scale(1.15, 1.15, 2.2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27d,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlashMesh.visible = false;
  muzzleAnchor.add(muzzleFlashMesh);

  const muzzleLight = new THREE.PointLight(0xffb85c, 0, 12, 1.8);
  muzzleAnchor.add(muzzleLight);

  return { root, models, muzzleFlashMesh, muzzleLight, muzzleAnchor };
}

/**
 * Builds a grounded miniature Soviet firearm + ammo pouch display prop mounted
 * inside an unlooted steel locker so players visibly spot weapons inside lockers.
 */
export function buildLockerWeaponProp(weaponId: FirearmId): THREE.Group {
  const mats = makeWeaponMaterials();
  const group = new THREE.Group();
  const gun =
    weaponId === 'makarov_pm'
      ? buildMakarovModel(mats)
      : weaponId === 'toz34_shotgun'
        ? buildToz34Model(mats)
        : buildAks74uModel(mats);
  gun.scale.setScalar(1.25);
  gun.rotation.set(Math.PI / 2, 0.2, 0.15);
  gun.position.set(-0.08, 1.15, 0.1);
  group.add(gun);

  // Brass-stamped Soviet ammo crate/pouch on the locker shelf
  const ammoBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x455033, roughness: 0.72, metalness: 0.3 }),
  );
  ammoBox.position.set(0.16, 0.72, 0.12);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.03, 0.19), mats.brass);
  stripe.position.set(0.16, 0.74, 0.12);
  group.add(ammoBox, stripe);

  return group;
}

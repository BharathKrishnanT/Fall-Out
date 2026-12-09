import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Terrain3DStorage } from './terrain3d';
import type { InteriorPlacementAnchor } from './buildings';
import type { PhysicsObstacle } from './physicsAndAi';

export type ImportedAssetId =
  | 'concrete_road_barrier'
  | 'concrete_road_barrier_02'
  | 'barrel_01'
  | 'barrel_03'
  | 'ammo_box'
  | 'caged_hanging_light'
  | 'dead_tree_trunk'
  | 'dead_tree_trunk_02'
  | 'covered_car'
  | 'barrel_stove'
  | 'lantern_01'
  | 'crowbar_01'
  | 'desk_lamp_arm_01'
  | 'drawer_cabinet'
  | 'cement_bag'
  | 'old_drill_press'
  | 'bench_vice_01'
  | 'metal_tool_chest'
  | 'metal_toolbox'
  | 'adjustable_wrench'
  | 'metal_jerrycan_green'
  | 'medical_box'
  | 'old_military_crate';

export interface ImportedAssetSpec {
  id: ImportedAssetId;
  label: string;
  url: string;
  targetHeight: number;
  tintHex: number;
  roughnessBoost: number;
  envIntensity: number;
  castShadow: boolean;
  /** Default half-extents for JoltPhysics static collider (if solid) */
  colliderHalfExtents?: [number, number, number];
}

export const IMPORTED_ASSET_MANIFEST: Record<ImportedAssetId, ImportedAssetSpec> = {
  concrete_road_barrier: {
    id: 'concrete_road_barrier',
    label: 'Concrete Road Barrier',
    url: '/assets/models/concrete_road_barrier/concrete_road_barrier_1k.gltf',
    targetHeight: 1.05,
    tintHex: 0xd0d4cf,
    roughnessBoost: 0.08,
    envIntensity: 0.85,
    castShadow: true,
    colliderHalfExtents: [1.35, 0.52, 0.42],
  },
  concrete_road_barrier_02: {
    id: 'concrete_road_barrier_02',
    label: 'Heavy Checkpoint Barrier',
    url: '/assets/models/concrete_road_barrier_02/concrete_road_barrier_02_1k.gltf',
    targetHeight: 1.12,
    tintHex: 0xc8cdc7,
    roughnessBoost: 0.1,
    envIntensity: 0.82,
    castShadow: true,
    colliderHalfExtents: [1.4, 0.56, 0.44],
  },
  barrel_01: {
    id: 'barrel_01',
    label: 'Industrial Steel Barrel',
    url: '/assets/models/Barrel_01/Barrel_01_1k.gltf',
    targetHeight: 0.96,
    tintHex: 0xc8c2b8,
    roughnessBoost: 0.04,
    envIntensity: 1.05,
    castShadow: false,
    colliderHalfExtents: [0.34, 0.48, 0.34],
  },
  barrel_03: {
    id: 'barrel_03',
    label: 'Corroded Isotope Drum',
    url: '/assets/models/barrel_03/barrel_03_1k.gltf',
    targetHeight: 0.98,
    tintHex: 0xc6bcb0,
    roughnessBoost: 0.06,
    envIntensity: 1.0,
    castShadow: false,
    colliderHalfExtents: [0.35, 0.49, 0.35],
  },
  ammo_box: {
    id: 'ammo_box',
    label: 'Military Supply Case',
    url: '/assets/models/ammo_box/ammo_box_1k.gltf',
    targetHeight: 0.44,
    tintHex: 0xcfd4c8,
    roughnessBoost: 0.05,
    envIntensity: 1.0,
    castShadow: false,
  },
  caged_hanging_light: {
    id: 'caged_hanging_light',
    label: 'Industrial Caged Bunker Lamp',
    url: '/assets/models/caged_hanging_light/caged_hanging_light_1k.gltf',
    targetHeight: 0.58,
    tintHex: 0xdad8d2,
    roughnessBoost: 0.0,
    envIntensity: 1.15,
    castShadow: false,
  },
  dead_tree_trunk: {
    id: 'dead_tree_trunk',
    label: 'Red Forest Dead Trunk',
    url: '/assets/models/dead_tree_trunk/dead_tree_trunk_1k.gltf',
    targetHeight: 5.4,
    tintHex: 0xa99e90,
    roughnessBoost: 0.12,
    envIntensity: 0.72,
    castShadow: true,
    colliderHalfExtents: [0.55, 2.4, 0.55],
  },
  dead_tree_trunk_02: {
    id: 'dead_tree_trunk_02',
    label: 'Irradiated Pine Snag',
    url: '/assets/models/dead_tree_trunk_02/dead_tree_trunk_02_1k.gltf',
    targetHeight: 4.8,
    tintHex: 0x9f9385,
    roughnessBoost: 0.14,
    envIntensity: 0.7,
    castShadow: true,
    colliderHalfExtents: [0.5, 2.2, 0.5],
  },
  covered_car: {
    id: 'covered_car',
    label: 'Abandoned Evac Vehicle',
    url: '/assets/models/covered_car/covered_car_1k.gltf',
    targetHeight: 1.62,
    tintHex: 0xc2c5be,
    roughnessBoost: 0.08,
    envIntensity: 0.92,
    castShadow: true,
    colliderHalfExtents: [2.2, 0.82, 1.05],
  },
  barrel_stove: {
    id: 'barrel_stove',
    label: 'Liquidator Bunker Stove',
    url: '/assets/models/barrel_stove/barrel_stove_1k.gltf',
    targetHeight: 1.48,
    tintHex: 0xc8c0b6,
    roughnessBoost: 0.04,
    envIntensity: 1.0,
    castShadow: false,
    colliderHalfExtents: [0.42, 0.74, 0.42],
  },
  lantern_01: {
    id: 'lantern_01',
    label: 'Emergency Zone Lantern',
    url: '/assets/models/Lantern_01/Lantern_01_1k.gltf',
    targetHeight: 0.46,
    tintHex: 0xded6c8,
    roughnessBoost: 0.0,
    envIntensity: 1.15,
    castShadow: false,
  },
  crowbar_01: {
    id: 'crowbar_01',
    label: 'Soviet Breaching Crowbar',
    url: '/assets/models/crowbar_01/crowbar_01_1k.gltf',
    targetHeight: 0.22,
    tintHex: 0xd0ccc6,
    roughnessBoost: 0.02,
    envIntensity: 1.1,
    castShadow: false,
  },
  desk_lamp_arm_01: {
    id: 'desk_lamp_arm_01',
    label: 'Control Room Desk Lamp',
    url: '/assets/models/desk_lamp_arm_01/desk_lamp_arm_01_1k.gltf',
    targetHeight: 0.54,
    tintHex: 0xd6d4ce,
    roughnessBoost: 0.04,
    envIntensity: 1.08,
    castShadow: false,
  },
  drawer_cabinet: {
    id: 'drawer_cabinet',
    label: 'Soviet Archive Cabinet',
    url: '/assets/models/drawer_cabinet/drawer_cabinet_1k.gltf',
    targetHeight: 1.38,
    tintHex: 0xc2c7c0,
    roughnessBoost: 0.06,
    envIntensity: 0.92,
    castShadow: false,
    colliderHalfExtents: [0.44, 0.69, 0.34],
  },
  cement_bag: {
    id: 'cement_bag',
    label: 'Boron Sandbag Sack',
    url: '/assets/models/cement_bag/cement_bag_1k.gltf',
    targetHeight: 0.36,
    tintHex: 0xc7c3b8,
    roughnessBoost: 0.14,
    envIntensity: 0.78,
    castShadow: false,
  },
  old_drill_press: {
    id: 'old_drill_press',
    label: 'Workshop Standing Drill Press',
    url: '/assets/models/old_drill_press/old_drill_press_1k.gltf',
    targetHeight: 1.72,
    tintHex: 0xc4cbc6,
    roughnessBoost: 0.05,
    envIntensity: 1.02,
    castShadow: false,
    colliderHalfExtents: [0.36, 0.86, 0.36],
  },
  bench_vice_01: {
    id: 'bench_vice_01',
    label: 'Heavy Cast-Iron Bench Vice',
    url: '/assets/models/bench_vice_01/bench_vice_01_1k.gltf',
    targetHeight: 0.24,
    tintHex: 0xc8ced0,
    roughnessBoost: 0.04,
    envIntensity: 1.1,
    castShadow: false,
  },
  metal_tool_chest: {
    id: 'metal_tool_chest',
    label: 'Rolling Industrial Tool Chest',
    url: '/assets/models/metal_tool_chest/metal_tool_chest_1k.gltf',
    targetHeight: 1.12,
    tintHex: 0xc2b8b2,
    roughnessBoost: 0.06,
    envIntensity: 1.0,
    castShadow: false,
    colliderHalfExtents: [0.46, 0.56, 0.32],
  },
  metal_toolbox: {
    id: 'metal_toolbox',
    label: 'Spare-Parts Steel Toolbox',
    url: '/assets/models/metal_toolbox/metal_toolbox_1k.gltf',
    targetHeight: 0.26,
    tintHex: 0xcac6be,
    roughnessBoost: 0.04,
    envIntensity: 1.05,
    castShadow: false,
  },
  adjustable_wrench: {
    id: 'adjustable_wrench',
    label: 'Forged Steel Wrench',
    url: '/assets/models/adjustable_wrench/adjustable_wrench_1k.gltf',
    targetHeight: 0.06,
    tintHex: 0xd4d8dc,
    roughnessBoost: 0.0,
    envIntensity: 1.18,
    castShadow: false,
  },
  metal_jerrycan_green: {
    id: 'metal_jerrycan_green',
    label: 'Pressurized Fuel Jerrycan',
    url: '/assets/models/metal_jerrycan_green/metal_jerrycan_green_1k.gltf',
    targetHeight: 0.5,
    tintHex: 0xbfc7b6,
    roughnessBoost: 0.06,
    envIntensity: 0.96,
    castShadow: false,
  },
  medical_box: {
    id: 'medical_box',
    label: 'Field Medical Kit Case',
    url: '/assets/models/medical_box/medical_box_1k.gltf',
    targetHeight: 0.3,
    tintHex: 0xd6d8d2,
    roughnessBoost: 0.05,
    envIntensity: 0.95,
    castShadow: false,
  },
  old_military_crate: {
    id: 'old_military_crate',
    label: 'Heavy Spare-Parts Crate',
    url: '/assets/models/old_military_crate/old_military_crate_1k.gltf',
    targetHeight: 0.62,
    tintHex: 0xc2bea8,
    roughnessBoost: 0.1,
    envIntensity: 0.85,
    castShadow: false,
    colliderHalfExtents: [0.56, 0.31, 0.38],
  },
};

export interface AssetPlacement {
  assetId: ImportedAssetId;
  x: number;
  z: number;
  /** Optional explicit world Y (e.g. ceiling lamp or interior floor). Uses Terrain3D height if omitted. */
  y?: number;
  rotY: number;
  scaleMultiplier?: number;
  /** Hang from ceiling (pivot at top instead of ground) */
  hangFromTop?: boolean;
  /** Register static JoltPhysics collision box */
  solid?: boolean;
}

/** Pure helper: compute uniform scale so an asset matches desired target height safely. */
export function computeNormalizedScale(measuredHeight: number, targetHeight: number, multiplier = 1): number {
  if (!Number.isFinite(measuredHeight) || measuredHeight <= 0.0001) return Math.max(0.01, multiplier);
  const clampedTarget = Math.max(0.05, targetHeight);
  return (clampedTarget / measuredHeight) * Math.max(0.1, multiplier);
}

/** Pure helper: compute Y translation so a scaled bounding box sits cleanly on y=0 (or hangs from y=0). */
export function computePivotYOffset(minY: number, maxY: number, scale: number, hangFromTop = false): number {
  return hangFromTop ? -maxY * scale : -minY * scale;
}

/**
 * Pure placement planner for all Sector 4 imported photogrammetry 3D assets (15 CC0 models).
 * Keeps central spawn corridor (x in [-4, 4], z in [20, 32]) completely clear while framing
 * Soviet checkpoints, extraction zones, Red Forest dead trees, abandoned cars, and bunker interiors.
 */
export function buildSector4AssetPlacements(interiorAnchors: InteriorPlacementAnchor[]): AssetPlacement[] {
  const list: AssetPlacement[] = [
    // Checkpoint & Courtyard Concrete Road Barriers (framing entry road & evac corridors; workshop front clear)
    { assetId: 'concrete_road_barrier', x: -5.4, z: 25.0, rotY: 0.18, solid: true },
    { assetId: 'concrete_road_barrier_02', x: 7.8, z: 22.2, rotY: -0.18, solid: true },
    { assetId: 'concrete_road_barrier_02', x: -16.8, z: 10.5, rotY: Math.PI * 0.46, solid: true },
    { assetId: 'concrete_road_barrier', x: 16.5, z: 10.8, rotY: -Math.PI * 0.44, solid: true },
    { assetId: 'concrete_road_barrier', x: -9.5, z: -18.5, rotY: 0.22, solid: true },
    { assetId: 'concrete_road_barrier_02', x: 10.2, z: -18.2, rotY: -0.25, solid: true },
    { assetId: 'concrete_road_barrier_02', x: -46.0, z: 28.0, rotY: 0.6, solid: true },
    { assetId: 'concrete_road_barrier', x: 46.0, z: 28.0, rotY: -0.55, solid: true },
    // Extraction zone perimeter barriers (Truck, Helipad, Railway)
    { assetId: 'concrete_road_barrier_02', x: -39.5, z: 0.5, rotY: 0.4, solid: true },
    { assetId: 'concrete_road_barrier_02', x: 39.5, z: -4.5, rotY: -0.35, solid: true },
    { assetId: 'concrete_road_barrier', x: -6.5, z: -38.5, rotY: 0.12, solid: true },
    { assetId: 'concrete_road_barrier_02', x: 6.5, z: -38.5, rotY: -0.12, solid: true },

    // Abandoned Evacuation Vehicles (tarped Soviet-era cars across inner & expanded outer zones)
    { assetId: 'covered_car', x: -18.5, z: 28.5, rotY: 0.52, solid: true },
    { assetId: 'covered_car', x: 24.5, z: 26.2, rotY: -1.18, solid: true },
    { assetId: 'covered_car', x: -44.0, z: -8.5, rotY: 1.9, solid: true },
    { assetId: 'covered_car', x: 48.0, z: 12.5, rotY: -0.4, solid: true },
    { assetId: 'covered_car', x: -102.0, z: 72.0, rotY: 0.65, solid: true },
    { assetId: 'covered_car', x: 102.0, z: -58.0, rotY: -1.35, solid: true },

    // Photoscanned Industrial Barrels, Corroded Isotope Drums, Boron Cement Sacks & Ammo Cases
    { assetId: 'barrel_01', x: -13.4, z: 7.4, rotY: 0.3, solid: true },
    { assetId: 'barrel_03', x: -14.1, z: 8.1, rotY: 1.7, solid: true },
    { assetId: 'barrel_03', x: 22.4, z: 5.2, rotY: 0.8, solid: true },
    { assetId: 'barrel_01', x: 1.8, z: -22.5, rotY: 2.1, solid: true },
    { assetId: 'barrel_03', x: -25.2, z: -15.4, rotY: 0.4, solid: true },
    { assetId: 'barrel_01', x: 25.4, z: -16.8, rotY: 1.1, solid: true },
    { assetId: 'barrel_03', x: -30.2, z: -11.4, rotY: 0.7, solid: true },
    { assetId: 'barrel_03', x: 28.5, z: -17.0, rotY: 2.3, solid: true },

    { assetId: 'cement_bag', x: -4.8, z: 23.8, rotY: 0.4, solid: false },
    { assetId: 'cement_bag', x: -4.4, z: 23.4, rotY: 1.2, solid: false },
    { assetId: 'cement_bag', x: 7.0, z: 20.8, rotY: -0.5, solid: false },
    { assetId: 'cement_bag', x: -4.8, z: -36.5, rotY: 0.2, solid: false },
    { assetId: 'cement_bag', x: 4.8, z: -36.5, rotY: -0.3, solid: false },
    { assetId: 'cement_bag', x: -29.0, z: -2.0, rotY: 0.9, solid: false },

    { assetId: 'ammo_box', x: -10.8, z: 7.2, rotY: 0.55, solid: false },
    { assetId: 'ammo_box', x: 19.6, z: 5.5, rotY: -0.4, solid: false },
    { assetId: 'ammo_box', x: -2.0, z: -23.4, rotY: 0.15, solid: false },
    { assetId: 'ammo_box', x: -5.4, z: 14.2, rotY: 0.9, solid: false },

    // Heavy Spare-Parts Military Crates & Fuel Jerrycans beside vehicle bays & Courtyard
    { assetId: 'old_military_crate', x: -30.2, z: -2.5, rotY: 0.35, solid: true },
    { assetId: 'metal_jerrycan_green', x: -31.1, z: -1.8, rotY: 0.8, solid: false },
    { assetId: 'old_military_crate', x: 29.8, z: -8.6, rotY: -0.5, solid: true },
    { assetId: 'metal_jerrycan_green', x: 30.8, z: -8.0, rotY: 1.2, solid: false },
    { assetId: 'old_military_crate', x: -4.2, z: -38.8, rotY: 0.15, solid: true },
    { assetId: 'metal_toolbox', x: -3.2, z: -38.4, rotY: 0.4, solid: false },

    // Emergency Zone Lanterns illuminating checkpoints & all 3 extraction vehicles
    { assetId: 'lantern_01', x: -5.8, z: 22.8, rotY: 0.2, solid: false },
    { assetId: 'lantern_01', x: 6.2, z: 22.5, rotY: -0.4, solid: false },
    { assetId: 'lantern_01', x: -30.5, z: -4.2, rotY: 0.5, solid: false },
    { assetId: 'lantern_01', x: 30.2, z: -9.8, rotY: 1.1, solid: false },
    { assetId: 'lantern_01', x: -3.2, z: -39.2, rotY: 0.0, solid: false },
    { assetId: 'lantern_01', x: 3.2, z: -39.2, rotY: 0.8, solid: false },

    // Red Forest Irradiated Dead Tree Trunks & Pine Snags framing the expanded 440m Chernobyl perimeter
    { assetId: 'dead_tree_trunk', x: -34, z: 36, rotY: 0.4, scaleMultiplier: 1.15, solid: true },
    { assetId: 'dead_tree_trunk_02', x: -46, z: 38, rotY: 1.2, scaleMultiplier: 1.25, solid: true },
    { assetId: 'dead_tree_trunk', x: -58, z: 42, rotY: 1.9, scaleMultiplier: 1.35, solid: true },
    { assetId: 'dead_tree_trunk', x: 38, z: 38, rotY: 2.6, scaleMultiplier: 1.2, solid: true },
    { assetId: 'dead_tree_trunk_02', x: 50, z: 40, rotY: 0.3, scaleMultiplier: 1.3, solid: true },
    { assetId: 'dead_tree_trunk', x: 64, z: 44, rotY: 0.9, scaleMultiplier: 1.4, solid: true },
    { assetId: 'dead_tree_trunk', x: -72, z: 8, rotY: 1.3, scaleMultiplier: 1.25, solid: true },
    { assetId: 'dead_tree_trunk_02', x: -62, z: -18, rotY: 2.4, scaleMultiplier: 1.2, solid: true },
    { assetId: 'dead_tree_trunk', x: 74, z: 4, rotY: 2.2, scaleMultiplier: 1.3, solid: true },
    { assetId: 'dead_tree_trunk_02', x: 62, z: -22, rotY: 1.7, scaleMultiplier: 1.18, solid: true },
    { assetId: 'dead_tree_trunk', x: -66, z: -42, rotY: 0.6, scaleMultiplier: 1.1, solid: true },
    { assetId: 'dead_tree_trunk', x: 68, z: -40, rotY: 2.8, scaleMultiplier: 1.25, solid: true },
    { assetId: 'dead_tree_trunk_02', x: -24, z: 68, rotY: 1.5, scaleMultiplier: 1.3, solid: true },
    { assetId: 'dead_tree_trunk', x: 26, z: 70, rotY: 0.2, scaleMultiplier: 1.2, solid: true },
    { assetId: 'dead_tree_trunk', x: -42, z: -56, rotY: 2.1, scaleMultiplier: 1.35, solid: true },
    { assetId: 'dead_tree_trunk_02', x: 44, z: -54, rotY: 1.0, scaleMultiplier: 1.2, solid: true },
    // Far-outer district dead tree snags & spare-parts supply crates across the 620m map
    { assetId: 'dead_tree_trunk', x: -136, z: -24, rotY: 0.7, scaleMultiplier: 1.3, solid: true },
    { assetId: 'dead_tree_trunk_02', x: 136, z: -20, rotY: 2.1, scaleMultiplier: 1.35, solid: true },
    { assetId: 'dead_tree_trunk', x: -134, z: 46, rotY: 1.4, scaleMultiplier: 1.25, solid: true },
    { assetId: 'dead_tree_trunk_02', x: 134, z: 48, rotY: 0.5, scaleMultiplier: 1.3, solid: true },
    { assetId: 'old_military_crate', x: -108, z: -64, rotY: 0.3, solid: true },
    { assetId: 'metal_jerrycan_green', x: -106.5, z: -64, rotY: 1.1, solid: false },
    { assetId: 'old_military_crate', x: 108, z: -64, rotY: -0.4, solid: true },
    { assetId: 'old_military_crate', x: -104, z: 78, rotY: 0.8, solid: true },
    { assetId: 'old_military_crate', x: 104, z: 78, rotY: -0.7, solid: true },
    { assetId: 'lantern_01', x: -8.2, z: 20.6, rotY: 0.4, solid: false },
  ];

  // Furnish enterable buildings with photorealistic caged hanging bunker lights, archive cabinets, desk lamps, stoves, crowbars & ammo boxes
  for (let i = 0; i < interiorAnchors.length; i++) {
    const anchor = interiorAnchors[i];
    const centerX = (anchor.benchTopPos.x + anchor.safePos.x) * 0.5;
    const centerZ = (anchor.benchTopPos.z + anchor.safePos.z) * 0.5;

    // Hanging industrial caged bunker lamp mounted near ceiling inside every enterable building
    list.push({
      assetId: 'caged_hanging_light',
      x: centerX,
      z: centerZ,
      y: anchor.floorY + 3.65,
      rotY: i * 0.6,
      hangFromTop: true,
      solid: false,
    });

    // Special full-featured machinery outfit for the Sector 4 Crafting Workshop!
    if (anchor.buildingId === 'crafting_workshop') {
      list.push(
        {
          assetId: 'old_drill_press',
          x: anchor.safePos.x,
          z: anchor.safePos.z,
          y: anchor.floorY,
          rotY: anchor.safeRotY + Math.PI * 0.15,
          solid: false,
        },
        {
          assetId: 'metal_tool_chest',
          x: anchor.boxPos.x,
          z: anchor.boxPos.z,
          y: anchor.floorY,
          rotY: anchor.boxRotY,
          solid: false,
        },
        {
          assetId: 'bench_vice_01',
          x: anchor.benchTopPos.x - 0.55,
          z: anchor.benchTopPos.z + 0.12,
          y: anchor.benchTopPos.y,
          rotY: 0.35,
          solid: false,
        },
        {
          assetId: 'adjustable_wrench',
          x: anchor.benchTopPos.x + 0.18,
          z: anchor.benchTopPos.z + 0.15,
          y: anchor.benchTopPos.y,
          rotY: 0.85,
          solid: false,
        },
        {
          assetId: 'metal_toolbox',
          x: anchor.itemPos2.x,
          z: anchor.itemPos2.z,
          y: anchor.itemPos2.y,
          rotY: 0.4,
          solid: false,
        },
        {
          assetId: 'metal_jerrycan_green',
          x: anchor.propPos.x + 0.6,
          z: anchor.propPos.z,
          y: anchor.floorY,
          rotY: 0.5,
          solid: false,
        },
      );
      continue;
    }

    // Articulated Soviet desk lamp resting on the workbench top in every building
    list.push({
      assetId: 'desk_lamp_arm_01',
      x: anchor.benchTopPos.x + 0.42,
      z: anchor.benchTopPos.z,
      y: anchor.benchTopPos.y,
      rotY: i * 0.9 - 0.5,
      solid: false,
    });

    // Breaching crowbar or spare-parts toolbox & wrench resting on workbenches across bunkers
    if (i % 2 === 0) {
      list.push({
        assetId: 'crowbar_01',
        x: anchor.benchTopPos.x - 0.38,
        z: anchor.benchTopPos.z + 0.08,
        y: anchor.benchTopPos.y,
        rotY: 0.65 + i * 0.3,
        solid: false,
      });
    } else {
      list.push({
        assetId: 'metal_toolbox',
        x: anchor.benchTopPos.x - 0.44,
        z: anchor.benchTopPos.z - 0.06,
        y: anchor.benchTopPos.y,
        rotY: 0.35 + i * 0.4,
        solid: false,
      });
    }

    // Soviet archive drawer cabinet, liquidator barrel stove, jerrycan, or medical box in interior corners
    if (i % 3 === 0) {
      list.push({
        assetId: 'barrel_stove',
        x: anchor.itemPos2.x + (anchor.itemPos2.x > centerX ? 0.65 : -0.65),
        z: anchor.itemPos2.z,
        y: anchor.floorY,
        rotY: i * 1.1,
        solid: false,
      });
    } else if (i % 3 === 1) {
      list.push({
        assetId: 'drawer_cabinet',
        x: anchor.itemPos2.x + (anchor.itemPos2.x > centerX ? 0.55 : -0.55),
        z: anchor.itemPos2.z,
        y: anchor.floorY,
        rotY: anchor.itemPos2.x > centerX ? -Math.PI / 2 : Math.PI / 2,
        solid: false,
      });
    } else {
      list.push({
        assetId: 'medical_box',
        x: anchor.itemPos2.x,
        z: anchor.itemPos2.z + 0.68,
        y: anchor.floorY,
        rotY: i * 0.8 + 0.3,
        solid: false,
      });
    }
  }

  return list;
}

interface CachedTemplate {
  scene: THREE.Group;
  minY: number;
  maxY: number;
  height: number;
  centerX: number;
  centerZ: number;
}

export class ImportedAssetManager {
  private templates = new Map<ImportedAssetId, CachedTemplate>();
  private spawnedGroup = new THREE.Group();
  private spawnedMaterials: THREE.Material[] = [];
  private disposed = false;

  constructor(private isSoftwareGl: boolean) {
    THREE.Cache.enabled = true;
    this.spawnedGroup.name = 'ImportedPhotogrammetryAssets';
  }

  public getGroup(): THREE.Group {
    return this.spawnedGroup;
  }

  /**
   * Pre-registers static JoltPhysics colliders synchronously so physics bodies exist on frame 1,
   * while asynchronously streaming and mounting the real photogrammetry `.gltf` PBR meshes.
   */
  public collectStaticColliders(
    placements: AssetPlacement[],
    terrain: Terrain3DStorage,
  ): PhysicsObstacle[] {
    const colliders: PhysicsObstacle[] = [];
    for (const p of placements) {
      if (!p.solid) continue;
      const spec = IMPORTED_ASSET_MANIFEST[p.assetId];
      if (!spec.colliderHalfExtents) continue;
      const scaleMul = p.scaleMultiplier ?? 1;
      const [hx, hy, hz] = spec.colliderHalfExtents;
      const baseY = p.y !== undefined ? p.y : terrain.getHeightAt(p.x, p.z);
      colliders.push({
        x: p.x,
        y: baseY + hy * scaleMul,
        z: p.z,
        hx: hx * scaleMul,
        hy: hy * scaleMul,
        hz: hz * scaleMul,
        rotY: p.rotY,
      });
    }
    return colliders;
  }

  private async loadGltfWithRetry(url: string, maxAttempts = 3) {
    const slashIdx = url.lastIndexOf('/');
    const resourceDir = slashIdx >= 0 ? url.slice(0, slashIdx + 1) : '';
    let lastErr: unknown = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (this.disposed) return null;
      const failedResources: string[] = [];
      const manager = new THREE.LoadingManager();
      manager.onError = (failedUrl) => {
        failedResources.push(failedUrl);
      };
      const loader = new GLTFLoader(manager);
      if (resourceDir) {
        loader.setResourcePath(resourceDir);
      }

      try {
        const gltf = await loader.loadAsync(url);
        if (this.disposed) return null;
        if (failedResources.length > 0 && attempt < maxAttempts) {
          for (const badUrl of failedResources) {
            THREE.Cache.remove(badUrl);
          }
          await new Promise((r) => setTimeout(r, 250 * attempt));
          continue;
        }
        return gltf;
      } catch (err) {
        lastErr = err;
        THREE.Cache.remove(url);
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 250 * attempt));
        }
      }
    }

    throw lastErr ?? new Error(`Failed to load ${url}`);
  }

  private async loadTemplate(assetId: ImportedAssetId, maxAniso: number): Promise<CachedTemplate | null> {
    const existing = this.templates.get(assetId);
    if (existing) return existing;

    const spec = IMPORTED_ASSET_MANIFEST[assetId];
    try {
      const gltf = await this.loadGltfWithRetry(spec.url);
      if (!gltf || this.disposed) return null;

      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const tint = new THREE.Color(spec.tintHex);

      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const meshObj = obj as THREE.Mesh;
        meshObj.castShadow = !this.isSoftwareGl && spec.castShadow;
        meshObj.receiveShadow = true;

        const processMat = (mat: THREE.Material): THREE.Material => {
          if (mat instanceof THREE.MeshStandardMaterial) {
            mat.color.multiply(tint);
            mat.roughness = Math.min(1, Math.max(0.18, mat.roughness + spec.roughnessBoost));
            mat.envMapIntensity = spec.envIntensity;

            // Warm emissive filament glow inside imported industrial bunker lamps & emergency lanterns
            if (
              (assetId === 'caged_hanging_light' || assetId === 'lantern_01' || assetId === 'desk_lamp_arm_01') &&
              (mat.transparent || /glass|bulb|light|flame|lamp/i.test(mat.name))
            ) {
              mat.emissive.setHex(assetId === 'lantern_01' ? 0xffb347 : 0xffc978);
              mat.emissiveIntensity = assetId === 'lantern_01' ? 2.8 : 2.4;
            }

            if (this.isSoftwareGl) {
              // Keep diffuse map + scalar PBR under CPU SwiftShader; real GPUs keep full 1K normal/roughness/metalness maps
              mat.normalMap = null;
              mat.roughnessMap = null;
              mat.metalnessMap = null;
              mat.aoMap = null;
            } else {
              if (mat.map) mat.map.anisotropy = maxAniso;
              if (mat.normalMap) mat.normalMap.anisotropy = maxAniso;
              if (mat.roughnessMap) mat.roughnessMap.anisotropy = maxAniso;
            }
            mat.needsUpdate = true;
          }
          return mat;
        };

        if (Array.isArray(meshObj.material)) {
          meshObj.material = meshObj.material.map(processMat);
        } else if (meshObj.material) {
          meshObj.material = processMat(meshObj.material);
        }
      });

      const template: CachedTemplate = {
        scene: root,
        minY: box.min.y,
        maxY: box.max.y,
        height: size.y,
        centerX: center.x,
        centerZ: center.z,
      };
      this.templates.set(assetId, template);
      return template;
    } catch (err) {
      console.warn(`[ImportedAssetManager] Failed to load ${spec.url}:`, err);
      return null;
    }
  }

  public async populatePlacements(
    placements: AssetPlacement[],
    terrain: Terrain3DStorage,
    renderer: THREE.WebGLRenderer,
  ): Promise<number> {
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const uniqueIds = Array.from(new Set(placements.map((p) => p.assetId)));

    // Bounded concurrency pool (3 models at a time) prevents 100+ simultaneous HTTP texture fetches
    // from saturating browser/proxy sockets and triggering GLTFLoader texture failures.
    const CONCURRENCY = 3;
    let cursor = 0;
    const workers = Array.from({ length: Math.min(CONCURRENCY, uniqueIds.length) }, async () => {
      while (cursor < uniqueIds.length && !this.disposed) {
        const nextId = uniqueIds[cursor++];
        if (nextId) {
          await this.loadTemplate(nextId, maxAniso);
        }
      }
    });
    await Promise.all(workers);
    if (this.disposed) return 0;

    // Group placements by assetId and render each photogrammetry asset via GPU InstancedMesh
    // (collapses ~130+ multi-mesh props from ~320 draw calls down to ~25-35 instanced draws)
    const grouped = new Map<ImportedAssetId, AssetPlacement[]>();
    for (const p of placements) {
      const bucket = grouped.get(p.assetId);
      if (bucket) bucket.push(p);
      else grouped.set(p.assetId, [p]);
    }

    const wrapperMat = new THREE.Matrix4();
    const wrapperPos = new THREE.Vector3();
    const wrapperQuat = new THREE.Quaternion();
    const wrapperScale = new THREE.Vector3(1, 1, 1);
    const cloneMat = new THREE.Matrix4();
    const clonePos = new THREE.Vector3();
    const cloneQuat = new THREE.Quaternion();
    const cloneScale = new THREE.Vector3();
    const placementRootMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();
    const yAxis = new THREE.Vector3(0, 1, 0);

    let mounted = 0;
    for (const [assetId, bucket] of grouped.entries()) {
      const tpl = this.templates.get(assetId);
      if (!tpl || bucket.length === 0) continue;
      const spec = IMPORTED_ASSET_MANIFEST[assetId];

      tpl.scene.updateMatrixWorld(true);
      const subMeshes: Array<{
        geometry: THREE.BufferGeometry;
        material: THREE.Material | THREE.Material[];
        localMatrix: THREE.Matrix4;
      }> = [];
      tpl.scene.traverse((obj) => {
        const meshObj = obj as THREE.Mesh;
        if (meshObj.isMesh && meshObj.geometry && meshObj.material) {
          subMeshes.push({
            geometry: meshObj.geometry,
            material: meshObj.material,
            localMatrix: meshObj.matrixWorld.clone(),
          });
        }
      });
      if (subMeshes.length === 0) continue;

      const instancedList = subMeshes.map((sub) => {
        const inst = new THREE.InstancedMesh(sub.geometry, sub.material, bucket.length);
        inst.castShadow = !this.isSoftwareGl && spec.castShadow;
        inst.receiveShadow = true;
        return inst;
      });

      for (let i = 0; i < bucket.length; i++) {
        const p = bucket[i];
        const scale = computeNormalizedScale(tpl.height, spec.targetHeight, p.scaleMultiplier ?? 1);
        const yOffset = computePivotYOffset(tpl.minY, tpl.maxY, scale, p.hangFromTop);
        const groundY = p.y !== undefined ? p.y : terrain.getHeightAt(p.x, p.z);

        wrapperPos.set(p.x, groundY, p.z);
        wrapperQuat.setFromAxisAngle(yAxis, p.rotY);
        wrapperMat.compose(wrapperPos, wrapperQuat, wrapperScale);

        clonePos.set(-tpl.centerX * scale, yOffset, -tpl.centerZ * scale);
        cloneScale.set(scale, scale, scale);
        cloneMat.compose(clonePos, cloneQuat, cloneScale);

        placementRootMat.multiplyMatrices(wrapperMat, cloneMat);

        for (let mIdx = 0; mIdx < subMeshes.length; mIdx++) {
          finalMat.multiplyMatrices(placementRootMat, subMeshes[mIdx].localMatrix);
          instancedList[mIdx].setMatrixAt(i, finalMat);
        }
        mounted++;
      }

      for (const inst of instancedList) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.spawnedGroup.add(inst);
      }
    }

    this.spawnedGroup.matrixAutoUpdate = false;
    this.spawnedGroup.updateMatrix();
    return mounted;
  }

  public dispose() {
    this.disposed = true;
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTex = new Set<THREE.Texture>();

    const cleanupRoot = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.geometry && !disposedGeoms.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeoms.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m || disposedMats.has(m)) continue;
          disposedMats.add(m);
          for (const val of Object.values(m)) {
            if (val instanceof THREE.Texture && !disposedTex.has(val)) {
              val.dispose();
              disposedTex.add(val);
            }
          }
          m.dispose();
        }
      });
    };

    this.spawnedGroup.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
    });
    for (const tpl of this.templates.values()) {
      cleanupRoot(tpl.scene);
    }
    this.templates.clear();
    for (const m of this.spawnedMaterials) m.dispose();
    this.spawnedMaterials = [];
    this.spawnedGroup.clear();
  }
}

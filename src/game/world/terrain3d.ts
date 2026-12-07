import * as THREE from 'three';

/**
 * Pure TypeScript port of TokisanGames/Terrain3D core architecture for Three.js:
 * - High-precision 2D heightmap + RGBA control/splat map storage (Terrain3DStorage)
 * - Multi-ring nested Geometric Clipmap LOD mesh centered over the world
 * - GPU Auto-Shader (via MeshStandardMaterial.onBeforeCompile) with slope/height
 *   auto-texturing, dual-scale macro variation, UV detiling, and dynamic weather wetness.
 */

export interface Terrain3DConfig {
  worldSize: number; // Total width/depth in meters (e.g. 320m)
  gridResolution: number; // Vertices per side for heightmap storage (e.g. 193)
}

export interface PadStamp {
  x: number;
  z: number;
  rx: number; // Half-width along X
  rz: number; // Half-depth along Z
  elevation: number;
  blendWidth: number;
  material: 'asphalt' | 'concrete' | 'rubble';
}

export interface TerrainSample {
  height: number;
  normal: { x: number; y: number; z: number };
  slope: number; // 0 = flat, 1 = vertical
  asphaltWeight: number;
  concreteWeight: number;
  soilWeight: number;
  rubbleWeight: number;
}

function hash2D(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz * (1 - ux) + (d - b) * ux * uz;
}

function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += valueNoise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return value / norm;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sdRoundedBox(px: number, pz: number, cx: number, cz: number, rx: number, rz: number): number {
  const dx = Math.abs(px - cx) - rx;
  const dz = Math.abs(pz - cz) - rz;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  const inside = Math.min(Math.max(dx, dz), 0);
  return outside + inside;
}

/**
 * Pure, DOM-free Terrain3D heightmap + control-map storage.
 * Can be unit-tested in Node and shared cleanly across Three.js, Cannon-es, and Yuka AI.
 */
export class Terrain3DStorage {
  public readonly worldSize: number;
  public readonly halfSize: number;
  public readonly gridResolution: number;
  public readonly cellSize: number;
  public readonly heights: Float32Array;
  /** RGBA Uint8 control map: R=asphalt, G=concrete, B=irradiated soil/ash, A=rubble/rock */
  public readonly controlData: Uint8Array;
  public readonly pads: PadStamp[];

  constructor(config: Terrain3DConfig = { worldSize: 620, gridResolution: 257 }) {
    this.worldSize = config.worldSize;
    this.halfSize = config.worldSize * 0.5;
    this.gridResolution = config.gridResolution;
    this.cellSize = config.worldSize / (config.gridResolution - 1);
    this.heights = new Float32Array(this.gridResolution * this.gridResolution);
    this.controlData = new Uint8Array(this.gridResolution * this.gridResolution * 4);

    // Graded pads & sculpted Chernobyl Sector 4 earthworks across the expanded 296m x 282m gameplay zone
    this.pads = [
      // Central approach road + Sector 4 courtyard (level asphalt)
      { x: 0, z: 12, rx: 12, rz: 24, elevation: 0.0, blendWidth: 8, material: 'asphalt' },
      // Sector 4 Crafting Workshop tarmac pad beside spawn courtyard (-11.5, 18.2)
      { x: -11.5, z: 18.2, rx: 7.5, rz: 7.5, elevation: 0.0, blendWidth: 5, material: 'concrete' },
      // Southern Evacuation Highway extension
      { x: 0, z: 72, rx: 14, rz: 44, elevation: 0.05, blendWidth: 9, material: 'asphalt' },
      // East-West cross avenue connecting inner, outer & far-outer extraction zones
      { x: 0, z: 2, rx: 126, rz: 9, elevation: 0.0, blendWidth: 8, material: 'asphalt' },
      // Outer Southern perimeter access lane
      { x: 0, z: 44, rx: 92, rz: 7, elevation: 0.1, blendWidth: 7, material: 'asphalt' },
      // Far-outer Southern & Northern Perimeter Ring Roads
      { x: 0, z: 86, rx: 122, rz: 7.5, elevation: 0.18, blendWidth: 8, material: 'asphalt' },
      { x: -116, z: 6, rx: 7.5, rz: 84, elevation: 0.25, blendWidth: 8, material: 'asphalt' },
      { x: 116, z: 6, rx: 7.5, rz: 84, elevation: 0.25, blendWidth: 8, material: 'asphalt' },
      // Reactor No. 4 elevated northern sarcophagus terrace (+1.45m plinth rise)
      { x: 0, z: -60, rx: 32, rz: 14, elevation: 1.45, blendWidth: 9, material: 'concrete' },
      // West Motor Pool & Shielded Truck tarmac apron (-34, -6)
      { x: -34, z: -6, rx: 11, rz: 12, elevation: 0.0, blendWidth: 7, material: 'asphalt' },
      // West Turbine Hall & South Control Substation pads
      { x: -38, z: -28, rx: 12, rz: 10, elevation: 0.35, blendWidth: 7, material: 'concrete' },
      { x: -36, z: 22, rx: 11, rz: 9, elevation: 0.15, blendWidth: 7, material: 'concrete' },
      // East Raised Helipad Concrete Knoll (+1.15m scenic overlook terrace at 34, -12)
      { x: 34, z: -12, rx: 10, rz: 10, elevation: 1.15, blendWidth: 8, material: 'concrete' },
      // East Turbine Hall & South Control Substation pads
      { x: 38, z: -32, rx: 11, rz: 10, elevation: 0.45, blendWidth: 7, material: 'concrete' },
      { x: 36, z: 22, rx: 11, rz: 9, elevation: 0.15, blendWidth: 7, material: 'concrete' },
      // Underground Railway excavated sunken bunker cut (0, -42)
      { x: 0, z: -42, rx: 8.5, rz: 8.5, elevation: -0.95, blendWidth: 6.5, material: 'rubble' },
      // North Breaker #3 pad (0, -24)
      { x: 0, z: -24, rx: 9, rz: 7, elevation: 0.0, blendWidth: 6, material: 'concrete' },
      // MID-RING OUTER DISTRICTS (4 enterable Sector 4 compounds)
      { x: -72, z: -44, rx: 15, rz: 14, elevation: 0.4, blendWidth: 9, material: 'concrete' },
      { x: 72, z: -44, rx: 15, rz: 14, elevation: 0.5, blendWidth: 9, material: 'concrete' },
      { x: -74, z: 42, rx: 15, rz: 14, elevation: 0.2, blendWidth: 9, material: 'concrete' },
      { x: 74, z: 42, rx: 15, rz: 14, elevation: 0.25, blendWidth: 9, material: 'concrete' },
      // Mid-ring North-South flank roads connecting bunkers
      { x: -72, z: 0, rx: 7, rz: 48, elevation: 0.2, blendWidth: 7, material: 'asphalt' },
      { x: 72, z: 0, rx: 7, rz: 48, elevation: 0.25, blendWidth: 7, material: 'asphalt' },
      // FAR-OUTER EXPANDED DISTRICTS (4 new industrial complexes in the 620m Exclusion Zone)
      { x: -118, z: -74, rx: 16, rz: 15, elevation: 0.6, blendWidth: 10, material: 'concrete' },
      { x: 118, z: -74, rx: 16, rz: 15, elevation: 0.65, blendWidth: 10, material: 'concrete' },
      { x: -116, z: 86, rx: 16, rz: 15, elevation: 0.25, blendWidth: 10, material: 'concrete' },
      { x: 116, z: 86, rx: 16, rz: 15, elevation: 0.3, blendWidth: 10, material: 'concrete' },
    ];

    this.bakeMaps();
  }

  private computeRawTerrain(x: number, z: number): {
    height: number;
    asphalt: number;
    concrete: number;
    soil: number;
    rubble: number;
  } {
    // 1. Natural Exclusion Zone base rolling relief + Pripyat river basin hills outside expanded 300m yard
    const distFromYard = Math.max(Math.abs(x) - 152, Math.abs(z) - 146, 0);
    const valleyWallFactor = smoothstep(0, 96, distFromYard);

    const macroNoise = fbm2D(x * 0.015 + 11.3, z * 0.015 - 7.1, 4);
    const detailNoise = fbm2D(x * 0.055 - 3.7, z * 0.055 + 19.2, 3);
    const ridgeNoise = 1 - Math.abs(fbm2D(x * 0.022 + 4.1, z * 0.022 + 2.8, 3) * 2 - 1);

    // Subtle micro-undulation inside facility yard, rising into dramatic earthen berms & Red Forest ridges outside
    let h = (macroNoise - 0.5) * 1.1 + (detailNoise - 0.5) * 0.35;
    h += valleyWallFactor * (5.2 + ridgeNoise * 14.5 + macroNoise * 5.8);

    // Sculpted flanking earthwork berms bordering the Underground Railway trench (-16..-9 and +9..+16 at z=-44)
    const westBerm = Math.hypot(x + 15, z + 45);
    const eastBerm = Math.hypot(x - 15, z + 45);
    h += (1 - smoothstep(3, 14, westBerm)) * 2.4;
    h += (1 - smoothstep(3, 14, eastBerm)) * 2.4;

    // Shallow Pripyat cooling drainage channel on far eastern embankment
    const canalDist = Math.abs(x - 166) + Math.abs(z + 10) * 0.14;
    h -= (1 - smoothstep(0, 18, canalDist)) * 2.8;

    // 2. Material control weights (Terrain3D splat channels)
    let asphalt = 0;
    let concrete = 0;
    let rubble = 0;
    let soil = 1.0;

    // Stamp graded pads (roads, courtyards, helipad terrace, railway cut)
    for (const pad of this.pads) {
      const sd = sdRoundedBox(x, z, pad.x, pad.z, pad.rx, pad.rz);
      if (sd < pad.blendWidth) {
        const w = 1 - smoothstep(-1.5, pad.blendWidth, sd);
        h = h * (1 - w) + pad.elevation * w;
        if (pad.material === 'asphalt') {
          asphalt = Math.max(asphalt, w);
        } else if (pad.material === 'concrete') {
          concrete = Math.max(concrete, w);
        } else {
          rubble = Math.max(rubble, w);
        }
      }
    }

    // Main north-south paved approach avenue & vehicle lanes extending south into quarantine highway
    const mainRoadSd = sdRoundedBox(x, z, 0, 32, 6.2, 92);
    if (mainRoadSd < 4.5) {
      const rw = 1 - smoothstep(-0.5, 4.5, mainRoadSd);
      asphalt = Math.max(asphalt, rw);
    }

    // Rubble & cracked gravel shoulders around perimeter embankments
    const rubbleNoise = smoothstep(0.54, 0.82, detailNoise);
    rubble = Math.max(rubble, valleyWallFactor * rubbleNoise * 0.7);
    soil = Math.max(0.05, 1 - Math.min(1, asphalt + concrete * 0.95 + rubble * 0.5));

    const sum = asphalt + concrete + soil + rubble || 1;
    return {
      height: h,
      asphalt: asphalt / sum,
      concrete: concrete / sum,
      soil: soil / sum,
      rubble: rubble / sum,
    };
  }

  private bakeMaps() {
    const res = this.gridResolution;
    for (let iz = 0; iz < res; iz++) {
      const z = -this.halfSize + iz * this.cellSize;
      for (let ix = 0; ix < res; ix++) {
        const x = -this.halfSize + ix * this.cellSize;
        const idx = iz * res + ix;
        const sample = this.computeRawTerrain(x, z);
        this.heights[idx] = sample.height;

        const cIdx = idx * 4;
        this.controlData[cIdx] = Math.round(sample.asphalt * 255);
        this.controlData[cIdx + 1] = Math.round(sample.concrete * 255);
        this.controlData[cIdx + 2] = Math.round(sample.soil * 255);
        this.controlData[cIdx + 3] = Math.round(sample.rubble * 255);
      }
    }
  }

  /** Fast bilinear interpolation matching Terrain3D heightfield queries */
  public getHeightAt(x: number, z: number): number {
    const res = this.gridResolution;
    const fx = ((x + this.halfSize) / this.worldSize) * (res - 1);
    const fz = ((z + this.halfSize) / this.worldSize) * (res - 1);

    const x0 = Math.max(0, Math.min(res - 2, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(res - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - x0));
    const tz = Math.max(0, Math.min(1, fz - z0));

    const h00 = this.heights[z0 * res + x0];
    const h10 = this.heights[z0 * res + (x0 + 1)];
    const h01 = this.heights[(z0 + 1) * res + x0];
    const h11 = this.heights[(z0 + 1) * res + (x0 + 1)];

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  public getNormalAt(x: number, z: number): { x: number; y: number; z: number } {
    const eps = this.cellSize;
    const hL = this.getHeightAt(x - eps, z);
    const hR = this.getHeightAt(x + eps, z);
    const hD = this.getHeightAt(x, z - eps);
    const hU = this.getHeightAt(x, z + eps);

    const nx = hL - hR;
    const ny = 2.0 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  public sample(x: number, z: number): TerrainSample {
    const res = this.gridResolution;
    const ix = Math.max(0, Math.min(res - 1, Math.round(((x + this.halfSize) / this.worldSize) * (res - 1))));
    const iz = Math.max(0, Math.min(res - 1, Math.round(((z + this.halfSize) / this.worldSize) * (res - 1))));
    const cIdx = (iz * res + ix) * 4;
    const normal = this.getNormalAt(x, z);
    return {
      height: this.getHeightAt(x, z),
      normal,
      slope: 1 - normal.y,
      asphaltWeight: this.controlData[cIdx] / 255,
      concreteWeight: this.controlData[cIdx + 1] / 255,
      soilWeight: this.controlData[cIdx + 2] / 255,
      rubbleWeight: this.controlData[cIdx + 3] / 255,
    };
  }
}

/**
 * Generates a procedural tileable Red Forest irradiated soil / ash / pine-needle CanvasTexture
 * so the 4-layer Terrain3D Auto-Shader blends photorealistic asphalt, concrete, soil, and craggy shale.
 */
function createIrradiatedSoilTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3c362c';
    ctx.fillRect(0, 0, size, size);
    // Layered organic earth mottling, dried moss, and dead Red Forest pine needles
    for (let i = 0; i < 1800; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const r = 1 + Math.random() * 5;
      const palette = ['#4b3c2d', '#343628', '#594230', '#2d2b24', '#4a4533'];
      ctx.fillStyle = palette[i % palette.length];
      ctx.globalAlpha = 0.35 + Math.random() * 0.4;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = '#6b472f';
    ctx.lineWidth = 1;
    for (let i = 0; i < 420; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const ang = Math.random() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(ang) * 7, py + Math.sin(ang) * 7);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Builds nested Geometric Clipmap Ring BufferGeometries inspired by TokisanGames/Terrain3D:
 * - Level 0 (Inner core): -64..64m at 2.0m spacing (64x64 quads) — crisp courtyard/pad fidelity
 * - Level 1 (Mid ring): -112..112m excluding inner core at 4.0m spacing — surrounding embankments
 * - Level 2 (Outer horizon ring): -160..160m excluding mid ring at 8.0m spacing — Red Forest valley ridges
 * Keeps total triangle count lean (~14k tris) while giving high detail where the player walks
 * and continuous 320m horizon terrain with zero seams!
 */
function buildClipmapTerrainGeometry(storage: Terrain3DStorage): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Map vertex keys -> index so shared ring edges stay watertight
  const vertexMap = new Map<string, number>();

  const addVertex = (x: number, z: number): number => {
    const key = `${Math.round(x * 10)}_${Math.round(z * 10)}`;
    const existing = vertexMap.get(key);
    if (existing !== undefined) return existing;

    const h = storage.getHeightAt(x, z);
    const n = storage.getNormalAt(x, z);
    const u = (x + storage.halfSize) / storage.worldSize;
    const v = (z + storage.halfSize) / storage.worldSize;

    const idx = positions.length / 3;
    positions.push(x, h, z);
    normals.push(n.x, n.y, n.z);
    uvs.push(u, v);
    vertexMap.set(key, idx);
    return idx;
  };

  const addQuad = (x0: number, z0: number, x1: number, z1: number) => {
    const i00 = addVertex(x0, z0);
    const i10 = addVertex(x1, z0);
    const i01 = addVertex(x0, z1);
    const i11 = addVertex(x1, z1);
    // Counter-clockwise facing +Y
    indices.push(i00, i01, i10);
    indices.push(i10, i01, i11);
  };

  // Level 0: High-res inner playable facility clipmap (-152..152m, step 4m) — crisp courtyard & expanded outer yard
  const l0Half = 152;
  const l0Step = 4;
  for (let z = -l0Half; z < l0Half; z += l0Step) {
    for (let x = -l0Half; x < l0Half; x += l0Step) {
      // Subdivide inner core (-64..64m) to 2m for extra-crisp road/helipad/railway bevels
      const cx = x + l0Step * 0.5;
      const cz = z + l0Step * 0.5;
      if (Math.abs(cx) < 64 && Math.abs(cz) < 64) {
        const xm = x + 2;
        const zm = z + 2;
        addQuad(x, z, xm, zm);
        addQuad(xm, z, x + l0Step, zm);
        addQuad(x, zm, xm, z + l0Step);
        addQuad(xm, zm, x + l0Step, z + l0Step);
      } else {
        addQuad(x, z, x + l0Step, z + l0Step);
      }
    }
  }

  // Level 1: Mid clipmap ring (-224..224m outside -152..152m, step 8m) with T-junction seam stitching on inner edge
  const l1Half = 224;
  const l1Step = 8;
  for (let z = -l1Half; z < l1Half; z += l1Step) {
    for (let x = -l1Half; x < l1Half; x += l1Step) {
      const cx = x + l1Step * 0.5;
      const cz = z + l1Step * 0.5;
      if (Math.abs(cx) < l0Half && Math.abs(cz) < l0Half) continue;

      const touchesInner =
        Math.abs(cx) < l0Half + l1Step && Math.abs(cz) < l0Half + l1Step;
      if (touchesInner) {
        const xm = x + l0Step;
        const zm = z + l0Step;
        addQuad(x, z, xm, zm);
        addQuad(xm, z, x + l1Step, zm);
        addQuad(x, zm, xm, z + l1Step);
        addQuad(xm, zm, x + l1Step, z + l1Step);
      } else {
        addQuad(x, z, x + l1Step, z + l1Step);
      }
    }
  }

  // Level 2: Far valley horizon clipmap ring (-304..304m outside -224..224m, step 16m)
  const l2Half = 304;
  const l2Step = 16;
  for (let z = -l2Half; z < l2Half; z += l2Step) {
    for (let x = -l2Half; x < l2Half; x += l2Step) {
      const cx = x + l2Step * 0.5;
      const cz = z + l2Step * 0.5;
      if (Math.abs(cx) < l1Half && Math.abs(cz) < l1Half) continue;

      const touchesMid =
        Math.abs(cx) < l1Half + l2Step && Math.abs(cz) < l1Half + l2Step;
      if (touchesMid) {
        const xm = x + l1Step;
        const zm = z + l1Step;
        addQuad(x, z, xm, zm);
        addQuad(xm, z, x + l2Step, zm);
        addQuad(x, zm, xm, z + l2Step);
        addQuad(xm, zm, x + l2Step, z + l2Step);
      } else {
        addQuad(x, z, x + l2Step, z + l2Step);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export interface Terrain3DInstance {
  storage: Terrain3DStorage;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  setWeatherUniforms: (wetness: number, ashCover: number) => void;
  dispose: () => void;
}

/**
 * Creates the full Terrain3D mesh + GPU Auto-Shader PBR material.
 */
export function createTerrain3DSystem(
  renderer: THREE.WebGLRenderer,
  asphaltMap: THREE.Texture,
  concreteMap: THREE.Texture,
  bumpMap: THREE.Texture,
): Terrain3DInstance {
  const storage = new Terrain3DStorage({ worldSize: 620, gridResolution: 257 });
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const soilMap = createIrradiatedSoilTexture(maxAniso);

  const controlTexture = new THREE.DataTexture(
    storage.controlData,
    storage.gridResolution,
    storage.gridResolution,
    THREE.RGBAFormat,
  );
  controlTexture.magFilter = THREE.LinearFilter;
  controlTexture.minFilter = THREE.LinearFilter;
  controlTexture.wrapS = THREE.ClampToEdgeWrapping;
  controlTexture.wrapT = THREE.ClampToEdgeWrapping;
  controlTexture.needsUpdate = true;

  const uniforms = {
    uControlMap: { value: controlTexture },
    uAsphaltTex: { value: asphaltMap },
    uConcreteTex: { value: concreteMap },
    uSoilTex: { value: soilMap },
    uWetness: { value: 0.25 },
    uAshCover: { value: 0.08 },
    uWorldSize: { value: storage.worldSize },
  };

  // Extend MeshStandardMaterial via onBeforeCompile so Three.js PBR lighting,
  // RoomEnvironment IBL, shadows, flashlight SpotLight, and weather fog work natively!
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap,
    bumpScale: 0.09,
    roughness: 0.84,
    metalness: 0.06,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uControlMap = uniforms.uControlMap;
    shader.uniforms.uAsphaltTex = uniforms.uAsphaltTex;
    shader.uniforms.uConcreteTex = uniforms.uConcreteTex;
    shader.uniforms.uSoilTex = uniforms.uSoilTex;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uAshCover = uniforms.uAshCover;
    shader.uniforms.uWorldSize = uniforms.uWorldSize;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vT3dWorldPos;
        varying vec3 vT3dWorldNormal;
        varying vec2 vT3dControlUv;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 t3dWp = modelMatrix * vec4(transformed, 1.0);
        vT3dWorldPos = t3dWp.xyz;
        vT3dWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vT3dControlUv = uv;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform sampler2D uControlMap;
        uniform sampler2D uAsphaltTex;
        uniform sampler2D uConcreteTex;
        uniform sampler2D uSoilTex;
        uniform float uWetness;
        uniform float uAshCover;
        uniform float uWorldSize;
        varying vec3 vT3dWorldPos;
        varying vec3 vT3dWorldNormal;
        varying vec2 vT3dControlUv;

        float t3dHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float t3dNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(t3dHash(i), t3dHash(i + vec2(1.0, 0.0)), u.x),
            mix(t3dHash(i + vec2(0.0, 1.0)), t3dHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        `,
      )
      .replace(
        '#include <map_fragment>',
        `
        // Terrain3D Auto-Shader: Control-map splatting + slope rock auto-blend + dual-scale macro detiling
        vec4 ctrl = texture2D(uControlMap, vT3dControlUv);
        vec2 worldUv = vT3dWorldPos.xz;

        // Dual-scale rotated UV detiling to eliminate repetition across 320m Exclusion Zone
        vec2 rotUv = mat2(0.8, -0.6, 0.6, 0.8) * worldUv;
        float macroVar = t3dNoise(worldUv * 0.045) * 0.65 + t3dNoise(worldUv * 0.14) * 0.35;
        float puddleMask = smoothstep(0.56, 0.78, t3dNoise(worldUv * 0.18 + 3.1));

        vec3 colAsphalt = mix(
          texture2D(uAsphaltTex, worldUv * 0.14).rgb,
          texture2D(uAsphaltTex, rotUv * 0.045).rgb,
          0.32
        );
        vec3 colConcrete = mix(
          texture2D(uConcreteTex, worldUv * 0.11).rgb,
          texture2D(uConcreteTex, rotUv * 0.035).rgb,
          0.28
        ) * 0.88;
        vec3 colSoil = mix(
          texture2D(uSoilTex, worldUv * 0.13).rgb,
          texture2D(uSoilTex, rotUv * 0.04).rgb,
          0.35
        );
        // Craggy Pripyat shale/rubble slope layer
        vec3 colSlope = colConcrete * vec3(0.76, 0.72, 0.66) * (0.75 + 0.45 * macroVar);

        float slope = 1.0 - clamp(vT3dWorldNormal.y, 0.0, 1.0);
        float autoRockWeight = smoothstep(0.08, 0.28, slope);
        float heightDryWeight = smoothstep(2.4, 8.5, vT3dWorldPos.y);

        vec3 splatColor =
          colAsphalt * ctrl.r +
          colConcrete * ctrl.g +
          colSoil * ctrl.b +
          colSlope * ctrl.a;

        // Apply Terrain3D slope & elevation auto-shader blending
        splatColor = mix(splatColor, colSlope, clamp(autoRockWeight * 0.88, 0.0, 0.92));
        splatColor = mix(splatColor, colSoil * vec3(0.92, 0.78, 0.68), heightDryWeight * 0.32);

        // Macro variation (breaks up large flat zones naturally)
        splatColor *= (0.78 + 0.36 * macroVar);

        // Weather reactivity: wet rain darkening + ash blizzard fallout dusting on upward faces
        float rainDarken = mix(1.0, 0.68, uWetness * (0.45 + 0.55 * puddleMask) * (ctrl.r + ctrl.g));
        splatColor *= rainDarken;
        float ashMask = uAshCover * smoothstep(0.25, 0.85, vT3dWorldNormal.y) * (0.55 + 0.45 * macroVar);
        splatColor = mix(splatColor, vec3(0.66, 0.68, 0.67), clamp(ashMask, 0.0, 0.55));

        // Subtle painted road lane guide markings on central Sector 4 avenue
        float centerRoadLine = (1.0 - smoothstep(0.08, 0.18, abs(vT3dWorldPos.x)))
          * step(0.45, fract(vT3dWorldPos.z * 0.18))
          * smoothstep(0.5, 0.8, ctrl.r)
          * step(-24.0, vT3dWorldPos.z) * step(vT3dWorldPos.z, 84.0);
        splatColor = mix(splatColor, vec3(0.68, 0.56, 0.28), centerRoadLine * 0.55);

        diffuseColor.rgb *= splatColor;
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        vec4 rCtrl = texture2D(uControlMap, vT3dControlUv);
        float rPuddle = smoothstep(0.54, 0.76, t3dNoise(vT3dWorldPos.xz * 0.18 + 3.1));
        float wetRoad = uWetness * rPuddle * clamp(rCtrl.r + rCtrl.g * 0.6, 0.0, 1.0);
        roughnessFactor = clamp(mix(0.88, 0.22, wetRoad) - rCtrl.r * 0.08, 0.18, 0.96);
        `,
      );
  };
  material.customProgramCacheKey = () => 'terrain3d-chernobyl-auto-shader-v1';

  const geometry = buildClipmapTerrainGeometry(storage);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = 'Terrain3DClipmap';

  return {
    storage,
    mesh,
    material,
    setWeatherUniforms: (wetness: number, ashCover: number) => {
      uniforms.uWetness.value = wetness;
      uniforms.uAshCover.value = ashCover;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      controlTexture.dispose();
      soilMap.dispose();
    },
  };
}

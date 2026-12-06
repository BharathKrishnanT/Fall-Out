import * as THREE from 'three';

export const ASSET_PATHS = {
  concrete: '/src/assets/images/tex_concrete_chernobyl_1796533776787.jpg',
  rustMetal: '/src/assets/images/tex_rust_metal_1796533778756.jpg',
  asphalt: '/src/assets/images/tex_asphalt_wet_1796533778401.jpg',
  cutsceneReactor: '/src/assets/images/cutscene_reactor_1796533779516.jpg',
  cutsceneAnomaly: '/src/assets/images/cutscene_anomaly_1796533780265.jpg',
} as const;

export interface MaterialLibrary {
  asphalt: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  rustMetal: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  glassCanopy: THREE.MeshPhysicalMaterial;
  chimneyRed: THREE.MeshStandardMaterial;
  chimneyWhite: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  asphaltMap: THREE.Texture;
  concreteMap: THREE.Texture;
  bumpMap: THREE.Texture;
  dispose: () => void;
}

function createNoiseBumpTexture(size: number, contrast: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.max(0, Math.min(255, Math.floor(128 + (Math.random() - 0.5) * contrast)));
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates real tangent-space Sobel normal map + physically calibrated roughness map
 * from a loaded photo texture so wet puddles, concrete aggregate, and corroded metal
 * respond sharply to directional moonlight, sodium floodlights, and the player's flashlight.
 */
function deriveSobelPbrMaps(
  img: HTMLImageElement | HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  opts: { normalStrength: number; minRough: number; maxRough: number; invertRough?: boolean; size?: number },
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = opts.size ?? 256;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = size;
  srcCanvas.height = size;
  const srcCtx = srcCanvas.getContext('2d');
  if (srcCtx) {
    srcCtx.drawImage(img, 0, 0, size, size);
  }
  const srcData = srcCtx ? srcCtx.getImageData(0, 0, size, size).data : new Uint8ClampedArray(size * size * 4);

  // Grayscale luminance buffer
  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    lum[i] = (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  }

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const normCtx = normCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');

  if (normCtx && roughCtx) {
    const normImg = normCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const nOut = normImg.data;
    const rOut = roughImg.data;
    const sample = (x: number, y: number) => lum[((y + size) % size) * size + ((x + size) % size)];
    const str = opts.normalStrength;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const c = sample(x, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * str;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * str;
        const invLen = 1 / Math.hypot(dX, dY, 1);

        const outIdx = (y * size + x) * 4;
        nOut[outIdx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
        nOut[outIdx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
        nOut[outIdx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
        nOut[outIdx + 3] = 255;

        const roughT = opts.invertRough ? 1 - c : c;
        const roughVal = Math.round(
          Math.max(0, Math.min(1, opts.minRough + (opts.maxRough - opts.minRough) * roughT)) * 255,
        );
        rOut[outIdx] = roughVal;
        rOut[outIdx + 1] = roughVal;
        rOut[outIdx + 2] = roughVal;
        rOut[outIdx + 3] = 255;
      }
    }

    normCtx.putImageData(normImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const configure = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    normalMap: configure(normCanvas),
    roughnessMap: configure(roughCanvas),
  };
}

function createHazardStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c49622';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#181a1b';
    for (let i = -256; i < 512; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 22, 0);
      ctx.lineTo(i - 106, 256);
      ctx.lineTo(i - 128, 256);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(20, 22, 20, 0.28)';
    for (let j = 0; j < 280; j++) {
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 8, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.72)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): MaterialLibrary {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];
  let disposed = false;

  const bumpFine = createNoiseBumpTexture(256, 130);
  bumpFine.repeat.set(8, 8);
  const bumpCoarse = createNoiseBumpTexture(256, 180);
  bumpCoarse.repeat.set(3, 3);
  const hazardTex = createHazardStripeTexture();
  hazardTex.anisotropy = maxAniso;
  const shadowTex = createRadialShadowTexture();
  textures.push(bumpFine, bumpCoarse, hazardTex, shadowTex);

  const asphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: bumpFine,
    bumpScale: 0.08,
    roughness: 0.72,
    metalness: 0.1,
    envMapIntensity: 1.15,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: bumpCoarse,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.85,
  });

  const concreteDark = new THREE.MeshStandardMaterial({
    color: 0xaab0ab,
    bumpMap: bumpCoarse,
    bumpScale: 0.16,
    roughness: 0.92,
    metalness: 0.05,
    envMapIntensity: 0.8,
  });

  const rustMetal = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: bumpFine,
    bumpScale: 0.1,
    roughness: 0.56,
    metalness: 0.68,
    envMapIntensity: 1.25,
  });

  const loadPbrTile = (
    url: string,
    repeatX: number,
    repeatY: number,
    targets: THREE.MeshStandardMaterial[],
    pbrOpts: { normalStrength: number; minRough: number; maxRough: number; invertRough?: boolean; normalScale: number },
  ) => {
    const tex = loader.load(url, (loaded) => {
      if (disposed || !loaded.image) return;
      const derived = deriveSobelPbrMaps(loaded.image as HTMLImageElement, repeatX, repeatY, maxAniso, {
        normalStrength: pbrOpts.normalStrength,
        minRough: pbrOpts.minRough,
        maxRough: pbrOpts.maxRough,
        invertRough: pbrOpts.invertRough,
        size: isSoftwareGl ? 192 : 256,
      });
      textures.push(derived.normalMap, derived.roughnessMap);
      for (const mat of targets) {
        mat.normalMap = derived.normalMap;
        mat.normalScale.set(pbrOpts.normalScale, pbrOpts.normalScale);
        mat.roughnessMap = derived.roughnessMap;
        mat.roughness = 1.0;
        mat.bumpMap = null;
        mat.needsUpdate = true;
      }
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    textures.push(tex);
    for (const mat of targets) {
      mat.map = tex;
    }
    return tex;
  };

  // Wet asphalt: dark areas become reflective puddles (low roughness ~0.24), bright aggregate stays rough (~0.88)
  const asphaltMap = loadPbrTile(ASSET_PATHS.asphalt, 24, 24, [asphalt], {
    normalStrength: 2.2,
    minRough: 0.24,
    maxRough: 0.88,
    normalScale: 0.85,
  });

  // Weathered Soviet concrete: deep pitted aggregate normals & damp streaks
  const concreteMap = loadPbrTile(ASSET_PATHS.concrete, 4, 2, [concrete, concreteDark], {
    normalStrength: 2.8,
    minRough: 0.68,
    maxRough: 0.96,
    normalScale: 1.05,
  });

  // Corroded steel: matte rust patches contrasting with specular exposed metal edges
  loadPbrTile(ASSET_PATHS.rustMetal, 2, 2, [rustMetal], {
    normalStrength: 2.4,
    minRough: 0.3,
    maxRough: 0.84,
    invertRough: true,
    normalScale: 0.95,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x353b3e,
    bumpMap: bumpFine,
    bumpScale: 0.05,
    roughness: 0.34,
    metalness: 0.86,
    envMapIntensity: 1.35,
  });

  const hazardStripe = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardTex,
    roughness: 0.62,
    metalness: 0.24,
    envMapIntensity: 0.95,
  });

  const glassCanopy = new THREE.MeshPhysicalMaterial({
    color: 0x7c9ca8,
    roughness: 0.12,
    metalness: 0.12,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.45 : 0.88,
    ior: 1.5,
    clearcoat: 1.0,
    envMapIntensity: 1.4,
    depthWrite: false,
  });

  const chimneyRed = new THREE.MeshStandardMaterial({
    color: 0x8f3428,
    bumpMap: bumpFine,
    bumpScale: 0.06,
    roughness: 0.76,
    metalness: 0.16,
    envMapIntensity: 0.85,
  });

  const chimneyWhite = new THREE.MeshStandardMaterial({
    color: 0xc2c3bc,
    bumpMap: bumpFine,
    bumpScale: 0.06,
    roughness: 0.82,
    metalness: 0.08,
    envMapIntensity: 0.85,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  const materials = [
    asphalt,
    concrete,
    concreteDark,
    rustMetal,
    darkSteel,
    hazardStripe,
    glassCanopy,
    chimneyRed,
    chimneyWhite,
    contactShadow,
  ];

  return {
    asphalt,
    concrete,
    concreteDark,
    rustMetal,
    darkSteel,
    hazardStripe,
    glassCanopy,
    chimneyRed,
    chimneyWhite,
    contactShadow,
    asphaltMap,
    concreteMap,
    bumpMap: bumpCoarse,
    dispose: () => {
      disposed = true;
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

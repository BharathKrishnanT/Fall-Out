import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { WeatherType } from '../types';

export interface WeatherAtmospherePalette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  cloudTint: THREE.Color;
  reactorGlow: THREE.Color;
  cloudDensity: number;
  cloudSpeed: number;
  lightningChance: number;
}

export const WEATHER_SKY_PALETTES: Record<WeatherType, WeatherAtmospherePalette> = {
  mist: {
    zenith: new THREE.Color(0x131d26),
    horizon: new THREE.Color(0x31404a),
    cloudTint: new THREE.Color(0x4b5c66),
    reactorGlow: new THREE.Color(0x28b8cf),
    cloudDensity: 0.62,
    cloudSpeed: 0.015,
    lightningChance: 0.0,
  },
  acid_rain: {
    zenith: new THREE.Color(0x121d16),
    horizon: new THREE.Color(0x324234),
    cloudTint: new THREE.Color(0x4a5e4b),
    reactorGlow: new THREE.Color(0x4be396),
    cloudDensity: 0.76,
    cloudSpeed: 0.028,
    lightningChance: 0.08,
  },
  fallout_storm: {
    zenith: new THREE.Color(0x1f1610),
    horizon: new THREE.Color(0x4a3929),
    cloudTint: new THREE.Color(0x634e39),
    reactorGlow: new THREE.Color(0x24d1e0),
    cloudDensity: 0.86,
    cloudSpeed: 0.045,
    lightningChance: 0.22,
  },
  ash_blizzard: {
    zenith: new THREE.Color(0x1e2227),
    horizon: new THREE.Color(0x42484e),
    cloudTint: new THREE.Color(0x5d646b),
    reactorGlow: new THREE.Color(0x39c4d6),
    cloudDensity: 0.82,
    cloudSpeed: 0.036,
    lightningChance: 0.04,
  },
};

/**
 * Generates a moody Chernobyl overcast twilight + sodium floodlight PMREM environment texture
 * so wet asphalt, steel, and imported PBR assets reflect realistic dark sky and amber lamps
 * instead of bright white studio walls.
 */
export function createChernobylEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x111920);

  // Neutral stormy twilight sky dome hemisphere panels
  const skyPanel = new THREE.Mesh(
    new THREE.SphereGeometry(24, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x2b3136, side: THREE.BackSide }),
  );
  envScene.add(skyPanel);

  // Dark wet ground bounce
  const groundBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: 0x111312, side: THREE.DoubleSide }),
  );
  groundBounce.rotation.x = -Math.PI / 2;
  groundBounce.position.y = -4;
  envScene.add(groundBounce);

  // Warm amber sodium floodlight specular emitters
  const sodiumMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb85c).multiplyScalar(2.8) });
  const sodiumPositions: Array<[number, number, number]> = [
    [-12, 8, 10],
    [12, 8, 10],
    [-14, 7, -12],
    [14, 7, -12],
  ];
  for (const [x, y, z] of sodiumPositions) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 0.4), sodiumMat);
    strip.position.set(x, y, z);
    strip.lookAt(0, 0, 0);
    envScene.add(strip);
  }

  // Subtle Cherenkov reactor horizon bounce on north side
  const cherenkovPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a8ea3).multiplyScalar(0.85), side: THREE.DoubleSide }),
  );
  cherenkovPanel.position.set(0, 4, -18);
  envScene.add(cherenkovPanel);

  // Subtle moonlight silver key break in the clouds
  const moonBreak = new THREE.Mesh(
    new THREE.CircleGeometry(4.5, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc8d2da).multiplyScalar(2.0), side: THREE.DoubleSide }),
  );
  moonBreak.position.set(10, 14, 12);
  moonBreak.lookAt(0, 0, 0);
  envScene.add(moonBreak);

  const rt = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();

  // Dispose temporary geometry & materials
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });

  return rt.texture;
}

export interface ChernobylAtmosphereRig {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  update: (
    dt: number,
    elapsed: number,
    weather: WeatherType,
    cameraPos: THREE.Vector3,
    powerRestored: boolean,
    blowoutIntensity?: number,
  ) => number;
  addVolumetricFloodlightCone: (x: number, y: number, z: number, height: number, radius: number) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uCloudTint;
  uniform vec3 uReactorGlow;
  uniform float uCloudDensity;
  uniform float uCloudSpeed;
  uniform float uLightning;
  uniform float uBlowout;

  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(3.1, 1.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Base overcast Chernobyl sky gradient
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));

    // Moonlit rim behind drifting storm clouds (SE sky)
    vec3 moonDir = normalize(vec3(0.42, 0.48, 0.68));
    float moonAmt = max(dot(dir, moonDir), 0.0);
    float moonHalo = pow(moonAmt, 14.0) * 0.28 + pow(moonAmt, 96.0) * 0.55;

    // Reactor No. 4 eerie ionized Cherenkov atmospheric plume in the North (-Z)
    vec3 reactorDir = normalize(vec3(0.0, 0.14, -1.0));
    float reactorBeam = pow(max(dot(dir, reactorDir), 0.0), 10.0) * smoothstep(0.55, 0.0, h);
    float verticalIon = exp(-abs(dir.x) * 7.5) * smoothstep(-0.2, -0.85, dir.z) * smoothstep(0.52, 0.02, h);
    float pulse = 0.85 + 0.15 * sin(uTime * 1.4);
    col += uReactorGlow * (reactorBeam * 0.34 + verticalIon * 0.24) * pulse;

    // Procedural drifting multi-layer storm cloud deck
    if (dir.y > 0.01) {
      vec2 uv = dir.xz / (dir.y + 0.22);
      vec2 drift = vec2(uTime * uCloudSpeed * 2.2, uTime * uCloudSpeed * 1.1);
      float c1 = fbm(uv * 1.15 + drift);
      float c2 = fbm(uv * 2.4 - drift * 0.7);
      float cloud = smoothstep(0.32, 0.84, c1 * 0.65 + c2 * 0.35 + (uCloudDensity - 0.55) * 0.35);
      float horizonFade = smoothstep(0.01, 0.24, h);
      vec3 cloudColor = uCloudTint * (0.68 + 0.45 * c2) + vec3(0.52, 0.64, 0.74) * moonHalo * (1.0 - cloud * 0.6);
      // Subtle underlit Cherenkov bounce on northern cloud bellies
      cloudColor += uReactorGlow * verticalIon * 0.32;
      col = mix(col, cloudColor, cloud * horizonFade * 0.82);
    }

    col += vec3(0.68, 0.8, 0.92) * moonHalo * (1.0 - uCloudDensity * 0.45);

    // Crimson Blowout emission sky overdrive + ionized atmospheric veins
    if (uBlowout > 0.01) {
      vec3 crimsonZenith = vec3(0.32, 0.03, 0.04);
      vec3 crimsonHorizon = vec3(0.74, 0.12, 0.09);
      vec3 crimsonBase = mix(crimsonHorizon, crimsonZenith, pow(h, 0.52));
      float vein = pow(max(0.0, sin(dir.x * 18.0 + uTime * 3.2) * cos(dir.z * 14.0 - uTime * 2.4)), 4.0);
      col = mix(col, crimsonBase + vec3(0.95, 0.25, 0.28) * vein * 0.28, clamp(uBlowout * 0.88, 0.0, 0.92));
    }

    // Distant storm / Blowout static lightning sheet flash
    vec3 flashCol = mix(vec3(0.62, 0.72, 0.86), vec3(1.0, 0.42, 0.48), clamp(uBlowout, 0.0, 1.0));
    col += flashCol * uLightning * smoothstep(0.0, 0.4, h);

    // Ground horizon mist blend
    float fogBand = exp(-abs(dir.y) * 9.5);
    vec3 horizonMix = mix(uHorizon * 1.08, vec3(0.62, 0.11, 0.09), clamp(uBlowout * 0.85, 0.0, 0.85));
    col = mix(col, horizonMix, fogBand * 0.68);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const VOLUMETRIC_CONE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VOLUMETRIC_CONE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float edgeFade = pow(abs(dot(normalize(vNormal), viewDir)), 1.75);
    float verticalFade = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
    float dustShimmer = 0.88 + 0.12 * sin(vUv.y * 16.0 - uTime * 1.8 + vUv.x * 12.0);
    float alpha = edgeFade * verticalFade * uOpacity * dustShimmer;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export function createChernobylAtmosphere(reactorX = 0, reactorZ = -48): ChernobylAtmosphereRig {
  const group = new THREE.Group();
  group.name = 'ChernobylAtmosphere';

  const initPal = WEATHER_SKY_PALETTES.mist;
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: initPal.zenith.clone() },
    uHorizon: { value: initPal.horizon.clone() },
    uCloudTint: { value: initPal.cloudTint.clone() },
    uReactorGlow: { value: initPal.reactorGlow.clone() },
    uCloudDensity: { value: initPal.cloudDensity },
    uCloudSpeed: { value: initPal.cloudSpeed },
    uLightning: { value: 0 },
    uBlowout: { value: 0 },
  };

  const skyGeo = new THREE.SphereGeometry(280, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // Reactor No. 4 Cherenkov ionizing sky column
  const plumeUniforms = {
    uColor: { value: new THREE.Color(0x28c8e2) },
    uOpacity: { value: 0.16 },
    uTime: { value: 0 },
  };
  const plumeGeo = new THREE.CylinderGeometry(3.2, 8.5, 42, 18, 1, true);
  const plumeMat = new THREE.ShaderMaterial({
    uniforms: plumeUniforms,
    vertexShader: VOLUMETRIC_CONE_VERTEX,
    fragmentShader: VOLUMETRIC_CONE_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
  plumeMesh.position.set(reactorX, 24, reactorZ);
  group.add(plumeMesh);

  const coneMaterials: THREE.ShaderMaterial[] = [plumeMat];
  const geometries: THREE.BufferGeometry[] = [skyGeo, plumeGeo];

  const addVolumetricFloodlightCone = (x: number, y: number, z: number, height: number, radius: number) => {
    const coneGeo = new THREE.CylinderGeometry(0.45, radius, height, 16, 1, true);
    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffbd66) },
        uOpacity: { value: 0.16 },
        uTime: { value: 0 },
      },
      vertexShader: VOLUMETRIC_CONE_VERTEX,
      fragmentShader: VOLUMETRIC_CONE_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(x, y - height * 0.5, z);
    group.add(cone);
    coneMaterials.push(coneMat);
    geometries.push(coneGeo);
  };

  // 3D jagged sky static lightning bolts arcing overhead during Blowouts & Fallout Storms
  const boltCount = 3;
  const boltMeshes: THREE.Line[] = [];
  const boltMats: THREE.LineBasicMaterial[] = [];
  const boltVertsPerBolt = 10;

  const regenerateBoltPositions = (geo: THREE.BufferGeometry, cx: number, cz: number) => {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const angle = Math.random() * Math.PI * 2;
    const radius = 55 + Math.random() * 85;
    let bx = cx + Math.cos(angle) * radius;
    let bz = cz + Math.sin(angle) * radius;
    const topY = 82 + Math.random() * 26;
    const botY = 10 + Math.random() * 14;
    for (let i = 0; i < boltVertsPerBolt; i++) {
      const t = i / (boltVertsPerBolt - 1);
      const y = topY + (botY - topY) * t;
      const jitter = i === 0 || i === boltVertsPerBolt - 1 ? 0 : 6.5;
      pos.setXYZ(i, bx + (Math.random() - 0.5) * jitter, y, bz + (Math.random() - 0.5) * jitter);
      bx += (Math.random() - 0.5) * 4.5;
      bz += (Math.random() - 0.5) * 4.5;
    }
    pos.needsUpdate = true;
  };

  for (let b = 0; b < boltCount; b++) {
    const arr = new Float32Array(boltVertsPerBolt * 3);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const boltMat = new THREE.LineBasicMaterial({
      color: 0xff9ea8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(boltGeo, boltMat);
    line.frustumCulled = false;
    line.visible = false;
    group.add(line);
    boltMeshes.push(line);
    boltMats.push(boltMat);
    geometries.push(boltGeo);
  }

  let lightningFlash = 0;
  let lightningCooldown = 6;
  let boltFlashTimer = 0;

  return {
    group,
    skyMesh,
    addVolumetricFloodlightCone,
    update: (dt, elapsed, weather, cameraPos, powerRestored, blowoutIntensity = 0) => {
      skyMesh.position.copy(cameraPos);
      skyUniforms.uTime.value = elapsed;
      skyUniforms.uBlowout.value = Math.max(0, Math.min(1, blowoutIntensity));

      const pal = WEATHER_SKY_PALETTES[weather];
      const lerpAlpha = Math.min(1, dt * 1.4);
      skyUniforms.uZenith.value.lerp(pal.zenith, lerpAlpha);
      skyUniforms.uHorizon.value.lerp(pal.horizon, lerpAlpha);
      skyUniforms.uCloudTint.value.lerp(pal.cloudTint, lerpAlpha);
      skyUniforms.uReactorGlow.value.lerp(pal.reactorGlow, lerpAlpha);
      skyUniforms.uCloudDensity.value += (pal.cloudDensity - skyUniforms.uCloudDensity.value) * lerpAlpha;
      skyUniforms.uCloudSpeed.value += (pal.cloudSpeed - skyUniforms.uCloudSpeed.value) * lerpAlpha;

      // Occasional storm lightning + intense rapid crimson static lightning during Chernobyl Blowouts
      lightningCooldown -= dt * (blowoutIntensity > 0.15 ? 4.2 : 1.0);
      const effectiveChance = blowoutIntensity > 0.12 ? Math.min(0.95, 0.45 + blowoutIntensity * 0.5) : pal.lightningChance;
      if (effectiveChance > 0 && lightningCooldown <= 0) {
        if (Math.random() < effectiveChance) {
          lightningFlash = 0.78 + Math.random() * 0.48;
          boltFlashTimer = 0.28 + Math.random() * 0.18;
          for (let i = 0; i < boltMeshes.length; i++) {
            regenerateBoltPositions(boltMeshes[i].geometry, cameraPos.x, cameraPos.z);
            boltMats[i].color.setHex(blowoutIntensity > 0.12 ? 0xff7b89 : 0xcce8ff);
            boltMeshes[i].visible = i === 0 || blowoutIntensity > 0.25;
          }
          lightningCooldown = blowoutIntensity > 0.15 ? 1.4 + Math.random() * 2.2 : 7 + Math.random() * 14;
        } else {
          lightningCooldown = blowoutIntensity > 0.15 ? 0.8 : 2.5;
        }
      }
      lightningFlash = Math.max(0, lightningFlash - dt * 2.8);
      skyUniforms.uLightning.value = lightningFlash;

      if (boltFlashTimer > 0) {
        boltFlashTimer = Math.max(0, boltFlashTimer - dt);
        const boltOpacity = Math.min(1, (boltFlashTimer / 0.28) * (0.65 + Math.random() * 0.35));
        for (let i = 0; i < boltMeshes.length; i++) {
          boltMats[i].opacity = boltOpacity;
          if (boltFlashTimer <= 0) boltMeshes[i].visible = false;
        }
      }

      // Update volumetric floodlight shafts & Cherenkov plume
      for (let i = 0; i < coneMaterials.length; i++) {
        const mat = coneMaterials[i];
        mat.uniforms.uTime.value = elapsed;
        if (i === 0) {
          mat.uniforms.uOpacity.value = 0.13 + Math.sin(elapsed * 1.7) * 0.035 + blowoutIntensity * 0.14;
        } else {
          const weatherBoost = weather === 'mist' ? 1.25 : weather === 'ash_blizzard' ? 1.15 : 0.95;
          mat.uniforms.uOpacity.value = (powerRestored ? 0.17 : 0.085) * weatherBoost;
        }
      }

      return lightningFlash;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      skyMat.dispose();
      coneMaterials.forEach((m) => m.dispose());
      boltMats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Custom Filmic Chernobyl Horror Grade Shader:
 * - Subtle moody cinematic contrast & shadow-tint split-toning
 * - Dynamic lens vignette + subtle chromatic aberration scaling with radiation & creature proximity
 * - Fine film grain for photo-realistic cinema look
 */
const CHERNOBYL_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.34 },
    uAberration: { value: 0.0012 },
    uGrain: { value: 0.022 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uAberration;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 caOffset = centered * uAberration * (0.4 + dist * 1.4);

      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, g, b);

      // Subtle cinema S-curve contrast & desaturated cold-shadow / warm-highlight split tone
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 0.94);
      vec3 shadowTint = vec3(0.93, 0.99, 1.04);
      vec3 highlightTint = vec3(1.04, 1.0, 0.94);
      col *= mix(shadowTint, highlightTint, smoothstep(0.18, 0.72, luma));

      // Film grain
      float grain = (rand(vUv * 420.0 + fract(uTime * 17.3)) - 0.5) * uGrain;
      col += grain;

      // Smooth peripheral vignette
      float vig = smoothstep(0.92, 0.32, dist * (1.0 + uVignette));
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export interface ChernobylPostPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  gradePass: ShaderPass;
  setBloomEnabled: (enabled: boolean) => void;
  resize: (width: number, height: number) => void;
  update: (elapsed: number, tension01: number, radiation01: number) => void;
  render: () => void;
  dispose: () => void;
}

export function createChernobylPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
): ChernobylPostPipeline {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.25));
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    0.42, // subtle cinematic bloom on sodium bulbs, Cherenkov vents, creature eyes
    0.55,
    0.84,
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(CHERNOBYL_GRADE_SHADER);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    bloomPass,
    gradePass,
    setBloomEnabled: (enabled) => {
      bloomPass.enabled = enabled;
    },
    resize: (w, h) => {
      composer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.25));
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    },
    update: (elapsed, tension01, radiation01) => {
      gradePass.uniforms.uTime.value = elapsed;
      gradePass.uniforms.uVignette.value = 0.28 + tension01 * 0.28 + radiation01 * 0.14;
      gradePass.uniforms.uAberration.value = 0.001 + tension01 * 0.0042 + radiation01 * 0.003;
      gradePass.uniforms.uGrain.value = 0.02 + radiation01 * 0.032;
    },
    render: () => {
      composer.render();
    },
    dispose: () => {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}

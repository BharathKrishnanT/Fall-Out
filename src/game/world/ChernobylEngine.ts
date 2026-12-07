import * as THREE from 'three';
import {
  ImportedAssetManager,
  buildSector4AssetPlacements,
} from './assetLoader';
import {
  createChernobylAtmosphere,
  createChernobylEnvironment,
  createChernobylPostProcessing,
  type ChernobylAtmosphereRig,
  type ChernobylPostPipeline,
} from './atmosphere';
import type {
  BotDirective,
  CameraViewMode,
  CharacterEmotionTier,
  CraftedItemId,
  EndingKind,
  EscapeMode,
  GameHudSnapshot,
  GamePhase,
  InventoryMap,
  PlayMode,
  PlayerVitalState,
  RemotePlayerState,
  ResourceId,
  ToolId,
  ToolsMap,
  WeatherType,
} from '../types';
import {
  CRAFTING_WORKSHOP_LOCATION,
  DEFAULT_RADIATION_TIME_SEC,
  ESCAPE_MODE_INFO,
  RECIPES,
  RESOURCE_META,
  TOOL_META,
  WEATHER_CONFIGS,
  WEATHER_ORDER,
  applyAntiRad,
  applyFirstAid,
  canOpenContainer,
  checkEscapeReady,
  craftRecipe,
  createEmptyInventory,
  createInitialTools,
  createInitialVitals,
  getCompassBearing,
  getPlayModeRules,
  isWithinCraftingWorkshop,
  resolveCreatureStrike,
  stepRadiationClock,
} from '../rules';
import {
  analyzePlayerMessageTone,
  applyAiPsychologyDelta,
  applyPlayerMessagePsychology,
  selectRespondingCharacter,
} from '../characterPsychology';
import { ChernobylAudioEngine } from '../audio';
import { createMaterialLibrary, type MaterialLibrary } from './textures';
import {
  buildEvacHelicopter,
  buildFloodlightPylon,
  buildLootCrate,
  buildPowerBreaker,
  buildShieldedTruck,
  buildUndergroundRailway,
  hydrateEscapeVehicleWithRealModel,
  type BreakerVisual,
  type EscapeVehicleVisual,
} from './models';
import {
  CREATURE_PACK_SPECS,
  buildCreatureModel,
  buildFirstPersonHazmatArm,
  buildYellowHazmatOperator,
  createCharacterMaterialBank,
  hydrateCreatureWithRealModel,
  updateCreatureVisualAnimation,
  type CharacterMaterialBank,
  type CreatureVisual,
  type HazmatSuitVisual,
} from './characters';
import {
  ENDING_CUTSCENES,
  isVictoryEnding,
  resolveGameOverEndingKind,
  resolveVictoryEndingKind,
} from '../endingCutscenes';
import {
  FacilityPhysicsWorld,
  SectorAiDirector,
  buildVisionOccluders,
  computeSafeThirdPersonCameraPos,
  ensureBvhPatched,
  type DoorStateQuery,
  type PhysicsObstacle,
  type VisionOccluder,
} from './physicsAndAi';
import {
  createAshPhysicsState,
  stepAshPhysics,
  type AshObstacleVolume,
  type AshPhysicsState,
  type WakeActor,
} from './ashPhysics';
import { createTerrain3DSystem, type Terrain3DInstance } from './terrain3d';
import {
  buildReworkedFacilityArchitecture,
  type InteractiveDoorObject,
  type InteriorPlacementAnchor,
} from './buildings';
import {
  buildArmoredVaultSafe,
  buildChainedSupplyBox,
  buildCraftingWorkbench,
  buildDynamicPhysicsProp,
  buildIndoorItemPickup,
  buildToolPickup,
} from './interactables';
import {
  QUALITY_PRESETS,
  createPerformanceGovernor,
  quantizeShadowFocus,
  stepPerformanceGovernor,
  type PerformanceGovernorState,
  type QualityPreset,
} from '../performance';
import {
  DEFAULT_USER_SETTINGS,
  computeHarmonicShake,
  dampValue,
  type UserSettings,
} from '../settings';

const _vec3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (snapshot: GameHudSnapshot) => void;
  onBotChat: (senderName: string, text: string, distanceMeters: number, emotionTier?: CharacterEmotionTier) => void;
  onSystemChat?: (text: string) => void;
  onOpenCraftingWorkshop?: () => void;
  onLocalMoveBroadcast?: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    health: number;
    status: 'alive' | 'injured' | 'dead';
    flashlightOn: boolean;
  }) => void;
  onBreakerRepaired?: (index: number) => void;
  onPartInstalled?: (partId: CraftedItemId) => void;
  onWeatherChanged?: (weather: WeatherType) => void;
  onReviveRemotePlayer?: (targetId: string) => void;
  onContextStatusChange?: (lost: boolean) => void;
}

interface LootNode {
  id: string;
  kind: 'salvage' | 'medical';
  pos: THREE.Vector3;
  looted: boolean;
  group: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  contents: Array<{ res: ResourceId; qty: number }>;
}

interface ChainedBoxNode {
  id: string;
  label: string;
  opened: boolean;
  openProgress: number;
  group: THREE.Group;
  lidPivot: THREE.Group;
  lockGroup: THREE.Group;
  lootInteriorGroup: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  contents: Array<{ res: ResourceId; qty: number }>;
  bonusMed?: 'first_aid' | 'antirad';
}

interface VaultSafeNode {
  id: string;
  label: string;
  opened: boolean;
  openProgress: number;
  group: THREE.Group;
  doorPivot: THREE.Group;
  wheelMesh: THREE.Group;
  lootInteriorGroup: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  contents: Array<{ res: ResourceId; qty: number }>;
  bonusMed?: 'first_aid' | 'antirad';
}

interface ToolPickupNode {
  id: string;
  toolId: ToolId;
  taken: boolean;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
}

interface IndoorItemNode {
  id: string;
  label: string;
  itemKind: 'med_case' | 'iodine_pack' | 'tech_salvage';
  taken: boolean;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  contents: Array<{ res: ResourceId; qty: number }>;
  bonusMed?: 'first_aid' | 'antirad';
}

interface DynamicPropBlueprint {
  id: string;
  kind: 'barrel' | 'crate' | 'rubble';
  x: number;
  y?: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  mass: number;
  mesh: THREE.Group;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ChernobylEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private mats: MaterialLibrary;
  private charMats: CharacterMaterialBank;
  private audio = new ChernobylAudioEngine();

  private terrain3d!: Terrain3DInstance;
  private buildingColliders: PhysicsObstacle[] = [];
  private staticPropColliders: PhysicsObstacle[] = [];
  private aiAvoidanceZones: Array<{ x: number; z: number; radius: number }> = [];
  private ashObstacles: AshObstacleVolume[] = [];
  private doors: InteractiveDoorObject[] = [];
  private interiorAnchors: InteriorPlacementAnchor[] = [];
  private chainedBoxes: ChainedBoxNode[] = [];
  private vaultSafes: VaultSafeNode[] = [];
  private toolPickups: ToolPickupNode[] = [];
  private indoorItems: IndoorItemNode[] = [];
  private dynamicPropBlueprints: DynamicPropBlueprint[] = [];
  private physics!: FacilityPhysicsWorld;
  private ai!: SectorAiDirector;
  private creatureVisuals = new Map<string, CreatureVisual>();
  private botVisuals = new Map<string, HazmatSuitVisual>();
  private remoteVisuals = new Map<string, { visual: HazmatSuitVisual; targetPos: THREE.Vector3; data: RemotePlayerState }>();
  private localPlayerVisual!: HazmatSuitVisual;
  private fpArm!: { group: THREE.Group; lensMat: THREE.MeshStandardMaterial };
  private breakersVisual: BreakerVisual[] = [];
  private breakerPositions: THREE.Vector3[] = [];
  private escapeVisuals!: Record<EscapeMode, EscapeVehicleVisual>;
  private extractionBeacon!: {
    group: THREE.Group;
    beamMat: THREE.MeshBasicMaterial;
    ringMat: THREE.MeshBasicMaterial;
  };
  private lootNodes: LootNode[] = [];
  private interactableProxies: THREE.Object3D[] = [];
  private floodlights: Array<{ bulbMat: THREE.MeshStandardMaterial; light?: THREE.PointLight }> = [];
  private weatherParticles!: THREE.Points;
  private ashPhysics!: AshPhysicsState;
  private creatureVelScratch = new Map<string, { vx: number; vz: number }>();
  private wakeActorsScratch: WakeActor[] = [];
  private doorStateScratch: DoorStateQuery[] = [];
  private doorOccluderScratch: Array<{
    id: string;
    x: number;
    z: number;
    hx: number;
    hz: number;
    rotY: number;
    isOpen: boolean;
  }> = [];
  private visionOccludersScratch: VisionOccluder[] = [];
  private flashlight!: THREE.SpotLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private envTexture: THREE.Texture | null = null;
  private atmosphere!: ChernobylAtmosphereRig;
  private postPipeline: ChernobylPostPipeline | null = null;
  private assetManager!: ImportedAssetManager;
  private raycaster = new THREE.Raycaster();
  private screenCenter = new THREE.Vector2(0, 0);
  private lastThunderFlash = 0;

  // Game state
  private phase: GamePhase = 'title';
  private playMode: PlayMode = 'bots';
  private escapeMode: EscapeMode = 'truck';
  private cameraMode: CameraViewMode = 'first_person';
  private fillWithBots = true;
  private strikeCooldownSec = 5.5;
  private weather: WeatherType = 'mist';
  private weatherTimer = 75;
  private radiationTimeLeft = DEFAULT_RADIATION_TIME_SEC;
  private vitals: PlayerVitalState = createInitialVitals();
  private stamina = 100;
  private flashlightOn = true;
  private flashlightBattery = 100;
  private breakers: [boolean, boolean, boolean] = [false, false, false];
  private inventory: InventoryMap = createEmptyInventory();
  private tools: ToolsMap = createInitialTools();
  private craftedParts: CraftedItemId[] = [];
  private installedParts: CraftedItemId[] = [];
  private roomCode: string | null = null;
  private elapsedSec = 0;
  private causeOfDeath: string | null = null;
  private lastEventBanner: string | null = null;
  private bannerTimer = 0;

  // Animated 3D Ending Cutscene state (for all 5 endings)
  private endingKind: EndingKind | null = null;
  private endingCutsceneElapsed = 0;
  private endingCutsceneDuration = 7.5;
  private endingOrigin = new THREE.Vector3();
  private endingAnchorCreatureId: string | null = null;
  private endingFlashLight: THREE.PointLight | null = null;

  // Player look / input
  private yaw = 0;
  private pitch = -0.04;
  private heldKeys = new Set<string>();
  private virtualMove = { x: 0, y: 0, sprint: false };
  private userSettings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  private currentFov = DEFAULT_USER_SETTINGS.fov;
  private contextLost = false;
  private isPointerLocked = false;
  private isDraggingLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private walkCycle = 0;
  private stepDistAcc = 0;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private titleCamTime = 0;
  private hudEmitAcc = 0;
  private netSyncAcc = 0;
  private interactRayAcc = 0.1;
  private shadowUpdateAcc = 1.0;
  private ashStepAcc = 0;
  private propCullAcc = 1.0;
  private perfGovernor: PerformanceGovernorState = createPerformanceGovernor('high');
  private activeQuality: QualityPreset = QUALITY_PRESETS.high;
  private nearbyProxiesScratch: THREE.Object3D[] = [];
  private prevBotPositionsScratch = new Map<string, { x: number; z: number }>();
  private remoteTargetsScratch: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    status: 'alive' | 'injured' | 'dead';
    noisy: boolean;
  }> = [];
  private playerPosScratch = new THREE.Vector3();
  private escapePosScratch = new THREE.Vector3();
  private worldHeliPosScratch = new THREE.Vector3();
  private nearbyPrompt: string | null = null;
  private interactTargetId: string | null = null;
  private lastFrameTime = performance.now();
  private lastSimTime = performance.now();
  private frameId = 0;
  private simIntervalId = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    ensureBvhPatched();
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    const initialWeather = WEATHER_CONFIGS.mist;
    this.scene.background = new THREE.Color(initialWeather.skyColorHex);
    this.scene.fog = new THREE.FogExp2(initialWeather.skyColorHex, initialWeather.fogDensity);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.1, 340);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.5 : Math.min(window.devicePixelRatio, this.activeQuality.maxPixelRatio));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Moody Chernobyl overcast twilight + sodium floodlight PMREM reflections (GPU path)
    if (!this.isSoftwareGl) {
      this.envTexture = createChernobylEnvironment(this.renderer);
      this.scene.environment = this.envTexture;
    }

    this.mats = createMaterialLibrary(this.renderer, this.isSoftwareGl);
    this.charMats = createCharacterMaterialBank();
    this.atmosphere = createChernobylAtmosphere(0, -48);
    this.scene.add(this.atmosphere.group);

    this.assetManager = new ImportedAssetManager(this.isSoftwareGl);
    this.scene.add(this.assetManager.getGroup());

    this.setupLighting();
    this.buildChernobylFacility();
    this.setupWeatherParticles();
    this.resetSimulation('bots', 'truck');
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.postPipeline = createChernobylPostProcessing(this.renderer, this.scene, this.camera, w, h);
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastFrameTime = performance.now();
    this.lastSimTime = performance.now();
    if (this.isSoftwareGl) {
      this.simIntervalId = window.setInterval(this.stepSoftwareSim, 50);
    }
    this.loop();
  }

  private setupLighting() {
    // Cool overcast twilight sky/ground HemisphereLight fill
    this.hemiLight = new THREE.HemisphereLight(0x5d7a90, 0x202420, 0.78);
    this.scene.add(this.hemiLight);

    // Warm sodium/twilight directional key light with tight player-following texel-snapped shadow frustum
    this.keyLight = new THREE.DirectionalLight(0xf3c68a, 1.42);
    this.keyLight.position.set(28, 44, 32);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isSoftwareGl ? 512 : 1024;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 115;
    const d = 42;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Cool northern silver moonlight rim DirectionalLight for natural 3D silhouette separation
    this.rimLight = new THREE.DirectionalLight(0xa3b8c7, 0.46);
    this.rimLight.position.set(-24, 28, -44);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // First-person tactical flashlight SpotLight + Yellow Hazmat Suit Arm Viewmodel attached to camera
    this.flashlight = new THREE.SpotLight(0xfff1d6, 5.2, 42, Math.PI / 5.2, 0.58, 1.45);
    this.flashlight.position.set(0.28, -0.22, -0.35);
    this.flashlight.target.position.set(0, -0.1, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    this.fpArm = buildFirstPersonHazmatArm(this.mats, this.charMats);
    this.fpArm.group.visible = false;
    this.camera.add(this.fpArm.group);

    this.scene.add(this.camera);
  }

  private buildChernobylFacility() {
    // 1. TokisanGames/Terrain3D-inspired Multi-LOD Clipmap Terrain + GPU Auto-Shader
    this.terrain3d = createTerrain3DSystem(
      this.renderer,
      this.mats.asphaltMap,
      this.mats.concreteMap,
      this.mats.bumpMap,
    );
    this.scene.add(this.terrain3d.mesh);
    const groundY = (x: number, z: number) => this.terrain3d.storage.getHeightAt(x, z);

    // 2. Reworked Enterable Chernobyl Buildings (Openable Steel Doors + Furnished Interiors + Jolt Wall Colliders)
    const architecture = buildReworkedFacilityArchitecture(this.mats, this.terrain3d.storage);
    this.scene.add(architecture.group);
    this.buildingColliders = architecture.colliders;
    this.doors = architecture.doors;
    this.interiorAnchors = architecture.interiorAnchors;
    this.aiAvoidanceZones = architecture.aiAvoidanceZones;
    this.ashObstacles = architecture.ashObstacles;
    for (const door of this.doors) {
      door.hitProxy.geometry.computeBoundsTree();
      this.interactableProxies.push(door.hitProxy);
    }

    // 3. 4 Industrial Sodium Floodlight Pylons grounded onto Terrain3D (max 4 active PointLights)
    const pylonCoords: Array<[number, number, number]> = [
      [-10, 14, 0],
      [12, 10, Math.PI],
      [-24, -14, 0.4],
      [24, -18, -2.4],
    ];
    for (const [px, pz, rot] of pylonCoords) {
      const py = groundY(px, pz);
      const pylon = buildFloodlightPylon(this.mats);
      pylon.group.position.set(px, py, pz);
      pylon.group.rotation.y = rot;
      this.scene.add(pylon.group);

      const lx = px + Math.cos(rot) * 1.3;
      const ly = py + 8.6;
      const lz = pz - Math.sin(rot) * 1.3;
      const pt = new THREE.PointLight(0xffb454, 15, 36, 1.75);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
      this.atmosphere.addVolumetricFloodlightCone(lx, ly - 0.1, lz, 8.6, 4.4);
      this.floodlights.push({ bulbMat: pylon.bulbMat, light: pt });
    }

    // 4. 3 Power Substations (Breakers) grounded onto Terrain3D
    const breakerCoords: Array<[number, number, number]> = [
      [-12, 6, 0.4],
      [21, 4, -0.5],
      [0, -24, 0],
    ];
    breakerCoords.forEach(([bx, bz, rot], i) => {
      const by = groundY(bx, bz);
      const bv = buildPowerBreaker(this.mats, i);
      bv.group.position.set(bx, by, bz);
      bv.group.rotation.y = rot;
      bv.hitProxy.geometry.computeBoundsTree();
      this.scene.add(bv.group);
      this.breakersVisual.push(bv);
      this.breakerPositions.push(new THREE.Vector3(bx, by, bz));
      this.interactableProxies.push(bv.hitProxy);
      // Solid Jolt collider so players & creatures never walk through power breaker cabinets
      this.staticPropColliders.push({
        x: bx,
        y: by + 1.4,
        z: bz,
        hx: 1.05,
        hy: 1.4,
        hz: 0.72,
        rotY: rot,
      });
    });

    // 5. All 3 Escape Vehicles grounded cleanly to their dedicated sculpted Terrain3D pads + rigid hull colliders
    const truckPos = ESCAPE_MODE_INFO.truck.position;
    const truckY = groundY(truckPos.x, truckPos.z);
    const truck = buildShieldedTruck(this.mats);
    truck.group.position.set(truckPos.x, truckY, truckPos.z);
    truck.group.rotation.y = 0.35;
    truck.hitProxy.geometry.computeBoundsTree();
    this.scene.add(truck.group);
    this.staticPropColliders.push({
      x: truckPos.x,
      y: truckY + 1.75,
      z: truckPos.z,
      hx: 1.42,
      hy: 1.75,
      hz: 3.95,
      rotY: 0.35,
    });

    const heliPos = ESCAPE_MODE_INFO.helicopter.position;
    const heliY = groundY(heliPos.x, heliPos.z);
    const heli = buildEvacHelicopter(this.mats);
    heli.group.position.set(heliPos.x, heliY, heliPos.z);
    heli.group.rotation.y = -0.6;
    heli.hitProxy.geometry.computeBoundsTree();
    // Concrete foundation skirt under helipad deck so it seats deeply into the elevated terrace
    const heliFoundation = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.1, 1.8, 24), this.mats.concreteDark);
    heliFoundation.position.y = -0.85;
    heli.group.add(heliFoundation);
    this.scene.add(heli.group);
    this.staticPropColliders.push({
      x: heliPos.x,
      y: heliY + 1.65,
      z: heliPos.z,
      hx: 1.55,
      hy: 1.65,
      hz: 3.65,
      rotY: -0.6,
    });

    const railPos = ESCAPE_MODE_INFO.railway.position;
    const railY = groundY(railPos.x, railPos.z);
    const rail = buildUndergroundRailway(this.mats);
    rail.group.position.set(railPos.x, railY, railPos.z);
    rail.hitProxy.geometry.computeBoundsTree();
    this.scene.add(rail.group);
    // Rigid railway bunker side pillars + armored railcar hull
    this.staticPropColliders.push(
      { x: railPos.x - 3.4, y: railY + 2.6, z: railPos.z - 2.5, hx: 1.25, hy: 2.6, hz: 2.3, rotY: 0 },
      { x: railPos.x + 3.4, y: railY + 2.6, z: railPos.z - 2.5, hx: 1.25, hy: 2.6, hz: 2.3, rotY: 0 },
      { x: railPos.x, y: railY + 1.35, z: railPos.z + 2.1, hx: 1.18, hy: 1.35, hz: 2.15, rotY: 0 },
    );

    this.escapeVisuals = { truck, helicopter: heli, railway: rail };
    this.interactableProxies.push(truck.hitProxy, heli.hitProxy, rail.hitProxy);

    // Hydrate all 3 extraction vehicles asynchronously with real standalone PBR 3D GLB models!
    void hydrateEscapeVehicleWithRealModel('truck', truck, this.isSoftwareGl);
    void hydrateEscapeVehicleWithRealModel('helicopter', heli, this.isSoftwareGl);
    void hydrateEscapeVehicleWithRealModel('railway', rail, this.isSoftwareGl);

    // Active Escape Route Extraction Beacon Pillar + Pulsing Ground Ring (visually spotlights the active escape mode!)
    const beaconGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xd49b2a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.2, 42, 16, 1, true), beamMat);
    beam.position.y = 21;
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd49b2a,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.1, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    beaconGroup.add(beam, ring);
    this.scene.add(beaconGroup);
    this.extractionBeacon = { group: beaconGroup, beamMat, ringMat };

    // Local Player 3rd-Person Yellow Protective Hazmat Suit (visible in 3P Player View Mode [T]!)
    this.localPlayerVisual = buildYellowHazmatOperator(this.mats, this.charMats, 0x52d68a);
    this.localPlayerVisual.group.visible = false;
    this.scene.add(this.localPlayerVisual.group);

    // 6. 14 Lootable Supply Crates & Medical Lockers grounded across Sector 4 Terrain3D
    const lootSpecs: Array<{
      x: number;
      z: number;
      kind: 'salvage' | 'medical';
      contents: Array<{ res: ResourceId; qty: number }>;
    }> = [
      { x: -6, z: 16, kind: 'salvage', contents: [{ res: 'lead_sheet', qty: 2 }, { res: 'steel_plate', qty: 2 }] },
      { x: 11.8, z: 12.2, kind: 'medical', contents: [{ res: 'bandage_roll', qty: 2 }, { res: 'antiseptic', qty: 2 }, { res: 'iodine_vial', qty: 1 }] },
      { x: -20, z: 12, kind: 'salvage', contents: [{ res: 'copper_wire', qty: 2 }, { res: 'welding_rod', qty: 2 }] },
      { x: 22, z: 14, kind: 'salvage', contents: [{ res: 'circuit_board', qty: 2 }, { res: 'battery_pack', qty: 1 }] },
      { x: -28, z: -2, kind: 'salvage', contents: [{ res: 'fuel_cell', qty: 2 }, { res: 'lead_sheet', qty: 1 }] },
      { x: 26, z: -4, kind: 'salvage', contents: [{ res: 'turbine_bearing', qty: 2 }, { res: 'steel_plate', qty: 2 }] },
      { x: -8, z: -14, kind: 'medical', contents: [{ res: 'iodine_vial', qty: 2 }, { res: 'antiseptic', qty: 1 }] },
      { x: 9, z: -18, kind: 'salvage', contents: [{ res: 'circuit_board', qty: 2 }, { res: 'copper_wire', qty: 2 }] },
      { x: -18, z: -28, kind: 'salvage', contents: [{ res: 'battery_pack', qty: 2 }, { res: 'fuel_cell', qty: 1 }] },
      { x: 18, z: -30, kind: 'salvage', contents: [{ res: 'turbine_bearing', qty: 1 }, { res: 'welding_rod', qty: 2 }] },
      { x: -2, z: -32, kind: 'medical', contents: [{ res: 'bandage_roll', qty: 2 }, { res: 'iodine_vial', qty: 2 }] },
      { x: -40, z: 6, kind: 'salvage', contents: [{ res: 'lead_sheet', qty: 2 }, { res: 'copper_wire', qty: 2 }] },
      { x: 40, z: 4, kind: 'salvage', contents: [{ res: 'fuel_cell', qty: 2 }, { res: 'circuit_board', qty: 1 }] },
      { x: 5.6, z: 3.2, kind: 'salvage', contents: [{ res: 'steel_plate', qty: 2 }, { res: 'battery_pack', qty: 1 }] },
      // Expanded Outer Zone Supply Crates & Medical Lockers
      { x: -62, z: -26, kind: 'salvage', contents: [{ res: 'fuel_cell', qty: 2 }, { res: 'lead_sheet', qty: 2 }] },
      { x: 62, z: -26, kind: 'salvage', contents: [{ res: 'circuit_board', qty: 2 }, { res: 'turbine_bearing', qty: 2 }] },
      { x: -60, z: 32, kind: 'medical', contents: [{ res: 'bandage_roll', qty: 2 }, { res: 'iodine_vial', qty: 2 }, { res: 'antiseptic', qty: 1 }] },
      { x: 60, z: 32, kind: 'salvage', contents: [{ res: 'steel_plate', qty: 2 }, { res: 'welding_rod', qty: 2 }] },
      { x: -8, z: 64, kind: 'salvage', contents: [{ res: 'copper_wire', qty: 2 }, { res: 'battery_pack', qty: 2 }] },
      { x: 10, z: 72, kind: 'medical', contents: [{ res: 'iodine_vial', qty: 2 }, { res: 'bandage_roll', qty: 2 }] },
      // Far-Outer Expanded 620m Exclusion Zone Supply Crates & Medical Lockers
      { x: -102, z: -56, kind: 'salvage', contents: [{ res: 'fuel_cell', qty: 2 }, { res: 'turbine_bearing', qty: 2 }] },
      { x: 102, z: -56, kind: 'salvage', contents: [{ res: 'circuit_board', qty: 2 }, { res: 'battery_pack', qty: 2 }] },
      { x: -102, z: 66, kind: 'salvage', contents: [{ res: 'lead_sheet', qty: 2 }, { res: 'steel_plate', qty: 2 }, { res: 'welding_rod', qty: 2 }] },
      { x: 102, z: 66, kind: 'medical', contents: [{ res: 'bandage_roll', qty: 2 }, { res: 'antiseptic', qty: 2 }, { res: 'iodine_vial', qty: 2 }] },
    ];

    lootSpecs.forEach((spec, idx) => {
      const id = `loot_${idx}`;
      const ly = groundY(spec.x, spec.z);
      const rotY = (idx * 0.7) % Math.PI;
      const built = buildLootCrate(this.mats, id, spec.kind);
      built.group.position.set(spec.x, ly, spec.z);
      built.group.rotation.y = rotY;
      built.hitProxy.geometry.computeBoundsTree();
      this.scene.add(built.group);
      this.interactableProxies.push(built.hitProxy);
      this.staticPropColliders.push({
        x: spec.x,
        y: ly + 0.42,
        z: spec.z,
        hx: 0.56,
        hy: 0.42,
        hz: 0.42,
        rotY,
      });
      this.lootNodes.push({
        id,
        kind: spec.kind,
        pos: new THREE.Vector3(spec.x, ly, spec.z),
        looted: false,
        group: built.group,
        indicatorMat: built.indicatorMat,
        contents: spec.contents,
      });
    });

    // 7. Interactive Indoor Items, Breaching Tools (Bolt Cutters & Plasma Cutter), Chained Boxes, Vault Safes & Jolt Dynamic Props
    const addChainedBox = (
      id: string,
      label: string,
      pos: THREE.Vector3,
      rotY: number,
      contents: Array<{ res: ResourceId; qty: number }>,
      bonusMed?: 'first_aid' | 'antirad',
    ) => {
      const built = buildChainedSupplyBox(this.mats, id);
      built.group.position.copy(pos);
      built.group.rotation.y = rotY;
      built.hitProxy.geometry.computeBoundsTree();
      this.scene.add(built.group);
      this.interactableProxies.push(built.hitProxy);
      this.staticPropColliders.push({
        x: pos.x,
        y: pos.y + 0.45,
        z: pos.z,
        hx: 0.65,
        hy: 0.45,
        hz: 0.46,
        rotY,
      });
      this.chainedBoxes.push({
        id,
        label,
        opened: false,
        openProgress: 0,
        group: built.group,
        lidPivot: built.lidPivot,
        lockGroup: built.lockGroup,
        lootInteriorGroup: built.lootInteriorGroup,
        indicatorMat: built.indicatorMat,
        contents,
        bonusMed,
      });
    };

    const addVaultSafe = (
      id: string,
      label: string,
      pos: THREE.Vector3,
      rotY: number,
      contents: Array<{ res: ResourceId; qty: number }>,
      bonusMed?: 'first_aid' | 'antirad',
    ) => {
      const built = buildArmoredVaultSafe(this.mats, id);
      built.group.position.copy(pos);
      built.group.rotation.y = rotY;
      built.hitProxy.geometry.computeBoundsTree();
      this.scene.add(built.group);
      this.interactableProxies.push(built.hitProxy);
      this.staticPropColliders.push({
        x: pos.x,
        y: pos.y + 0.78,
        z: pos.z,
        hx: 0.62,
        hy: 0.78,
        hz: 0.55,
        rotY,
      });
      this.vaultSafes.push({
        id,
        label,
        opened: false,
        openProgress: 0,
        group: built.group,
        doorPivot: built.doorPivot,
        wheelMesh: built.wheelMesh,
        lootInteriorGroup: built.lootInteriorGroup,
        indicatorMat: built.indicatorMat,
        contents,
        bonusMed,
      });
    };

    const addToolPickup = (id: string, toolId: ToolId, pos: THREE.Vector3, rotY: number) => {
      const built = buildToolPickup(this.mats, id, toolId);
      built.group.position.copy(pos);
      built.group.rotation.y = rotY;
      built.hitProxy.geometry.computeBoundsTree();
      this.scene.add(built.group);
      this.interactableProxies.push(built.hitProxy);
      this.toolPickups.push({
        id,
        toolId,
        taken: false,
        group: built.group,
        hitProxy: built.hitProxy,
      });
    };

    const addIndoorItem = (
      id: string,
      label: string,
      itemKind: 'med_case' | 'iodine_pack' | 'tech_salvage',
      pos: THREE.Vector3,
      rotY: number,
      contents: Array<{ res: ResourceId; qty: number }>,
      bonusMed?: 'first_aid' | 'antirad',
    ) => {
      const built = buildIndoorItemPickup(this.mats, id, itemKind);
      built.group.position.copy(pos);
      built.group.rotation.y = rotY;
      built.hitProxy.geometry.computeBoundsTree();
      this.scene.add(built.group);
      this.interactableProxies.push(built.hitProxy);
      this.indoorItems.push({
        id,
        label,
        itemKind,
        taken: false,
        group: built.group,
        hitProxy: built.hitProxy,
        contents,
        bonusMed,
      });
    };

    const addDynamicProp = (id: string, kind: 'barrel' | 'crate' | 'rubble', x: number, z: number, floorY?: number) => {
      const mesh = buildDynamicPhysicsProp(this.mats, kind);
      const hy = kind === 'barrel' ? 0.48 : kind === 'rubble' ? 0.24 : 0.4;
      const hx = kind === 'barrel' ? 0.34 : kind === 'rubble' ? 0.36 : 0.42;
      const hz = kind === 'barrel' ? 0.34 : kind === 'rubble' ? 0.3 : 0.42;
      const baseFloor = floorY !== undefined ? floorY : groundY(x, z);
      mesh.position.set(x, baseFloor, z);
      this.scene.add(mesh);
      this.dynamicPropBlueprints.push({
        id,
        kind,
        x,
        y: baseFloor + hy + 0.02,
        z,
        hx,
        hy,
        hz,
        mass: kind === 'barrel' ? 18 : kind === 'rubble' ? 14 : 24,
        mesh,
      });
    };

    // Populate all 15 enterable building interiors with the Crafting Workshop bench, tools, stocked safes & chained boxes, indoor pickups & Jolt props
    for (const anchor of this.interiorAnchors) {
      if (anchor.buildingId === 'crafting_workshop') {
        const workbench = buildCraftingWorkbench(this.mats);
        workbench.group.position.copy(anchor.benchTopPos);
        workbench.group.rotation.y = anchor.safeRotY;
        workbench.hitProxy.geometry.computeBoundsTree();
        this.scene.add(workbench.group);
        this.interactableProxies.push(workbench.hitProxy);
        addIndoorItem('indoor_workshop_spares', 'Workshop Spare Parts Kit', 'tech_salvage', anchor.itemPos2, 0.2, [
          { res: 'steel_plate', qty: 1 },
          { res: 'copper_wire', qty: 1 },
          { res: 'welding_rod', qty: 1 },
        ]);
        addDynamicProp('prop_workshop_crate', 'crate', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'security_shed') {
        addToolPickup('tool_bolt_shed', 'bolt_cutters', anchor.benchTopPos, 0.2);
        addChainedBox(
          'box_shed',
          'Checkpoint Spare-Parts Box',
          anchor.boxPos,
          anchor.boxRotY,
          [
            { res: 'steel_plate', qty: 2 },
            { res: 'lead_sheet', qty: 2 },
            { res: 'welding_rod', qty: 2 },
            { res: 'copper_wire', qty: 1 },
          ],
          'first_aid',
        );
        addIndoorItem(
          'indoor_shed_med',
          'Field Trauma Case',
          'med_case',
          anchor.itemPos2,
          0.3,
          [{ res: 'bandage_roll', qty: 2 }, { res: 'antiseptic', qty: 1 }],
          'first_aid',
        );
      } else if (anchor.buildingId === 'pump_house') {
        addVaultSafe(
          'safe_pump',
          'Pump Station Vault Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'circuit_board', qty: 2 },
            { res: 'fuel_cell', qty: 2 },
            { res: 'turbine_bearing', qty: 2 },
          ],
          'antirad',
        );
        addIndoorItem('indoor_pump_tech', 'Pump Control Salvage', 'tech_salvage', anchor.benchTopPos, 0.1, [
          { res: 'copper_wire', qty: 2 },
          { res: 'circuit_board', qty: 2 },
        ]);
        addIndoorItem(
          'indoor_pump_iodine',
          'Potassium Iodide Tray',
          'iodine_pack',
          anchor.itemPos2,
          0,
          [{ res: 'iodine_vial', qty: 2 }],
          'antirad',
        );
        addDynamicProp('prop_pump_barrel', 'barrel', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'mid_west_bunker') {
        addToolPickup('tool_bolt_west', 'bolt_cutters', anchor.benchTopPos, -0.2);
        addChainedBox('box_west', 'Relay Bunker Supply Box', anchor.boxPos, anchor.boxRotY, [
          { res: 'battery_pack', qty: 2 },
          { res: 'copper_wire', qty: 2 },
          { res: 'lead_sheet', qty: 2 },
        ]);
        addIndoorItem('indoor_west_iodine', 'Bunker Iodine Pack', 'iodine_pack', anchor.itemPos2, 0.2, [
          { res: 'iodine_vial', qty: 2 },
          { res: 'antiseptic', qty: 1 },
        ]);
        addDynamicProp('prop_west_crate', 'crate', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'mid_east_bunker') {
        addToolPickup('tool_plasma_east', 'plasma_cutter', anchor.benchTopPos, 0.15);
        addVaultSafe(
          'safe_east',
          'East Relay Armored Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'turbine_bearing', qty: 2 },
            { res: 'battery_pack', qty: 2 },
            { res: 'fuel_cell', qty: 2 },
          ],
          'first_aid',
        );
        addIndoorItem('indoor_east_tech', 'Relay Switchgear Parts', 'tech_salvage', anchor.itemPos2, 0, [
          { res: 'circuit_board', qty: 2 },
          { res: 'welding_rod', qty: 2 },
        ]);
      } else if (anchor.buildingId === 'sw_substation') {
        addToolPickup('tool_plasma_sw', 'plasma_cutter', anchor.benchTopPos, -0.1);
        addVaultSafe(
          'safe_sw',
          'Decon Armory Vault Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'lead_sheet', qty: 3 },
            { res: 'steel_plate', qty: 3 },
            { res: 'fuel_cell', qty: 2 },
          ],
          'antirad',
        );
        addChainedBox('box_sw', 'Decon Munitions Box', anchor.boxPos, anchor.boxRotY, [
          { res: 'welding_rod', qty: 2 },
          { res: 'copper_wire', qty: 2 },
        ]);
        addIndoorItem(
          'indoor_sw_med',
          'Decon First-Aid Case',
          'med_case',
          anchor.itemPos2,
          0.1,
          [{ res: 'bandage_roll', qty: 2 }, { res: 'antiseptic', qty: 2 }],
          'first_aid',
        );
      } else if (anchor.buildingId === 'se_substation') {
        addVaultSafe(
          'safe_se',
          'Control Substation Vault Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'circuit_board', qty: 3 },
            { res: 'turbine_bearing', qty: 2 },
            { res: 'battery_pack', qty: 2 },
          ],
          'antirad',
        );
        addChainedBox('box_se', 'Substation Heavy Chest', anchor.boxPos, anchor.boxRotY, [
          { res: 'steel_plate', qty: 2 },
          { res: 'fuel_cell', qty: 2 },
        ]);
        addIndoorItem('indoor_se_tech', 'Mainframe Circuit Tray', 'tech_salvage', anchor.benchTopPos, 0, [
          { res: 'circuit_board', qty: 2 },
          { res: 'copper_wire', qty: 2 },
        ]);
        addIndoorItem('indoor_se_iodine', 'Emergency KI Vials', 'iodine_pack', anchor.itemPos2, 0.2, [
          { res: 'iodine_vial', qty: 2 },
        ]);
      } else if (anchor.buildingId === 'nw_depot') {
        addToolPickup('tool_bolt_nw', 'bolt_cutters', anchor.benchTopPos, 0.25);
        addVaultSafe(
          'safe_nw_depot',
          'NW Fuel Depot Armored Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'fuel_cell', qty: 3 },
            { res: 'lead_sheet', qty: 2 },
            { res: 'steel_plate', qty: 2 },
          ],
          'antirad',
        );
        addChainedBox('box_nw_depot', 'Fuel Depot Chained Crate', anchor.boxPos, anchor.boxRotY, [
          { res: 'welding_rod', qty: 2 },
          { res: 'copper_wire', qty: 2 },
        ]);
        addIndoorItem('indoor_nw_med', 'Depot Trauma Kit', 'med_case', anchor.itemPos2, 0.1, [
          { res: 'bandage_roll', qty: 2 },
          { res: 'antiseptic', qty: 1 },
        ], 'first_aid');
        addDynamicProp('prop_nw_barrel', 'barrel', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'ne_cooling') {
        addToolPickup('tool_plasma_ne', 'plasma_cutter', anchor.benchTopPos, -0.2);
        addVaultSafe(
          'safe_ne_cooling',
          'Cooling House Vault Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'turbine_bearing', qty: 3 },
            { res: 'circuit_board', qty: 2 },
            { res: 'battery_pack', qty: 2 },
          ],
          'antirad',
        );
        addChainedBox('box_ne_cooling', 'Cooling Control Box', anchor.boxPos, anchor.boxRotY, [
          { res: 'circuit_board', qty: 2 },
          { res: 'copper_wire', qty: 2 },
        ]);
        addIndoorItem('indoor_ne_iodine', 'Cooling Station KI Pack', 'iodine_pack', anchor.itemPos2, 0, [
          { res: 'iodine_vial', qty: 2 },
        ], 'antirad');
        addDynamicProp('prop_ne_crate', 'crate', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'west_garage') {
        addChainedBox('box_w_garage', 'Quarantine Garage Lockbox', anchor.boxPos, anchor.boxRotY, [
          { res: 'steel_plate', qty: 3 },
          { res: 'lead_sheet', qty: 2 },
          { res: 'welding_rod', qty: 2 },
        ]);
        addIndoorItem('indoor_w_garage_tech', 'Heavy Truck Alternator', 'tech_salvage', anchor.benchTopPos, 0.1, [
          { res: 'battery_pack', qty: 2 },
          { res: 'copper_wire', qty: 2 },
        ]);
        addIndoorItem('indoor_w_garage_med', 'Garage First-Aid Box', 'med_case', anchor.itemPos2, 0.2, [
          { res: 'bandage_roll', qty: 2 },
          { res: 'antiseptic', qty: 2 },
        ], 'first_aid');
        addDynamicProp('prop_w_garage_barrel', 'barrel', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'east_hangar') {
        addVaultSafe(
          'safe_e_hangar',
          'Relay Annex Armored Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'circuit_board', qty: 2 },
            { res: 'fuel_cell', qty: 2 },
            { res: 'turbine_bearing', qty: 2 },
          ],
          'first_aid',
        );
        addChainedBox(
          'box_e_hangar',
          'Annex Spare Parts Chest',
          anchor.boxPos,
          anchor.boxRotY,
          [
            { res: 'battery_pack', qty: 2 },
            { res: 'steel_plate', qty: 2 },
            { res: 'copper_wire', qty: 2 },
          ],
          'antirad',
        );
        addIndoorItem('indoor_e_hangar_iodine', 'Annex Radiation Meds', 'iodine_pack', anchor.itemPos2, 0, [
          { res: 'iodine_vial', qty: 2 },
        ], 'antirad');
        addDynamicProp('prop_e_hangar_crate', 'crate', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'far_nw_radar') {
        addToolPickup('tool_plasma_farnw', 'plasma_cutter', anchor.benchTopPos, 0.1);
        addVaultSafe(
          'safe_far_nw',
          'Duga Telemetry Vault Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'circuit_board', qty: 3 },
            { res: 'battery_pack', qty: 2 },
            { res: 'copper_wire', qty: 3 },
          ],
          'antirad',
        );
        addChainedBox(
          'box_far_nw',
          'Radar Spare-Parts Chest',
          anchor.boxPos,
          anchor.boxRotY,
          [
            { res: 'lead_sheet', qty: 2 },
            { res: 'turbine_bearing', qty: 2 },
            { res: 'welding_rod', qty: 2 },
          ],
          'first_aid',
        );
        addIndoorItem('indoor_farnw_med', 'Telemetry Trauma Kit', 'med_case', anchor.itemPos2, 0.2, [
          { res: 'bandage_roll', qty: 2 },
          { res: 'antiseptic', qty: 2 },
        ], 'first_aid');
        addDynamicProp('prop_farnw_crate', 'crate', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'far_ne_waterworks') {
        addToolPickup('tool_bolt_farne', 'bolt_cutters', anchor.benchTopPos, -0.15);
        addVaultSafe(
          'safe_far_ne',
          'Waterworks Turbine Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'turbine_bearing', qty: 3 },
            { res: 'fuel_cell', qty: 3 },
            { res: 'steel_plate', qty: 2 },
          ],
          'first_aid',
        );
        addChainedBox(
          'box_far_ne',
          'Waterworks Valve & Spare Box',
          anchor.boxPos,
          anchor.boxRotY,
          [
            { res: 'copper_wire', qty: 2 },
            { res: 'fuel_cell', qty: 2 },
            { res: 'welding_rod', qty: 2 },
          ],
          'antirad',
        );
        addIndoorItem('indoor_farne_iodine', 'Waterworks Iodine Reserve', 'iodine_pack', anchor.itemPos2, 0, [
          { res: 'iodine_vial', qty: 2 },
        ], 'antirad');
        addDynamicProp('prop_farne_barrel', 'barrel', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'far_sw_motor_depot') {
        addVaultSafe(
          'safe_far_sw',
          'Motor Depot Armored Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'lead_sheet', qty: 3 },
            { res: 'fuel_cell', qty: 2 },
            { res: 'battery_pack', qty: 2 },
          ],
          'first_aid',
        );
        addChainedBox(
          'box_far_sw',
          'Armored Motor Spare Box',
          anchor.boxPos,
          anchor.boxRotY,
          [
            { res: 'steel_plate', qty: 3 },
            { res: 'welding_rod', qty: 2 },
            { res: 'circuit_board', qty: 2 },
          ],
          'antirad',
        );
        addIndoorItem('indoor_farsw_tech', 'Depot Diesel Injectors', 'tech_salvage', anchor.benchTopPos, 0.25, [
          { res: 'fuel_cell', qty: 2 },
          { res: 'copper_wire', qty: 2 },
        ]);
        addDynamicProp('prop_farsw_barrel', 'barrel', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      } else if (anchor.buildingId === 'far_se_rail_yard') {
        addVaultSafe(
          'safe_far_se',
          'Freight Yard Vault Safe',
          anchor.safePos,
          anchor.safeRotY,
          [
            { res: 'copper_wire', qty: 3 },
            { res: 'circuit_board', qty: 2 },
            { res: 'turbine_bearing', qty: 2 },
          ],
          'antirad',
        );
        addChainedBox(
          'box_far_se',
          'Locomotive Spare-Parts Box',
          anchor.boxPos,
          anchor.boxRotY,
          [
            { res: 'steel_plate', qty: 2 },
            { res: 'battery_pack', qty: 2 },
            { res: 'lead_sheet', qty: 2 },
          ],
          'first_aid',
        );
        addIndoorItem('indoor_farse_med', 'Rail Yard Trauma Pack', 'med_case', anchor.itemPos2, -0.1, [
          { res: 'bandage_roll', qty: 2 },
          { res: 'antiseptic', qty: 2 },
        ], 'first_aid');
        addDynamicProp('prop_farse_crate', 'crate', anchor.propPos.x, anchor.propPos.z, anchor.floorY);
      }
    }

    // Outdoor Courtyard & Far-Outer Chained Boxes & Armored Safes stocked with spares & items
    addChainedBox(
      'box_courtyard',
      'Courtyard Spare-Parts Box',
      new THREE.Vector3(-5.0, groundY(-5.0, 15.2), 15.2),
      0.32,
      [
        { res: 'lead_sheet', qty: 2 },
        { res: 'copper_wire', qty: 2 },
        { res: 'battery_pack', qty: 1 },
      ],
      'first_aid',
    );
    addVaultSafe(
      'safe_courtyard',
      'Reactor Yard Field Safe',
      new THREE.Vector3(-10.5, groundY(-10.5, 4.2), 4.2),
      0.4,
      [
        { res: 'fuel_cell', qty: 2 },
        { res: 'turbine_bearing', qty: 2 },
        { res: 'circuit_board', qty: 2 },
      ],
      'antirad',
    );
    addChainedBox(
      'box_south_highway',
      'Southern Checkpoint Spare Box',
      new THREE.Vector3(6.5, groundY(6.5, 86), 86),
      -0.25,
      [
        { res: 'steel_plate', qty: 2 },
        { res: 'fuel_cell', qty: 2 },
        { res: 'welding_rod', qty: 2 },
      ],
      'antirad',
    );
    addVaultSafe(
      'safe_south_highway',
      'Evacuation Highway Vault Safe',
      new THREE.Vector3(-7.5, groundY(-7.5, 92), 92),
      0.22,
      [
        { res: 'circuit_board', qty: 2 },
        { res: 'battery_pack', qty: 2 },
        { res: 'lead_sheet', qty: 2 },
      ],
      'first_aid',
    );

    // Pushable JoltPhysics crates, industrial drums & concrete rubble chunks across inner & expanded outer yards
    const outdoorDynamicProps: Array<[string, 'barrel' | 'crate' | 'rubble', number, number]> = [
      ['prop_yard_crate_1', 'crate', -1.8, 19.6],
      ['prop_yard_barrel_1', 'barrel', 2.8, 19.6],
      ['prop_yard_barrel_2', 'barrel', 3.6, 18.8],
      ['prop_yard_rubble_1', 'rubble', -3.4, 15.2],
      ['prop_yard_crate_2', 'crate', -6.0, 9.5],
      ['prop_yard_barrel_3', 'barrel', 7.2, 7.5],
      ['prop_yard_rubble_2', 'rubble', 4.4, 11.4],
      ['prop_yard_crate_3', 'crate', -19.5, 2.5],
      ['prop_yard_barrel_4', 'barrel', 19.5, -2.5],
      ['prop_yard_crate_4', 'crate', 4.5, -15.5],
      ['prop_yard_rubble_3', 'rubble', -9.2, -16.8],
      ['prop_yard_barrel_5', 'barrel', 13.5, -29.0],
      // Mid-ring & far-outer expanded perimeter pushable objects (creatures & player scatter them physically)
      ['prop_outer_barrel_w', 'barrel', -52, 16],
      ['prop_outer_crate_w', 'crate', -54, -14],
      ['prop_outer_rubble_w', 'rubble', -62, 26],
      ['prop_outer_barrel_e', 'barrel', 52, 16],
      ['prop_outer_crate_e', 'crate', 54, -16],
      ['prop_outer_rubble_e', 'rubble', 62, 26],
      ['prop_outer_crate_s1', 'crate', -4.5, 52],
      ['prop_outer_barrel_s1', 'barrel', 5.2, 54],
      ['prop_outer_rubble_s2', 'rubble', 3.2, 66],
      ['prop_far_barrel_nw', 'barrel', -106, -54],
      ['prop_far_crate_ne', 'crate', 106, -54],
      ['prop_far_barrel_sw', 'barrel', -104, 70],
      ['prop_far_crate_se', 'crate', 104, 70],
    ];
    for (const [pid, kind, px, pz] of outdoorDynamicProps) {
      addDynamicProp(pid, kind, px, pz);
    }

    // 8. Build all 4 Chernobyl Anomaly Creatures and hydrate with real downloaded skeletally animated GLB/GLTF 3D models
    for (const spec of CREATURE_PACK_SPECS) {
      const vis = buildCreatureModel(spec.archetype, this.mats, this.charMats);
      vis.group.position.set(spec.spawnX, groundY(spec.spawnX, spec.spawnZ), spec.spawnZ);
      this.scene.add(vis.group);
      this.creatureVisuals.set(spec.id, vis);
      void hydrateCreatureWithRealModel(vis, this.mats, this.charMats, this.isSoftwareGl);
    }

    // 9. Mount real downloaded Poly Haven CC0 Photogrammetry 3D Assets (GLTF + 1K PBR Normal/Roughness Maps)
    const assetPlacements = buildSector4AssetPlacements(this.interiorAnchors);
    const assetColliders = this.assetManager.collectStaticColliders(assetPlacements, this.terrain3d.storage);
    this.staticPropColliders.push(...assetColliders);
    void this.assetManager.populatePlacements(assetPlacements, this.terrain3d.storage, this.renderer);
    this.updateSmallPropDistanceCulling(0, 26);
  }

  private setupWeatherParticles() {
    const count = 650;
    this.ashPhysics = createAshPhysicsState(count, 0, 26);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.ashPhysics.positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xaabac2,
      size: 0.18,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    });
    this.weatherParticles = new THREE.Points(geo, mat);
    this.weatherParticles.frustumCulled = false;
    this.scene.add(this.weatherParticles);
  }

  private applyQualityPreset(preset: QualityPreset) {
    this.activeQuality = preset;
    if (this.isSoftwareGl) return;
    const dpr = Math.min(window.devicePixelRatio, preset.maxPixelRatio);
    this.renderer.setPixelRatio(dpr);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.postPipeline?.setBloomEnabled(preset.enableBloom);
    this.postPipeline?.resize(w, h);
  }

  private updateDynamicShadowFocus(dt: number, focusX: number, focusZ: number) {
    if (this.isSoftwareGl) return;
    this.shadowUpdateAcc += dt;
    if (this.shadowUpdateAcc < this.activeQuality.shadowUpdateIntervalSec) return;
    this.shadowUpdateAcc = 0;
    const snapped = quantizeShadowFocus(focusX, focusZ, 84, 1024);
    this.keyLight.target.position.set(snapped.x, 0, snapped.z);
    this.keyLight.position.set(snapped.x + 28, 44, snapped.z + 32);
    this.keyLight.target.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
  }

  public previewEscapeMode(escapeMode: EscapeMode) {
    this.escapeMode = escapeMode;
    this.positionExtractionBeacon(escapeMode);
    this.syncEscapePartsVisual();
    this.emitHud();
  }

  public setCameraMode(mode: CameraViewMode) {
    this.cameraMode = mode;
    this.setBanner(
      mode === 'third_person'
        ? 'Player View: Third-Person Yellow Hazmat Suit [T]'
        : 'Player View: First-Person Tactical Helmet [T]',
    );
    this.emitHud();
  }

  public toggleCameraMode(): CameraViewMode {
    const next: CameraViewMode = this.cameraMode === 'first_person' ? 'third_person' : 'first_person';
    this.setCameraMode(next);
    return next;
  }

  private positionExtractionBeacon(mode: EscapeMode) {
    if (!this.extractionBeacon || !this.terrain3d) return;
    const pt = ESCAPE_MODE_INFO[mode].position;
    const gy = this.terrain3d.storage.getHeightAt(pt.x, pt.z);
    this.extractionBeacon.group.position.set(pt.x, gy, pt.z);
    const hex = mode === 'helicopter' ? 0x3ec2e0 : mode === 'railway' ? 0x52d68a : 0xd49b2a;
    this.extractionBeacon.beamMat.color.setHex(hex);
    this.extractionBeacon.ringMat.color.setHex(hex);
  }

  public resetSimulation(
    playMode: PlayMode,
    escapeMode: EscapeMode,
    roomCode: string | null = null,
    fillWithBots = true,
    humanPlayerCount = 1,
  ) {
    const modeRules = getPlayModeRules(playMode, humanPlayerCount, fillWithBots);
    this.playMode = playMode;
    this.escapeMode = escapeMode;
    this.roomCode = playMode === 'multiplayer' ? roomCode : null;
    this.fillWithBots = fillWithBots;
    this.strikeCooldownSec = modeRules.strikeCooldownSec;
    this.weather = 'mist';
    this.weatherTimer = 68;
    this.radiationTimeLeft = modeRules.radiationTimeSec;
    this.vitals = {
      ...createInitialVitals(),
      firstAidKits: modeRules.startingFirstAid,
      antiRadMeds: modeRules.startingAntiRad,
    };
    this.stamina = 100;
    this.flashlightOn = true;
    this.flashlightBattery = 100;
    this.breakers = [false, false, false];
    this.inventory = createEmptyInventory();
    this.tools = createInitialTools();
    this.craftedParts = [];
    this.installedParts = [];
    this.elapsedSec = 0;
    this.causeOfDeath = null;
    this.endingKind = null;
    this.endingCutsceneElapsed = 0;
    this.endingAnchorCreatureId = null;
    if (this.endingFlashLight) {
      this.scene.remove(this.endingFlashLight);
      this.endingFlashLight = null;
    }
    this.lastEventBanner = `${modeRules.label} · Target: ${ESCAPE_MODE_INFO[escapeMode].vehicleName} (${ESCAPE_MODE_INFO[escapeMode].zoneName})`;
    this.bannerTimer = 6.0;
    this.yaw = 0; // Facing North (-Z) straight toward Sector 4 Courtyard & Reactor No. 4 landmark
    this.pitch = -0.02;
    this.heldKeys.clear();
    this.hitstopTimer = 0;
    this.cameraTrauma = 0;

    // Restore all 3 Escape Vehicles to their exact resting pads after any ending cutscene animation
    const groundYReset = (x: number, z: number) => this.terrain3d.storage.getHeightAt(x, z);
    if (this.escapeVisuals) {
      const tPos = ESCAPE_MODE_INFO.truck.position;
      this.escapeVisuals.truck.group.position.set(tPos.x, groundYReset(tPos.x, tPos.z), tPos.z);
      this.escapeVisuals.truck.group.rotation.set(0, 0.35, 0);

      if (this.escapeVisuals.helicopter.heliAirframe) {
        this.escapeVisuals.helicopter.heliAirframe.position.set(0, 0, 0);
        this.escapeVisuals.helicopter.heliAirframe.rotation.set(0, 0, 0);
      }

      if (this.escapeVisuals.railway.railcarGroup) {
        this.escapeVisuals.railway.railcarGroup.position.set(0, 0, 0);
        this.escapeVisuals.railway.railcarGroup.rotation.set(0, 0, 0);
      }
      if (this.escapeVisuals.railway.blastDoor) {
        this.escapeVisuals.railway.blastDoor.position.set(0, 2.2, -4.1);
      }
    }

    // Clear any stale remote player visuals when leaving multiplayer mode
    if (playMode !== 'multiplayer') {
      for (const entry of this.remoteVisuals.values()) {
        this.scene.remove(entry.visual.group);
      }
      this.remoteVisuals.clear();
    }

    // Rebuild jrouwe/JoltPhysics WASM world cleanly with Terrain3D heightfield query
    this.physics?.dispose();
    const groundY = (x: number, z: number) => this.terrain3d.storage.getHeightAt(x, z);
    this.physics = new FacilityPhysicsWorld(0, 26, groundY);
    this.buildingColliders.forEach((o) => this.physics.addStaticBox(o));
    this.staticPropColliders.forEach((o) => this.physics.addStaticBox(o));

    // Reset openable building doors & register JoltPhysics kinematic door colliders
    for (const door of this.doors) {
      door.isOpen = false;
      door.currentAngle = 0;
      door.pivot.rotation.y = 0;
      door.lampMat.color.setHex(0xe6a12e);
      door.lampMat.emissive.setHex(0xc97b14);
      const worldYaw = door.baseWorldYaw;
      const cx = door.hingeWorldPos.x + door.leafCenterOffsetX * Math.cos(worldYaw);
      const cz = door.hingeWorldPos.z - door.leafCenterOffsetX * Math.sin(worldYaw);
      this.physics.addDoorCollider(door.id, {
        x: cx,
        y: door.hingeWorldPos.y,
        z: cz,
        hx: door.leafWidth / 2,
        hy: door.leafHeight / 2,
        hz: door.leafThickness / 2 + 0.04,
        rotY: worldYaw,
      });
    }

    // Reset chained supply boxes
    for (const box of this.chainedBoxes) {
      box.opened = false;
      box.openProgress = 0;
      box.lidPivot.rotation.x = 0;
      box.lockGroup.visible = true;
      box.lootInteriorGroup.visible = true;
      box.indicatorMat.color.setHex(0xe69f2c);
      box.indicatorMat.emissive.setHex(0xd47d17);
      box.indicatorMat.emissiveIntensity = 1.6;
    }

    // Reset armored vault safes
    for (const safe of this.vaultSafes) {
      safe.opened = false;
      safe.openProgress = 0;
      safe.doorPivot.rotation.y = 0;
      safe.wheelMesh.rotation.z = 0;
      safe.lootInteriorGroup.visible = true;
      safe.indicatorMat.color.setHex(0xd64030);
      safe.indicatorMat.emissive.setHex(0xc22b1e);
      safe.indicatorMat.emissiveIntensity = 1.6;
    }

    // Reset breaching tool pickups & indoor items
    for (const pickup of this.toolPickups) {
      pickup.taken = false;
      pickup.group.visible = true;
    }
    for (const item of this.indoorItems) {
      item.taken = false;
      item.group.visible = true;
    }

    // Register pushable JoltPhysics dynamic barrels & cargo crates
    for (const bp of this.dynamicPropBlueprints) {
      bp.mesh.quaternion.identity();
      this.physics.addDynamicProp(bp);
    }

    // Reset loot crates
    for (const node of this.lootNodes) {
      node.looted = false;
      node.indicatorMat.emissiveIntensity = 1.6;
      node.group.scale.set(1, 1, 1);
    }

    // Reset breakers, active extraction beacon, and weather visuals
    this.syncBreakersVisual();
    this.positionExtractionBeacon(escapeMode);
    this.syncEscapePartsVisual();
    this.applyWeatherVisuals('mist');

    // Clear previous bot meshes & rebuild Yuka AI Director with exact mode bot count
    for (const v of this.botVisuals.values()) {
      this.scene.remove(v.group);
    }
    this.botVisuals.clear();

    const yukaObs =
      this.aiAvoidanceZones.length > 0
        ? this.aiAvoidanceZones
        : this.buildingColliders.map((o) => ({ x: o.x, z: o.z, radius: Math.max(o.hx, o.hz) + 1.2 }));
    this.ai = new SectorAiDirector(yukaObs, modeRules.botCount > 0, CREATURE_PACK_SPECS, modeRules.botCount);

    // Register all 4 Anomaly Creatures as real JoltPhysics dynamic rigid bodies & sync visuals
    for (const c of this.ai.creatures) {
      const radius = c.archetype === 'flayed_goliath' ? 0.78 : c.archetype === 'spike_wraith' ? 0.68 : 0.72;
      const mass = c.archetype === 'flayed_goliath' ? 220 : 165;
      this.physics.addCreatureBody(c.id, c.vehicle.position.x, c.vehicle.position.z, radius, mass);
      const vis = this.creatureVisuals.get(c.id);
      if (vis) {
        vis.group.position.set(
          c.vehicle.position.x,
          groundY(c.vehicle.position.x, c.vehicle.position.z),
          c.vehicle.position.z,
        );
      }
    }

    // All squad bots wear the iconic glossy Yellow Protective Hazmat Suit
    const statusAccents = [0x52d68a, 0x3ec2e0, 0xf2b538];
    this.ai.bots.forEach((bot, i) => {
      const vis = buildYellowHazmatOperator(this.mats, this.charMats, statusAccents[i % statusAccents.length]);
      vis.group.position.set(
        bot.vehicle.position.x,
        groundY(bot.vehicle.position.x, bot.vehicle.position.z),
        bot.vehicle.position.z,
      );
      this.scene.add(vis.group);
      this.botVisuals.set(bot.id, vis);
    });

    this.emitHud();
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    const bodyState =
      phase === 'victory' || phase === 'gameover'
        ? 'gameover'
        : phase === 'ending_cutscene'
          ? 'ending_cutscene'
          : phase === 'cutscene'
            ? 'title'
            : phase;
    document.body.dataset.state = bodyState;

    if (phase === 'playing') {
      this.audio.unlock();
      this.heldKeys.clear();
    } else if (
      phase === 'paused' ||
      phase === 'gameover' ||
      phase === 'victory' ||
      phase === 'ending_cutscene' ||
      phase === 'title'
    ) {
      this.heldKeys.clear();
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  /** Starts a live animated 3D final cutscene for any of the 5 endings before showing the summary modal. */
  public startEndingCutscene(kind: EndingKind) {
    if (this.phase === 'ending_cutscene' || this.phase === 'victory' || this.phase === 'gameover') {
      return;
    }
    const spec = ENDING_CUTSCENES[kind];
    this.endingKind = kind;
    this.endingCutsceneElapsed = 0;
    this.endingCutsceneDuration = spec.durationSec;

    const px = this.physics?.playerBody.position.x ?? 0;
    const pz = this.physics?.playerBody.position.z ?? 26;
    const py = this.terrain3d.storage.getHeightAt(px, pz);
    this.endingOrigin.set(px, py, pz);

    // Pick nearest anomaly creature for gameover_creature dramatic loom shot
    let nearestId: string | null = null;
    let bestDist = Infinity;
    for (const c of this.ai?.creatures ?? []) {
      const d = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
      if (d < bestDist) {
        bestDist = d;
        nearestId = c.id;
      }
    }
    this.endingAnchorCreatureId = nearestId;

    // Add temporary dramatic cutscene flash light (thermite blast / headlights / Cherenkov pulse)
    if (this.endingFlashLight) {
      this.scene.remove(this.endingFlashLight);
      this.endingFlashLight = null;
    }
    const flashHex =
      kind === 'victory_railway'
        ? 0xff8b2b
        : kind === 'victory_truck'
          ? 0xffe09a
          : kind === 'victory_helicopter'
            ? 0x7ce6ff
            : kind === 'gameover_radiation'
              ? 0x52c8e8
              : 0xff4433;
    this.endingFlashLight = new THREE.PointLight(flashHex, 0, 42, 1.4);
    this.scene.add(this.endingFlashLight);

    this.audio.playEndingSfx(kind);
    this.setPhase('ending_cutscene');
  }

  /** Immediately finishes the active ending cutscene and displays the Victory / Game Over summary modal. */
  public skipEndingCutscene() {
    if (this.phase !== 'ending_cutscene' || !this.endingKind) return;
    const outcomePhase: GamePhase = isVictoryEnding(this.endingKind) ? 'victory' : 'gameover';
    if (this.endingFlashLight) {
      this.scene.remove(this.endingFlashLight);
      this.endingFlashLight = null;
    }
    this.endingCutsceneElapsed = this.endingCutsceneDuration;
    this.setPhase(outcomePhase);
  }

  private stepEndingCutscene(dt: number) {
    if (!this.endingKind) return;
    this.endingCutsceneElapsed += dt;
    const t = Math.min(1, this.endingCutsceneElapsed / Math.max(0.1, this.endingCutsceneDuration));
    const groundY = (x: number, z: number) => this.terrain3d.storage.getHeightAt(x, z);

    this.fpArm.group.visible = false;
    this.localPlayerVisual.group.visible = false;
    this.camera.rotation.z = 0;

    if (this.endingKind === 'victory_truck') {
      const truck = this.escapeVisuals.truck;
      const startPos = ESCAPE_MODE_INFO.truck.position;
      const heading = 0.35;
      const fwdX = Math.sin(heading);
      const fwdZ = Math.cos(heading);
      // Smooth cubic ramp acceleration breaking out of West Motor Pool
      const accel = t < 0.18 ? 0 : Math.pow((t - 0.18) / 0.82, 2.05) * 34;
      const tx = startPos.x + fwdX * accel;
      const tz = startPos.z + fwdZ * accel;
      const ty = groundY(tx, tz) + Math.sin(this.endingCutsceneElapsed * 28) * 0.025;
      truck.group.position.set(tx, ty, tz);
      truck.group.rotation.set(0, heading, Math.sin(this.endingCutsceneElapsed * 14) * 0.015);
      truck.beaconMat.emissiveIntensity = 4.2 + Math.sin(this.endingCutsceneElapsed * 14) * 1.4;

      if (this.endingFlashLight) {
        this.endingFlashLight.position.set(tx + fwdX * 5.2, ty + 1.8, tz + fwdZ * 5.2);
        this.endingFlashLight.intensity = 22;
      }

      // Hero low tracking dolly alongside & sweeping behind departing truck
      const camSide = 8.2 - t * 2.4;
      const camBack = -6.5 + t * 14.5;
      const cx = tx + Math.cos(heading) * camSide - fwdX * camBack;
      const cz = tz - Math.sin(heading) * camSide - fwdZ * camBack;
      const cy = Math.max(groundY(cx, cz) + 1.8, ty + 2.4 + t * 3.2);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(tx, ty + 2.0, tz);
      this.flashlight.intensity = 0;
    } else if (this.endingKind === 'victory_helicopter') {
      const heli = this.escapeVisuals.helicopter;
      const padPos = ESCAPE_MODE_INFO.helicopter.position;
      const padY = groundY(padPos.x, padPos.z);

      if (heli.rotor) {
        heli.rotor.rotation.y += dt * (12 + t * 26);
      }
      if (heli.tailRotor) {
        heli.tailRotor.rotation.x += dt * (18 + t * 34);
      }
      heli.beaconMat.emissiveIntensity = 3.8 + Math.sin(this.endingCutsceneElapsed * 12) * 1.6;

      // Vertical hover lift (0..0.38), then pitch forward and bank high over Reactor No. 4 (0.38..1.0)
      const liftT = Math.max(0, (t - 0.12) / 0.88);
      const liftY = Math.pow(liftT, 1.45) * 22;
      const forwardT = Math.max(0, (t - 0.36) / 0.64);
      const fwdDist = Math.pow(forwardT, 1.8) * 32;
      if (heli.heliAirframe) {
        heli.heliAirframe.position.set(0, liftY, fwdDist);
        heli.heliAirframe.rotation.x = forwardT * 0.18;
        heli.heliAirframe.rotation.z = -Math.sin(forwardT * Math.PI) * 0.24;
      }

      const worldHeliPos = this.worldHeliPosScratch;
      (heli.heliAirframe ?? heli.group).getWorldPosition(worldHeliPos);
      worldHeliPos.y += 2.2;

      if (this.endingFlashLight) {
        this.endingFlashLight.position.set(worldHeliPos.x, worldHeliPos.y - 1.5, worldHeliPos.z);
        this.endingFlashLight.intensity = 18;
      }

      // Orbiting crane shot watching Mi-8 ascend above Chernobyl skyline
      const orbitAng = -0.35 + t * 0.95;
      const camR = 14.5 + t * 7.0;
      const cx = padPos.x + Math.sin(orbitAng) * camR;
      const cz = padPos.z + Math.cos(orbitAng) * camR;
      const cy = padY + 3.2 + liftY * 0.48;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(worldHeliPos.x, worldHeliPos.y, worldHeliPos.z);
      this.flashlight.intensity = 0;
    } else if (this.endingKind === 'victory_railway') {
      const rail = this.escapeVisuals.railway;
      const rPos = ESCAPE_MODE_INFO.railway.position;
      const rY = groundY(rPos.x, rPos.z);

      // Thermite flash (0..0.22), blast door hoists open (0.12..0.46), railcar accelerates into Tunnel D-4 (0.3..1.0)
      const flashDecay = t < 0.26 ? Math.sin((t / 0.26) * Math.PI) : 0;
      if (this.endingFlashLight) {
        this.endingFlashLight.position.set(rPos.x, rY + 2.4, rPos.z - 3.2);
        this.endingFlashLight.intensity = flashDecay * 46 + (t > 0.28 ? 14 : 0);
      }

      const doorOpenT = Math.max(0, Math.min(1, (t - 0.12) / 0.34));
      if (rail.blastDoor) {
        rail.blastDoor.position.y = 2.2 + doorOpenT * 4.4;
      }

      const driveT = Math.max(0, (t - 0.3) / 0.7);
      const railTravelZ = -Math.pow(driveT, 1.9) * 28;
      if (rail.railcarGroup) {
        rail.railcarGroup.position.set(0, Math.sin(this.endingCutsceneElapsed * 32) * 0.015 * driveT, railTravelZ);
      }
      rail.beaconMat.emissiveIntensity = 4.2;

      // Low dramatic rail-side camera sweeping toward Tunnel D-4 mouth
      const cx = rPos.x + 4.8 - t * 2.2;
      const cy = rY + 2.2 + Math.sin(t * Math.PI) * 0.6;
      const cz = rPos.z + 9.2 - t * 6.0;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(rPos.x, rY + 1.8, rPos.z + 1.5 + railTravelZ * 0.65);
      this.flashlight.intensity = 0;
    } else if (this.endingKind === 'gameover_creature') {
      // Dramatic low ground-level Dutch angle as the nearest real 3D Anomaly Creature looms and roars
      const ox = this.endingOrigin.x;
      const oz = this.endingOrigin.z;
      const oy = this.endingOrigin.y;
      const dirX = -Math.sin(this.yaw);
      const dirZ = -Math.cos(this.yaw);

      const creatureVis = this.endingAnchorCreatureId ? this.creatureVisuals.get(this.endingAnchorCreatureId) : undefined;
      const loomDist = Math.max(2.0, 3.8 - t * 1.45);
      const cxTarget = ox + dirX * loomDist;
      const czTarget = oz + dirZ * loomDist;
      const cyTarget = groundY(cxTarget, czTarget);

      if (creatureVis) {
        creatureVis.group.position.set(cxTarget, cyTarget, czTarget);
        creatureVis.group.rotation.y = Math.atan2(ox - cxTarget, oz - czTarget);
        updateCreatureVisualAnimation(
          creatureVis,
          dt,
          t < 0.48 ? 'windup' : 'lunge',
          'none',
          0.5,
          this.endingCutsceneElapsed,
          1.2,
          0,
          loomDist * loomDist,
          this.isSoftwareGl,
        );
      }

      const tremor = (1 - t * 0.4) * 0.06;
      this.camera.position.set(
        ox + Math.sin(this.endingCutsceneElapsed * 19) * tremor,
        oy + Math.max(0.36, 0.95 - t * 0.52),
        oz + Math.cos(this.endingCutsceneElapsed * 17) * tremor,
      );
      this.camera.lookAt(cxTarget, cyTarget + 1.45, czTarget);
      this.camera.rotation.z = 0.24 + Math.sin(t * 2.5) * 0.08;

      const flicker = Math.sin(this.endingCutsceneElapsed * 29) > -0.35 ? 5.6 : 0.7;
      this.flashlight.intensity = flicker;
      if (this.endingFlashLight) {
        this.endingFlashLight.position.set(cxTarget, cyTarget + 2.0, czTarget);
        this.endingFlashLight.intensity = 10 * (0.6 + 0.4 * Math.sin(this.endingCutsceneElapsed * 12));
      }
    } else {
      // gameover_radiation: Operator collapses looking upward toward Reactor No. 4 smokestack in Cherenkov haze
      const ox = this.endingOrigin.x;
      const oz = this.endingOrigin.z;
      const oy = this.endingOrigin.y;
      const collapseY = oy + Math.max(0.32, 1.55 - Math.pow(t, 0.75) * 1.2);
      this.camera.position.set(ox, collapseY, oz);
      this.camera.lookAt(14, 16 + t * 24, -48);
      this.camera.rotation.z = 0.34 * t;
      this.flashlight.intensity = Math.max(0, 3.8 * (1 - t * 1.15));

      if (this.endingFlashLight) {
        this.endingFlashLight.position.set(ox, collapseY + 1.8, oz - 2.0);
        this.endingFlashLight.intensity = 12 * Math.sin(t * Math.PI);
      }
    }

    this.updateDynamicShadowFocus(dt, this.camera.position.x, this.camera.position.z);
    this.atmosphere.update(dt, this.elapsedSec + this.endingCutsceneElapsed, this.weather, this.camera.position, this.breakers.every(Boolean));
    this.postPipeline?.update(this.elapsedSec + this.endingCutsceneElapsed, 0.55, this.endingKind === 'gameover_radiation' ? 0.9 : 0.25);
    this.updateWeatherParticles(dt, this.camera.position.x, this.camera.position.z);

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.08) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }

    if (this.endingCutsceneElapsed >= this.endingCutsceneDuration) {
      this.skipEndingCutscene();
    }
  }

  public setWeather(weather: WeatherType, broadcast = true) {
    this.weather = weather;
    this.applyWeatherVisuals(weather);
    this.setBanner(`Weather shift: ${WEATHER_CONFIGS[weather].label} — ${WEATHER_CONFIGS[weather].shortDesc}`);
    if (broadcast) {
      this.callbacks.onWeatherChanged?.(weather);
    }
    this.emitHud();
  }

  private applyWeatherVisuals(weather: WeatherType) {
    const cfg = WEATHER_CONFIGS[weather];
    this.scene.background = new THREE.Color(cfg.skyColorHex);
    this.scene.fog = new THREE.FogExp2(cfg.skyColorHex, cfg.fogDensity);

    const pMat = this.weatherParticles.material as THREE.PointsMaterial;
    if (weather === 'acid_rain') {
      pMat.color.setHex(0x9ac9b4);
      pMat.size = 0.16;
      pMat.opacity = 0.72;
      this.keyLight.intensity = 1.0;
      this.terrain3d?.setWeatherUniforms(0.92, 0.04);
    } else if (weather === 'fallout_storm') {
      pMat.color.setHex(0xd4d97c);
      pMat.size = 0.22;
      pMat.opacity = 0.78;
      this.keyLight.intensity = 0.82;
      this.terrain3d?.setWeatherUniforms(0.55, 0.25);
    } else if (weather === 'ash_blizzard') {
      pMat.color.setHex(0xc8ced1);
      pMat.size = 0.26;
      pMat.opacity = 0.82;
      this.keyLight.intensity = 0.88;
      this.terrain3d?.setWeatherUniforms(0.15, 0.82);
    } else {
      pMat.color.setHex(0x8a9aa3);
      pMat.size = 0.12;
      pMat.opacity = 0.38;
      this.keyLight.intensity = 1.35;
      this.terrain3d?.setWeatherUniforms(0.32, 0.06);
    }
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public useFirstAidKit(): string {
    const res = applyFirstAid(this.vitals);
    this.vitals = res.vitals;
    if (res.used) {
      this.audio.playMedkit();
      this.setBanner(res.message);
    } else {
      this.setBanner(res.message);
    }
    this.emitHud();
    return res.message;
  }

  public useAntiRadMedicine(): string {
    const res = applyAntiRad(this.vitals, this.radiationTimeLeft);
    this.vitals = res.vitals;
    this.radiationTimeLeft = res.radiationTimeLeft;
    if (res.used) {
      this.audio.playMedkit();
      this.setBanner(res.message);
    } else {
      this.setBanner(res.message);
    }
    this.emitHud();
    return res.message;
  }

  public isNearCraftingWorkshop(): boolean {
    const px = this.physics?.playerBody.position.x ?? 0;
    const pz = this.physics?.playerBody.position.z ?? 26;
    return isWithinCraftingWorkshop(px, pz);
  }

  public notifyWorkshopRequired() {
    const px = this.physics?.playerBody.position.x ?? 0;
    const pz = this.physics?.playerBody.position.z ?? 26;
    const dist = Math.round(
      Math.hypot(CRAFTING_WORKSHOP_LOCATION.x - px, CRAFTING_WORKSHOP_LOCATION.z - pz),
    );
    const dir = getCompassBearing(px, pz, CRAFTING_WORKSHOP_LOCATION.x, CRAFTING_WORKSHOP_LOCATION.z);
    this.audio.playRadioChirp();
    this.setBanner(
      `Crafting requires the ${CRAFTING_WORKSHOP_LOCATION.name} (${dist}m ${dir}) — enter & use the workbench [E].`,
    );
    this.emitHud();
  }

  public craftItem(recipeId: CraftedItemId): { ok: boolean; message: string } {
    if (!this.isNearCraftingWorkshop()) {
      this.notifyWorkshopRequired();
      return { ok: false, message: `Visit the ${CRAFTING_WORKSHOP_LOCATION.name} to craft items.` };
    }
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, message: 'Unknown blueprint.' };
    if (recipe.category === 'tool' && this.tools[recipe.id as ToolId]) {
      return { ok: false, message: `${recipe.name} is already equipped.` };
    }
    if (recipe.category === 'escape' && (this.craftedParts.includes(recipeId) || this.installedParts.includes(recipeId))) {
      return { ok: false, message: `${recipe.name} is already assembled.` };
    }
    const crafted = craftRecipe(recipe, this.inventory);
    if (!crafted.ok) {
      return { ok: false, message: `Missing components for ${recipe.name}.` };
    }
    this.inventory = crafted.inventory;
    if (recipe.id === 'first_aid_kit') {
      this.vitals = { ...this.vitals, firstAidKits: this.vitals.firstAidKits + 1 };
    } else if (recipe.id === 'antirad_med') {
      this.vitals = { ...this.vitals, antiRadMeds: this.vitals.antiRadMeds + 1 };
    } else if (recipe.category === 'tool') {
      const toolId = recipe.id as ToolId;
      this.tools = { ...this.tools, [toolId]: true };
    } else {
      this.craftedParts = [...this.craftedParts, recipe.id];
    }
    this.audio.playCraft();
    this.setBanner(
      recipe.category === 'tool'
        ? `Crafted & equipped ${recipe.name} — unlocks ${TOOL_META[recipe.id as ToolId].opens}.`
        : `Crafted ${recipe.name}.`,
    );
    this.emitHud();
    return { ok: true, message: `Crafted ${recipe.name}.` };
  }

  public handlePlayerChatCommand(text: string) {
    this.audio.playRadioChirp();
    if (!this.ai || this.ai.bots.length === 0) return;

    const analysis = analyzePlayerMessageTone(text);
    const responderId = selectRespondingCharacter(
      analysis,
      this.ai.bots.map((b) => b.id),
    );
    const responder = this.ai.bots.find((b) => b.id === responderId) ?? this.ai.bots[0];

    // Step 1: Immediate InCharacter psychological state reaction & tactical steering update
    if (analysis.addressedBotId) {
      responder.psych = applyPlayerMessagePsychology(
        responder.psych,
        responder.profile,
        text,
        analysis,
        this.vitals.status,
      );
      if (analysis.suggestedDirective) {
        this.ai.setBotDirective(responder.id, analysis.suggestedDirective);
      }
    } else {
      for (const bot of this.ai.bots) {
        bot.psych = applyPlayerMessagePsychology(bot.psych, bot.profile, text, analysis, this.vitals.status);
      }
      if (analysis.suggestedDirective) {
        this.ai.setSquadDirective(analysis.suggestedDirective);
      }
    }
    this.emitHud();

    // Step 2: Live server-side Gemini 4 Hydrogen InCharacter simulation with full telemetry & memory
    const px = this.physics?.playerBody.position.x ?? 0;
    const pz = this.physics?.playerBody.position.z ?? 26;
    let nearestCreatureName = 'Rebar Wraith';
    let nearestCreatureDist = 40;
    for (const c of this.ai.creatures) {
      const d = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
      if (d < nearestCreatureDist) {
        nearestCreatureDist = d;
        nearestCreatureName = c.name;
      }
    }

    const payload = {
      characterId: responder.id,
      playerMessage: text,
      psychState: {
        stress: responder.psych.stress,
        trust: responder.psych.trust,
        morale: responder.psych.morale,
        emotionTier: responder.psych.emotionTier,
        mentalNote: responder.psych.mentalNote,
        memories: responder.psych.memories,
      },
      worldContext: {
        escapeMode: this.escapeMode,
        weather: this.weather,
        radiationTimeLeft: this.radiationTimeLeft,
        breakersOnline: this.breakers.filter(Boolean).length,
        nearestCreatureDist,
        nearestCreatureName,
        playerStatus: this.vitals.status,
        playerHealth: this.vitals.health,
        hasBoltCutters: this.tools.bolt_cutters,
        hasPlasmaCutter: this.tools.plasma_cutter,
      },
    };

    void fetch('/api/squad/character-sim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async (resp) => {
        const data = (await resp.json().catch(() => ({}))) as {
          dialogue?: string;
          directive?: BotDirective;
          stressDelta?: number;
          trustDelta?: number;
          mentalNote?: string;
          error?: string;
        };
        if (this.disposed || this.phase !== 'playing') return;
        if (!resp.ok || !data.dialogue) {
          this.callbacks.onSystemChat?.(
            data.error || `Squad AI comms unavailable (HTTP ${resp.status}). Tactical order still applied locally.`,
          );
          return;
        }

        responder.psych = applyAiPsychologyDelta(
          responder.psych,
          responder.profile,
          data.stressDelta ?? 0,
          data.trustDelta ?? 0,
          data.mentalNote,
          this.vitals.status,
          `${responder.profile.callsign} replied (${responder.psych.emotionTier}): "${data.dialogue.slice(0, 64)}"`,
        );

        if (data.directive) {
          if (analysis.addressedBotId) {
            this.ai.setBotDirective(responder.id, data.directive);
          } else {
            this.ai.setSquadDirective(data.directive);
          }
        }

        const dist = Math.hypot(
          responder.vehicle.position.x - (this.physics?.playerBody.position.x ?? px),
          responder.vehicle.position.z - (this.physics?.playerBody.position.z ?? pz),
        );
        this.audio.playRadioChirp();
        this.callbacks.onBotChat(responder.name, data.dialogue, Math.round(dist), responder.psych.emotionTier);
        this.emitHud();
      })
      .catch(() => {
        if (!this.disposed && this.phase === 'playing') {
          this.callbacks.onSystemChat?.('Radio link interrupted while querying squad AI. Tactical order applied locally.');
        }
      });
  }

  public syncRemoteBreakers(breakers: [boolean, boolean, boolean]) {
    this.breakers = breakers;
    this.syncBreakersVisual();
    this.emitHud();
  }

  public syncRemoteInstalledParts(parts: CraftedItemId[]) {
    this.installedParts = parts;
    this.syncEscapePartsVisual();
    this.emitHud();
  }

  public upsertRemotePlayer(rp: RemotePlayerState) {
    const gy = this.terrain3d.storage.getHeightAt(rp.x, rp.z);
    let entry = this.remoteVisuals.get(rp.id);
    if (!entry) {
      const vis = buildYellowHazmatOperator(this.mats, this.charMats, 0x52d68a);
      vis.group.position.set(rp.x, gy, rp.z);
      this.scene.add(vis.group);
      entry = { visual: vis, targetPos: new THREE.Vector3(rp.x, gy, rp.z), data: rp };
      this.remoteVisuals.set(rp.id, entry);
    } else {
      entry.data = rp;
      entry.targetPos.set(rp.x, gy, rp.z);
    }
    entry.visual.statusMat.color.setHex(rp.status === 'injured' ? 0xe0483e : 0x52d68a);
    entry.visual.statusMat.emissive.setHex(rp.status === 'injured' ? 0xe0483e : 0x52d68a);
  }

  public removeRemotePlayer(id: string) {
    const entry = this.remoteVisuals.get(id);
    if (entry) {
      this.scene.remove(entry.visual.group);
      this.remoteVisuals.delete(id);
    }
  }

  public triggerRevivedByTeammate() {
    if (this.vitals.status === 'injured') {
      this.vitals = { ...this.vitals, status: 'alive', health: 65, bleedoutTimer: 0 };
      this.audio.playPickup();
      this.setBanner('Revived by squadmate!');
      this.emitHud();
    }
  }

  public requestPointerLock() {
    if (this.phase === 'playing' && !this.isSoftwareGl) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  public performInteract() {
    if (this.phase !== 'playing' || !this.interactTargetId) return;

    if (this.interactTargetId.startsWith('revive_bot_')) {
      const botId = this.interactTargetId.replace('revive_bot_', '');
      const revived = this.ai.reviveBot(botId);
      if (revived) {
        this.audio.playPickup();
        this.setBanner(`Revived ${revived.name} — squadmate back in the fight!`);
        this.callbacks.onBotChat(revived.name, 'I owe you one! Back on my feet — covering your flank!', 2, 'protective');
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('revive_remote_')) {
      const remoteId = this.interactTargetId.replace('revive_remote_', '');
      const entry = this.remoteVisuals.get(remoteId);
      if (entry && entry.data.status === 'injured') {
        this.audio.playPickup();
        this.callbacks.onReviveRemotePlayer?.(remoteId);
        this.setBanner(`Revived ${entry.data.name}!`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('breaker_')) {
      const idx = Number(this.interactTargetId.split('_')[1]) as 0 | 1 | 2;
      if (!this.breakers[idx]) {
        this.breakers[idx] = true;
        this.syncBreakersVisual();
        this.audio.playBreakerSwitch();
        this.callbacks.onBreakerRepaired?.(idx);
        const count = this.breakers.filter(Boolean).length;
        this.setBanner(
          count === 3
            ? 'All Sector 4 power breakers online! Extraction grid energized.'
            : `Power Breaker #${idx + 1} restored (${count}/3 online).`,
        );
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('door_')) {
      const door = this.doors.find((d) => d.id === this.interactTargetId);
      if (door) {
        door.isOpen = !door.isOpen;
        door.lampMat.color.setHex(door.isOpen ? 0x46c97d : 0xe6a12e);
        door.lampMat.emissive.setHex(door.isOpen ? 0x2ea660 : 0xc97b14);
        this.audio.playDoorToggle(door.isOpen);
        this.setBanner(door.isOpen ? `Opened ${door.buildingName} Steel Door` : `Closed ${door.buildingName} Steel Door`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('tool_')) {
      const pickup = this.toolPickups.find((t) => t.id === this.interactTargetId);
      if (pickup && !pickup.taken) {
        pickup.taken = true;
        pickup.group.visible = false;
        this.tools = { ...this.tools, [pickup.toolId]: true };
        const meta = TOOL_META[pickup.toolId];
        this.audio.playPickup();
        this.setBanner(`Equipped ${meta.name} — can now open ${meta.opens}!`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId === 'crafting_workshop_bench') {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.heldKeys.clear();
      this.audio.playRadioChirp();
      this.callbacks.onOpenCraftingWorkshop?.();
      return;
    }

    if (this.interactTargetId.startsWith('box_')) {
      const box = this.chainedBoxes.find((b) => b.id === this.interactTargetId);
      if (box && !box.opened) {
        const gate = canOpenContainer('locked_box', this.tools);
        if (!gate.canOpen) {
          this.audio.playRadioChirp();
          this.setBanner('Chained Supply Box requires Heavy Bolt Cutters — check Checkpoint Tool Booth or Crafting Workshop.');
          this.emitHud();
          return;
        }
        box.opened = true;
        box.lockGroup.visible = false;
        box.lootInteriorGroup.visible = false;
        box.indicatorMat.color.setHex(0x46c97d);
        box.indicatorMat.emissive.setHex(0x2ea660);
        box.indicatorMat.emissiveIntensity = 1.9;
        const gained: string[] = [];
        for (const c of box.contents) {
          this.inventory[c.res] = (this.inventory[c.res] ?? 0) + c.qty;
          gained.push(`+${c.qty} ${RESOURCE_META[c.res].short}`);
        }
        if (box.bonusMed === 'first_aid') {
          this.vitals = { ...this.vitals, firstAidKits: this.vitals.firstAidKits + 1 };
          gained.push('+1 First-Aid');
        } else if (box.bonusMed === 'antirad') {
          this.vitals = { ...this.vitals, antiRadMeds: this.vitals.antiRadMeds + 1 };
          gained.push('+1 Anti-Rad');
        }
        this.audio.playBoltCut();
        this.setBanner(`Snapped lock on ${box.label}: ${gained.join(', ')}`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('safe_')) {
      const safe = this.vaultSafes.find((s) => s.id === this.interactTargetId);
      if (safe && !safe.opened) {
        const gate = canOpenContainer('locked_safe', this.tools);
        if (!gate.canOpen) {
          this.audio.playRadioChirp();
          this.setBanner('Armored Vault Safe requires Industrial Plasma Cutter — check East Relay Bunker / SW Bay or Crafting Workshop.');
          this.emitHud();
          return;
        }
        safe.opened = true;
        safe.lootInteriorGroup.visible = false;
        safe.indicatorMat.color.setHex(0x46c97d);
        safe.indicatorMat.emissive.setHex(0x2ea660);
        safe.indicatorMat.emissiveIntensity = 2.0;
        const gained: string[] = [];
        for (const c of safe.contents) {
          this.inventory[c.res] = (this.inventory[c.res] ?? 0) + c.qty;
          gained.push(`+${c.qty} ${RESOURCE_META[c.res].short}`);
        }
        if (safe.bonusMed === 'first_aid') {
          this.vitals = { ...this.vitals, firstAidKits: this.vitals.firstAidKits + 1 };
          gained.push('+1 First-Aid');
        } else if (safe.bonusMed === 'antirad') {
          this.vitals = { ...this.vitals, antiRadMeds: this.vitals.antiRadMeds + 1 };
          gained.push('+1 Anti-Rad');
        }
        this.audio.playSafeBreach();
        this.setBanner(`Breached ${safe.label}: ${gained.join(', ')}`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('indoor_')) {
      const item = this.indoorItems.find((it) => it.id === this.interactTargetId);
      if (item && !item.taken) {
        item.taken = true;
        item.group.visible = false;
        const gained: string[] = [];
        for (const c of item.contents) {
          this.inventory[c.res] = (this.inventory[c.res] ?? 0) + c.qty;
          gained.push(`+${c.qty} ${RESOURCE_META[c.res].short}`);
        }
        if (item.bonusMed === 'first_aid') {
          this.vitals = { ...this.vitals, firstAidKits: this.vitals.firstAidKits + 1 };
          gained.push('+1 First-Aid');
        } else if (item.bonusMed === 'antirad') {
          this.vitals = { ...this.vitals, antiRadMeds: this.vitals.antiRadMeds + 1 };
          gained.push('+1 Anti-Rad');
        }
        this.audio.playPickup();
        this.setBanner(`Recovered ${item.label}: ${gained.join(', ')}`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('loot_')) {
      const node = this.lootNodes.find((n) => n.id === this.interactTargetId);
      if (node && !node.looted) {
        node.looted = true;
        node.indicatorMat.emissiveIntensity = 0.08;
        const gained: string[] = [];
        for (const c of node.contents) {
          this.inventory[c.res] = (this.inventory[c.res] ?? 0) + c.qty;
          gained.push(`+${c.qty} ${RESOURCE_META[c.res].short}`);
        }
        this.audio.playPickup();
        this.setBanner(`Salvaged ${gained.join(', ')}`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('escape_')) {
      const targetMode = this.interactTargetId.replace('escape_', '') as EscapeMode;
      if (targetMode !== this.escapeMode) {
        this.setBanner(
          `Active mission extraction is ${ESCAPE_MODE_INFO[this.escapeMode].title} (${ESCAPE_MODE_INFO[this.escapeMode].zoneName}).`,
        );
        this.emitHud();
        return;
      }

      // Install any crafted parts for this escape mode
      const required = ESCAPE_MODE_INFO[this.escapeMode].requiredParts;
      const toInstall = this.craftedParts.filter(
        (id) => required.includes(id) && !this.installedParts.includes(id),
      );

      if (toInstall.length > 0) {
        for (const p of toInstall) {
          this.installedParts = [...this.installedParts, p];
          this.callbacks.onPartInstalled?.(p);
        }
        this.craftedParts = this.craftedParts.filter((id) => !toInstall.includes(id));
        this.syncEscapePartsVisual();
        this.audio.playCraft();
        this.setBanner(`Installed ${toInstall.length} crafted assembly onto ${ESCAPE_MODE_INFO[this.escapeMode].vehicleName}.`);
      }

      const check = checkEscapeReady(this.escapeMode, this.breakers, this.installedParts);
      if (check.ready) {
        this.setBanner(`Extraction initiated via ${ESCAPE_MODE_INFO[this.escapeMode].vehicleName}!`);
        this.startEndingCutscene(resolveVictoryEndingKind(this.escapeMode));
      } else if (toInstall.length === 0) {
        const missingPower = check.powerCount < 3 ? `Restore power (${check.powerCount}/3). ` : '';
        const missingParts =
          check.partsCount < check.totalParts
            ? `Assemble ${check.totalParts - check.partsCount} more component(s) at the Crafting Workshop.`
            : '';
        this.setBanner(`${missingPower}${missingParts}`.trim());
        this.emitHud();
      } else {
        this.emitHud();
      }
    }
  }

  private syncBreakersVisual() {
    this.breakersVisual.forEach((bv, i) => {
      const on = this.breakers[i];
      bv.lever.rotation.x = on ? -0.65 : 0.65;
      bv.lampMat.color.setHex(on ? 0x3ad67e : 0xcc2b22);
      bv.lampMat.emissive.setHex(on ? 0x26ba66 : 0xcc2211);
      bv.lampMat.emissiveIntensity = on ? 2.6 : 1.6;
    });
    const powered = this.breakers.filter(Boolean).length;
    this.floodlights.forEach((fl, i) => {
      const active = i === 0 || powered >= i;
      fl.bulbMat.emissiveIntensity = active ? 2.4 : 0.25;
      if (fl.light) fl.light.intensity = active ? 16 : 2.5;
    });
  }

  private syncEscapePartsVisual() {
    for (const mode of ['truck', 'helicopter', 'railway'] as EscapeMode[]) {
      const vis = this.escapeVisuals[mode];
      const req = ESCAPE_MODE_INFO[mode].requiredParts;
      req.forEach((partId, idx) => {
        const mesh = vis.partMeshes[idx];
        if (mesh && idx > 0) {
          mesh.visible = this.installedParts.includes(partId);
        } else if (mesh && mode === 'truck' && idx === 0) {
          mesh.visible = this.installedParts.includes(partId);
        }
      });
      const ready = checkEscapeReady(mode, this.breakers, this.installedParts).ready;
      vis.beaconMat.emissiveIntensity = ready ? 3.2 : 0.4;
    }
  }

  private setBanner(text: string) {
    this.lastEventBanner = text;
    this.bannerTimer = 5.0;
  }

  public applyUserSettings(settings: UserSettings) {
    this.userSettings = { ...settings };
    this.audio.setBusVolumes(settings.masterVolume, settings.sfxVolume, settings.ambienceVolume);

    if (settings.quality !== 'auto') {
      const preset = QUALITY_PRESETS[settings.quality];
      this.perfGovernor.tier = preset.tier;
      if (this.activeQuality.tier !== preset.tier) {
        this.applyQualityPreset(preset);
      }
    }

    if (Math.abs(this.currentFov - settings.fov) > 0.1) {
      this.currentFov = settings.fov;
      this.camera.fov = settings.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setVirtualMoveInput(x: number, y: number, sprint: boolean) {
    this.virtualMove.x = Math.max(-1, Math.min(1, x));
    this.virtualMove.y = Math.max(-1, Math.min(1, y));
    this.virtualMove.sprint = sprint;
  }

  public applyTouchLookDelta(dx: number, dy: number) {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const sens = 0.0052 * this.userSettings.lookSensitivity;
    const ySign = this.userSettings.invertY ? -1 : 1;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - dy * sens * ySign));
  }

  public toggleFlashlight() {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick();
    this.emitHud();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.heldKeys.clear();
    this.virtualMove = { x: 0, y: 0, sprint: false };
    this.callbacks.onContextStatusChange?.(true);
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.onResize();
    this.renderer.shadowMap.needsUpdate = true;
    this.callbacks.onContextStatusChange?.(false);
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.virtualMove = { x: 0, y: 0, sprint: false };
      this.isDraggingLook = false;
    }
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postPipeline?.resize(w, h);
  };

  private isPlayerIndoors(px: number, pz: number): boolean {
    for (const anchor of this.interiorAnchors) {
      const cx = (anchor.benchTopPos.x + anchor.safePos.x) * 0.5;
      const cz = (anchor.benchTopPos.z + anchor.safePos.z) * 0.5;
      if (Math.abs(px - cx) < 4.5 && Math.abs(pz - cz) < 4.5) return true;
    }
    return false;
  }

  private onBlur = () => {
    this.heldKeys.clear();
    this.virtualMove = { x: 0, y: 0, sprint: false };
    this.isDraggingLook = false;
  };

  private onPointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (e.button === 0) {
      this.isDraggingLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseUp = () => {
    this.isDraggingLook = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    const sensMul = this.userSettings.lookSensitivity;
    const ySign = this.userSettings.invertY ? -1 : 1;
    if (this.isPointerLocked) {
      this.yaw -= e.movementX * 0.0022 * sensMul;
      this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - e.movementY * 0.0022 * sensMul * ySign));
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * 0.0045 * sensMul;
      this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - dy * 0.0045 * sensMul * ySign));
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    const code = e.code;
    const wasHeld = this.heldKeys.has(code);
    this.heldKeys.add(code);

    if (this.phase !== 'playing' || wasHeld) return;

    if (code === 'KeyE') {
      this.performInteract();
    } else if (code === 'KeyF') {
      this.toggleFlashlight();
    } else if (code === 'KeyT') {
      this.toggleCameraMode();
    } else if (code === 'Digit1') {
      this.useFirstAidKit();
    } else if (code === 'Digit2') {
      this.useAntiRadMedicine();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private isProxyInteractable(proxy: THREE.Object3D): boolean {
    if (proxy.parent && !proxy.parent.visible) return false;
    const data = proxy.userData as { interactId?: string; kind?: string };
    if (!data.interactId) return false;
    if (data.kind === 'loot') {
      const node = this.lootNodes.find((n) => n.id === data.interactId);
      return Boolean(node && !node.looted);
    }
    if (data.kind === 'tool_pickup') {
      const pickup = this.toolPickups.find((t) => t.id === data.interactId);
      return Boolean(pickup && !pickup.taken);
    }
    if (data.kind === 'indoor_item') {
      const item = this.indoorItems.find((it) => it.id === data.interactId);
      return Boolean(item && !item.taken);
    }
    if (data.kind === 'locked_box') {
      const box = this.chainedBoxes.find((b) => b.id === data.interactId);
      return Boolean(box && !box.opened);
    }
    if (data.kind === 'locked_safe') {
      const safe = this.vaultSafes.find((s) => s.id === data.interactId);
      return Boolean(safe && !safe.opened);
    }
    return true;
  }

  private updateInteractRaycast() {
    this.nearbyPrompt = null;
    this.interactTargetId = null;

    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;

    // Top-priority squad rescue check: approach any injured AI bot or injured online teammate to revive [E]
    for (const bot of this.ai.bots) {
      if (bot.status !== 'injured') continue;
      if (Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz) < 3.2) {
        this.nearbyPrompt = `[E] Revive ${bot.name} (${Math.ceil(bot.bleedoutTimer)}s)`;
        this.interactTargetId = `revive_bot_${bot.id}`;
        return;
      }
    }
    for (const entry of this.remoteVisuals.values()) {
      if (entry.data.status !== 'injured') continue;
      if (Math.hypot(entry.data.x - px, entry.data.z - pz) < 3.2) {
        this.nearbyPrompt = `[E] Revive ${entry.data.name}`;
        this.interactTargetId = `revive_remote_${entry.data.id}`;
        return;
      }
    }

    // Distance-pre-cull proxies within 9m into a reusable scratch array before BVH raycasting
    this.nearbyProxiesScratch.length = 0;
    for (let i = 0; i < this.interactableProxies.length; i++) {
      const proxy = this.interactableProxies[i];
      if (proxy.parent && !proxy.parent.visible) continue;
      proxy.getWorldPosition(_vec3);
      const dx = _vec3.x - px;
      const dz = _vec3.z - pz;
      if (dx * dx + dz * dz < 81) {
        this.nearbyProxiesScratch.push(proxy);
      }
    }
    if (this.nearbyProxiesScratch.length === 0) return;

    // Ensure camera world matrix reflects current frame position/yaw before raycasting
    this.camera.updateMatrixWorld();

    // First check BVH-accelerated crosshair raycast (skipping already-collected/opened proxies)
    this.raycaster.setFromCamera(this.screenCenter, this.camera);
    this.raycaster.far = this.cameraMode === 'third_person' ? 8.5 : 5.8;
    const hits = this.raycaster.intersectObjects(this.nearbyProxiesScratch, false);
    let chosen: THREE.Object3D | null = null;
    for (const hit of hits) {
      if (!this.isProxyInteractable(hit.object)) continue;
      const hData = hit.object.userData as { kind?: string; index?: number; escapeMode?: EscapeMode };
      if (hData.kind === 'breaker' && typeof hData.index === 'number' && this.breakers[hData.index]) continue;
      if (hData.kind === 'escape' && hData.escapeMode && hData.escapeMode !== this.escapeMode) continue;
      chosen = hit.object;
      break;
    }

    // Proximity fallback (7.2m for large escape vehicles, 3.8m for doors/breakers, 3.3m for loot/items)
    if (!chosen) {
      let bestScore = Infinity;
      for (const proxy of this.nearbyProxiesScratch) {
        if (!this.isProxyInteractable(proxy)) continue;
        const pData = proxy.userData as { kind?: string; index?: number; escapeMode?: EscapeMode };
        if (pData.kind === 'breaker' && typeof pData.index === 'number' && this.breakers[pData.index]) continue;
        if (pData.kind === 'escape' && pData.escapeMode && pData.escapeMode !== this.escapeMode) continue;
        const maxDist =
          pData.kind === 'escape'
            ? 7.2
            : pData.kind === 'crafting_workshop'
              ? 4.4
              : pData.kind === 'door' || pData.kind === 'breaker'
                ? 3.8
                : 3.3;
        proxy.getWorldPosition(_vec3);
        const d = Math.hypot(_vec3.x - px, _vec3.z - pz);
        if (d < maxDist && d < bestScore) {
          bestScore = d;
          chosen = proxy;
        }
      }
    }

    if (!chosen) return;
    const data = chosen.userData as {
      interactId?: string;
      kind?: string;
      index?: number;
      escapeMode?: EscapeMode;
      toolId?: ToolId;
    };
    if (!data.interactId) return;

    if (data.kind === 'crafting_workshop') {
      this.nearbyPrompt = '[E] Open Sector 4 Crafting Workshop';
      this.interactTargetId = data.interactId;
    } else if (data.kind === 'door') {
      const door = this.doors.find((d) => d.id === data.interactId);
      if (door) {
        this.nearbyPrompt = door.isOpen
          ? `[E] Close ${door.buildingName} Door`
          : `[E] Open ${door.buildingName} Door`;
        this.interactTargetId = door.id;
      }
    } else if (data.kind === 'tool_pickup') {
      const pickup = this.toolPickups.find((t) => t.id === data.interactId);
      if (pickup && !pickup.taken) {
        const meta = TOOL_META[pickup.toolId];
        this.nearbyPrompt = `[E] Pick Up ${meta.name}`;
        this.interactTargetId = pickup.id;
      }
    } else if (data.kind === 'locked_box') {
      const box = this.chainedBoxes.find((b) => b.id === data.interactId);
      if (box && !box.opened) {
        const gate = canOpenContainer('locked_box', this.tools);
        this.nearbyPrompt = gate.canOpen
          ? `[E] Cut Chains & Open ${box.label}`
          : `[E] ${box.label} (Needs Bolt Cutters)`;
        this.interactTargetId = box.id;
      }
    } else if (data.kind === 'locked_safe') {
      const safe = this.vaultSafes.find((s) => s.id === data.interactId);
      if (safe && !safe.opened) {
        const gate = canOpenContainer('locked_safe', this.tools);
        this.nearbyPrompt = gate.canOpen
          ? `[E] Plasma-Cut & Open ${safe.label}`
          : `[E] ${safe.label} (Needs Plasma Cutter)`;
        this.interactTargetId = safe.id;
      }
    } else if (data.kind === 'indoor_item') {
      const item = this.indoorItems.find((it) => it.id === data.interactId);
      if (item && !item.taken) {
        this.nearbyPrompt = `[E] Take ${item.label}`;
        this.interactTargetId = item.id;
      }
    } else if (data.kind === 'breaker' && typeof data.index === 'number') {
      if (this.breakers[data.index]) {
        this.nearbyPrompt = `Power Breaker #${data.index + 1} [ONLINE]`;
      } else {
        this.nearbyPrompt = `[E] Restore Power Breaker #${data.index + 1}`;
        this.interactTargetId = data.interactId;
      }
    } else if (data.kind === 'loot') {
      const node = this.lootNodes.find((n) => n.id === data.interactId);
      if (node && !node.looted) {
        this.nearbyPrompt = node.kind === 'medical' ? '[E] Search Medical Locker' : '[E] Salvage Supply Crate';
        this.interactTargetId = data.interactId;
      }
    } else if (data.kind === 'escape' && data.escapeMode) {
      const info = ESCAPE_MODE_INFO[data.escapeMode];
      if (data.escapeMode !== this.escapeMode) {
        this.nearbyPrompt = `${info.vehicleName} (Inactive Route)`;
      } else {
        const check = checkEscapeReady(this.escapeMode, this.breakers, this.installedParts);
        const carryCount = info.requiredParts.filter(
          (p) => this.craftedParts.includes(p) && !this.installedParts.includes(p),
        ).length;
        this.interactTargetId = data.interactId;
        if (check.ready) {
          this.nearbyPrompt = `[E] Evacuate via ${info.vehicleName}`;
        } else if (check.powerCount === 3 && check.partsCount + carryCount >= check.totalParts) {
          this.nearbyPrompt = `[E] Install Final Parts & Evacuate via ${info.vehicleName}`;
        } else if (carryCount > 0) {
          this.nearbyPrompt = `[E] Install ${carryCount} Part(s) onto ${info.vehicleName} (${check.partsCount}/${check.totalParts})`;
        } else {
          this.nearbyPrompt = `[E] Inspect ${info.vehicleName} (${check.partsCount}/${check.totalParts} parts · ${check.powerCount}/3 power)`;
        }
      }
    }
  }

  private updateWeatherParticles(dt: number, anchorX: number, anchorZ: number, playerVx = 0, playerVz = 0) {
    this.ashStepAcc += dt;
    if (this.ashStepAcc < this.activeQuality.ashStepIntervalSec) return;
    const stepDt = Math.min(this.ashStepAcc, 0.05);
    this.ashStepAcc = 0;

    const groundY = (x: number, z: number) => this.terrain3d.storage.getHeightAt(x, z);

    // Build aerodynamic wake actor list (player + all 4 moving Anomaly Creatures)
    this.wakeActorsScratch.length = 0;
    if (this.phase === 'playing' && this.physics) {
      this.wakeActorsScratch.push({
        x: anchorX,
        y: this.physics.playerBody.position.y + 0.4,
        z: anchorZ,
        vx: playerVx,
        vz: playerVz,
        radius: 0.65,
      });
    }
    if (this.ai) {
      for (const c of this.ai.creatures) {
        this.wakeActorsScratch.push({
          x: c.vehicle.position.x,
          y: groundY(c.vehicle.position.x, c.vehicle.position.z) + 1.1,
          z: c.vehicle.position.z,
          vx: c.vehicle.velocity.x,
          vz: c.vehicle.velocity.z,
          radius: c.archetype === 'flayed_goliath' ? 1.05 : 0.85,
        });
      }
    }

    stepAshPhysics(
      this.ashPhysics,
      stepDt,
      this.weather,
      anchorX,
      anchorZ,
      groundY,
      this.ashObstacles,
      this.wakeActorsScratch,
    );
    const posAttr = this.weatherParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  private stepSimulation(dt: number) {
    // Animate active extraction beacon shimmer on both title screen and live gameplay
    if (this.extractionBeacon) {
      const pulse = 0.72 + Math.sin((this.phase === 'playing' ? this.elapsedSec : this.titleCamTime) * 2.4) * 0.28;
      this.extractionBeacon.beamMat.opacity = 0.16 * pulse;
      this.extractionBeacon.ringMat.opacity = 0.55 * pulse;
    }

    // Title screen / Cutscene live Chernobyl atmospheric camera tour focused on selected Escape Route Mode
    if (this.phase === 'title' || this.phase === 'cutscene') {
      this.titleCamTime += dt;
      const routePt = ESCAPE_MODE_INFO[this.escapeMode].position;
      const lookX = routePt.x * 0.45;
      const lookZ = Math.min(-18, routePt.z * 0.85);
      const angle = Math.sin(this.titleCamTime * 0.14) * 0.45;
      const cx = routePt.x * 0.28 + Math.sin(angle) * 22;
      const cz = 31 - Math.cos(angle) * 7;
      this.camera.position.set(cx, 12.4 + Math.sin(this.titleCamTime * 0.25) * 0.7, cz);
      this.camera.lookAt(lookX, 4.8, lookZ);
      this.flashlight.intensity = 0;
      this.fpArm.group.visible = false;
      this.localPlayerVisual.group.visible = false;
      this.updateDynamicShadowFocus(dt, lookX, lookZ);
      this.atmosphere.update(dt, this.titleCamTime, this.weather, this.camera.position, false);
      this.postPipeline?.update(this.titleCamTime, 0.12, 0.08);
      this.updateWeatherParticles(dt, cx, cz);
      return;
    }

    if (this.phase === 'ending_cutscene') {
      this.stepEndingCutscene(dt);
      return;
    }

    if (this.phase !== 'playing') {
      this.fpArm.group.visible = false;
      this.localPlayerVisual.group.visible = false;
      return;
    }
    this.fpArm.group.visible = this.cameraMode === 'first_person';
    this.localPlayerVisual.group.visible = this.cameraMode === 'third_person';

    this.elapsedSec += dt;
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.lastEventBanner = null;
    }

    // Dynamic weather cycle every ~75s
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 75;
      const nextIdx = (WEATHER_ORDER.indexOf(this.weather) + 1) % WEATHER_ORDER.length;
      this.setWeather(WEATHER_ORDER[nextIdx]);
    }

    // Sim hitstop on heavy creature impacts (camera shake still ticks in real dt)
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Keyboard turning fallback (Q/E or ArrowLeft/ArrowRight)
    const turnSpeed = 2.05;
    if (this.heldKeys.has('ArrowLeft')) this.yaw += turnSpeed * dt;
    if (this.heldKeys.has('ArrowRight')) this.yaw -= turnSpeed * dt;

    // Movement input (unified Keyboard + Mobile Virtual Thumbstick)
    const keyFwd =
      (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
      (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
    const keyStrafe = (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);
    const moveFwd = Math.max(-1, Math.min(1, keyFwd + this.virtualMove.y));
    const moveStrafe = Math.max(-1, Math.min(1, keyStrafe + this.virtualMove.x));
    const wantsSprint =
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || this.virtualMove.sprint) &&
      moveFwd > 0.15 &&
      this.stamina > 8;

    const weatherCfg = WEATHER_CONFIGS[this.weather];
    const injuredPenalty = this.vitals.status === 'injured' ? 0.38 : 1.0;
    const baseSpeed = (wantsSprint ? 7.6 : 4.8) * weatherCfg.outdoorMoveMultiplier * injuredPenalty;

    if (wantsSprint && (Math.abs(moveFwd) > 0.05 || Math.abs(moveStrafe) > 0.05)) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 14 * dt);
    }

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _vec3.set(0, 0, 0).addScaledVector(_forward, moveFwd).addScaledVector(_right, moveStrafe);
    const inputMag = Math.min(1, _vec3.length());
    if (inputMag > 0.001) {
      _vec3.normalize().multiplyScalar(baseSpeed * inputMag);
    }

    // Animate openable building doors & sync JoltPhysics kinematic door colliders
    for (const door of this.doors) {
      const targetAngle = door.isOpen ? door.openAngle : 0;
      if (Math.abs(door.currentAngle - targetAngle) > 0.001) {
        door.currentAngle = THREE.MathUtils.damp(door.currentAngle, targetAngle, 7.5, dt);
        door.pivot.rotation.y = door.currentAngle;
        const worldYaw = door.baseWorldYaw + door.currentAngle;
        const cx = door.hingeWorldPos.x + door.leafCenterOffsetX * Math.cos(worldYaw);
        const cz = door.hingeWorldPos.z - door.leafCenterOffsetX * Math.sin(worldYaw);
        this.physics.updateDoorTransform(door.id, cx, door.hingeWorldPos.y, cz, worldYaw);
      }
    }

    // Animate opened chained supply boxes (hinged lid lifts cleanly)
    for (const box of this.chainedBoxes) {
      if (box.opened && box.openProgress < 1) {
        box.openProgress = Math.min(1, box.openProgress + dt * 2.6);
        const ease = 1 - Math.pow(1 - box.openProgress, 3);
        box.lidPivot.rotation.x = -1.48 * ease;
      }
    }

    // Animate breached armored vault safes (spoked wheel spins, then heavy door swings open)
    for (const safe of this.vaultSafes) {
      if (safe.opened && safe.openProgress < 1) {
        safe.openProgress = Math.min(1, safe.openProgress + dt * 1.45);
        safe.wheelMesh.rotation.z = safe.openProgress * Math.PI * 2.5;
        const doorPhase = Math.max(0, (safe.openProgress - 0.22) / 0.78);
        const ease = 1 - Math.pow(1 - doorPhase, 3);
        safe.doorPivot.rotation.y = -1.82 * ease;
      }
    }

    // Collect Yuka desired velocities for all 4 Anomaly Creatures to drive their JoltPhysics rigid bodies
    this.creatureVelScratch.clear();
    for (const c of this.ai.creatures) {
      this.creatureVelScratch.set(c.id, { vx: c.vehicle.velocity.x, vz: c.vehicle.velocity.z });
    }
    const stormWind =
      this.weather === 'ash_blizzard'
        ? { x: 2.2 + Math.sin(this.elapsedSec * 1.3) * 0.9, z: 0.9 + Math.cos(this.elapsedSec * 0.9) * 0.6 }
        : this.weather === 'fallout_storm'
          ? { x: 1.5 + Math.sin(this.elapsedSec * 0.9) * 0.7, z: 0.6 }
          : undefined;

    // Step real jrouwe/JoltPhysics WASM rigid-body simulation (player + 4 creatures + dynamic props + kinematic doors)
    this.physics.step(dt, _vec3.x, _vec3.z, this.creatureVelScratch, stormWind);

    // Sync JoltPhysics-resolved creature coordinates back to Yuka so walls, closed doors & crates physically block/deflect them
    for (const c of this.ai.creatures) {
      const resolved = this.physics.getCreaturePosition(c.id);
      if (resolved) {
        c.vehicle.position.set(resolved.x, 0, resolved.z);
      }
    }

    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;
    const horizontalSpeed = Math.hypot(_vec3.x, _vec3.z);
    const indoors = this.isPlayerIndoors(px, pz);

    // Distance-synced head bob & surface-aware indoor/outdoor footsteps
    if (horizontalSpeed > 0.4) {
      this.walkCycle += horizontalSpeed * dt * 2.1;
      this.stepDistAcc += horizontalSpeed * dt;
      if (this.stepDistAcc > 2.3) {
        this.stepDistAcc = 0;
        this.audio.playFootstep(wantsSprint, indoors);
      }
    }

    // Camera position, smooth sprint FOV kick, & harmonic trauma shake (game-feel + camera-systems skills)
    const groundOffsetY = this.physics.playerBody.position.y - 0.56;
    const eyeHeight = groundOffsetY + (this.vitals.status === 'injured' ? 0.92 : 1.72);
    const bobScale = 0.25 + 0.75 * this.userSettings.cameraShakeScale;
    const bobY = Math.sin(this.walkCycle) * 0.042 * bobScale * Math.min(1, horizontalSpeed / 4);
    const shakeVec = computeHarmonicShake(
      this.cameraTrauma,
      this.elapsedSec,
      this.userSettings.cameraShakeScale,
    );

    const targetFov =
      wantsSprint && horizontalSpeed > 2.2
        ? Math.min(96, this.userSettings.fov + 5.5)
        : this.userSettings.fov;
    const nextFov = dampValue(this.currentFov, targetFov, 7.5, dt);
    if (Math.abs(nextFov - this.currentFov) > 0.02) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'third_person') {
      // Sync local player Yellow Protective Hazmat Suit visual + walk/sprint/injured posture
      this.localPlayerVisual.group.position.set(px, groundOffsetY, pz);
      this.localPlayerVisual.group.rotation.y = this.yaw + Math.PI;
      const isInj = this.vitals.status === 'injured';
      this.localPlayerVisual.bodyGroup.position.y = isInj ? -0.42 : 0;
      this.localPlayerVisual.bodyGroup.rotation.x = isInj ? 0.42 : 0;
      this.localPlayerVisual.statusMat.color.setHex(isInj ? 0xef5348 : 0x52d68a);
      this.localPlayerVisual.statusMat.emissive.setHex(isInj ? 0xef5348 : 0x52d68a);

      if (horizontalSpeed > 0.25 && !isInj) {
        const legSwing = Math.sin(this.walkCycle) * (wantsSprint ? 0.62 : 0.44);
        this.localPlayerVisual.leftLeg.rotation.x = legSwing;
        this.localPlayerVisual.rightLeg.rotation.x = -legSwing;
        this.localPlayerVisual.leftArm.rotation.x = -legSwing * 0.6;
        this.localPlayerVisual.rightArm.rotation.x = -0.35 + legSwing * 0.2;
      } else {
        this.localPlayerVisual.leftLeg.rotation.x = 0;
        this.localPlayerVisual.rightLeg.rotation.x = 0;
        this.localPlayerVisual.leftArm.rotation.x = 0;
        this.localPlayerVisual.rightArm.rotation.x = -0.32;
      }

      // Over-the-right-shoulder cinematic third-person camera with rigid wall spring-arm collision
      const backDist = 3.25;
      const shoulderRight = 0.52;
      const desiredCamX = px + Math.sin(this.yaw) * backDist + Math.cos(this.yaw) * shoulderRight;
      const desiredCamZ = pz + Math.cos(this.yaw) * backDist - Math.sin(this.yaw) * shoulderRight;
      const safeCam = computeSafeThirdPersonCameraPos(
        px,
        pz,
        desiredCamX,
        desiredCamZ,
        this.buildingColliders,
        this.physics.getClosedDoorObstacles(),
      );
      const terrainUnderCam = this.terrain3d.storage.getHeightAt(safeCam.x, safeCam.z);
      const camY = Math.max(terrainUnderCam + 0.55, eyeHeight + 0.48 - Math.sin(this.pitch) * 1.45);
      this.camera.position.set(safeCam.x + shakeVec.x, camY + shakeVec.y, safeCam.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch - 0.08 + shakeVec.pitch;
      this.camera.rotation.z = shakeVec.roll;
    } else {
      this.camera.position.set(px + shakeVec.x, eyeHeight + bobY + shakeVec.y, pz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch + shakeVec.pitch;
      this.camera.rotation.z = shakeVec.roll;
    }

    // Flashlight battery drain & recharge + First-person / Third-person Yellow Hazmat flashlight glow
    if (this.flashlightOn && this.flashlightBattery > 0) {
      this.flashlightBattery = Math.max(0, this.flashlightBattery - 0.45 * dt);
      const flicker = this.flashlightBattery < 15 && Math.random() < 0.25 ? 0.3 : 1.0;
      this.flashlight.intensity = 4.8 * flicker;
      this.fpArm.lensMat.emissiveIntensity = 2.4 * flicker;
      this.localPlayerVisual.flashlightLensMat.emissiveIntensity = 2.4 * flicker;
    } else {
      this.flashlight.intensity = 0;
      this.fpArm.lensMat.emissiveIntensity = 0.08;
      this.localPlayerVisual.flashlightLensMat.emissiveIntensity = 0.08;
      this.flashlightBattery = Math.min(100, this.flashlightBattery + 1.8 * dt);
    }
    const armSwayX = Math.cos(this.walkCycle * 0.5) * 0.012 * Math.min(1, horizontalSpeed / 4);
    const armSwayY = Math.sin(this.walkCycle) * 0.014 * Math.min(1, horizontalSpeed / 4) + Math.sin(this.elapsedSec * 1.8) * 0.004;
    this.fpArm.group.position.set(0.32 + armSwayX, -0.27 + armSwayY, -0.36);

    // Radiation hotspot near northern Reactor Sarcophagus (z < -30)
    const nearHotspot = pz < -30;
    const radStep = stepRadiationClock(this.radiationTimeLeft, this.vitals, this.weather, nearHotspot, dt);
    this.radiationTimeLeft = radStep.radiationTimeLeft;
    this.vitals = radStep.vitals;

    if (radStep.diedOfRadiation) {
      this.causeOfDeath = 'Lethal Acute Radiation Poisoning';
      this.startEndingCutscene(resolveGameOverEndingKind('radiation'));
      return;
    }
    if (this.vitals.status === 'dead') {
      this.causeOfDeath = 'Bled Out After Anomaly Creature Attack';
      this.startEndingCutscene(resolveGameOverEndingKind('creature'));
      return;
    }

    // Build door state list & vision occluders so building walls + closed doors block creature sightlines & guide bot shelters
    this.doorStateScratch.length = 0;
    this.doorOccluderScratch.length = 0;
    for (const door of this.doors) {
      const worldYaw = door.baseWorldYaw + door.currentAngle;
      const dcx = door.hingeWorldPos.x + door.leafCenterOffsetX * Math.cos(worldYaw);
      const dcz = door.hingeWorldPos.z - door.leafCenterOffsetX * Math.sin(worldYaw);
      this.doorStateScratch.push({
        id: door.id,
        buildingName: door.buildingName,
        x: dcx,
        z: dcz,
        isOpen: door.isOpen,
        currentAngle: door.currentAngle,
        outsideX: door.outsideApproachPos.x,
        outsideZ: door.outsideApproachPos.z,
        insideX: door.insideHidePos.x,
        insideZ: door.insideHidePos.z,
        buildingCenterX: door.buildingCenter.x,
        buildingCenterZ: door.buildingCenter.z,
        interiorHalfW: door.interiorHalfW,
        interiorHalfD: door.interiorHalfD,
        buildingYaw: door.baseWorldYaw,
      });
      this.doorOccluderScratch.push({
        id: door.id,
        x: dcx,
        z: dcz,
        hx: door.leafWidth / 2,
        hz: door.leafThickness / 2 + 0.08,
        rotY: worldYaw,
        isOpen: door.isOpen && Math.abs(door.currentAngle) > 0.35,
      });
    }
    buildVisionOccluders(this.buildingColliders, this.doorOccluderScratch, this.visionOccludersScratch);

    // Build live remote operator list (reused scratch buffer) so all 4 creatures hunt remote online teammates too
    this.remoteTargetsScratch.length = 0;
    for (const r of this.remoteVisuals.values()) {
      this.remoteTargetsScratch.push({
        id: r.data.id,
        name: r.data.name,
        x: r.data.x,
        z: r.data.z,
        status: r.data.status,
        noisy: r.data.flashlightOn || r.data.speaking,
      });
    }

    // Snapshot previous bot positions before Yuka steering so rigid wall/door collision sweeps accurately
    for (const bot of this.ai.bots) {
      const slot = this.prevBotPositionsScratch.get(bot.id);
      if (slot) {
        slot.x = bot.vehicle.position.x;
        slot.z = bot.vehicle.position.z;
      } else {
        this.prevBotPositionsScratch.set(bot.id, { x: bot.vehicle.position.x, z: bot.vehicle.position.z });
      }
    }

    // Step Yuka AI (4-Creature Multi-Target Anomaly Pack + Yellow-Suit Squad Bots)
    const escapePt = ESCAPE_MODE_INFO[this.escapeMode].position;
    this.playerPosScratch.set(px, 0, pz);
    this.escapePosScratch.set(escapePt.x, 0, escapePt.z);
    const aiRes = this.ai.update(
      dt,
      this.playerPosScratch,
      this.vitals.status,
      wantsSprint || this.flashlightOn,
      weatherCfg.stealthBonus,
      this.breakers,
      this.breakerPositions,
      this.escapePosScratch,
      (creature) => {
        // Creature strike handler on local player (leaves injured first!)
        const res = resolveCreatureStrike(this.vitals, creature.damage);
        this.vitals = res.vitals;
        this.cameraTrauma = 1.0;
        this.hitstopTimer = 0.065;
        this.audio.playPlayerHurt();
        this.audio.playCreatureScreech({
          x: creature.vehicle.position.x,
          y: this.terrain3d.storage.getHeightAt(creature.vehicle.position.x, creature.vehicle.position.z) + 1.5,
          z: creature.vehicle.position.z,
        });
        if (res.outcome === 'injured_downed') {
          this.setBanner(`INJURED by ${creature.name}! Use First-Aid [1] to self-revive or call squad!`);
        } else if (res.outcome === 'killed') {
          this.causeOfDeath = `Killed by ${creature.name}`;
          this.startEndingCutscene(resolveGameOverEndingKind('creature'));
        } else {
          this.setBanner(`Struck by ${creature.name}! (${Math.round(this.vitals.health)} HP)`);
        }
        this.emitHud();
      },
      (creature) => {
        // Audible + visual windup telegraph (3D spatialized)
        this.audio.playCreatureScreech({
          x: creature.vehicle.position.x,
          y: this.terrain3d.storage.getHeightAt(creature.vehicle.position.x, creature.vehicle.position.z) + 1.5,
          z: creature.vehicle.position.z,
        });
        const targetLabel =
          creature.targetKind === 'player'
            ? 'you'
            : creature.targetKind === 'bot'
              ? this.ai.bots.find((b) => b.id === creature.targetId)?.name ?? 'a squadmate'
              : 'a teammate';
        this.setBanner(`WARNING: ${creature.name} locking onto ${targetLabel}!`);
      },
      (bot, action, targetBot) => {
        if (action === 'revive' && targetBot) {
          this.audio.playPickup();
          this.setBanner(`${bot.name} revived ${targetBot.name}!`);
          this.callbacks.onBotChat(
            bot.name,
            `Got ${targetBot.name} patched up and back in action!`,
            Math.round(Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz)),
            'protective',
          );
          this.emitHud();
        } else if (action === 'revive' && this.vitals.status === 'injured') {
          this.vitals = { ...this.vitals, status: 'alive', health: 65, bleedoutTimer: 0 };
          this.audio.playPickup();
          this.setBanner(`${bot.name} revived you with a field trauma kit!`);
          this.callbacks.onBotChat(bot.name, 'You are back on your feet! Keep moving!', 2);
          this.emitHud();
        } else if (action === 'breaker') {
          const offlineIdx = this.breakers.findIndex((b) => !b);
          if (offlineIdx !== -1) {
            this.breakers[offlineIdx] = true;
            this.syncBreakersVisual();
            this.audio.playBreakerSwitch();
            this.callbacks.onBreakerRepaired?.(offlineIdx);
            this.callbacks.onBotChat(
              bot.name,
              `Breaker #${offlineIdx + 1} is online! Power grid stabilizing.`,
              Math.round(Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz)),
              bot.psych.emotionTier,
            );
            this.emitHud();
          }
        } else if (action === 'salvage') {
          const pool: ResourceId[] = ['lead_sheet', 'steel_plate', 'copper_wire', 'circuit_board', 'fuel_cell', 'iodine_vial'];
          const found = pool[Math.floor(Math.random() * pool.length)];
          this.inventory[found] = (this.inventory[found] ?? 0) + 1;
          this.callbacks.onBotChat(
            bot.name,
            `Recovered 1x ${RESOURCE_META[found].name} and added it to squad salvage.`,
            Math.round(Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz)),
            bot.psych.emotionTier,
          );
          this.emitHud();
        }
      },
      this.weather,
      this.radiationTimeLeft,
      (bot, calloutText) => {
        const dist = Math.round(Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz));
        this.audio.playRadioChirp();
        this.callbacks.onBotChat(bot.name, calloutText, dist, bot.psych.emotionTier);
      },
      this.doorStateScratch,
      (creature, doorId, buildingName) => {
        const door = this.doors.find((d) => d.id === doorId);
        if (door && !door.isOpen) {
          door.isOpen = true;
          door.lampMat.color.setHex(0xef5348);
          door.lampMat.emissive.setHex(0xd6281c);
          const breachPos = {
            x: door.hingeWorldPos.x,
            y: door.hingeWorldPos.y + 1.2,
            z: door.hingeWorldPos.z,
          };
          this.audio.playDoorToggle(true, breachPos);
          this.audio.playCreatureScreech(breachPos);
          this.cameraTrauma = Math.max(this.cameraTrauma, 0.55);
          this.setBanner(`WARNING: ${creature.name} forced open the ${buildingName} Steel Door!`);
          this.emitHud();
        }
      },
      this.remoteTargetsScratch,
      (creature, bot, outcome) => {
        const dist = Math.round(Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz));
        this.audio.playCreatureScreech({
          x: creature.vehicle.position.x,
          y: this.terrain3d.storage.getHeightAt(creature.vehicle.position.x, creature.vehicle.position.z) + 1.5,
          z: creature.vehicle.position.z,
        });
        if (outcome === 'injured_downed') {
          this.setBanner(`SQUAD ALERT: ${bot.name} was downed by ${creature.name}! Approach & press [E] to revive!`);
          this.callbacks.onBotChat(
            bot.name,
            `${creature.name} got me! I'm down — need a revive [E]!`,
            dist,
            'panicked',
          );
        } else if (outcome === 'killed') {
          this.setBanner(`CASUALTY: ${bot.name} was killed by ${creature.name}!`);
          this.callbacks.onSystemChat?.(`${bot.name} was lost to ${creature.name}.`);
        } else {
          this.callbacks.onBotChat(
            bot.name,
            `Taking hits from ${creature.name}! (${Math.round(bot.health)} HP)`,
            dist,
            'shaken',
          );
        }
        this.emitHud();
      },
      (creature, _remoteId, remoteName) => {
        this.audio.playCreatureScreech({
          x: creature.vehicle.position.x,
          y: this.terrain3d.storage.getHeightAt(creature.vehicle.position.x, creature.vehicle.position.z) + 1.5,
          z: creature.vehicle.position.z,
        });
        this.setBanner(`${creature.name} lunged at ${remoteName}!`);
      },
      this.strikeCooldownSec,
      this.visionOccludersScratch,
      (creature) => {
        if (creature.lastSeenTargetId === 'local_player') {
          this.setBanner(`Sight broken — ${creature.name} is searching your last seen position...`);
        }
      },
      (creature) => {
        if (Math.hypot(creature.vehicle.position.x - px, creature.vehicle.position.z - pz) < 34) {
          this.setBanner(`${creature.name} lost the trail and moved on.`);
        }
      },
      (bot, doorId, shouldOpen, buildingName) => {
        const door = this.doors.find((d) => d.id === doorId);
        if (door && door.isOpen !== shouldOpen) {
          door.isOpen = shouldOpen;
          door.lampMat.color.setHex(door.isOpen ? 0x52d68a : 0xe6a12e);
          door.lampMat.emissive.setHex(door.isOpen ? 0x32b86a : 0xd4831a);
          const dPos = {
            x: door.hingeWorldPos.x,
            y: door.hingeWorldPos.y + 1.1,
            z: door.hingeWorldPos.z,
          };
          this.audio.playDoorToggle(door.isOpen, dPos);
          if (Math.hypot(bot.vehicle.position.x - px, bot.vehicle.position.z - pz) < 28) {
            this.setBanner(
              `${bot.name} ${shouldOpen ? 'opened' : 'closed'} the ${buildingName} door.`,
            );
          }
        }
      },
    );

    // Enforce unbreakable rigid wall + closed-door collision on every AI Squad Bot (prevents walking through walls or doors!)
    for (const bot of this.ai.bots) {
      if (bot.status === 'dead') continue;
      const prev = this.prevBotPositionsScratch.get(bot.id) ?? { x: bot.vehicle.position.x, z: bot.vehicle.position.z };
      const resolved = this.physics.resolveActorMotion(
        prev.x,
        prev.z,
        bot.vehicle.position.x,
        bot.vehicle.position.z,
        0.48,
      );
      if (resolved.collided) {
        bot.vehicle.position.set(resolved.x, 0, resolved.z);
        // Project velocity onto tangent slide so bots smoothly skirt around building corners instead of jamming
        const movedX = resolved.x - prev.x;
        const movedZ = resolved.z - prev.z;
        const movedLen = Math.hypot(movedX, movedZ);
        if (movedLen < 0.015 && bot.seek.active) {
          const toTargetX = bot.seek.target.x - resolved.x;
          const toTargetZ = bot.seek.target.z - resolved.z;
          const tLen = Math.max(0.01, Math.hypot(toTargetX, toTargetZ));
          // Choose consistent side-slide sign per bot id
          const sign = bot.id === 'bot_kovalenko' ? -1 : 1;
          const slideX = (-toTargetZ / tLen) * sign * 2.4;
          const slideZ = (toTargetX / tLen) * sign * 2.4;
          const slid = this.physics.resolveActorMotion(
            resolved.x,
            resolved.z,
            resolved.x + slideX * dt,
            resolved.z + slideZ * dt,
            0.48,
          );
          bot.vehicle.position.set(slid.x, 0, slid.z);
          bot.vehicle.velocity.set(slideX * 0.5, 0, slideZ * 0.5);
        } else {
          bot.vehicle.velocity.set(
            bot.vehicle.velocity.x * 0.65,
            0,
            bot.vehicle.velocity.z * 0.65,
          );
        }
      } else {
        bot.vehicle.position.set(resolved.x, 0, resolved.z);
      }
    }

    // Sync all 4 Anomaly Creature real 3D GLB/GLTF skeletal AnimationMixers onto Terrain3D heightmap
    for (const c of this.ai.creatures) {
      const vis = this.creatureVisuals.get(c.id);
      if (!vis) continue;
      const cy = this.terrain3d.storage.getHeightAt(c.vehicle.position.x, c.vehicle.position.z);
      vis.group.position.set(c.vehicle.position.x, cy, c.vehicle.position.z);
      if (c.searchPhase === 'scanning_last_seen') {
        const baseLookYaw = Math.atan2(c.targetX - c.vehicle.position.x, c.targetZ - c.vehicle.position.z);
        vis.group.rotation.y = baseLookYaw + c.scanYawOffset * 0.45;
        vis.headGroup.rotation.y = c.scanYawOffset * 0.72;
      } else {
        vis.headGroup.rotation.y = THREE.MathUtils.damp(vis.headGroup.rotation.y, 0, 8, dt);
        if (c.vehicle.velocity.squaredLength() > 0.05) {
          vis.group.rotation.y = Math.atan2(c.vehicle.velocity.x, c.vehicle.velocity.z);
        } else if (c.targetId) {
          vis.group.rotation.y = Math.atan2(c.targetX - c.vehicle.position.x, c.targetZ - c.vehicle.position.z);
        }
      }
      const dcx = c.vehicle.position.x - this.camera.position.x;
      const dcz = c.vehicle.position.z - this.camera.position.z;
      updateCreatureVisualAnimation(
        vis,
        dt,
        c.state,
        c.searchPhase,
        c.vehicle.velocity.length(),
        this.elapsedSec,
        c.homeX,
        c.scanYawOffset,
        dcx * dcx + dcz * dcz,
        this.isSoftwareGl,
      );
    }

    // Sync Yellow Hazmat Squad Bot 3D meshes, injured kneeling pose, emotional status beacons & body language
    for (const bot of this.ai.bots) {
      const vis = this.botVisuals.get(bot.id);
      if (!vis) continue;
      const by = this.terrain3d.storage.getHeightAt(bot.vehicle.position.x, bot.vehicle.position.z);
      vis.group.position.set(bot.vehicle.position.x, by, bot.vehicle.position.z);

      if (bot.status === 'dead') {
        vis.bodyGroup.position.y = 0.2;
        vis.bodyGroup.rotation.x = Math.PI / 2;
        vis.statusMat.color.setHex(0x454a4d);
        vis.statusMat.emissive.setHex(0x1a1d1f);
        vis.statusMat.emissiveIntensity = 0.2;
        vis.flashlightLensMat.emissiveIntensity = 0.05;
        continue;
      }

      if (bot.status === 'injured') {
        vis.bodyGroup.position.y = -0.52;
        vis.bodyGroup.rotation.x = 0.58;
        vis.leftLeg.rotation.x = -0.9;
        vis.rightLeg.rotation.x = -0.9;
        vis.leftArm.rotation.x = -0.6;
        vis.rightArm.rotation.x = -0.6;
        const pulse = 1.4 + Math.abs(Math.sin(this.elapsedSec * 7.5)) * 2.8;
        vis.statusMat.color.setHex(0xef5348);
        vis.statusMat.emissive.setHex(0xef5348);
        vis.statusMat.emissiveIntensity = pulse;
        continue;
      }

      const isHiding = bot.hidePhase === 'hiding';
      vis.bodyGroup.position.y = isHiding ? -0.24 : 0;
      vis.bodyGroup.rotation.x = isHiding ? 0.24 : 0;
      vis.flashlightLensMat.emissiveIntensity = isHiding ? 0.14 : 2.0;

      const tier = bot.psych.emotionTier;
      const beaconHex =
        tier === 'panicked' || tier === 'defiant'
          ? 0xef5348
          : tier === 'shaken' || tier === 'alert'
            ? 0xe8a838
            : tier === 'protective'
              ? 0x3ec2e0
              : 0x52d68a;
      vis.statusMat.color.setHex(beaconHex);
      vis.statusMat.emissive.setHex(beaconHex);
      vis.statusMat.emissiveIntensity = tier === 'panicked' ? 3.2 : 1.8;

      const spd = bot.vehicle.velocity.length();
      const nervousPace = tier === 'panicked' ? 1.45 : tier === 'shaken' ? 1.2 : 1.0;
      if (spd > 0.15) {
        const moveYaw = Math.atan2(bot.vehicle.velocity.x, bot.vehicle.velocity.z);
        const nervousGlance =
          tier === 'panicked' || tier === 'shaken' ? Math.sin(this.elapsedSec * 5.8 + bot.vehicle.position.x) * 0.14 : 0;
        vis.group.rotation.y = moveYaw + nervousGlance;
        const legSwing = Math.sin(this.elapsedSec * 7.5 * nervousPace) * 0.48;
        vis.leftLeg.rotation.x = legSwing;
        vis.rightLeg.rotation.x = -legSwing;
        vis.leftArm.rotation.x = -legSwing * 0.65;
        vis.rightArm.rotation.x = -0.25 + legSwing * 0.3;
      } else {
        vis.leftLeg.rotation.x = 0;
        vis.rightLeg.rotation.x = 0;
        vis.leftArm.rotation.x = 0;
        vis.rightArm.rotation.x = -0.25;
      }
    }

    // Smoothly damp remote online multiplayer operators
    const dampAlpha = 1 - Math.exp(-10 * dt);
    for (const entry of this.remoteVisuals.values()) {
      entry.visual.group.position.lerp(entry.targetPos, dampAlpha);
      entry.visual.group.rotation.y = entry.data.yaw + Math.PI;
    }

    // Spin helicopter main & tail rotors if powered and repaired (and gentle idle drift otherwise)
    const heliReady = checkEscapeReady('helicopter', this.breakers, this.installedParts).ready;
    if (this.escapeVisuals.helicopter.rotor) {
      this.escapeVisuals.helicopter.rotor.rotation.y += dt * (heliReady ? 14 : 0.45);
    }
    if (this.escapeVisuals.helicopter.tailRotor) {
      this.escapeVisuals.helicopter.tailRotor.rotation.x += dt * (heliReady ? 22 : 0.8);
    }

    this.updateWeatherParticles(dt, px, pz, _vec3.x, _vec3.z);
    this.interactRayAcc += dt;
    if (this.interactRayAcc >= 0.065) {
      this.interactRayAcc = 0;
      this.updateInteractRaycast();
    }
    this.propCullAcc += dt;
    if (this.propCullAcc >= 0.45) {
      this.propCullAcc = 0;
      this.updateSmallPropDistanceCulling(this.camera.position.x, this.camera.position.z);
    }
    this.updateDynamicShadowFocus(dt, px, pz);

    // Update atmospheric sky dome, volumetric light cones, lightning & GPU filmic post-processing
    const powerRestored = this.breakers.every(Boolean);
    const lightningFlash = this.atmosphere.update(dt, this.elapsedSec, this.weather, this.camera.position, powerRestored);
    if (lightningFlash > 0.55 && this.lastThunderFlash <= 0.55) {
      this.audio.playThunder(0.65);
    }
    this.lastThunderFlash = lightningFlash;
    this.rimLight.intensity = 0.52 + lightningFlash * 2.4;

    const tension01 = aiRes.stalkerDist < 28 ? 1 - aiRes.stalkerDist / 28 : 0;
    const radPct = Math.min(1, this.vitals.radiationSickness / 100);
    this.postPipeline?.update(this.elapsedSec, tension01, radPct);

    // Sync 3D HRTF spatial audio listener + procedural horror ambience & indoor reverb
    this.audio.updateListener(px, eyeHeight, pz, this.yaw);
    let nearestCreaturePos: { x: number; y: number; z: number } | undefined;
    let bestCreatureDist = Infinity;
    for (const c of this.ai.creatures) {
      const d = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
      if (d < bestCreatureDist) {
        bestCreatureDist = d;
        nearestCreaturePos = {
          x: c.vehicle.position.x,
          y: this.terrain3d.storage.getHeightAt(c.vehicle.position.x, c.vehicle.position.z) + 1.4,
          z: c.vehicle.position.z,
        };
      }
    }
    const geigerCpm = Math.round(
      (45 + this.vitals.radiationSickness * 4.5 + (nearHotspot ? 240 : 0)) *
        weatherCfg.radiationDrainMultiplier,
    );
    this.audio.updateAmbience(dt, this.weather, geigerCpm, aiRes.stalkerDist, {
      indoor: indoors,
      stamina: this.stamina,
      injured: this.vitals.status === 'injured',
      radiationPct: radPct,
      nearestCreaturePos,
    });

    // Broadcast local player movement in multiplayer at ~12Hz
    this.netSyncAcc += dt;
    if (this.netSyncAcc >= 0.085) {
      this.netSyncAcc = 0;
      this.callbacks.onLocalMoveBroadcast?.({
        x: px,
        y: eyeHeight,
        z: pz,
        yaw: this.yaw,
        health: this.vitals.health,
        status: this.vitals.status,
        flashlightOn: this.flashlightOn,
      });
    }

    // Throttle React HUD snapshots to ~8Hz
    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.125) {
      this.hudEmitAcc = 0;
      this.emitHud(geigerCpm, aiRes.stalkerDist);
    }
  }

  /**
   * 2Hz fog-range distance culling for small interior/exterior crates, safes, pickups & physics props.
   * Keeps physics bodies active while hiding distant small props obscured by concrete walls & Chernobyl fog.
   */
  private updateSmallPropDistanceCulling(camX: number, camZ: number) {
    const lootMaxSq = 74 * 74;
    for (let i = 0; i < this.lootNodes.length; i++) {
      const n = this.lootNodes[i];
      const dx = n.pos.x - camX;
      const dz = n.pos.z - camZ;
      n.group.visible = dx * dx + dz * dz <= lootMaxSq;
    }

    const boxMaxSq = 62 * 62;
    for (let i = 0; i < this.chainedBoxes.length; i++) {
      const b = this.chainedBoxes[i];
      const dx = b.group.position.x - camX;
      const dz = b.group.position.z - camZ;
      b.group.visible = dx * dx + dz * dz <= boxMaxSq;
    }

    for (let i = 0; i < this.vaultSafes.length; i++) {
      const s = this.vaultSafes[i];
      const dx = s.group.position.x - camX;
      const dz = s.group.position.z - camZ;
      s.group.visible = dx * dx + dz * dz <= boxMaxSq;
    }

    const itemMaxSq = 56 * 56;
    for (let i = 0; i < this.indoorItems.length; i++) {
      const it = this.indoorItems[i];
      if (it.taken) {
        it.group.visible = false;
        continue;
      }
      const dx = it.group.position.x - camX;
      const dz = it.group.position.z - camZ;
      it.group.visible = dx * dx + dz * dz <= itemMaxSq;
    }

    const toolMaxSq = 60 * 60;
    for (let i = 0; i < this.toolPickups.length; i++) {
      const t = this.toolPickups[i];
      if (t.taken) {
        t.group.visible = false;
        continue;
      }
      const dx = t.group.position.x - camX;
      const dz = t.group.position.z - camZ;
      t.group.visible = dx * dx + dz * dz <= toolMaxSq;
    }

    const dynMaxSq = 68 * 68;
    for (let i = 0; i < this.dynamicPropBlueprints.length; i++) {
      const dp = this.dynamicPropBlueprints[i];
      const dx = dp.mesh.position.x - camX;
      const dz = dp.mesh.position.z - camZ;
      dp.mesh.visible = dx * dx + dz * dz <= dynMaxSq;
    }
  }

  private emitHud(geigerCpmOverride?: number, creatureDistOverride?: number) {
    const px = this.physics?.playerBody.position.x ?? 0;
    const pz = this.physics?.playerBody.position.z ?? 26;
    const sx = this.ai?.stalkerVehicle.position.x ?? -22;
    const sz = this.ai?.stalkerVehicle.position.z ?? -24;
    const creatureDistance = creatureDistOverride ?? Math.hypot(px - sx, pz - sz);
    const weatherCfg = WEATHER_CONFIGS[this.weather];
    const geigerCpm =
      geigerCpmOverride ??
      Math.round((45 + this.vitals.radiationSickness * 4.5 + (pz < -30 ? 240 : 0)) * weatherCfg.radiationDrainMultiplier);

    const squad = [
      ...(this.ai?.bots.map((b) => ({
        id: b.id,
        name: b.name,
        role: b.role,
        isBot: true,
        health: b.health,
        status: b.status,
        directive:
          b.hidePhase === 'hiding'
            ? 'hiding indoors'
            : b.hidePhase === 'approaching_door' || b.hidePhase === 'entering_room'
              ? 'taking cover'
              : b.hidePhase === 'exiting_room'
                ? 'exiting room'
                : b.directive.replace('_', ' '),
        distanceMeters: Math.round(Math.hypot(b.vehicle.position.x - px, b.vehicle.position.z - pz)),
        mbti: b.profile.mbti,
        emotionTier: b.psych.emotionTier,
        stress: Math.round(b.psych.stress),
        trust: Math.round(b.psych.trust),
        mentalNote: b.psych.mentalNote,
      })) ?? []),
      ...Array.from(this.remoteVisuals.values()).map((r) => ({
        id: r.data.id,
        name: r.data.name,
        role: 'Operator',
        isBot: false,
        health: r.data.health,
        status: r.data.status,
        directive: r.data.speaking ? 'Voice Active' : 'Online',
        distanceMeters: Math.round(Math.hypot(r.data.x - px, r.data.z - pz)),
        speaking: r.data.speaking,
      })),
    ];

    this.callbacks.onHudUpdate({
      phase: this.phase,
      playMode: this.playMode,
      escapeMode: this.escapeMode,
      cameraMode: this.cameraMode,
      fillWithBots: this.fillWithBots,
      weather: this.weather,
      radiationTimeLeft: this.radiationTimeLeft,
      geigerCpm,
      vitals: { ...this.vitals },
      stamina: this.stamina,
      flashlightOn: this.flashlightOn,
      flashlightBattery: this.flashlightBattery,
      breakers: [...this.breakers] as [boolean, boolean, boolean],
      powerRestored: this.breakers.every(Boolean),
      inventory: { ...this.inventory },
      tools: { ...this.tools },
      craftedParts: [...this.craftedParts],
      installedParts: [...this.installedParts],
      creatureDistance: Math.round(creatureDistance),
      creatureState: this.ai?.stalkerState ?? 'patrol',
      nearbyPrompt: this.nearbyPrompt,
      interactTargetId: this.interactTargetId,
      squad,
      roomCode: this.roomCode,
      playerPos: { x: px, z: pz, yaw: this.yaw },
      elapsedSec: this.elapsedSec,
      causeOfDeath: this.causeOfDeath,
      lastEventBanner: this.lastEventBanner,
      endingKind: this.endingKind,
      endingCutsceneProgress:
        this.endingCutsceneDuration > 0
          ? Math.max(0, Math.min(1, this.endingCutsceneElapsed / this.endingCutsceneDuration))
          : 0,
      nearCraftingWorkshop: isWithinCraftingWorkshop(px, pz),
      workshopDistanceMeters: Math.round(
        Math.hypot(CRAFTING_WORKSHOP_LOCATION.x - px, CRAFTING_WORKSHOP_LOCATION.z - pz),
      ),
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 110);
        }
      };
      this.frameId = window.setTimeout(poll, 10);
    } else {
      this.frameId = window.setTimeout(cb, 120);
    }
  }

  private stepSoftwareSim = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastSimTime) / 1000, 0.001), 0.05);
    this.lastSimTime = now;
    this.stepSimulation(dt);
  };

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    if (!this.isSoftwareGl && !this.contextLost) {
      if (this.userSettings.quality === 'auto') {
        const gov = stepPerformanceGovernor(this.perfGovernor, rawDt);
        if (gov.changed) {
          this.applyQualityPreset(gov.preset);
        }
      }
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.stepSimulation(dt);
    }

    if (!this.contextLost) {
      if (this.postPipeline && this.activeQuality.enablePostProcessing && !this.isSoftwareGl) {
        this.postPipeline.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }

    // Non-visual runtime metrics hook for automated verification (never shown in UI)
    (window as unknown as Record<string, unknown>).__sector4Perf = {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      qualityTier: this.activeQuality.tier,
      smoothedFrameMs: Math.round(this.perfGovernor.smoothedFrameMs * 10) / 10,
      isSoftwareGl: this.isSoftwareGl,
      loadedCreatures: Array.from(this.creatureVisuals.entries()).map(([id, v]) => ({
        id,
        archetype: v.archetype,
        modelLoaded: v.modelLoaded,
        retargetedClips: v.retargetedMotionCount,
        activeSlot: v.activeActionSlot ?? null,
      })),
    };

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose() {
    this.disposed = true;
    delete (window as unknown as Record<string, unknown>).__sector4Perf;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.simIntervalId) clearInterval(this.simIntervalId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.audio.dispose();
    this.physics?.dispose();
    this.terrain3d?.dispose();
    this.assetManager?.dispose();
    this.atmosphere?.dispose();
    this.postPipeline?.dispose();
    this.envTexture?.dispose();
    this.charMats.dispose();
    this.mats.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

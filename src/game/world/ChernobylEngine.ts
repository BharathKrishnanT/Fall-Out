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
  ActiveHoldoutState,
  ActiveMinigame,
  AdaptiveStalkerState,
  BandageChannelState,
  BioScanVaultHud,
  BlackBoxTelemetry,
  BlowoutState,
  BotDirective,
  CameraViewMode,
  CareerUpgradeId,
  CctvCameraFeedHud,
  CharacterEmotionTier,
  CraftedItemId,
  DetectorState,
  DetectorTier,
  EncumbranceState,
  EndingKind,
  EscapeMode,
  FieldRadioState,
  GameHudSnapshot,
  GamePhase,
  GasMaskState,
  GearWearState,
  GridPowerMode,
  InventoryMap,
  OperatorClassId,
  OperatorRigState,
  PlayMode,
  PlayerVitalState,
  PsySanityState,
  RadarBlipSnapshot,
  RemotePlayerState,
  ResourceId,
  RunConfig,
  SectorLayoutVariantId,
  SideContractState,
  SleeperNestSummary,
  StealthState,
  TacticalInventory,
  TacticalPing,
  ToolId,
  ToolsMap,
  WeatherType,
  ZoneArtifactId,
} from '../types';
import {
  ARTIFACT_DECLOAK_RANGE_METERS,
  BIOSCAN_VAULT_SPECS,
  CCTV_CAMERAS,
  CCTV_SECURITY_DESK_POS,
  CONTRABAND_CORE_SPECS,
  OPERATOR_RIG_SPECS,
  SECTOR_LAYOUT_VARIANTS,
  SLEEPER_NEST_SPECS,
  applyToolBreachWear,
  computeAdaptiveModifiers,
  computeDetectorReading,
  computeEncumbranceState,
  consumePsyBlockPill,
  createInitialAdaptiveStalkerState,
  createInitialBioScanVaults,
  createInitialCctvFeeds,
  createInitialDetectorState,
  createInitialGearWearState,
  createInitialOperatorRigState,
  createInitialPsySanityState,
  createInitialSleeperSummary,
  evaluateSideContracts,
  evaluateSleeperWake,
  getEncumbranceMovementModifiers,
  performFieldMaintenance,
  recordPlayerHabit,
  selectRunLayoutAndContracts,
  stepBioScanVault,
  stepGearWear,
  stepOperatorRig,
  stepPsySanity,
  triggerOperatorRig,
} from '../peerHorrorSystems';
import {
  ZONE_ARTIFACTS,
  ZONE_ARTIFACT_LIST,
  buildMimicRadioTransmission,
  computeArtifactModifiers,
  computeBloodScentBonus,
  computeGridPowerEffects,
  createInitialBandageState,
  createInitialFieldRadioState,
  evaluateRadioSignal,
  stepBandageChannel,
  toggleArtifactOnBelt,
} from '../zoneDepthSystems';
import {
  PA_BROADCAST_LINES,
  PING_LIFETIME_SEC,
  TACTICAL_PING_CALLOUTS,
  appendBlackBoxPoint,
  computeFluorescentBallastFlicker,
  crankDynamoFlashlight,
  createInitialBlackBoxTelemetry,
  createInitialBlowoutState,
  pruneExpiredPings,
  resolveContextualPing,
  stepBlowoutCycle,
} from '../immersionSystems';
import {
  BOLT_COOLDOWN_SEC,
  ELECTRO_CREATURE_STUN_SEC,
  HIDING_LOCKERS,
  OPERATOR_CLASSES,
  ZONE_HAZARDS,
  checkBoltDischargesHazard,
  computePlayerNoiseLevel,
  crackGasMaskVisor,
  createBreakerMinigame,
  createInitialGasMask,
  createInitialStealthState,
  createSafeMinigame,
  evaluateHazardContact,
  stepBreathHold,
  stepGasMask,
  swapGasMaskFilter,
  type ZoneHazardRuntime,
} from '../operatorAndSurvival';
import {
  FIREARM_SPECS,
  SLEEPER_NEST_MAX_HP,
  applyMutantDamage,
  buildWeaponsHudSnapshot,
  canFireEquipped,
  computeShotDamage,
  consumeShotAmmo,
  createInitialArsenalState,
  createInitialLockerWeaponStashes,
  cycleEquippedFirearm,
  equipFirearm,
  pickupLockerStash,
  startReload,
  stepArsenalTimers,
  type LockerWeaponStash,
  type PlayerArsenalState,
} from '../firearms';
import {
  buildLockerWeaponProp,
  buildWeaponViewmodelRig,
  type WeaponViewmodelRig,
} from './weaponModels';
import {
  BLACKOUT_SURGE_DURATION_SEC,
  DECOY_DURATION_SEC,
  DECOY_LURE_RADIUS,
  DEFAULT_RUN_CONFIG,
  DIFFICULTY_CONFIGS,
  DOOR_WELD_STRENGTH,
  FLARE_DURATION_SEC,
  FLARE_LURE_RADIUS,
  computeEscalationState,
  computeFlashlightFlickerMult,
  createInitialTacticalInventory,
  resolveDoorWeldSlam,
} from '../tacticalAndModes';
import { LORE_ENTRIES, getLoreEntryById } from '../lore';
import { pollGamepadInput } from '../gamepad';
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
  hasCreatureLineOfSight,
  type CreatureAgent,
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
  onLoreCollected?: (loreId: string) => void;
  onToggleRadar?: () => void;
  onTogglePause?: () => void;
  onToggleRadio?: () => void;
  onToggleCctv?: () => void;
  onTacticalPing?: (ping: TacticalPing) => void;
  onMimicChat?: (senderName: string, text: string, distanceMeters: number) => void;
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

  // Expansion systems: Difficulty/Mutators, Tactical Gear, Escalation/Holdout, Lore, Wayfinding & Gamepad
  private runConfig: RunConfig = { ...DEFAULT_RUN_CONFIG };
  private operatorClass: OperatorClassId = 'engineer';
  private gasMask: GasMaskState = createInitialGasMask('engineer');
  private stealth: StealthState = createInitialStealthState();
  private activeMinigame: ActiveMinigame = null;
  private boltCooldownSec = 0;
  private recentImpulseNoise = 0;
  private hazardTriggerCooldown = 0;
  private creatureStunTimers = new Map<string, number>();
  private stunnedIdsScratch = new Set<string>();
  private thrownBolts: Array<{
    mesh: THREE.Mesh;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    life: number;
  }> = [];
  private hazardNodes: Array<{
    runtime: ZoneHazardRuntime;
    group: THREE.Group;
    ringMat: THREE.MeshBasicMaterial;
    coreMat: THREE.MeshStandardMaterial;
    sparkGroup: THREE.Group;
    light?: THREE.PointLight;
    revealedSec: number;
  }> = [];
  private lockerNodes: Array<{
    spec: (typeof HIDING_LOCKERS)[number];
    group: THREE.Group;
    doorPivot: THREE.Group;
    badgeMat: THREE.MeshStandardMaterial;
    gunProp: THREE.Group | null;
    doorOpenTimer: number;
  }> = [];
  private arsenal: PlayerArsenalState = createInitialArsenalState();
  private lockerStashes: LockerWeaponStash[] = createInitialLockerWeaponStashes();
  private weaponRig: WeaponViewmodelRig | null = null;
  private weaponRecoil = 0;
  private muzzleFlashTimer = 0;
  private tracers: Array<{ line: THREE.Line; mat: THREE.LineBasicMaterial; life: number; maxLife: number }> = [];
  private mouseDownX = 0;
  private mouseDownY = 0;
  private sleeperHp = new Map<string, number>();
  private tactical: TacticalInventory = createInitialTacticalInventory('standard');
  private activeLures: Array<{
    id: string;
    kind: 'flare' | 'decoy';
    x: number;
    z: number;
    radius: number;
    timeLeft: number;
    group: THREE.Group;
    light?: THREE.PointLight;
    ringMat: THREE.MeshBasicMaterial;
    chirpAcc: number;
  }> = [];
  private doorWelds = new Map<string, { strength: number; weldGroup: THREE.Group; barMats: THREE.MeshStandardMaterial[] }>();
  private surgeTimeLeft = 0;
  private triggeredPackAwake = false;
  private triggeredSurge = false;
  private holdout: ActiveHoldoutState | null = null;
  // Immersion upgrades: Chernobyl Blowouts, Hand-Crank Dynamo, 3D Tactical Pings, Indoor Breaker Lighting & Black Box
  private blowout: BlowoutState = createInitialBlowoutState();
  private dynamoCooldownSec = 0;
  private dynamoFlashBoost = 0;
  private activePings: TacticalPing[] = [];
  private pingMeshes = new Map<
    string,
    { group: THREE.Group; ringMat: THREE.MeshBasicMaterial; diamond: THREE.Mesh; labelSprite?: THREE.Sprite }
  >();
  private blackBox: BlackBoxTelemetry = createInitialBlackBoxTelemetry();
  private indoorFixtures: Array<{
    breakerIndex: 0 | 1 | 2;
    bulbMat: THREE.MeshStandardMaterial;
    light?: THREE.PointLight;
    baseIntensity: number;
    phase: number;
    ignitedAtSec: number | null;
  }> = [];
  private blowoutFogColor = new THREE.Color();
  private blowoutCrimsonColor = new THREE.Color(0x6b1414);
  private lastCloseCallSec = -20;
  private wasInActiveBlowout = false;
  private paBroadcast: { text: string; tone: 'escalation' | 'blowout' | 'clear'; expiresAt: number } | null = null;
  // Zone Depth systems: Artifacts, R-105 Field Radio & Mi-8 Drop, Substation Power Routing, Bandaging & Blood Scent, Mimic Lures
  private ownedArtifacts: ZoneArtifactId[] = [];
  private equippedArtifacts: ZoneArtifactId[] = [];
  private artifactNodes: Array<{
    id: ZoneArtifactId;
    taken: boolean;
    group: THREE.Group;
    core: THREE.Mesh;
    ring: THREE.Mesh;
    baseY: number;
  }> = [];
  private gridPowerMode: GridPowerMode = 'floodlights';
  private magLockBoostedDoors = new Set<string>();
  private radio: FieldRadioState = createInitialFieldRadioState();
  private supplyDropNode: {
    group: THREE.Group;
    crateGroup: THREE.Group;
    chuteGroup: THREE.Group;
    smokeColumn: THREE.Mesh;
    smokeMat: THREE.MeshBasicMaterial;
    hitProxy: THREE.Mesh;
    x: number;
    z: number;
    groundY: number;
    altitude: number;
    landed: boolean;
    looted: boolean;
    flareTimer: number;
  } | null = null;
  private bandage: BandageChannelState = createInitialBandageState();
  private bandageWrapSoundAcc = 0;
  private bloodDrops: Array<{ mesh: THREE.Mesh; age: number }> = [];
  private bloodDropAcc = 0;
  private bloodDropGeo = new THREE.CircleGeometry(0.16, 10);
  private bloodDropMat = new THREE.MeshBasicMaterial({
    color: 0x991b1b,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  private mimicCooldownSec = 42;
  private mimicAlertTimer = 0;
  // Peer-inspired Survival Horror Expansion Systems (10 interconnected mechanics)
  private unlockedUpgrades: CareerUpgradeId[] = [];
  private adaptiveAi: AdaptiveStalkerState = createInitialAdaptiveStalkerState();
  private psy: PsySanityState = createInitialPsySanityState(1);
  private rig: OperatorRigState = createInitialOperatorRigState('engineer', []);
  private detectorTier: DetectorTier = 'echo';
  private detectorActive = false;
  private detectorState: DetectorState = createInitialDetectorState('echo');
  private detectorBeepAcc = 0;
  private contrabandCount = 0;
  private encumbrance: EncumbranceState = computeEncumbranceState({
    craftedPartsCount: 0,
    contrabandCount: 0,
    salvageCount: 0,
    hasHeavyHarness: false,
  });
  private bioScans: BioScanVaultHud[] = createInitialBioScanVaults();
  private bioScanPulseAcc = 0;
  private sleepersSummary: SleeperNestSummary = createInitialSleeperSummary();
  private layoutVariant: SectorLayoutVariantId = 'standard_grid';
  private contracts: SideContractState[] = [];
  private gearWear: GearWearState = createInitialGearWearState(false);
  private cctvFeeds: CctvCameraFeedHud[] = createInitialCctvFeeds();
  private cctvFloodlightCooldowns = new Map<string, number>();
  private cctvMagLockCooldowns = new Map<string, number>();
  private sleeperNodes: Array<{
    id: string;
    label: string;
    x: number;
    z: number;
    awake: boolean;
    stunnedTimer: number;
    attackCooldown: number;
    group: THREE.Group;
    coreMat: THREE.MeshStandardMaterial;
    ringMat: THREE.MeshBasicMaterial;
  }> = [];
  private bioScanNodes: Array<{
    id: string;
    group: THREE.Group;
    ringMat: THREE.MeshBasicMaterial;
    beamMat: THREE.MeshBasicMaterial;
    crateMesh: THREE.Mesh;
  }> = [];
  private contrabandNodes: Array<{
    id: string;
    label: string;
    x: number;
    z: number;
    taken: boolean;
    group: THREE.Group;
    hitProxy: THREE.Mesh;
  }> = [];
  private tripwireMines: Array<{
    id: string;
    x: number;
    z: number;
    timeLeft: number;
    stunSec: number;
    group: THREE.Group;
  }> = [];
  private dynamicBarricadesGroup = new THREE.Group();
  private phantomNode: {
    group: THREE.Group;
    active: boolean;
    x: number;
    z: number;
    lifeSec: number;
    respawnCooldown: number;
  } | null = null;
  private lockerRipCooldownSec = 0;
  private loreNodes: Array<{
    id: string;
    code: string;
    title: string;
    category: 'note' | 'cassette';
    taken: boolean;
    group: THREE.Group;
    hitProxy: THREE.Mesh;
  }> = [];
  private loreFoundInRun = 0;
  private wayfindingGuideLights: Array<{ mat: THREE.MeshStandardMaterial; phase: number }> = [];
  private workshopBeaconMat: THREE.MeshBasicMaterial | null = null;
  private breakerBeaconMeshes: THREE.Mesh[] = [];
  private prevGamepadButtons: boolean[] = [];
  private gamepadConnected = false;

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

    this.weaponRig = buildWeaponViewmodelRig();
    this.camera.add(this.weaponRig.root);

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

    // 2b. Soviet Indoor Ceiling Fluorescent Fixtures powered dynamically by Breakers #1-#3
    const tubeGeo = new THREE.BoxGeometry(1.55, 0.08, 0.16);
    const housingGeo = new THREE.BoxGeometry(1.66, 0.06, 0.24);
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x3b4244, roughness: 0.78, metalness: 0.45 });
    const hubLightBuildings = new Set(['Crafting Workshop', 'Mid-West Relay Bunker', 'Mid-East Relay Bunker']);
    this.doors.forEach((door, idx) => {
      const breakerIndex = (idx % 3) as 0 | 1 | 2;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xd9f2e4,
        emissive: new THREE.Color(0xbce8d4),
        emissiveIntensity: 0.05,
        roughness: 0.35,
      });
      const fx = door.buildingCenter.x;
      const fz = door.buildingCenter.z;
      const fy = door.hingeWorldPos.y + 3.15;
      const fixtureGroup = new THREE.Group();
      fixtureGroup.position.set(fx, fy, fz);
      fixtureGroup.rotation.y = door.baseWorldYaw;
      const housing = new THREE.Mesh(housingGeo, housingMat);
      housing.position.y = 0.06;
      const tube = new THREE.Mesh(tubeGeo, bulbMat);
      fixtureGroup.add(housing, tube);

      let light: THREE.PointLight | undefined;
      if (hubLightBuildings.has(door.buildingName)) {
        light = new THREE.PointLight(0xc8f0dc, 0, 14, 1.8);
        light.position.set(0, -0.35, 0);
        fixtureGroup.add(light);
      }
      this.scene.add(fixtureGroup);
      this.indoorFixtures.push({
        breakerIndex,
        bulbMat,
        light,
        baseIntensity: light ? 5.6 : 0,
        phase: idx * 1.37,
        ignitedAtSec: null,
      });
    });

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

    // 8b. Scatter 8 Pripyat Scientist Notes & Cassette Audio Logs + 3D Diegetic Visual Wayfinding
    this.buildLorePickups(groundY);
    this.buildZoneArtifacts(groundY);
    this.buildDiegeticWayfinding(groundY);
    // 8c. Build 5 Outdoor Environmental Anomalies (Electro-Arc & Gravity Vortex) + 5 Indoor Hiding Lockers
    this.buildZoneHazards(groundY);
    this.buildHidingLockers(groundY);
    // 8d. Build Sleeper Nests, Bio-Scan Vaults, Contraband Cores, CCTV Security Desk, Phantom & Dynamic Barricades
    this.buildPeerHorrorWorldProps(groundY);

    // 9. Mount real downloaded Poly Haven CC0 Photogrammetry 3D Assets (GLTF + 1K PBR Normal/Roughness Maps)
    const assetPlacements = buildSector4AssetPlacements(this.interiorAnchors);
    const assetColliders = this.assetManager.collectStaticColliders(assetPlacements, this.terrain3d.storage);
    this.staticPropColliders.push(...assetColliders);
    void this.assetManager.populatePlacements(assetPlacements, this.terrain3d.storage, this.renderer);
    this.updateSmallPropDistanceCulling(0, 26);
  }

  private buildZoneHazards(groundY: (x: number, z: number) => number) {
    for (const hz of ZONE_HAZARDS) {
      const gy = groundY(hz.x, hz.z);
      const group = new THREE.Group();
      group.position.set(hz.x, gy + 0.06, hz.z);

      const isElectro = hz.kind === 'electro';
      const accentHex = isElectro ? 0x38bdf8 : 0xa855f7;
      const ringMat = new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(hz.radius * 0.72, hz.radius, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(ring);

      const coreMat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 1.9,
        transparent: true,
        opacity: 0.75,
        roughness: 0.25,
      });
      const sparkGroup = new THREE.Group();
      const sparkGeo = isElectro
        ? new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6)
        : new THREE.TorusGeometry(0.65, 0.055, 8, 22);
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(sparkGeo, coreMat);
        if (isElectro) {
          const ang = (i / 3) * Math.PI * 2;
          m.position.set(Math.cos(ang) * 0.9, 0.65, Math.sin(ang) * 0.9);
          m.rotation.z = (i - 1) * 0.32;
        } else {
          m.position.y = 0.4 + i * 0.45;
          m.rotation.x = Math.PI / 2 + 0.2 * i;
          m.scale.setScalar(1 - i * 0.2);
        }
        sparkGroup.add(m);
      }
      group.add(sparkGroup);

      const light = !this.isSoftwareGl ? new THREE.PointLight(accentHex, 4.5, 11, 1.8) : undefined;
      if (light) {
        light.position.y = 1.1;
        group.add(light);
      }

      this.scene.add(group);
      this.hazardNodes.push({
        runtime: { ...hz, dischargedTimer: 0 },
        group,
        ringMat,
        coreMat,
        sparkGroup,
        light,
        revealedSec: 0,
      });
    }
  }

  private buildHidingLockers(groundY: (x: number, z: number) => number) {
    const bodyGeo = new THREE.BoxGeometry(0.92, 2.08, 0.78);
    const doorGeo = new THREE.BoxGeometry(0.84, 1.96, 0.05);
    const ventGeo = new THREE.BoxGeometry(0.56, 0.045, 0.07);
    const proxyGeo = new THREE.BoxGeometry(1.3, 2.1, 1.3);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const lockerMat = new THREE.MeshStandardMaterial({
      color: 0x3b4844,
      roughness: 0.68,
      metalness: 0.55,
    });
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0x101614,
      roughness: 0.9,
      metalness: 0.2,
    });
    const badgeMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
    });

    for (const spec of HIDING_LOCKERS) {
      const gy = groundY(spec.x, spec.z);
      const group = new THREE.Group();
      group.position.set(spec.x, gy, spec.z);
      group.rotation.y = spec.facingYaw;

      const body = new THREE.Mesh(bodyGeo, lockerMat);
      body.position.y = 1.04;
      group.add(body);

      const stash = this.lockerStashes.find((s) => s.lockerId === spec.id);
      const perBadgeMat = badgeMat.clone();
      if (stash && !stash.looted) {
        perBadgeMat.color.setHex(0xf59e0b);
        perBadgeMat.emissive.setHex(0xd97706);
        perBadgeMat.emissiveIntensity = 1.8;
      }

      let gunProp: THREE.Group | null = null;
      if (stash) {
        gunProp = buildLockerWeaponProp(stash.weaponId);
        group.add(gunProp);
      }

      const doorPivot = new THREE.Group();
      doorPivot.position.set(-0.42, 1.04, 0.4);
      const door = new THREE.Mesh(doorGeo, lockerMat);
      door.position.set(0.42, 0, 0);
      doorPivot.add(door);

      for (let v = 0; v < 4; v++) {
        const vent = new THREE.Mesh(ventGeo, ventMat);
        vent.position.set(0.42, 0.52 - v * 0.09, 0.01);
        doorPivot.add(vent);
      }

      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.04), perBadgeMat);
      badge.position.set(0.72, 0.05, 0.03);
      doorPivot.add(badge);
      group.add(doorPivot);

      const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
      hitProxy.position.y = 1.05;
      hitProxy.userData = { interactId: spec.id, kind: 'locker' };
      group.add(hitProxy);

      this.scene.add(group);
      this.interactableProxies.push(hitProxy);
      this.lockerNodes.push({
        spec,
        group,
        doorPivot,
        badgeMat: perBadgeMat,
        gunProp,
        doorOpenTimer: 0,
      });
    }
  }

  private buildLorePickups(groundY: (x: number, z: number) => number) {
    const cassetteGeo = new THREE.BoxGeometry(0.42, 0.14, 0.3);
    const noteGeo = new THREE.BoxGeometry(0.38, 0.06, 0.48);
    const standGeo = new THREE.BoxGeometry(0.62, 0.56, 0.56);
    const ringGeo = new THREE.RingGeometry(0.34, 0.42, 20);
    const proxyGeo = new THREE.BoxGeometry(1.1, 1.2, 1.1);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const standMat = new THREE.MeshStandardMaterial({ color: 0x3b4042, roughness: 0.85, metalness: 0.35 });

    for (const entry of LORE_ENTRIES) {
      const gx = entry.worldPosition.x;
      const gz = entry.worldPosition.z;
      const gy = groundY(gx, gz);

      const group = new THREE.Group();
      group.position.set(gx, gy, gz);

      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.y = 0.28;
      group.add(stand);

      const isCassette = entry.category === 'cassette';
      const itemMat = new THREE.MeshStandardMaterial({
        color: isCassette ? 0x38bdf8 : 0xf5b942,
        emissive: isCassette ? 0x0ea5e9 : 0xd97706,
        emissiveIntensity: 1.4,
        roughness: 0.4,
        metalness: 0.35,
      });
      const itemMesh = new THREE.Mesh(isCassette ? cassetteGeo : noteGeo, itemMat);
      itemMesh.position.y = isCassette ? 0.64 : 0.6;
      itemMesh.rotation.y = 0.35;
      group.add(itemMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: isCassette ? 0x38bdf8 : 0xfbbf24,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.58;
      group.add(ring);

      const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
      hitProxy.position.y = 0.65;
      hitProxy.userData = { interactId: entry.id, kind: 'lore_item' };
      group.add(hitProxy);

      this.scene.add(group);
      this.interactableProxies.push(hitProxy);
      this.loreNodes.push({
        id: entry.id,
        code: entry.code,
        title: entry.title,
        category: entry.category,
        taken: false,
        group,
        hitProxy,
      });
    }
  }

  private buildZoneArtifacts(groundY: (x: number, z: number) => number) {
    const coreGeo = new THREE.OctahedronGeometry(0.24, 0);
    const ringGeo = new THREE.TorusGeometry(0.38, 0.03, 8, 22);
    const proxyGeo = new THREE.BoxGeometry(1.3, 1.5, 1.3);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const artId of ZONE_ARTIFACT_LIST) {
      const spec = ZONE_ARTIFACTS[artId];
      const gx = spec.spawnPos.x;
      const gz = spec.spawnPos.z;
      const gy = groundY(gx, gz);
      const group = new THREE.Group();
      group.position.set(gx, gy, gz);

      const coreMat = new THREE.MeshStandardMaterial({
        color: spec.colorInt,
        emissive: spec.colorInt,
        emissiveIntensity: 2.3,
        roughness: 0.2,
        metalness: 0.45,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.85;
      group.add(core);

      const ringMat = new THREE.MeshBasicMaterial({
        color: spec.colorInt,
        transparent: true,
        opacity: 0.78,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.85;
      ring.rotation.x = Math.PI / 3;
      group.add(ring);

      const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
      hitProxy.position.y = 0.85;
      hitProxy.userData = { interactId: `artifact_${spec.id}`, kind: 'zone_artifact', artifactId: spec.id };
      group.add(hitProxy);

      this.scene.add(group);
      this.interactableProxies.push(hitProxy);
      this.artifactNodes.push({
        id: spec.id,
        taken: false,
        group,
        core,
        ring,
        baseY: 0.85,
      });
    }
  }

  private buildPeerHorrorWorldProps(groundY: (x: number, z: number) => number) {
    // 1. Dormant "Sleeper" Nests (4 composite crouched tendrils + pulsing bio-core)
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262924, roughness: 0.9, metalness: 0.15 });
    const tendrilGeo = new THREE.CylinderGeometry(0.04, 0.08, 1.05, 6);
    const torsoGeo = new THREE.CylinderGeometry(0.28, 0.36, 0.88, 8);
    const headGeo = new THREE.DodecahedronGeometry(0.24, 0);

    for (const spec of SLEEPER_NEST_SPECS) {
      const gy = groundY(spec.x, spec.z);
      const group = new THREE.Group();
      group.position.set(spec.x, gy, spec.z);

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xd97706,
        emissiveIntensity: 0.55,
        roughness: 0.35,
      });
      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.y = 0.54;
      torso.rotation.x = 0.45;
      group.add(torso);

      const head = new THREE.Mesh(headGeo, coreMat);
      head.position.set(0, 0.92, 0.22);
      group.add(head);

      for (let t = 0; t < 4; t++) {
        const ang = (t / 4) * Math.PI * 2 + 0.4;
        const limb = new THREE.Mesh(tendrilGeo, bodyMat);
        limb.position.set(Math.cos(ang) * 0.36, 0.45, Math.sin(ang) * 0.36);
        limb.rotation.z = Math.cos(ang) * 0.55;
        limb.rotation.x = Math.sin(ang) * 0.55;
        group.add(limb);
      }

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.85, 22), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      group.add(ring);

      this.scene.add(group);
      this.sleeperNodes.push({
        id: spec.id,
        label: spec.label,
        x: spec.x,
        z: spec.z,
        awake: false,
        stunnedTimer: 0,
        attackCooldown: 0,
        group,
        coreMat,
        ringMat,
      });
    }

    // 2. Synchronized Bio-Scan Security Vaults (floor ring + steel bio-locker + vertical scan cylinder)
    const vaultMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.72 });
    const vaultGeo = new THREE.BoxGeometry(1.15, 1.65, 0.75);
    const beamGeo = new THREE.CylinderGeometry(2.35, 2.35, 2.4, 24, 1, true);

    for (const spec of BIOSCAN_VAULT_SPECS) {
      const gy = groundY(spec.x, spec.z);
      const group = new THREE.Group();
      group.position.set(spec.x, gy, spec.z);

      const crateMesh = new THREE.Mesh(vaultGeo, vaultMat);
      crateMesh.position.set(0, 0.82, -1.6);
      group.add(crateMesh);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.14, 0.8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.8 }),
      );
      trim.position.set(0, 1.56, -1.6);
      group.add(trim);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(spec.radius - 0.16, spec.radius, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 1.25;
      group.add(beam);

      this.scene.add(group);
      this.bioScanNodes.push({
        id: spec.id,
        group,
        ringMat,
        beamMat,
        crateMesh,
      });
    }

    // 3. Optional "Greed" Contraband Pripyat Black-Box Data Cores
    const caseGeo = new THREE.BoxGeometry(0.62, 0.44, 0.48);
    const handleGeo = new THREE.BoxGeometry(0.28, 0.07, 0.08);
    const proxyGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const spec of CONTRABAND_CORE_SPECS) {
      const gy = groundY(spec.x, spec.z);
      const group = new THREE.Group();
      group.position.set(spec.x, gy, spec.z);

      const caseMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45, metalness: 0.55 });
      const box = new THREE.Mesh(caseGeo, caseMat);
      box.position.y = 0.24;
      group.add(box);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.08, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 1.4 }),
      );
      stripe.position.y = 0.26;
      group.add(stripe);

      const handle = new THREE.Mesh(handleGeo, vaultMat);
      handle.position.y = 0.5;
      group.add(handle);

      const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
      hitProxy.position.y = 0.55;
      hitProxy.userData = { interactId: `contraband_${spec.id}`, kind: 'contraband', coreId: spec.id };
      group.add(hitProxy);

      this.scene.add(group);
      this.interactableProxies.push(hitProxy);
      this.contrabandNodes.push({
        id: spec.id,
        label: spec.label,
        x: spec.x,
        z: spec.z,
        taken: false,
        group,
        hitProxy,
      });
    }

    // 4. CCTV Security Desk Console ("Man in the Chair") near Substation Courtyard
    const deskY = groundY(CCTV_SECURITY_DESK_POS.x, CCTV_SECURITY_DESK_POS.z);
    const deskGroup = new THREE.Group();
    deskGroup.position.set(CCTV_SECURITY_DESK_POS.x, deskY, CCTV_SECURITY_DESK_POS.z);
    deskGroup.rotation.y = 0.55;

    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.92, 0.88), vaultMat);
    deskBody.position.y = 0.46;
    deskGroup.add(deskBody);

    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.65,
      roughness: 0.25,
    });
    for (const sx of [-0.46, 0.42]) {
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.36), bodyMat);
      monitor.position.set(sx, 1.16, -0.08);
      deskGroup.add(monitor);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), screenMat);
      glass.position.set(sx, 1.16, 0.11);
      deskGroup.add(glass);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.6, 6), vaultMat);
    mast.position.set(0.78, 1.5, -0.32);
    deskGroup.add(mast);

    const deskProxy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 1.8), proxyMat);
    deskProxy.position.y = 1.0;
    deskProxy.userData = { interactId: 'security_desk', kind: 'security_desk' };
    deskGroup.add(deskProxy);
    this.scene.add(deskGroup);
    this.interactableProxies.push(deskProxy);

    // 5. 3D Psy-Emission Phantom Stalker (dissolves under direct flashlight)
    const phantomGroup = new THREE.Group();
    const phantomMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const pTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.35, 8), phantomMat);
    pTorso.position.y = 1.15;
    phantomGroup.add(pTorso);
    const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), phantomMat);
    pHead.position.y = 1.98;
    phantomGroup.add(pHead);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf0abfc });
    for (const ex of [-0.07, 0.07]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
      eye.position.set(ex, 2.0, 0.19);
      phantomGroup.add(eye);
    }
    phantomGroup.visible = false;
    this.scene.add(phantomGroup);
    this.phantomNode = {
      group: phantomGroup,
      active: false,
      x: 0,
      z: 0,
      lifeSec: 0,
      respawnCooldown: 12,
    };

    // 6. Seeded Dynamic Sector Barricades container
    this.scene.add(this.dynamicBarricadesGroup);
    this.rebuildSectorBarricades();
  }

  private rebuildSectorBarricades() {
    while (this.dynamicBarricadesGroup.children.length > 0) {
      this.dynamicBarricadesGroup.remove(this.dynamicBarricadesGroup.children[0]);
    }
    const spec = SECTOR_LAYOUT_VARIANTS[this.layoutVariant] ?? SECTOR_LAYOUT_VARIANTS.standard_grid;
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x52585e, roughness: 0.92, metalness: 0.08 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72, metalness: 0.2 });

    for (const bar of spec.barricades) {
      const gy = this.terrain3d.storage.getHeightAt(bar.x, bar.z);
      const grp = new THREE.Group();
      grp.position.set(bar.x, gy, bar.z);
      grp.rotation.y = bar.rotY;

      const base = new THREE.Mesh(new THREE.BoxGeometry(bar.length, 0.85, 0.72), concreteMat);
      base.position.y = 0.42;
      grp.add(base);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(bar.length - 0.15, 0.38, 0.42), concreteMat);
      cap.position.y = 1.02;
      grp.add(cap);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(bar.length - 0.2, 0.14, 0.46), hazardMat);
      stripe.position.y = 0.96;
      grp.add(stripe);

      this.dynamicBarricadesGroup.add(grp);
    }
  }

  private buildDiegeticWayfinding(groundY: (x: number, z: number) => number) {
    // 1. Painted Soviet Stencil Wall/Post Direction Signs around Sector 4 Courtyard
    const createSignTexture = (headline: string, arrow: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#181c1a';
        ctx.fillRect(0, 0, 256, 96);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, 248, 88);
        ctx.fillStyle = accent;
        ctx.font = 'bold 26px monospace';
        ctx.fillText(arrow, 16, 40);
        ctx.fillStyle = '#ecebe2';
        ctx.font = 'bold 22px monospace';
        ctx.fillText(headline, 16, 74);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const signSpecs: Array<{ x: number; z: number; rotY: number; headline: string; arrow: string; accent: string }> = [
      { x: -6.2, z: 21.5, rotY: 0.4, headline: 'WORKSHOP', arrow: '<<< CRAFT', accent: '#f59e0b' },
      { x: -16.5, z: 4.5, rotY: 0.7, headline: 'MOTOR POOL', arrow: '<<< TRUCK', accent: '#eab308' },
      { x: 16.5, z: 4.5, rotY: -0.7, headline: 'HELIPAD', arrow: 'HELI >>>', accent: '#38bdf8' },
      { x: 0.0, z: -12.0, rotY: 0.0, headline: 'LINE D-4', arrow: '^^^ METRO', accent: '#34d399' },
      { x: 7.2, z: 20.5, rotY: -0.35, headline: 'POWER GRID', arrow: 'BREAKERS ^', accent: '#ef4444' },
    ];

    const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.35, 8);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3a3e40, roughness: 0.85, metalness: 0.5 });
    const boardGeo = new THREE.BoxGeometry(1.75, 0.66, 0.08);
    const bulbGeo = new THREE.SphereGeometry(0.11, 8, 8);

    for (let i = 0; i < signSpecs.length; i++) {
      const s = signSpecs[i];
      const gy = groundY(s.x, s.z);
      const grp = new THREE.Group();
      grp.position.set(s.x, gy, s.z);
      grp.rotation.y = s.rotY;

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 1.18;
      grp.add(post);

      const tex = createSignTexture(s.headline, s.arrow, s.accent);
      const boardMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(s.accent),
        emissiveMap: tex,
        emissiveIntensity: 0.42,
        roughness: 0.65,
      });
      const board = new THREE.Mesh(boardGeo, boardMat);
      board.position.y = 2.08;
      grp.add(board);

      // Flickering emergency guide bulkhead lamp on top of sign post
      const lampMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(s.accent),
        emissive: new THREE.Color(s.accent),
        emissiveIntensity: 1.8,
      });
      const bulb = new THREE.Mesh(bulbGeo, lampMat);
      bulb.position.y = 2.48;
      grp.add(bulb);
      this.wayfindingGuideLights.push({ mat: lampMat, phase: i * 1.4 });

      this.scene.add(grp);
    }

    // 2. Distant Signal Beacon over the Crafting Workshop (amber vertical shaft)
    const wsGy = groundY(CRAFTING_WORKSHOP_LOCATION.x, CRAFTING_WORKSHOP_LOCATION.z);
    const wsBeamGeo = new THREE.CylinderGeometry(0.16, 0.42, 22, 10, 1, true);
    this.workshopBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wsBeam = new THREE.Mesh(wsBeamGeo, this.workshopBeaconMat);
    wsBeam.position.set(CRAFTING_WORKSHOP_LOCATION.x, wsGy + 11.5, CRAFTING_WORKSHOP_LOCATION.z);
    this.scene.add(wsBeam);

    // 3. Red Signal Beacons over offline Power Breakers (extinguish once repaired!)
    const brkBeamGeo = new THREE.CylinderGeometry(0.12, 0.34, 18, 10, 1, true);
    this.breakerBeaconMeshes = this.breakerPositions.map((bp) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(brkBeamGeo, mat);
      beam.position.set(bp.x, bp.y + 9.2, bp.z);
      this.scene.add(beam);
      return beam;
    });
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
    runConfig: RunConfig = DEFAULT_RUN_CONFIG,
    unlockedUpgrades: CareerUpgradeId[] = this.unlockedUpgrades,
  ) {
    this.unlockedUpgrades = [...unlockedUpgrades];
    const modeRules = getPlayModeRules(playMode, humanPlayerCount, fillWithBots);
    const diffCfg = DIFFICULTY_CONFIGS[runConfig.difficulty] ?? DIFFICULTY_CONFIGS.standard;
    const opClass: OperatorClassId = runConfig.operatorClass ?? 'engineer';
    const classDef = OPERATOR_CLASSES[opClass] ?? OPERATOR_CLASSES.engineer;
    this.operatorClass = opClass;
    this.runConfig = {
      difficulty: runConfig.difficulty,
      mutators: [...runConfig.mutators],
      dailyDate: runConfig.dailyDate ?? null,
      operatorClass: opClass,
    };
    this.playMode = playMode;
    this.escapeMode = escapeMode;
    this.roomCode = playMode === 'multiplayer' ? roomCode : null;
    this.fillWithBots = fillWithBots;
    this.strikeCooldownSec = modeRules.strikeCooldownSec * diffCfg.strikeCooldownMult;
    const isPermBlizzard = this.runConfig.mutators.includes('permanent_blizzard');
    this.weather = isPermBlizzard ? 'ash_blizzard' : 'mist';
    this.weatherTimer = 68;
    this.radiationTimeLeft = Math.round(modeRules.radiationTimeSec * diffCfg.radiationTimeMult);
    this.vitals = {
      ...createInitialVitals(),
      firstAidKits: Math.max(0, modeRules.startingFirstAid + diffCfg.medsOffset + classDef.extraFirstAid),
      antiRadMeds: Math.max(0, modeRules.startingAntiRad + diffCfg.medsOffset + classDef.extraAntiRad),
    };
    const baseTactical = createInitialTacticalInventory(this.runConfig.difficulty);
    this.tactical = {
      flares: baseTactical.flares + classDef.extraFlares,
      decoys: baseTactical.decoys,
      doorWelders: baseTactical.doorWelders + classDef.extraDoorWelders,
    };
    this.gasMask = createInitialGasMask(opClass);
    this.stealth = createInitialStealthState();
    this.activeMinigame = null;
    this.boltCooldownSec = 0;
    this.recentImpulseNoise = 0;
    this.hazardTriggerCooldown = 0;
    this.creatureStunTimers.clear();
    for (const b of this.thrownBolts) {
      this.scene.remove(b.mesh);
    }
    this.thrownBolts = [];
    for (const hn of this.hazardNodes) {
      hn.runtime.dischargedTimer = 0;
      hn.revealedSec = 0;
    }
    this.surgeTimeLeft = 0;
    this.triggeredPackAwake = false;
    this.triggeredSurge = false;
    this.holdout = null;
    this.loreFoundInRun = 0;
    this.blowout = createInitialBlowoutState();
    this.dynamoCooldownSec = 0;
    this.dynamoFlashBoost = 0;
    this.paBroadcast = null;
    for (const fx of this.indoorFixtures) {
      fx.ignitedAtSec = null;
    }
    this.ai?.setTacticalPingTarget(null);
    for (const pm of this.pingMeshes.values()) {
      this.scene.remove(pm.group);
    }
    this.pingMeshes.clear();
    this.activePings = [];
    this.blackBox = createInitialBlackBoxTelemetry();
    this.lastCloseCallSec = -20;
    this.wasInActiveBlowout = false;

    // Clear active 3D flares / acoustic decoys from previous run
    for (const lure of this.activeLures) {
      this.scene.remove(lure.group);
    }
    this.activeLures = [];

    // Clear welded door meshes
    for (const weld of this.doorWelds.values()) {
      weld.weldGroup.parent?.remove(weld.weldGroup);
    }
    this.doorWelds.clear();

    // Reset lore pickups
    for (const node of this.loreNodes) {
      node.taken = false;
      node.group.visible = true;
    }

    // Reset Zone depth systems (Artifacts, R-105 Field Radio & Mi-8 Drop, Grid Routing, Bandaging & Blood Drops, Mimic)
    this.ownedArtifacts = [];
    this.equippedArtifacts = [];
    for (const an of this.artifactNodes) {
      an.taken = false;
      an.group.visible = true;
    }
    this.gridPowerMode = 'floodlights';
    this.magLockBoostedDoors.clear();
    this.radio = createInitialFieldRadioState();
    if (this.supplyDropNode) {
      const idx = this.interactableProxies.indexOf(this.supplyDropNode.hitProxy);
      if (idx !== -1) this.interactableProxies.splice(idx, 1);
      this.scene.remove(this.supplyDropNode.group);
      this.supplyDropNode = null;
    }
    this.bandage = createInitialBandageState();
    this.bandageWrapSoundAcc = 0;
    for (const bd of this.bloodDrops) {
      this.scene.remove(bd.mesh);
    }
    this.bloodDrops = [];
    this.bloodDropAcc = 0;
    this.mimicCooldownSec = 38 + Math.random() * 18;
    this.mimicAlertTimer = 0;

    // Reset all 10 Peer-Inspired Survival Horror Systems
    const hasVelesUpgrade = this.unlockedUpgrades.includes('gear_veles_blueprint');
    const hasReinforcedSeals = this.unlockedUpgrades.includes('gear_reinforced_seals');
    const hasHeavyHarness = this.unlockedUpgrades.includes('gear_heavy_harness');
    const runSeed = this.runConfig.dailyDate
      ? this.runConfig.dailyDate.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 1986)
      : Math.floor(Date.now() / 1000) + escapeMode.length * 97;
    const seeded = selectRunLayoutAndContracts(runSeed);
    this.layoutVariant = seeded.layoutVariant;
    this.contracts = seeded.contracts;
    this.rebuildSectorBarricades();

    this.adaptiveAi = createInitialAdaptiveStalkerState();
    this.psy = createInitialPsySanityState(opClass === 'medic' ? 2 : 1);
    this.rig = createInitialOperatorRigState(opClass, this.unlockedUpgrades);
    this.detectorTier = hasVelesUpgrade ? 'veles' : 'echo';
    this.detectorActive = false;
    this.detectorState = createInitialDetectorState(this.detectorTier);
    this.detectorBeepAcc = 0;
    this.contrabandCount = 0;
    this.encumbrance = computeEncumbranceState({
      craftedPartsCount: 0,
      contrabandCount: 0,
      salvageCount: 0,
      hasHeavyHarness,
    });
    this.bioScans = createInitialBioScanVaults();
    this.bioScanPulseAcc = 0;
    this.sleepersSummary = createInitialSleeperSummary();
    this.gearWear = createInitialGearWearState(hasReinforcedSeals);
    this.cctvFeeds = createInitialCctvFeeds();
    this.cctvFloodlightCooldowns.clear();
    this.cctvMagLockCooldowns.clear();
    this.lockerRipCooldownSec = 0;
    this.arsenal = createInitialArsenalState();
    this.lockerStashes = createInitialLockerWeaponStashes();
    this.weaponRecoil = 0;
    this.muzzleFlashTimer = 0;
    for (const tr of this.tracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      tr.mat.dispose();
    }
    this.tracers = [];
    for (const ln of this.lockerNodes) {
      ln.doorOpenTimer = 0;
      ln.doorPivot.rotation.y = 0;
      if (ln.gunProp) ln.gunProp.visible = true;
      ln.badgeMat.color.setHex(0xf59e0b);
      ln.badgeMat.emissive.setHex(0xd97706);
      ln.badgeMat.emissiveIntensity = 1.8;
    }
    this.sleeperHp.clear();
    for (const vis of this.creatureVisuals.values()) {
      vis.group.rotation.x = 0;
      vis.group.rotation.z = 0;
    }

    for (const s of this.sleeperNodes) {
      this.sleeperHp.set(s.id, SLEEPER_NEST_MAX_HP);
      s.group.visible = true;
      s.awake = false;
      s.stunnedTimer = 0;
      s.attackCooldown = 0;
      s.coreMat.color.setHex(0xd97706);
      s.coreMat.emissive.setHex(0xd97706);
      s.coreMat.emissiveIntensity = 0.55;
      s.ringMat.color.setHex(0xf59e0b);
      s.ringMat.opacity = 0.22;
    }
    for (const b of this.bioScanNodes) {
      b.ringMat.color.setHex(0x38bdf8);
      b.ringMat.opacity = 0.58;
      b.beamMat.color.setHex(0x38bdf8);
      b.beamMat.opacity = 0.08;
    }
    for (const cn of this.contrabandNodes) {
      cn.taken = false;
      cn.group.visible = true;
    }
    for (const mine of this.tripwireMines) {
      this.scene.remove(mine.group);
    }
    this.tripwireMines = [];
    if (this.phantomNode) {
      this.phantomNode.active = false;
      this.phantomNode.group.visible = false;
      this.phantomNode.lifeSec = 0;
      this.phantomNode.respawnCooldown = 10;
    }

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
    const diffTag = this.runConfig.difficulty !== 'standard' ? ` · ${diffCfg.label.toUpperCase()}` : '';
    const dailyTag = this.runConfig.dailyDate ? ` · DAILY ${this.runConfig.dailyDate}` : '';
    this.lastEventBanner = `${modeRules.label}${diffTag}${dailyTag} · Target: ${ESCAPE_MODE_INFO[escapeMode].vehicleName}`;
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
    const layoutSpec = SECTOR_LAYOUT_VARIANTS[this.layoutVariant] ?? SECTOR_LAYOUT_VARIANTS.standard_grid;
    for (const bar of layoutSpec.barricades) {
      const gyBar = groundY(bar.x, bar.z);
      this.physics.addStaticBox({
        x: bar.x,
        y: gyBar + 0.6,
        z: bar.z,
        hx: bar.length / 2,
        hy: 0.7,
        hz: 0.42,
        rotY: bar.rotY,
      });
    }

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
    this.applyWeatherVisuals(this.weather);

    // Clear previous bot meshes & rebuild Yuka AI Director with exact mode bot count + Difficulty/Mutator creature pack
    for (const v of this.botVisuals.values()) {
      this.scene.remove(v.group);
    }
    this.botVisuals.clear();

    const yukaObs =
      this.aiAvoidanceZones.length > 0
        ? this.aiAvoidanceZones
        : this.buildingColliders.map((o) => ({ x: o.x, z: o.z, radius: Math.max(o.hx, o.hz) + 1.2 }));

    const baseSpecs = CREATURE_PACK_SPECS.map((s) => ({
      ...s,
      patrolSpeed: s.patrolSpeed * diffCfg.creatureSpeedMult,
      chaseSpeed: s.chaseSpeed * diffCfg.creatureSpeedMult,
      lungeSpeed: s.lungeSpeed * diffCfg.creatureSpeedMult,
      damage: Math.round(s.damage * diffCfg.creatureDamageMult),
    }));

    const doubleStalkers = this.runConfig.mutators.includes('double_stalkers');
    const extraSpecs = doubleStalkers
      ? [
          {
            id: 'creature_wraith_beta',
            archetype: 'spike_wraith' as const,
            name: 'Ash Rebar Stalker',
            spawnX: -28,
            spawnZ: 8,
            patrolSpeed: 3.7 * diffCfg.creatureSpeedMult,
            chaseSpeed: 5.5 * diffCfg.creatureSpeedMult,
            lungeSpeed: 8.9 * diffCfg.creatureSpeedMult,
            damage: Math.round(40 * diffCfg.creatureDamageMult),
            canOpenDoors: false,
          },
          {
            id: 'creature_jaw_beta',
            archetype: 'jaw_fiend' as const,
            name: 'Irradiated Maw Stalker',
            spawnX: 28,
            spawnZ: 10,
            patrolSpeed: 3.5 * diffCfg.creatureSpeedMult,
            chaseSpeed: 5.2 * diffCfg.creatureSpeedMult,
            lungeSpeed: 8.4 * diffCfg.creatureSpeedMult,
            damage: Math.round(46 * diffCfg.creatureDamageMult),
            canOpenDoors: false,
          },
        ]
      : [];

    const activeSpecs = [...baseSpecs, ...extraSpecs];
    const activeIds = new Set(activeSpecs.map((s) => s.id));

    // Lazily create visuals for extra Double Stalkers & toggle visibility cleanly
    for (const s of extraSpecs) {
      if (!this.creatureVisuals.has(s.id)) {
        const vis = buildCreatureModel(s.archetype, this.mats, this.charMats);
        vis.group.position.set(s.spawnX, groundY(s.spawnX, s.spawnZ), s.spawnZ);
        this.scene.add(vis.group);
        this.creatureVisuals.set(s.id, vis);
        void hydrateCreatureWithRealModel(vis, this.mats, this.charMats, this.isSoftwareGl);
      }
    }
    for (const [cid, vis] of this.creatureVisuals.entries()) {
      vis.group.visible = activeIds.has(cid);
    }

    this.ai = new SectorAiDirector(yukaObs, modeRules.botCount > 0, activeSpecs, modeRules.botCount);

    // Register all active Anomaly Creatures as real JoltPhysics dynamic rigid bodies & sync visuals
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
    this.blackBox = {
      ...this.blackBox,
      events: [
        ...this.blackBox.events,
        {
          t: Math.round(this.elapsedSec),
          x: Math.round(px * 10) / 10,
          z: Math.round(pz * 10) / 10,
          kind: isVictoryEnding(kind) ? 'escape' : 'death',
          label: isVictoryEnding(kind) ? 'Extracted' : this.causeOfDeath ?? 'KIA',
        },
      ],
    };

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
    if (this.phase !== 'playing') return 'Not active.';
    if (this.bandage.active) {
      return 'Already bandaging wounds...';
    }
    if (this.vitals.firstAidKits <= 0) {
      const msg = 'No First-Aid Kits left — craft one at the Workshop or call an Mi-8 Supply Drop (121.5 MHz).';
      this.setBanner(msg);
      this.emitHud();
      return msg;
    }
    if (this.vitals.status === 'alive' && this.vitals.health >= 100 && !this.bandage.bleeding) {
      const msg = 'Vitals already at 100% — no bandaging required.';
      this.setBanner(msg);
      this.emitHud();
      return msg;
    }
    this.bandage = {
      ...this.bandage,
      active: true,
      progressSec: 0,
    };
    this.bandageWrapSoundAcc = 0;
    this.audio.playBandageWrap();
    const msg = `Wrapping field bandage (${this.bandage.totalSec.toFixed(1)}s) — stay slow, sprinting cancels!`;
    this.setBanner(msg);
    this.emitHud();
    return msg;
  }

  public toggleArtifactBelt(id: ZoneArtifactId): { ok: boolean; message: string } {
    if (this.phase !== 'playing') return { ok: false, message: 'Not active.' };
    const wasEquipped = this.equippedArtifacts.includes(id);
    const nextEquipped = toggleArtifactOnBelt(this.ownedArtifacts, this.equippedArtifacts, id);
    const changed =
      nextEquipped.length !== this.equippedArtifacts.length ||
      nextEquipped.some((v, i) => v !== this.equippedArtifacts[i]);
    this.equippedArtifacts = nextEquipped;
    const spec = ZONE_ARTIFACTS[id];
    const message = !changed
      ? `${spec.name} is not in your inventory.`
      : wasEquipped
        ? `Unequipped ${spec.name} from belt.`
        : `Belted ${spec.name}: ${spec.perkText} (${spec.drawbackText}).`;
    if (changed) {
      this.audio.playRadioChirp();
    }
    this.setBanner(message);
    this.emitHud();
    return { ok: changed, message };
  }

  public setGridPowerMode(mode: GridPowerMode): { ok: boolean; message: string } {
    if (this.phase !== 'playing') return { ok: false, message: 'Not active.' };
    const powered = this.breakers.filter(Boolean).length;
    if (powered <= 0) {
      const msg = 'Substation Power Routing requires at least 1 energized Power Breaker.';
      this.audio.playRadioChirp();
      this.setBanner(msg);
      this.emitHud();
      return { ok: false, message: msg };
    }
    this.gridPowerMode = mode;
    this.audio.playGridRouteSwitch();
    this.syncBreakersVisual();

    if (mode === 'mag_locks') {
      let lockedCount = 0;
      this.magLockBoostedDoors.clear();
      for (const door of this.doors) {
        if (door.isOpen) {
          door.isOpen = false;
          lockedCount++;
        }
        this.magLockBoostedDoors.add(door.id);
        door.lampMat.color.setHex(0x38bdf8);
        door.lampMat.emissive.setHex(0x0284c7);
      }
      const msg = `SUBSTATION ROUTED: Door Mag-Locks ENGAGED (${lockedCount} open door(s) remotely sealed with EM locks).`;
      this.setBanner(msg);
      this.callbacks.onSystemChat?.(msg);
      this.emitHud();
      return { ok: true, message: msg };
    }

    // Restore standard amber/green lamps when leaving mag_locks
    this.magLockBoostedDoors.clear();
    for (const door of this.doors) {
      door.lampMat.color.setHex(door.isOpen ? 0x46c97d : 0xe6a12e);
      door.lampMat.emissive.setHex(door.isOpen ? 0x2ea660 : 0xc97b14);
    }

    if (mode === 'evac_overcharge') {
      if (this.holdout?.active) {
        const reduced = Math.max(4, Math.round(this.holdout.remainingSec * 0.7));
        this.holdout = { ...this.holdout, remainingSec: reduced };
      }
      const msg = 'SUBSTATION ROUTED: Extraction Overcharge ONLINE (-30% Phase III Holdout duration).';
      this.setBanner(msg);
      this.callbacks.onSystemChat?.(msg);
      this.emitHud();
      return { ok: true, message: msg };
    }

    const msg = 'SUBSTATION ROUTED: Courtyard Floodlights BOOSTED (Anomalies slowed -22% outdoors).';
    this.setBanner(msg);
    this.callbacks.onSystemChat?.(msg);
    this.emitHud();
    return { ok: true, message: msg };
  }

  public setRadioFrequency(freqMhz: number) {
    const clamped = Math.max(100, Math.min(125, Math.round(freqMhz * 10) / 10));
    const evalRes = evaluateRadioSignal(clamped);
    this.radio = {
      ...this.radio,
      frequencyMhz: clamped,
    };
    this.audio.playRadioStaticTune(evalRes.signalStrength);
    this.emitHud();
  }

  public scanRadioIntel(): string {
    if (this.phase !== 'playing') return 'Radio offline.';
    const evalRes = evaluateRadioSignal(this.radio.frequencyMhz);
    if (!evalRes.locked || !evalRes.channel) {
      const msg = `R-105 (${this.radio.frequencyMhz.toFixed(1)} MHz): Static only — tune to 104.2, 114.8, or 121.5 MHz.`;
      this.audio.playRadioStaticTune(0.1);
      this.setBanner(msg);
      this.emitHud();
      return msg;
    }

    if (evalRes.channel.id === 'safe_codes') {
      const codes = this.vaultSafes.map((safe, idx) => {
        const d1 = ((idx * 3 + 2) % 9) + 1;
        const d2 = ((idx * 5 + 4) % 9) + 1;
        const d3 = ((idx * 7 + 6) % 9) + 1;
        return `${safe.label}: ${d1}-${d2}-${d3}${safe.opened ? ' (OPEN)' : ''}`;
      });
      this.radio = {
        ...this.radio,
        interceptedSafeCodes: codes,
      };
      this.audio.playRadioStaticTune(1.0);
      const msg = `R-105 INTERCEPT [104.2 MHz]: Vault cipher decoded — ${codes.join(' · ')}`;
      this.setBanner(msg);
      this.callbacks.onSystemChat?.(msg);
      this.emitHud();
      return msg;
    }

    if (evalRes.channel.id === 'patrol_intel') {
      const px = this.physics?.playerBody.position.x ?? 0;
      const pz = this.physics?.playerBody.position.z ?? 26;
      let nearestName = 'Unknown Stalker';
      let nearestDist = Infinity;
      let nearestBearing = 'N';
      for (const c of this.ai?.creatures ?? []) {
        const d = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
        if (d < nearestDist) {
          nearestDist = d;
          nearestName = c.name;
          nearestBearing = getCompassBearing(px, pz, c.vehicle.position.x, c.vehicle.position.z);
        }
      }
      const intel = `${nearestName} tracked ${Math.round(nearestDist)}m ${nearestBearing} (${this.ai?.creatures.length ?? 4} active contacts)`;
      this.radio = {
        ...this.radio,
        lastPatrolIntel: intel,
      };
      this.audio.playRadioStaticTune(1.0);
      const msg = `R-105 PATROL SCAN [114.8 MHz]: ${intel}.`;
      this.setBanner(msg);
      this.callbacks.onSystemChat?.(msg);
      this.emitHud();
      return msg;
    }

    return this.callMi8SupplyDrop();
  }

  public callMi8SupplyDrop(): string {
    if (this.phase !== 'playing') return 'Radio offline.';
    if (this.radio.supplyDropCalled) {
      const msg = this.radio.supplyDropLooted
        ? 'Mi-8 Emergency Supply Drop already recovered this run.'
        : 'Mi-8 Supply Crate already on-station at Sector 4 Courtyard — follow the crimson smoke flare!';
      this.setBanner(msg);
      this.emitHud();
      return msg;
    }

    // Lock tuner onto 121.5 MHz guard band
    const dropX = 8;
    const dropZ = 12;
    const gy = this.terrain3d.storage.getHeightAt(dropX, dropZ);
    const group = new THREE.Group();
    group.position.set(dropX, gy, dropZ);

    const crateGroup = new THREE.Group();
    crateGroup.position.y = 22;
    const crateMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.78, 0.86),
      new THREE.MeshStandardMaterial({ color: 0x4d5d3b, roughness: 0.7, metalness: 0.35 }),
    );
    crateMesh.position.y = 0.39;
    crateGroup.add(crateMesh);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.14, 0.89),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.5 }),
    );
    stripe.position.y = 0.44;
    crateGroup.add(stripe);

    const chuteGroup = new THREE.Group();
    chuteGroup.position.y = 2.6;
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.9, side: THREE.DoubleSide }),
    );
    chuteGroup.add(canopy);
    crateGroup.add(chuteGroup);

    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.6, 1.8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitProxy.position.y = 0.8;
    hitProxy.userData = { interactId: 'mi8_supply_drop', kind: 'supply_drop' };
    group.add(hitProxy);
    group.add(crateGroup);

    // Tall crimson flare smoke beacon column visible across the courtyard (no extra dynamic PointLight)
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const smokeColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.95, 16, 12, 1, true), smokeMat);
    smokeColumn.position.y = 8;
    group.add(smokeColumn);

    this.scene.add(group);
    this.interactableProxies.push(hitProxy);
    this.supplyDropNode = {
      group,
      crateGroup,
      chuteGroup,
      smokeColumn,
      smokeMat,
      hitProxy,
      x: dropX,
      z: dropZ,
      groundY: gy,
      altitude: 22,
      landed: false,
      looted: false,
      flareTimer: 32,
    };

    // Add a real acoustic/flare lure so nearby anomalies are drawn to the crimson smoke!
    const lureGrp = new THREE.Group();
    lureGrp.position.set(dropX, gy + 0.08, dropZ);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.8, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    lureGrp.add(ring);
    this.scene.add(lureGrp);
    this.activeLures.push({
      id: `mi8_drop_lure_${Date.now()}`,
      kind: 'flare',
      x: dropX,
      z: dropZ,
      radius: 46,
      timeLeft: 26,
      group: lureGrp,
      ringMat,
      chirpAcc: 0,
    });

    this.radio = {
      ...this.radio,
      frequencyMhz: 121.5,
      supplyDropCalled: true,
      supplyDropActive: true,
      supplyDropPos: { x: dropX, z: dropZ },
    };

    this.audio.playSupplyDropFlare();
    this.recentImpulseNoise = Math.max(this.recentImpulseNoise, 78);
    const msg = 'MI-8 EMERGENCY DROP INBOUND [121.5 MHz] — Follow the crimson flare to Central Courtyard! Watch out: anomalies heard the rotor!';
    this.setBanner(msg);
    this.callbacks.onSystemChat?.(msg);
    this.emitHud();
    return msg;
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

  public setUnlockedUpgrades(upgrades: CareerUpgradeId[]) {
    this.unlockedUpgrades = [...upgrades];
    if (upgrades.includes('gear_veles_blueprint')) {
      this.detectorTier = 'veles';
    }
    this.rig = createInitialOperatorRigState(this.operatorClass, this.unlockedUpgrades);
    this.emitHud();
  }

  public usePsyBlock(): string {
    if (this.phase !== 'playing') return 'Not active.';
    const res = consumePsyBlockPill(this.psy);
    this.psy = res.next;
    if (res.used) {
      if (this.phantomNode?.active) {
        this.phantomNode.active = false;
        this.phantomNode.group.visible = false;
        this.audio.playPhantomVanish();
      }
      this.audio.playMedkit();
    }
    this.setBanner(res.message);
    this.emitHud();
    return res.message;
  }

  public useMaintenanceKit(): string {
    if (this.phase !== 'playing') return 'Not active.';
    const res = performFieldMaintenance(this.gearWear, false);
    this.gearWear = res.next;
    if (res.repaired) {
      this.audio.playMaintenanceSfx();
    }
    this.setBanner(res.message);
    this.emitHud();
    return res.message;
  }

  public workshopBenchTuneUp(): { ok: boolean; message: string } {
    if (!this.isNearCraftingWorkshop()) {
      this.notifyWorkshopRequired();
      return { ok: false, message: 'Stand at the Crafting Workshop bench to perform a free tune-up.' };
    }
    const res = performFieldMaintenance(this.gearWear, true);
    this.gearWear = res.next;
    if (res.repaired) {
      this.audio.playMaintenanceSfx();
    }
    this.setBanner(res.message);
    this.emitHud();
    return { ok: res.repaired, message: res.message };
  }

  public toggleDetector(): boolean {
    if (this.phase !== 'playing' || this.stealth.hidingLockerId) return false;
    this.detectorActive = !this.detectorActive;
    this.audio.playFlashlightClick();
    if (this.detectorActive) {
      const label = this.detectorTier === 'veles' ? 'Veles Phosphor Scope (42m)' : 'Echo Audio Detector (26m)';
      this.setBanner(`${label} RAISED [H] — Flashlight dimmed while scanning for Artifacts & Hazards.`);
    } else {
      this.setBanner('Anomaly Detector stowed [H].');
    }
    this.emitHud();
    return this.detectorActive;
  }

  public activateOperatorRig(): boolean {
    if (this.phase !== 'playing' || this.stealth.hidingLockerId || this.activeMinigame) return false;
    const triggered = triggerOperatorRig(this.rig);
    if (!triggered.fired) {
      this.setBanner(`${this.rig.name} recharging (${Math.ceil(this.rig.cooldownSec)}s).`);
      this.emitHud();
      return false;
    }
    this.rig = triggered.next;
    this.audio.playRigActivate(this.operatorClass);

    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;

    if (this.operatorClass === 'engineer') {
      const mx = px - Math.sin(this.yaw) * 2.1;
      const mz = pz - Math.cos(this.yaw) * 2.1;
      const my = this.terrain3d.storage.getHeightAt(mx, mz);
      const grp = new THREE.Group();
      grp.position.set(mx, my + 0.08, mz);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.14, 10),
        new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0xf59e0b, emissiveIntensity: 1.9, metalness: 0.7 }),
      );
      grp.add(base);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.9, 2.1, 24),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      grp.add(ring);
      this.scene.add(grp);
      const stunSec = this.rig.upgraded ? 8.0 : 5.5;
      this.tripwireMines.push({
        id: `tripwire_${Date.now()}`,
        x: mx,
        z: mz,
        timeLeft: 45,
        stunSec,
        group: grp,
      });
      this.setBanner(`ENGINEER RIG: Arc-Shock Tripwire armed (${stunSec.toFixed(1)}s stun)!`);
    } else if (this.operatorClass === 'medic') {
      const healAmt = this.rig.upgraded ? 42 : 28;
      this.vitals = {
        ...this.vitals,
        health: Math.min(100, this.vitals.health + healAmt),
        status: this.vitals.status === 'injured' ? 'alive' : this.vitals.status,
        bleedoutTimer: 0,
      };
      if (this.rig.upgraded) {
        this.bandage = { ...this.bandage, bleeding: false };
      }
      this.stamina = Math.min(100, this.stamina + 40);
      this.psy = {
        ...this.psy,
        stability: Math.min(100, this.psy.stability + 35),
      };
      this.setBanner(`MEDIC RIG: Aerosol Stim-Mist (+${healAmt} HP, +35% Psy, +40 Stamina)!`);
    } else {
      // Pripyat Scout: Thermal Wall-Pulse reveals all hazards + auto-pings nearest stalker if upgraded
      for (const hn of this.hazardNodes) {
        hn.revealedSec = Math.max(hn.revealedSec, this.rig.upgraded ? 18 : 12);
      }
      if (this.rig.upgraded && this.ai?.creatures.length) {
        let best = this.ai.creatures[0];
        let bestD = Infinity;
        for (const c of this.ai.creatures) {
          const d = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
        this.dropCctvThermalPing(best.vehicle.position.x, best.vehicle.position.z, `THERMAL: ${best.name}`);
      }
      this.setBanner(`SCOUT RIG: Thermal Wall-Pulse ONLINE (${Math.round(this.rig.activeEffectSec)}s full-sector reveal)!`);
    }
    this.emitHud();
    return true;
  }

  public pulseCctvFloodlights(camId: string): string {
    const cam = CCTV_CAMERAS.find((c) => c.id === camId);
    if (!cam) return 'Invalid camera feed.';
    const rem = this.cctvFloodlightCooldowns.get(camId) ?? 0;
    if (rem > 0) return `Floodlight capacitor recharging (${Math.ceil(rem)}s).`;
    this.cctvFloodlightCooldowns.set(camId, 28);
    let stunned = 0;
    for (const c of this.ai?.creatures ?? []) {
      const d = Math.hypot(c.vehicle.position.x - cam.lookX, c.vehicle.position.z - cam.lookZ);
      if (d <= cam.coverageRadius) {
        this.creatureStunTimers.set(c.id, Math.max(this.creatureStunTimers.get(c.id) ?? 0, 4.5));
        stunned += 1;
      }
    }
    for (const s of this.sleeperNodes) {
      if (Math.hypot(s.x - cam.lookX, s.z - cam.lookZ) <= cam.coverageRadius) {
        s.stunnedTimer = Math.max(s.stunnedTimer, 6.0);
      }
    }
    this.audio.playBreakerSwitch();
    const msg =
      stunned > 0
        ? `CCTV ${cam.label}: Floodlight UV pulse stunned ${stunned} stalker(s) for 4.5s!`
        : `CCTV ${cam.label}: Floodlight pulse fired across ${cam.sector}.`;
    this.setBanner(msg);
    this.emitHud();
    return msg;
  }

  public toggleCctvMagLocks(camId: string): string {
    const cam = CCTV_CAMERAS.find((c) => c.id === camId);
    if (!cam) return 'Invalid camera feed.';
    const rem = this.cctvMagLockCooldowns.get(camId) ?? 0;
    if (rem > 0) return `Mag-Lock relay cooling (${Math.ceil(rem)}s).`;
    this.cctvMagLockCooldowns.set(camId, 22);
    let toggled = 0;
    for (const door of this.doors) {
      const d = Math.hypot(door.hingeWorldPos.x - cam.lookX, door.hingeWorldPos.z - cam.lookZ);
      if (d <= cam.coverageRadius + 8) {
        door.isOpen = false;
        this.magLockBoostedDoors.add(door.id);
        door.lampMat.color.setHex(0x38bdf8);
        door.lampMat.emissive.setHex(0x0284c7);
        toggled += 1;
      }
    }
    this.audio.playGridRouteSwitch();
    const msg = `CCTV ${cam.label}: Remote EM Mag-Locks slammed ${toggled} sector door(s) shut!`;
    this.setBanner(msg);
    this.emitHud();
    return msg;
  }

  public dropCctvThermalPing(x: number, z: number, label = 'CCTV Thermal Contact'): TacticalPing | null {
    const py = this.terrain3d.storage.getHeightAt(x, z);
    const nowMs = Date.now();
    const ping: TacticalPing = {
      id: `cctv_ping_${nowMs}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'danger',
      label,
      senderName: 'CCTV Desk',
      x: Math.round(x * 10) / 10,
      y: Math.round(py * 10) / 10,
      z: Math.round(z * 10) / 10,
      createdAt: nowMs,
      expiresAt: nowMs + PING_LIFETIME_SEC * 1000,
    };
    this.activePings = [...this.activePings.slice(-5), ping];
    this.spawnPingVisual(ping);
    this.audio.playTacticalPing('danger');
    this.callbacks.onTacticalPing?.(ping);
    this.setBanner(`CCTV Thermal Ping: ${label}`);
    this.emitHud();
    return ping;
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
    if (recipe.id === 'veles_detector' && this.detectorTier === 'veles') {
      return { ok: false, message: 'Veles Handheld Scope is already equipped.' };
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
    } else if (recipe.id === 'psy_block') {
      this.psy = { ...this.psy, psyBlockPills: this.psy.psyBlockPills + 1 };
    } else if (recipe.id === 'repair_kit') {
      this.gearWear = { ...this.gearWear, repairKits: this.gearWear.repairKits + 1 };
    } else if (recipe.id === 'veles_detector') {
      this.detectorTier = 'veles';
      this.detectorState = { ...this.detectorState, tier: 'veles' };
    } else if (recipe.id === 'tactical_flare') {
      this.tactical = { ...this.tactical, flares: this.tactical.flares + 1 };
    } else if (recipe.id === 'acoustic_decoy') {
      this.tactical = { ...this.tactical, decoys: this.tactical.decoys + 1 };
    } else if (recipe.id === 'door_welder') {
      this.tactical = { ...this.tactical, doorWelders: this.tactical.doorWelders + 1 };
    } else if (recipe.id === 'charcoal_filter') {
      this.gasMask = { ...this.gasMask, spareFilters: this.gasMask.spareFilters + 1 };
    } else if (recipe.category === 'tool') {
      const toolId = recipe.id as ToolId;
      this.tools = { ...this.tools, [toolId]: true };
    } else {
      this.craftedParts = [...this.craftedParts, recipe.id];
    }
    this.audio.playCraft();
    this.setBanner(
      recipe.id === 'veles_detector'
        ? 'Crafted & upgraded to Veles 42m Phosphor Scope — press [H] to raise!'
        : recipe.id === 'psy_block'
          ? 'Crafted Psy-Block Pills — press [6] to clear hallucinations.'
          : recipe.id === 'repair_kit'
            ? 'Crafted Field Maintenance Kit — press [7] to restore all field gear.'
            : recipe.id === 'charcoal_filter'
              ? `Crafted ${recipe.name} — press [B] to swap GP-5 Gas Mask filter.`
              : recipe.category === 'tool'
                ? `Crafted & equipped ${recipe.name} — unlocks ${TOOL_META[recipe.id as ToolId].opens}.`
                : recipe.category === 'tactical'
                  ? `Crafted ${recipe.name} — ready on Tactical Hotbar [3/4/5].`
                  : `Crafted ${recipe.name}.`,
    );
    this.emitHud();
    return { ok: true, message: `Crafted ${recipe.name}.` };
  }

  public toggleGasMask(): boolean {
    if (this.phase !== 'playing') return false;
    this.gasMask = { ...this.gasMask, equipped: !this.gasMask.equipped };
    this.audio.playFlashlightClick();
    this.setBanner(
      this.gasMask.equipped
        ? `GP-5 Gas Mask sealed (Filter ${Math.round(this.gasMask.filterPct)}% — -42% radiation drain).`
        : 'GP-5 Gas Mask removed — full peripheral vision restored.',
    );
    this.emitHud();
    return this.gasMask.equipped;
  }

  public swapGasMaskFilter(): boolean {
    if (this.phase !== 'playing') return false;
    const swapped = swapGasMaskFilter(this.gasMask);
    this.gasMask = swapped.mask;
    if (swapped.swapped) {
      this.audio.playMedkit();
      this.setBanner(`Fresh GP-5 Charcoal Filter sealed (${this.gasMask.spareFilters} spare left).`);
    } else {
      this.setBanner('No spare Charcoal Filters — craft more at the Sector 4 Workshop.');
    }
    this.emitHud();
    return swapped.swapped;
  }

  public toggleCrouch(): boolean {
    if (this.phase !== 'playing' || this.stealth.hidingLockerId) return false;
    this.stealth = { ...this.stealth, crouched: !this.stealth.crouched };
    this.setBanner(this.stealth.crouched ? 'Crouched — quieter footsteps & smaller silhouette [C]' : 'Standing stance [C]');
    this.emitHud();
    return this.stealth.crouched;
  }

  private triggerPaBroadcast(text: string, tone: 'escalation' | 'blowout' | 'clear') {
    this.paBroadcast = {
      text,
      tone,
      expiresAt: Date.now() + 9200,
    };
    this.audio.playPaBroadcast(text);
  }

  public crankDynamoFlashlight(): boolean {
    if (this.phase !== 'playing' || this.activeMinigame) return false;
    const res = crankDynamoFlashlight(this.flashlightBattery, this.dynamoCooldownSec);
    if (!res.cranked) return false;
    this.flashlightBattery = res.nextBattery;
    this.dynamoCooldownSec = res.nextCooldown;
    this.dynamoFlashBoost = 0.38;
    if (!this.flashlightOn && this.flashlightBattery >= 15) {
      this.flashlightOn = true;
    }
    this.recentImpulseNoise = Math.max(this.recentImpulseNoise, res.noiseSpike);
    this.blackBox = { ...this.blackBox, dynamoCranks: this.blackBox.dynamoCranks + 1 };
    this.audio.playDynamoCrank();
    this.setBanner(`Dynamo Crank +22% (${Math.round(this.flashlightBattery)}%) — Loud mechanical clicks (78 dB)!`);
    this.emitHud();
    return true;
  }

  private createPingLabelSprite(callout: string, detail: string, hexColor: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(10, 14, 15, 0.88)';
      ctx.fillRect(6, 8, 308, 68);
      ctx.strokeStyle = hexColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 8, 308, 68);
      ctx.fillStyle = hexColor;
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(callout.toUpperCase(), 160, 38);
      ctx.fillStyle = '#eef2ee';
      ctx.font = '18px monospace';
      const trimmed = detail.length > 26 ? `${detail.slice(0, 25)}…` : detail;
      ctx.fillText(trimmed, 160, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.8, 0.74, 1);
    sprite.position.y = 3.25;
    sprite.renderOrder = 15;
    return sprite;
  }

  private spawnPingVisual(ping: TacticalPing) {
    if (this.pingMeshes.has(ping.id)) return;
    const calloutMeta = TACTICAL_PING_CALLOUTS[ping.kind] ?? TACTICAL_PING_CALLOUTS.regroup;
    const colorHex = calloutMeta.colorInt;

    const group = new THREE.Group();
    const gy = this.terrain3d.storage.getHeightAt(ping.x, ping.z);
    group.position.set(ping.x, gy, ping.z);

    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 10.5, 10, 1, true), beamMat);
    beam.position.y = 5.25;
    group.add(beam);

    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.65, 20), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    group.add(ring);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.3, 0),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    );
    diamond.position.y = 2.35;
    group.add(diamond);

    const labelSprite = this.createPingLabelSprite(calloutMeta.shortLabel, ping.label, calloutMeta.hex);
    group.add(labelSprite);

    this.scene.add(group);
    this.pingMeshes.set(ping.id, { group, ringMat, diamond, labelSprite });
  }

  public dropTacticalPing(
    senderName = 'You',
    forcedKind?: TacticalPing['kind'],
  ): TacticalPing | null {
    if (this.phase !== 'playing' || this.activeMinigame) return null;
    const px = this.physics?.playerBody.position.x ?? 0;
    const pz = this.physics?.playerBody.position.z ?? 26;
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    const reach = Math.max(8, Math.min(24, 16 - this.pitch * 8));
    const rawX = Math.max(-280, Math.min(280, px + dirX * reach));
    const rawZ = Math.max(-280, Math.min(280, pz + dirZ * reach));

    const candidates: Array<{ x: number; z: number; kind: TacticalPing['kind']; label: string }> = [];
    this.breakerPositions.forEach((bp, i) => {
      if (!this.breakers[i]) {
        candidates.push({ x: bp.x, z: bp.z, kind: 'objective', label: `Breaker #${i + 1}` });
      }
    });
    for (const hn of this.hazardNodes) {
      if (hn.runtime.dischargedTimer <= 0) {
        candidates.push({ x: hn.runtime.x, z: hn.runtime.z, kind: 'danger', label: hn.runtime.label });
      }
    }
    for (const safe of this.vaultSafes) {
      if (!safe.opened) {
        candidates.push({ x: safe.group.position.x, z: safe.group.position.z, kind: 'breach', label: safe.label });
      }
    }
    for (const box of this.chainedBoxes) {
      if (!box.opened) {
        candidates.push({ x: box.group.position.x, z: box.group.position.z, kind: 'breach', label: box.label });
      }
    }
    for (const door of this.doors) {
      candidates.push({
        x: door.outsideApproachPos.x,
        z: door.outsideApproachPos.z,
        kind: 'breach',
        label: `${door.buildingName} Doorway`,
      });
    }
    for (const c of this.ai?.creatures ?? []) {
      candidates.push({ x: c.vehicle.position.x, z: c.vehicle.position.z, kind: 'danger', label: c.name });
    }

    const filteredCandidates = forcedKind ? candidates.filter((c) => c.kind === forcedKind) : candidates;
    const snapped = resolveContextualPing(rawX, rawZ, filteredCandidates, forcedKind ? 14 : 9.5);
    const finalKind: TacticalPing['kind'] = forcedKind ?? snapped.kind;
    const calloutMeta = TACTICAL_PING_CALLOUTS[finalKind];
    const finalLabel = forcedKind && snapped.kind !== forcedKind ? 'Sector Rally Point' : snapped.label;
    const finalX = snapped.kind === finalKind ? snapped.x : rawX;
    const finalZ = snapped.kind === finalKind ? snapped.z : rawZ;

    const py = this.terrain3d.storage.getHeightAt(finalX, finalZ);
    const nowMs = Date.now();
    const ping: TacticalPing = {
      id: `ping_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      kind: finalKind,
      label: finalLabel,
      senderName,
      x: Math.round(finalX * 10) / 10,
      y: Math.round(py * 10) / 10,
      z: Math.round(finalZ * 10) / 10,
      createdAt: nowMs,
      expiresAt: nowMs + PING_LIFETIME_SEC * 1000,
    };

    this.activePings = [...this.activePings.slice(-5), ping];
    this.spawnPingVisual(ping);
    this.audio.playTacticalPing(ping.kind);
    this.blackBox = { ...this.blackBox, pingsSent: this.blackBox.pingsSent + 1 };

    // Immediate AI squadmate tactical response to player ping coordinates
    if (this.ai && this.ai.bots.length > 0) {
      const directive: BotDirective =
        ping.kind === 'objective'
          ? 'fix_power'
          : ping.kind === 'danger'
            ? 'evade_anomaly'
            : ping.kind === 'regroup'
              ? 'escort_player'
              : 'escort_player';
      this.ai.setSquadDirective(directive);
      this.ai.setTacticalPingTarget({
        x: ping.x,
        z: ping.z,
        kind: ping.kind,
        label: ping.label,
        expiresAt: ping.expiresAt,
      });
      const lead = this.ai.bots.find((b) => b.status === 'alive');
      if (lead) {
        const dist = Math.round(Math.hypot(lead.vehicle.position.x - px, lead.vehicle.position.z - pz));
        const ackLine =
          ping.kind === 'objective'
            ? `Copy ${calloutMeta.callout} on ${ping.label} — moving to energize grid!`
            : ping.kind === 'danger'
              ? `Copy ${calloutMeta.callout}! Giving ${ping.label} wide clearance!`
              : ping.kind === 'breach'
                ? `Copy ${calloutMeta.callout} — stacking up to guard ${ping.label}!`
                : `Copy ${calloutMeta.callout} — rallying to your ping!`;
        this.callbacks.onBotChat(lead.name, ackLine, dist, lead.psych.emotionTier);
      }
    }

    this.callbacks.onTacticalPing?.(ping);
    this.setBanner(`3D Ping [${calloutMeta.shortLabel}]: ${ping.label}`);
    this.emitHud();
    return ping;
  }

  public receiveRemotePing(ping: TacticalPing) {
    if (this.phase !== 'playing') return;
    const nowMs = Date.now();
    const normalized: TacticalPing = {
      ...ping,
      createdAt: nowMs,
      expiresAt: nowMs + PING_LIFETIME_SEC * 1000,
    };
    this.activePings = [...this.activePings.filter((p) => p.id !== normalized.id).slice(-5), normalized];
    this.spawnPingVisual(normalized);
    this.audio.playTacticalPing(normalized.kind);
    const calloutMeta = TACTICAL_PING_CALLOUTS[normalized.kind] ?? TACTICAL_PING_CALLOUTS.regroup;
    this.setBanner(`${normalized.senderName} [${calloutMeta.shortLabel}]: ${normalized.label}`);
    this.emitHud();
  }

  public throwSteelBolt(): boolean {
    if (this.phase !== 'playing' || this.stealth.hidingLockerId || this.activeMinigame) return false;
    if (this.boltCooldownSec > 0) return false;
    this.boltCooldownSec = BOLT_COOLDOWN_SEC;

    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;
    const py = this.physics.playerBody.position.y + 0.95;

    const dirX = -Math.sin(this.yaw) * Math.cos(this.pitch);
    const dirY = Math.sin(this.pitch) + 0.24;
    const dirZ = -Math.cos(this.yaw) * Math.cos(this.pitch);

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.35 }),
    );
    mesh.position.set(px + dirX * 0.6, py, pz + dirZ * 0.6);
    this.scene.add(mesh);

    this.thrownBolts.push({
      mesh,
      pos: mesh.position.clone(),
      vel: new THREE.Vector3(dirX * 15.5, dirY * 8.2, dirZ * 15.5),
      life: 2.2,
    });
    this.audio.playFlashlightClick();
    this.emitHud();
    return true;
  }

  public completeMinigame(): boolean {
    const mg = this.activeMinigame;
    if (!mg) return false;
    this.activeMinigame = null;

    if (mg.kind === 'breaker') {
      const idx = mg.breakerIndex;
      if (!this.breakers[idx]) {
        this.breakers[idx] = true;
        this.syncBreakersVisual();
        this.audio.playBreakerSwitch();
        this.callbacks.onBreakerRepaired?.(idx);
        const bp = this.breakerPositions[idx];
        if (bp) {
          this.blackBox = {
            ...this.blackBox,
            events: [
              ...this.blackBox.events,
              { t: Math.round(this.elapsedSec), x: Math.round(bp.x), z: Math.round(bp.z), kind: 'breaker', label: `Breaker #${idx + 1}` },
            ],
          };
        }
        const count = this.breakers.filter(Boolean).length;
        this.setBanner(
          count === 3
            ? 'All Sector 4 power breakers online! Extraction grid & indoor lighting energized.'
            : `Power Breaker #${idx + 1} synchronized (${count}/3 online) — indoor sector lights online.`,
        );
        this.handleBreakerEscalation(count);
      }
      this.emitHud();
      return true;
    }

    if (mg.kind === 'safe') {
      const safe = this.vaultSafes.find((s) => s.id === mg.safeId);
      if (safe && !safe.opened) {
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
        this.gasMask = { ...this.gasMask, spareFilters: this.gasMask.spareFilters + 1 };
        gained.push('+1 GP-5 Filter');
        this.gearWear = applyToolBreachWear(
          this.gearWear,
          this.unlockedUpgrades.includes('gear_reinforced_seals'),
          20,
        );
        this.audio.playSafeBreach();
        this.setBanner(`Cracked ${safe.label}: ${gained.join(', ')}`);
      }
      this.emitHud();
      return true;
    }
    return false;
  }

  public cancelMinigame() {
    if (!this.activeMinigame) return;
    this.activeMinigame = null;
    this.setBanner('Stepped away from terminal.');
    this.emitHud();
  }

  public throwFlare(): boolean {
    if (this.phase !== 'playing') return false;
    if (this.tactical.flares <= 0) {
      this.setBanner('No Lure Flares left — craft more at the Sector 4 Workshop.');
      this.emitHud();
      return false;
    }
    this.tactical = { ...this.tactical, flares: this.tactical.flares - 1 };
    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;
    const tx = px - Math.sin(this.yaw) * 4.2;
    const tz = pz - Math.cos(this.yaw) * 4.2;
    const ty = this.terrain3d.storage.getHeightAt(tx, tz);

    const group = new THREE.Group();
    group.position.set(tx, ty + 0.08, tz);
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0xff3b1f, emissiveIntensity: 3.2 }),
    );
    stick.rotation.z = Math.PI / 2;
    group.add(stick);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5a2b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);

    const light = new THREE.PointLight(0xff5226, 11, 20, 1.5);
    light.position.y = 0.45;
    group.add(light);

    this.adaptiveAi = recordPlayerHabit(this.adaptiveAi, 'flare_throw');
    const adaptMods = computeAdaptiveModifiers(this.adaptiveAi);
    const flareDur = Math.round(FLARE_DURATION_SEC * adaptMods.flareDurationMult);
    this.scene.add(group);
    this.activeLures.push({
      id: `flare_${Date.now()}`,
      kind: 'flare',
      x: tx,
      z: tz,
      radius: FLARE_LURE_RADIUS,
      timeLeft: flareDur,
      group,
      light,
      ringMat,
      chirpAcc: 0,
    });
    this.audio.playRadioChirp();
    this.setBanner(
      adaptMods.flankOnFlare
        ? `Magnesium Flare deployed (${flareDur}s — Stalker adapting to flares!)`
        : `Magnesium Flare deployed (${flareDur}s) — luring anomalies within ${FLARE_LURE_RADIUS}m!`,
    );
    this.emitHud();
    return true;
  }

  public deployAcousticDecoy(): boolean {
    if (this.phase !== 'playing') return false;
    if (this.tactical.decoys <= 0) {
      this.setBanner('No Acoustic Decoys left — craft more at the Sector 4 Workshop.');
      this.emitHud();
      return false;
    }
    this.tactical = { ...this.tactical, decoys: this.tactical.decoys - 1 };
    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;
    const tx = px - Math.sin(this.yaw) * 2.4;
    const tz = pz - Math.cos(this.yaw) * 2.4;
    const ty = this.terrain3d.storage.getHeightAt(tx, tz);

    const group = new THREE.Group();
    group.position.set(tx, ty + 0.16, tz);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x10b981, emissiveIntensity: 1.4 }),
    );
    group.add(body);
    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x34d399, emissiveIntensity: 2.0 }),
    );
    ant.position.y = 0.36;
    group.add(ant);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.1;
    group.add(ring);

    const light = new THREE.PointLight(0x34d399, 6, 12, 1.8);
    light.position.y = 0.5;
    group.add(light);

    this.scene.add(group);
    this.activeLures.push({
      id: `decoy_${Date.now()}`,
      kind: 'decoy',
      x: tx,
      z: tz,
      radius: DECOY_LURE_RADIUS,
      timeLeft: DECOY_DURATION_SEC,
      group,
      light,
      ringMat,
      chirpAcc: 0,
    });
    this.audio.playRadioChirp();
    this.setBanner(`Acoustic Decoy broadcasting (${DECOY_DURATION_SEC}s) — drawing anomalies within ${DECOY_LURE_RADIUS}m!`);
    this.emitHud();
    return true;
  }

  public weldNearbyDoor(): boolean {
    if (this.phase !== 'playing') return false;
    if (this.tactical.doorWelders <= 0) {
      this.setBanner('No Door Welders left — craft Arc Door Welders at the Workshop.');
      this.emitHud();
      return false;
    }
    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;
    let bestDoor: InteractiveDoorObject | null = null;
    let bestDist = 4.6;
    for (const door of this.doors) {
      if (door.isOpen) continue;
      const d = Math.hypot(door.hingeWorldPos.x - px, door.hingeWorldPos.z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestDoor = door;
      }
    }
    if (!bestDoor) {
      this.setBanner('Close a steel door and stand next to it to weld it shut.');
      this.emitHud();
      return false;
    }

    const existing = this.doorWelds.get(bestDoor.id);
    if (existing && existing.strength >= DOOR_WELD_STRENGTH) {
      this.setBanner(`${bestDoor.buildingName} Steel Door is already fully welded (${DOOR_WELD_STRENGTH} hits).`);
      this.emitHud();
      return false;
    }

    this.tactical = { ...this.tactical, doorWelders: this.tactical.doorWelders - 1 };
    if (existing) {
      existing.weldGroup.parent?.remove(existing.weldGroup);
    }

    const weldGroup = new THREE.Group();
    const barMats: THREE.MeshStandardMaterial[] = [];
    const barGeo = new THREE.BoxGeometry(bestDoor.leafWidth * 0.85, 0.08, bestDoor.leafThickness + 0.09);
    for (let i = 0; i < DOOR_WELD_STRENGTH; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff922b,
        emissive: 0xff6b00,
        emissiveIntensity: 2.2,
        roughness: 0.4,
        metalness: 0.7,
      });
      barMats.push(mat);
      const bar = new THREE.Mesh(barGeo, mat);
      bar.position.set(bestDoor.leafCenterOffsetX, 0.45 + i * 0.48, 0);
      weldGroup.add(bar);
    }
    bestDoor.pivot.add(weldGroup);
    this.doorWelds.set(bestDoor.id, { strength: DOOR_WELD_STRENGTH, weldGroup, barMats });
    this.adaptiveAi = recordPlayerHabit(this.adaptiveAi, 'door_weld');
    bestDoor.lampMat.color.setHex(0xff922b);
    bestDoor.lampMat.emissive.setHex(0xff6b00);
    this.audio.playSafeBreach();
    this.setBanner(`Welded ${bestDoor.buildingName} Steel Door shut (${DOOR_WELD_STRENGTH} heavy slams required to breach)!`);
    this.emitHud();
    return true;
  }

  private clearDoorWeld(doorId: string) {
    const weld = this.doorWelds.get(doorId);
    if (weld) {
      weld.weldGroup.parent?.remove(weld.weldGroup);
      this.doorWelds.delete(doorId);
    }
  }

  private handleBreakerEscalation(count: number) {
    if (count >= 1 && !this.triggeredPackAwake) {
      this.triggeredPackAwake = true;
      this.audio.playCreatureScreech();
      this.triggerPaBroadcast(PA_BROADCAST_LINES.phase_1, 'escalation');
      this.callbacks.onSystemChat?.('PHASE I: Breaker #1 energized — the Sector 4 anomaly pack is now awake and hunting faster!');
    }
    if (count >= 2 && !this.triggeredSurge) {
      this.triggeredSurge = true;
      this.surgeTimeLeft = BLACKOUT_SURGE_DURATION_SEC;
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.5);
      this.audio.playCreatureScreech();
      this.triggerPaBroadcast(PA_BROADCAST_LINES.phase_2, 'escalation');
      this.setBanner(`PHASE II: BLACKOUT SURGE (${BLACKOUT_SURGE_DURATION_SEC}s) — Floodlights overloading! Anomalies sprinting!`);
      this.callbacks.onSystemChat?.('PHASE II: BLACKOUT SURGE! Take cover or throw a Flare until the grid stabilizes!');
    }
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
    if (this.phase !== 'playing') return;

    if (this.stealth.hidingLockerId) {
      const locker = HIDING_LOCKERS.find((l) => l.id === this.stealth.hidingLockerId);
      this.stealth = {
        ...this.stealth,
        hidingLockerId: null,
        holdingBreath: false,
      };
      if (locker) {
        const gy = this.terrain3d.storage.getHeightAt(locker.exitX, locker.exitZ);
        this.physics.teleportPlayer(locker.exitX, gy + 0.56, locker.exitZ);
      }
      this.audio.playDoorToggle(true);
      this.setBanner('Stepped out of Hiding Locker.');
      this.emitHud();
      return;
    }

    if (!this.interactTargetId) return;

    if (this.interactTargetId.startsWith('locker_')) {
      const locker = HIDING_LOCKERS.find((l) => l.id === this.interactTargetId);
      if (locker) {
        const stash = this.lockerStashes.find((s) => s.lockerId === locker.id && !s.looted);
        if (stash) {
          stash.looted = true;
          const res = pickupLockerStash(this.arsenal, stash);
          this.arsenal = res.nextArsenal;
          const ln = this.lockerNodes.find((n) => n.spec.id === locker.id);
          if (ln) {
            ln.doorOpenTimer = 2.4;
            if (ln.gunProp) ln.gunProp.visible = false;
            ln.badgeMat.color.setHex(0x34d399);
            ln.badgeMat.emissive.setHex(0x10b981);
            ln.badgeMat.emissiveIntensity = 1.4;
          }
          this.audio.playDoorToggle(true);
          this.audio.playPickup();
          const spec = FIREARM_SPECS[stash.weaponId];
          this.setBanner(
            res.pickedUpNewGun
              ? `LOCKER ARMORY: Found ${spec.name} (${stash.magAmmo}/${stash.reserveAmmo} ${spec.caliber}) — Left-Click or [Space] to shoot mutants!`
              : `LOCKER AMMO: Collected +${res.totalRoundsAdded} ${spec.caliber} rounds for ${spec.name}!`,
          );
          this.emitHud();
          return;
        }

        this.stealth = {
          ...this.stealth,
          hidingLockerId: locker.id,
          crouched: false,
          holdingBreath: false,
        };
        this.flashlightOn = false;
        this.yaw = locker.facingYaw;
        this.pitch = 0;
        this.audio.playDoorToggle(false);
        this.adaptiveAi = recordPlayerHabit(this.adaptiveAi, 'locker_hide');
        this.blackBox = {
          ...this.blackBox,
          lockerHides: this.blackBox.lockerHides + 1,
          events: [
            ...this.blackBox.events,
            { t: Math.round(this.elapsedSec), x: Math.round(locker.x), z: Math.round(locker.z), kind: 'locker', label: locker.buildingName },
          ],
        };
        this.setBanner(
          this.adaptiveAi.lockerSuspicion >= 45
            ? `Hidden inside ${locker.buildingName} Locker — WARNING: Stalker is sweeping lockers!`
            : `Hidden inside ${locker.buildingName} Locker — Hold [Shift] to hold breath, [E] to exit.`,
        );
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId === 'security_desk') {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.heldKeys.clear();
      this.audio.playRadioChirp();
      this.callbacks.onToggleCctv?.();
      return;
    }

    if (this.interactTargetId.startsWith('contraband_')) {
      const coreId = this.interactTargetId.replace('contraband_', '');
      const node = this.contrabandNodes.find((c) => c.id === coreId);
      if (node && !node.taken) {
        node.taken = true;
        node.group.visible = false;
        this.contrabandCount += 1;
        this.audio.playPickup();
        this.audio.playCraft();
        this.setBanner(
          `CONTRABAND RECOVERED: ${node.label} (+120 CR on Extraction · +6kg Carry Weight)!`,
        );
        this.callbacks.onSystemChat?.(
          `Secured Contraband Core [${node.label}] (${this.contrabandCount}/${CONTRABAND_CORE_SPECS.length}). Heavy load increases stamina drain.`,
        );
        this.emitHud();
      }
      return;
    }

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
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        this.heldKeys.clear();
        const seed = Math.floor(this.elapsedSec * 100) + idx * 37 + 11;
        this.activeMinigame = createBreakerMinigame(idx, this.operatorClass, seed);
        this.audio.playRadioChirp();
        this.setBanner(`Power Breaker #${idx + 1}: Match the Voltage Relay sequence (World remains LIVE!).`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('door_')) {
      const door = this.doors.find((d) => d.id === this.interactTargetId);
      if (door) {
        if (!door.isOpen && this.doorWelds.has(door.id)) {
          this.clearDoorWeld(door.id);
        }
        door.isOpen = !door.isOpen;
        door.lampMat.color.setHex(door.isOpen ? 0x46c97d : 0xe6a12e);
        door.lampMat.emissive.setHex(door.isOpen ? 0x2ea660 : 0xc97b14);
        this.audio.playDoorToggle(door.isOpen);
        this.setBanner(door.isOpen ? `Opened ${door.buildingName} Steel Door` : `Closed ${door.buildingName} Steel Door`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('lore_')) {
      const node = this.loreNodes.find((l) => l.id === this.interactTargetId);
      if (node && !node.taken) {
        node.taken = true;
        node.group.visible = false;
        this.loreFoundInRun += 1;
        this.audio.playRadioChirp();
        this.audio.playPickup();
        const entry = getLoreEntryById(node.id);
        this.setBanner(`Recovered ${node.code}: "${node.title}" (Added to Lore Archive)`);
        if (entry) {
          this.callbacks.onSystemChat?.(`${entry.code} (${entry.author}): "${entry.transcript}"`);
        }
        this.callbacks.onLoreCollected?.(node.id);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId.startsWith('artifact_')) {
      const artId = this.interactTargetId.replace('artifact_', '') as ZoneArtifactId;
      const node = this.artifactNodes.find((a) => a.id === artId);
      if (node && !node.taken) {
        node.taken = true;
        node.group.visible = false;
        const spec = ZONE_ARTIFACTS[artId];
        if (!this.ownedArtifacts.includes(artId)) {
          this.ownedArtifacts = [...this.ownedArtifacts, artId];
        }
        let equipNote = 'Belt full (2/2) — click in HUD to swap.';
        if (this.equippedArtifacts.length < 2 && !this.equippedArtifacts.includes(artId)) {
          this.equippedArtifacts = [...this.equippedArtifacts, artId];
          equipNote = 'Auto-equipped to belt!';
        }
        this.audio.playArtifactPickup();
        this.setBanner(`ARTIFACT RECOVERED: ${spec.name} (${spec.perkText} · ${spec.drawbackText}) — ${equipNote}`);
        this.callbacks.onSystemChat?.(`Recovered Zone Artifact [${spec.name}]: ${spec.perkText} (${spec.drawbackText}).`);
        this.emitHud();
      }
      return;
    }

    if (this.interactTargetId === 'mi8_supply_drop') {
      if (this.supplyDropNode && this.supplyDropNode.landed && !this.supplyDropNode.looted) {
        this.supplyDropNode.looted = true;
        this.supplyDropNode.smokeColumn.visible = false;
        this.supplyDropNode.crateGroup.scale.set(0.92, 0.72, 0.92);
        this.radio = { ...this.radio, supplyDropLooted: true };
        this.vitals = {
          ...this.vitals,
          firstAidKits: this.vitals.firstAidKits + 2,
          antiRadMeds: this.vitals.antiRadMeds + 2,
        };
        this.gasMask = {
          ...this.gasMask,
          spareFilters: this.gasMask.spareFilters + 2,
        };
        this.tactical = {
          ...this.tactical,
          doorWelders: this.tactical.doorWelders + 2,
          flares: this.tactical.flares + 1,
        };
        this.inventory.steel_plate = (this.inventory.steel_plate ?? 0) + 2;
        this.audio.playPickup();
        this.audio.playCraft();
        const msg = 'MI-8 SUPPLY CRATE LOOTED: +2 First-Aid, +2 Anti-Rad, +2 GP-5 Filters, +2 Door Welders, +1 Flare, +2 Steel!';
        this.setBanner(msg);
        this.callbacks.onSystemChat?.(msg);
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
        this.gearWear = applyToolBreachWear(
          this.gearWear,
          this.unlockedUpgrades.includes('gear_reinforced_seals'),
          14,
        );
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
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        this.heldKeys.clear();
        const seed = Math.floor(this.elapsedSec * 73) + safe.id.length * 19;
        this.activeMinigame = createSafeMinigame(safe.id, safe.label, seed);
        this.audio.playRadioChirp();
        this.setBanner(`Cracking ${safe.label} — align the 3 vault tumblers (World remains LIVE!).`);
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
        if (this.holdout?.active) {
          this.setBanner(
            `Extraction Holdout in progress (${Math.ceil(this.holdout.remainingSec)}s) — defend the perimeter!`,
          );
          this.emitHud();
        } else {
          const diffCfg = DIFFICULTY_CONFIGS[this.runConfig.difficulty] ?? DIFFICULTY_CONFIGS.standard;
          const gridFx = computeGridPowerEffects(this.gridPowerMode, this.breakers.filter(Boolean).length);
          const holdSec = Math.max(12, Math.round(diffCfg.holdoutDurationSec * gridFx.holdoutDurationMult));
          const holdLabel =
            this.escapeMode === 'helicopter'
              ? 'Mi-8 Turbine Spin-Up'
              : this.escapeMode === 'railway'
                ? 'Thermite Blast Door Burn'
                : 'KAMAZ Shielded Engine Warm-Up';
          this.holdout = {
            active: true,
            remainingSec: holdSec,
            totalSec: holdSec,
            label: holdLabel,
          };
          this.audio.playBreakerSwitch();
          this.audio.playCreatureScreech();
          this.triggerPaBroadcast(PA_BROADCAST_LINES.phase_3, 'escalation');
          this.cameraTrauma = Math.max(this.cameraTrauma, 0.45);
          this.setBanner(
            `PHASE III: ${holdLabel} (${holdSec}s${gridFx.holdoutDurationMult < 1 ? ' OVERCHARGED' : ''}) — Anomalies converging! Survive until launch!`,
          );
          this.callbacks.onSystemChat?.(
            `EXTRACTION HOLDOUT STARTED (${holdSec}s): Anomalies are converging on ${ESCAPE_MODE_INFO[this.escapeMode].zoneName}! Use Flares/Decoys or hold cover!`,
          );
          this.emitHud();
        }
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
    this.breakerBeaconMeshes.forEach((beam, i) => {
      beam.visible = !this.breakers[i];
    });
    const powered = this.breakers.filter(Boolean).length;
    const gridFx = computeGridPowerEffects(this.gridPowerMode, powered);
    this.floodlights.forEach((fl, i) => {
      const active = i === 0 || powered >= i;
      fl.bulbMat.emissiveIntensity = active ? 2.4 * gridFx.floodlightBoost : 0.25;
      if (fl.light) fl.light.intensity = active ? 16 * gridFx.floodlightBoost : 2.5;
    });
    for (const fx of this.indoorFixtures) {
      const lit = this.breakers[fx.breakerIndex];
      if (lit && fx.ignitedAtSec === null) {
        fx.ignitedAtSec = this.elapsedSec;
      } else if (!lit) {
        fx.ignitedAtSec = null;
      }
      const flicker = lit ? computeFluorescentBallastFlicker(this.elapsedSec, fx.ignitedAtSec, fx.phase) : 0;
      fx.bulbMat.emissiveIntensity = lit ? 2.25 * flicker : 0.05;
      if (fx.light) fx.light.intensity = lit ? fx.baseIntensity * flicker : 0;
    }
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

  public positionAtLockerForTest(lockerId = 'locker_workshop') {
    const locker = HIDING_LOCKERS.find((l) => l.id === lockerId) ?? HIDING_LOCKERS[0];
    if (!locker) return;
    const gy = this.terrain3d.storage.getHeightAt(locker.exitX, locker.exitZ);
    this.physics.teleportPlayer(locker.exitX, gy + 0.56, locker.exitZ);
    this.yaw = Math.atan2(-(locker.x - locker.exitX), -(locker.z - locker.exitZ));
    this.pitch = -0.05;
    this.emitHud();
  }

  public selectFirearm(weaponId: import('../types').FirearmId | null) {
    if (this.phase !== 'playing') return;
    this.arsenal = equipFirearm(this.arsenal, weaponId);
    if (weaponId) {
      this.audio.playRadioChirp();
      this.setBanner(`Equipped ${FIREARM_SPECS[weaponId].name} (${FIREARM_SPECS[weaponId].caliber}).`);
    }
    this.emitHud();
  }

  public cycleFirearm(delta = 1) {
    if (this.phase !== 'playing') return;
    const prev = this.arsenal.equippedId;
    this.arsenal = cycleEquippedFirearm(this.arsenal, delta);
    if (this.arsenal.equippedId && this.arsenal.equippedId !== prev) {
      this.audio.playRadioChirp();
      this.setBanner(`Switched weapon: ${FIREARM_SPECS[this.arsenal.equippedId].name}`);
      this.emitHud();
    }
  }

  public reloadEquippedWeapon(): boolean {
    if (this.phase !== 'playing') return false;
    const res = startReload(this.arsenal);
    if (!res.started) return false;
    this.arsenal = res.nextArsenal;
    this.audio.playGunReload();
    const spec = this.arsenal.equippedId ? FIREARM_SPECS[this.arsenal.equippedId] : null;
    if (spec) {
      this.setBanner(`Reloading ${spec.name}...`);
    }
    this.emitHud();
    return true;
  }

  public fireEquippedWeapon(): boolean {
    if (this.phase !== 'playing' || this.activeMinigame || this.stealth.hidingLockerId) return false;
    if (this.vitals.status === 'injured') {
      this.setBanner('Too injured to fire — heal with [1] or wait for squad revive!');
      return false;
    }
    const check = canFireEquipped(this.arsenal);
    if (!check.ok) {
      if (check.reason === 'empty') {
        this.audio.playDryFire();
        const rel = startReload(this.arsenal);
        if (rel.started) {
          this.arsenal = rel.nextArsenal;
          this.audio.playGunReload();
          this.setBanner('Magazine empty — reloading automatically...');
        } else {
          this.setBanner('CLICK! Out of ammunition — search Steel Lockers for more!');
        }
        this.emitHud();
      }
      return false;
    }

    const shot = consumeShotAmmo(this.arsenal);
    if (!shot.spec) return false;
    this.arsenal = shot.nextArsenal;
    const spec = shot.spec;

    // Recoil, muzzle flash, audio, and loud survival-horror acoustic spike
    this.weaponRecoil = Math.min(1.4, this.weaponRecoil + 0.95);
    this.muzzleFlashTimer = 0.065;
    this.pitch = Math.min(1.1, this.pitch + spec.recoilPitch);
    this.recentImpulseNoise = Math.max(this.recentImpulseNoise, spec.noiseDb);
    this.audio.playGunshot(spec.id);

    // Compute camera ray origin & forward vector
    const origin = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    // Determine muzzle world origin for visual tracer
    const muzzleWorld = origin.clone().addScaledVector(dir, 0.7);
    if (this.weaponRig && this.cameraMode === 'first_person') {
      this.weaponRig.muzzleAnchor.getWorldPosition(muzzleWorld);
    }

    // Reuse prebuilt solid building + closed-door vision occluders so bullets never pierce concrete walls
    const wallOccluders = this.visionOccludersScratch;

    // Check ray against all living mutants (generous torso + head hit cylinder for crisp FPS feel)
    type SleeperNodeRef = ChernobylEngine['sleeperNodes'][number];
    let bestHit:
      | { kind: 'mutant'; creature: CreatureAgent; dist: number; point: THREE.Vector3; isCrit: boolean }
      | { kind: 'sleeper'; sleeper: SleeperNodeRef; dist: number; point: THREE.Vector3 }
      | { kind: 'phantom'; dist: number; point: THREE.Vector3 }
      | null = null;

    for (const c of this.ai.creatures) {
      if (c.dead) continue;
      const gy = this.terrain3d.storage.getHeightAt(c.vehicle.position.x, c.vehicle.position.z);
      const height = c.archetype === 'flayed_goliath' ? 2.5 : c.archetype === 'crawler' ? 1.25 : 2.05;
      const radius = c.archetype === 'flayed_goliath' ? 1.15 : 0.85;
      const center = new THREE.Vector3(c.vehicle.position.x, gy + height * 0.55, c.vehicle.position.z);
      const toCenter = center.clone().sub(origin);
      const proj = toCenter.dot(dir);
      if (proj < 0.4 || proj > spec.rangeMeters) continue;

      const closestPt = origin.clone().addScaledVector(dir, proj);
      const dx = closestPt.x - c.vehicle.position.x;
      const dz = closestPt.z - c.vehicle.position.z;
      const horizDist = Math.hypot(dx, dz);
      const vertOk = closestPt.y >= gy - 0.15 && closestPt.y <= gy + height + 0.35;
      if (horizDist <= radius && vertOk) {
        if (wallOccluders.length > 0 && !hasCreatureLineOfSight(origin.x, origin.z, c.vehicle.position.x, c.vehicle.position.z, wallOccluders)) {
          continue;
        }
        if (!bestHit || proj < bestHit.dist) {
          const isCrit = closestPt.y >= gy + height * 0.72;
          bestHit = { kind: 'mutant', creature: c, dist: proj, point: closestPt, isCrit };
        }
      }
    }

    // Also allow shooting Dormant/Awake Sleeper Nests!
    for (const s of this.sleeperNodes) {
      const shp = this.sleeperHp.get(s.id) ?? 0;
      if (shp <= 0 || !s.group.visible) continue;
      const gy = this.terrain3d.storage.getHeightAt(s.x, s.z);
      const center = new THREE.Vector3(s.x, gy + 0.85, s.z);
      const toCenter = center.clone().sub(origin);
      const proj = toCenter.dot(dir);
      if (proj < 0.4 || proj > spec.rangeMeters) continue;
      const closestPt = origin.clone().addScaledVector(dir, proj);
      if (closestPt.distanceTo(center) <= 1.05 && (!bestHit || proj < bestHit.dist)) {
        bestHit = { kind: 'sleeper', sleeper: s, dist: proj, point: closestPt };
      }
    }

    // Also allow shooting Psy-Emission Phantom Stalker to banish it!
    if (this.phantomNode?.active) {
      const gy = this.terrain3d.storage.getHeightAt(this.phantomNode.x, this.phantomNode.z);
      const center = new THREE.Vector3(this.phantomNode.x, gy + 1.15, this.phantomNode.z);
      const proj = center.clone().sub(origin).dot(dir);
      if (proj >= 0.4 && proj <= spec.rangeMeters) {
        const closestPt = origin.clone().addScaledVector(dir, proj);
        if (closestPt.distanceTo(center) <= 0.95 && (!bestHit || proj < bestHit.dist)) {
          bestHit = { kind: 'phantom', dist: proj, point: closestPt };
        }
      }
    }

    // Spawn bright golden ballistic tracer
    const endPoint = bestHit ? bestHit.point.clone() : origin.clone().addScaledVector(dir, Math.min(spec.rangeMeters, 38));
    const tracerGeo = new THREE.BufferGeometry().setFromPoints([muzzleWorld, endPoint]);
    const tracerMat = new THREE.LineBasicMaterial({
      color: bestHit ? 0xff9b42 : 0xffe49e,
      transparent: true,
      opacity: 0.92,
    });
    const tracerLine = new THREE.Line(tracerGeo, tracerMat);
    this.scene.add(tracerLine);
    this.tracers.push({ line: tracerLine, mat: tracerMat, life: 0.09, maxLife: 0.09 });

    // Alert nearby surviving mutants to the gunshot noise
    for (const other of this.ai.creatures) {
      if (other.dead) continue;
      const od = Math.hypot(other.vehicle.position.x - origin.x, other.vehicle.position.z - origin.z);
      if (od < 52 && other.state === 'patrol') {
        other.state = 'investigate';
        other.lastSeenX = origin.x;
        other.lastSeenZ = origin.z;
        other.targetX = origin.x;
        other.targetZ = origin.z;
        other.searchPhase = 'moving_to_last_seen';
        other.moveToLastSeenTimer = 9;
      }
    }

    // Resolve hit outcome
    if (bestHit?.kind === 'mutant') {
      const c = bestHit.creature;
      const dmg = computeShotDamage(spec.id, bestHit.dist, bestHit.isCrit);
      const res = applyMutantDamage(c.hp, dmg);
      c.hp = res.nextHp;
      c.staggerTimer = Math.max(c.staggerTimer, spec.staggerSec);
      this.audio.playMutantHit(res.killed);

      if (res.killed) {
        c.dead = true;
        c.state = 'patrol';
        c.vehicle.velocity.set(0, 0, 0);
        c.windupProgress = 0;
        // Move Jolt physics body out of walkable space while leaving the fallen 3D corpse visually at kill site
        this.physics.teleportCreature(c.id, -220, -220);
        this.arsenal = {
          ...this.arsenal,
          mutantsKilled: this.arsenal.mutantsKilled + 1,
          hitMarkerKind: 'kill',
          hitMarkerTimerSec: 0.45,
          lastTargetName: `${c.name} [ELIMINATED]`,
          lastTargetHpPct: 0,
        };
        const remaining = this.ai.creatures.filter((m) => !m.dead).length;
        this.setBanner(
          remaining === 0
            ? `MUTANT KILLED: ${c.name} eliminated! All Sector 4 Stalker mutants neutralized (+45 CR)!`
            : `MUTANT KILLED: ${c.name} eliminated (+45 CR) · ${remaining} mutant(s) remain in Sector 4!`,
        );
      } else {
        // Wounded mutant immediately locks onto shooter!
        c.lastSeenX = origin.x;
        c.lastSeenZ = origin.z;
        c.targetX = origin.x;
        c.targetZ = origin.z;
        const hpPct = Math.max(1, Math.round((c.hp / Math.max(1, c.maxHp)) * 100));
        this.arsenal = {
          ...this.arsenal,
          hitMarkerKind: bestHit.isCrit ? 'crit' : 'hit',
          hitMarkerTimerSec: 0.24,
          lastTargetName: bestHit.isCrit ? `${c.name} (CRIT)` : c.name,
          lastTargetHpPct: hpPct,
        };
      }
    } else if (bestHit?.kind === 'sleeper') {
      const s = bestHit.sleeper;
      const dmg = computeShotDamage(spec.id, bestHit.dist, false);
      const prev = this.sleeperHp.get(s.id) ?? SLEEPER_NEST_MAX_HP;
      const next = Math.max(0, prev - dmg);
      this.sleeperHp.set(s.id, next);
      this.audio.playMutantHit(next <= 0);
      if (next <= 0) {
        s.awake = false;
        s.group.visible = false;
        this.arsenal = {
          ...this.arsenal,
          mutantsKilled: this.arsenal.mutantsKilled + 1,
          hitMarkerKind: 'kill',
          hitMarkerTimerSec: 0.4,
          lastTargetName: `${s.label} [DESTROYED]`,
          lastTargetHpPct: 0,
        };
        this.setBanner(`SLEEPER NEST DESTROYED: ${s.label} neutralized (+45 CR)!`);
      } else {
        s.awake = true;
        this.arsenal = {
          ...this.arsenal,
          hitMarkerKind: 'hit',
          hitMarkerTimerSec: 0.22,
          lastTargetName: s.label,
          lastTargetHpPct: Math.max(1, Math.round((next / SLEEPER_NEST_MAX_HP) * 100)),
        };
      }
    } else if (bestHit?.kind === 'phantom' && this.phantomNode) {
      this.phantomNode.active = false;
      this.phantomNode.group.visible = false;
      this.phantomNode.respawnCooldown = 26;
      this.audio.playPhantomVanish();
      this.arsenal = {
        ...this.arsenal,
        hitMarkerKind: 'kill',
        hitMarkerTimerSec: 0.32,
        lastTargetName: 'Psy-Phantom [BANISHED]',
        lastTargetHpPct: 0,
      };
      this.setBanner('Psy-Phantom shattered by gunfire!');
    }

    this.emitHud();
    return true;
  }

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (e.button === 1) {
      e.preventDefault();
      this.dropTacticalPing('You');
      return;
    }
    if (e.button === 0) {
      if (this.isPointerLocked && this.arsenal.equippedId) {
        this.fireEquippedWeapon();
        return;
      }
      this.isDraggingLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.mouseDownX = e.clientX;
      this.mouseDownY = e.clientY;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    const wasDragging = this.isDraggingLook;
    this.isDraggingLook = false;
    if (
      wasDragging &&
      !this.isPointerLocked &&
      e.button === 0 &&
      this.phase === 'playing' &&
      this.arsenal.equippedId &&
      Math.hypot(e.clientX - this.mouseDownX, e.clientY - this.mouseDownY) < 6
    ) {
      this.fireEquippedWeapon();
    }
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

    if (code === 'Escape' && this.activeMinigame) {
      this.cancelMinigame();
      return;
    }
    if (this.activeMinigame) return;

    if (code === 'KeyE') {
      this.performInteract();
    } else if (code === 'Space' && this.arsenal.equippedId) {
      e.preventDefault();
      this.fireEquippedWeapon();
    } else if (code === 'KeyF') {
      this.toggleFlashlight();
    } else if (code === 'KeyR') {
      if (!this.reloadEquippedWeapon()) {
        this.crankDynamoFlashlight();
      }
    } else if (code === 'Digit8') {
      this.cycleFirearm(1);
    } else if (code === 'KeyQ') {
      this.dropTacticalPing('You');
    } else if (code === 'KeyT') {
      this.toggleCameraMode();
    } else if (code === 'KeyV') {
      this.toggleGasMask();
    } else if (code === 'KeyB') {
      this.swapGasMaskFilter();
    } else if (code === 'KeyG') {
      this.throwSteelBolt();
    } else if (code === 'KeyC' || code === 'ControlLeft') {
      this.toggleCrouch();
    } else if (code === 'Digit1') {
      this.useFirstAidKit();
    } else if (code === 'Digit2') {
      this.useAntiRadMedicine();
    } else if (code === 'Digit3') {
      this.throwFlare();
    } else if (code === 'Digit4') {
      this.deployAcousticDecoy();
    } else if (code === 'Digit5') {
      this.weldNearbyDoor();
    } else if (code === 'Digit6') {
      this.usePsyBlock();
    } else if (code === 'Digit7') {
      this.useMaintenanceKit();
    } else if (code === 'KeyZ') {
      this.activateOperatorRig();
    } else if (code === 'KeyH') {
      this.toggleDetector();
    } else if (code === 'KeyX') {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.heldKeys.clear();
      this.callbacks.onToggleCctv?.();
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
    if (data.kind === 'lore_item') {
      const lore = this.loreNodes.find((l) => l.id === data.interactId);
      return Boolean(lore && !lore.taken);
    }
    if (data.kind === 'locked_box') {
      const box = this.chainedBoxes.find((b) => b.id === data.interactId);
      return Boolean(box && !box.opened);
    }
    if (data.kind === 'locked_safe') {
      const safe = this.vaultSafes.find((s) => s.id === data.interactId);
      return Boolean(safe && !safe.opened);
    }
    if (data.kind === 'zone_artifact') {
      const artId = data.interactId.replace('artifact_', '') as ZoneArtifactId;
      const node = this.artifactNodes.find((a) => a.id === artId);
      return Boolean(node && !node.taken);
    }
    if (data.kind === 'supply_drop') {
      return Boolean(this.supplyDropNode && this.supplyDropNode.landed && !this.supplyDropNode.looted);
    }
    if (data.kind === 'contraband') {
      const coreId = data.interactId.replace('contraband_', '');
      const node = this.contrabandNodes.find((c) => c.id === coreId);
      return Boolean(node && !node.taken);
    }
    return true;
  }

  private updateInteractRaycast() {
    this.nearbyPrompt = null;
    this.interactTargetId = null;

    if (this.stealth.hidingLockerId) {
      const locker = HIDING_LOCKERS.find((l) => l.id === this.stealth.hidingLockerId);
      this.nearbyPrompt = `[E] Exit ${locker?.buildingName ?? 'Steel'} Locker · Hold [Shift] Breath`;
      this.interactTargetId = this.stealth.hidingLockerId;
      return;
    }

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
    } else if (data.kind === 'security_desk') {
      this.nearbyPrompt = '[E] / [X] Access Pripyat CCTV Security Terminal';
      this.interactTargetId = 'security_desk';
    } else if (data.kind === 'contraband') {
      const coreId = data.interactId.replace('contraband_', '');
      const node = this.contrabandNodes.find((c) => c.id === coreId);
      if (node && !node.taken) {
        this.nearbyPrompt = `[E] Haul Contraband: ${node.label} (+120 CR · 6kg)`;
        this.interactTargetId = data.interactId;
      }
    } else if (data.kind === 'locker') {
      const locker = HIDING_LOCKERS.find((l) => l.id === data.interactId);
      if (locker) {
        const stash = this.lockerStashes.find((s) => s.lockerId === locker.id && !s.looted);
        this.nearbyPrompt = stash
          ? `[E] Open ${locker.buildingName} Locker — Grab ${stash.label}`
          : `[E] Hide Inside ${locker.buildingName} Locker`;
        this.interactTargetId = locker.id;
      }
    } else if (data.kind === 'door') {
      const door = this.doors.find((d) => d.id === data.interactId);
      if (door) {
        const weld = this.doorWelds.get(door.id);
        if (door.isOpen) {
          this.nearbyPrompt = `[E] Close ${door.buildingName} Door`;
        } else if (weld && weld.strength > 0) {
          this.nearbyPrompt = `[E] Unweld & Open ${door.buildingName} Door (Welded: ${weld.strength} hits)`;
        } else {
          this.nearbyPrompt =
            this.tactical.doorWelders > 0
              ? `[E] Open ${door.buildingName} Door · [5] Weld Shut`
              : `[E] Open ${door.buildingName} Door`;
        }
        this.interactTargetId = door.id;
      }
    } else if (data.kind === 'lore_item') {
      const lore = this.loreNodes.find((l) => l.id === data.interactId);
      if (lore && !lore.taken) {
        this.nearbyPrompt = `[E] Collect ${lore.code}: ${lore.title}`;
        this.interactTargetId = lore.id;
      }
    } else if (data.kind === 'zone_artifact') {
      const artId = data.interactId.replace('artifact_', '') as ZoneArtifactId;
      const node = this.artifactNodes.find((a) => a.id === artId);
      if (node && !node.taken) {
        const spec = ZONE_ARTIFACTS[artId];
        this.nearbyPrompt = `[E] Collect Artifact: ${spec.name} (${spec.perkText})`;
        this.interactTargetId = data.interactId;
      }
    } else if (data.kind === 'supply_drop') {
      if (this.supplyDropNode && this.supplyDropNode.landed && !this.supplyDropNode.looted) {
        this.nearbyPrompt = '[E] Loot Mi-8 Emergency Supply Crate';
        this.interactTargetId = 'mi8_supply_drop';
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
        if (this.holdout?.active) {
          this.nearbyPrompt = `${this.holdout.label} · ${Math.ceil(this.holdout.remainingSec)}s — DEFEND ZONE`;
        } else if (check.ready) {
          this.nearbyPrompt = `[E] Start Extraction Holdout — ${info.vehicleName}`;
        } else if (check.powerCount === 3 && check.partsCount + carryCount >= check.totalParts) {
          this.nearbyPrompt = `[E] Install Final Parts & Start Extraction — ${info.vehicleName}`;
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

    // Dynamic weather cycle every ~75s (locked to Graphite Ash Squall if Permanent Ash Blizzard mutator is active)
    if (!this.runConfig.mutators.includes('permanent_blizzard')) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 75;
        const nextIdx = (WEATHER_ORDER.indexOf(this.weather) + 1) % WEATHER_ORDER.length;
        this.setWeather(WEATHER_ORDER[nextIdx]);
      }
    }

    // Animate flickering diegetic emergency guide lights & workshop beacon
    for (const g of this.wayfindingGuideLights) {
      const flick = Math.sin(this.elapsedSec * 7.2 + g.phase) > -0.78 ? 1.85 : 0.35;
      g.mat.emissiveIntensity = flick;
    }
    if (this.workshopBeaconMat) {
      this.workshopBeaconMat.opacity = 0.11 + Math.sin(this.elapsedSec * 2.1) * 0.04;
    }

    // Tick Phase II Blackout Surge timer & floodlight flicker
    if (this.surgeTimeLeft > 0) {
      this.surgeTimeLeft = Math.max(0, this.surgeTimeLeft - dt);
      const surgeFlicker = Math.sin(this.elapsedSec * 31.0) > 0 ? 1.0 : 0.15;
      for (const fl of this.floodlights) {
        if (fl.light) fl.light.intensity = 14 * surgeFlicker;
      }
      if (this.surgeTimeLeft === 0) {
        this.syncBreakersVisual();
        this.setBanner('Blackout Surge subsided — stay sharp, the pack remains alerted.');
      }
    }

    // Tick Phase III Extraction Defense Holdout countdown!
    if (this.holdout?.active) {
      this.holdout = {
        ...this.holdout,
        remainingSec: Math.max(0, this.holdout.remainingSec - dt),
      };
      if (this.holdout.remainingSec <= 0) {
        this.holdout = null;
        this.setBanner(`Extraction launch complete via ${ESCAPE_MODE_INFO[this.escapeMode].vehicleName}!`);
        this.startEndingCutscene(resolveVictoryEndingKind(this.escapeMode));
        return;
      }
    }

    // Step active 3D Flares & Acoustic Decoys
    for (let i = this.activeLures.length - 1; i >= 0; i--) {
      const lure = this.activeLures[i];
      lure.timeLeft -= dt;
      const pulse = 0.65 + Math.sin(this.elapsedSec * (lure.kind === 'flare' ? 18 : 8)) * 0.35;
      lure.ringMat.opacity = 0.45 * pulse;
      if (lure.light) {
        lure.light.intensity = (lure.kind === 'flare' ? 11 : 6) * pulse;
      }
      if (lure.kind === 'decoy') {
        lure.chirpAcc += dt;
        if (lure.chirpAcc >= 2.2) {
          lure.chirpAcc = 0;
          this.audio.playRadioChirp();
        }
      }
      if (lure.timeLeft <= 0) {
        this.scene.remove(lure.group);
        this.activeLures.splice(i, 1);
      }
    }

    // Native Xbox / PlayStation Controller polling via Web Gamepad API
    let gpMoveFwd = 0;
    let gpMoveStrafe = 0;
    let gpSprint = false;
    const rawPads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    const activePad = rawPads ? Array.from(rawPads).find((p) => p && p.connected) ?? null : null;
    const gpFrame = pollGamepadInput(
      activePad,
      this.prevGamepadButtons,
      this.userSettings.lookSensitivity,
      this.userSettings.invertY,
    );
    this.prevGamepadButtons = gpFrame.nextButtons;
    this.gamepadConnected = gpFrame.connected;
    if (gpFrame.connected) {
      gpMoveFwd = gpFrame.moveForward;
      gpMoveStrafe = gpFrame.moveStrafe;
      gpSprint = gpFrame.sprint;
      this.yaw -= gpFrame.lookDeltaX * 2.55 * dt;
      this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - gpFrame.lookDeltaY * 1.95 * dt));
      if (gpFrame.justPressed.interact) this.performInteract();
      if (gpFrame.justPressed.toggleCamera) this.toggleCameraMode();
      if (gpFrame.justPressed.throwFlare) this.throwFlare();
      if (gpFrame.justPressed.toggleFlashlight) this.toggleFlashlight();
      if (gpFrame.justPressed.useFirstAid) this.useFirstAidKit();
      if (gpFrame.justPressed.useAntiRad) this.useAntiRadMedicine();
      if (gpFrame.justPressed.deployDecoy) this.deployAcousticDecoy();
      if (gpFrame.justPressed.weldDoor) this.weldNearbyDoor();
      if (gpFrame.justPressed.toggleRadar) this.callbacks.onToggleRadar?.();
      if (gpFrame.justPressed.openWorkshop) this.callbacks.onOpenCraftingWorkshop?.();
      if (gpFrame.justPressed.pause) this.callbacks.onTogglePause?.();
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

    // Tick Steel Bolt cooldown, Dynamo cooldown, dynamo beam flare, flying steel bolts, hazard discharge timers & creature stun timers
    this.boltCooldownSec = Math.max(0, this.boltCooldownSec - dt);
    this.dynamoCooldownSec = Math.max(0, this.dynamoCooldownSec - dt);
    this.dynamoFlashBoost = Math.max(0, this.dynamoFlashBoost - dt);
    this.recentImpulseNoise = Math.max(0, this.recentImpulseNoise - dt * 28);
    this.hazardTriggerCooldown = Math.max(0, this.hazardTriggerCooldown - dt);
    if (this.paBroadcast && Date.now() >= this.paBroadcast.expiresAt) {
      this.paBroadcast = null;
    }

    // Animate & prune expired 3D Tactical Pings
    if (this.activePings.length > 0) {
      const surviving = pruneExpiredPings(this.activePings, Date.now());
      if (surviving.length !== this.activePings.length) {
        const keepIds = new Set(surviving.map((p) => p.id));
        for (const [id, mesh] of this.pingMeshes.entries()) {
          if (!keepIds.has(id)) {
            this.scene.remove(mesh.group);
            this.pingMeshes.delete(id);
          }
        }
        this.activePings = surviving;
      }
      for (const ping of this.activePings) {
        const vis = this.pingMeshes.get(ping.id);
        if (vis) {
          vis.diamond.rotation.y += dt * 3.1;
          vis.diamond.position.y = 2.35 + Math.sin(this.elapsedSec * 4.2) * 0.22;
          if (vis.labelSprite) {
            vis.labelSprite.position.y = 3.25 + Math.sin(this.elapsedSec * 4.2) * 0.15;
          }
          vis.ringMat.opacity = 0.48 + Math.sin(this.elapsedSec * 6.5) * 0.3;
        }
      }
    }

    // Realistic Soviet fluorescent ballast ignition & steady buzz on powered indoor fixtures
    for (const fx of this.indoorFixtures) {
      if (!this.breakers[fx.breakerIndex]) continue;
      if (fx.ignitedAtSec === null) fx.ignitedAtSec = this.elapsedSec;
      const flicker = computeFluorescentBallastFlicker(this.elapsedSec, fx.ignitedAtSec, fx.phase);
      fx.bulbMat.emissiveIntensity = 2.25 * flicker;
      if (fx.light) fx.light.intensity = fx.baseIntensity * flicker;
    }
    this.stunnedIdsScratch.clear();
    for (const [cid, rem] of this.creatureStunTimers.entries()) {
      const next = rem - dt;
      if (next <= 0) this.creatureStunTimers.delete(cid);
      else {
        this.creatureStunTimers.set(cid, next);
        this.stunnedIdsScratch.add(cid);
      }
    }

    for (const hn of this.hazardNodes) {
      if (hn.runtime.dischargedTimer > 0) {
        hn.runtime.dischargedTimer = Math.max(0, hn.runtime.dischargedTimer - dt);
      }
      if (hn.revealedSec > 0) {
        hn.revealedSec = Math.max(0, hn.revealedSec - dt);
      }
      const active = hn.runtime.dischargedTimer <= 0;
      hn.sparkGroup.visible = active;
      hn.sparkGroup.rotation.y += dt * (hn.runtime.kind === 'vortex' ? 2.4 : 4.2);
      const pulse = active ? 0.55 + Math.sin(this.elapsedSec * 9.5 + hn.runtime.x) * 0.35 : 0.08;
      hn.ringMat.opacity = active ? 0.42 * pulse : 0.08;
      if (hn.light) {
        hn.light.intensity = active ? 4.8 * pulse : 0.25;
      }
    }

    for (let i = this.thrownBolts.length - 1; i >= 0; i--) {
      const bolt = this.thrownBolts[i];
      bolt.life -= dt;
      bolt.vel.y -= 16.5 * dt;
      bolt.pos.addScaledVector(bolt.vel, dt);
      bolt.mesh.position.copy(bolt.pos);
      bolt.mesh.rotation.x += dt * 11;
      bolt.mesh.rotation.z += dt * 8;

      const gy = this.terrain3d.storage.getHeightAt(bolt.pos.x, bolt.pos.z);
      const discharged = checkBoltDischargesHazard(
        bolt.pos.x,
        bolt.pos.z,
        this.hazardNodes.map((h) => h.runtime),
      );
      if (discharged) {
        const hitNode = this.hazardNodes.find((h) => h.runtime.id === discharged.id);
        if (hitNode) {
          hitNode.runtime.dischargedTimer = discharged.dischargedTimer;
          hitNode.revealedSec = 22;
        }
        this.recentImpulseNoise = Math.max(this.recentImpulseNoise, 46);
        this.audio.playBreakerSwitch();
        this.setBanner(`Steel Bolt discharged ${discharged.label} — safe corridor open for 8s!`);
        this.scene.remove(bolt.mesh);
        this.thrownBolts.splice(i, 1);
        continue;
      }

      if (bolt.pos.y <= gy + 0.08 || bolt.life <= 0) {
        this.recentImpulseNoise = Math.max(this.recentImpulseNoise, 36);
        this.audio.playFlashlightClick();
        this.scene.remove(bolt.mesh);
        this.thrownBolts.splice(i, 1);
      }
    }

    const movementLocked = Boolean(this.stealth.hidingLockerId || this.activeMinigame);
    const keyFwd =
      movementLocked
        ? 0
        : (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
          (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
    const keyStrafe = movementLocked ? 0 : (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);
    const moveFwd = movementLocked ? 0 : Math.max(-1, Math.min(1, keyFwd + this.virtualMove.y + gpMoveFwd));
    const moveStrafe = movementLocked ? 0 : Math.max(-1, Math.min(1, keyStrafe + this.virtualMove.x + gpMoveStrafe));
    const shiftHeld = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || this.virtualMove.sprint || gpSprint;
    const wantsSprint = !movementLocked && !this.stealth.crouched && shiftHeld && moveFwd > 0.15 && this.stamina > 8;

    const artMods = computeArtifactModifiers(this.equippedArtifacts);
    const bandageStep = stepBandageChannel(this.bandage, dt, wantsSprint);
    this.bandage = bandageStep.next;
    if (bandageStep.cancelled) {
      this.setBanner('Field bandaging cancelled by sprinting!');
    } else if (bandageStep.completed) {
      const res = applyFirstAid(this.vitals);
      const healBonus = OPERATOR_CLASSES[this.operatorClass]?.firstAidHealBonus ?? 0;
      if (res.used) {
        this.vitals =
          healBonus > 0
            ? { ...res.vitals, health: Math.min(100, res.vitals.health + healBonus) }
            : res.vitals;
      } else if (this.vitals.firstAidKits > 0) {
        this.vitals = { ...this.vitals, firstAidKits: this.vitals.firstAidKits - 1 };
      }
      this.audio.playMedkit();
      this.setBanner(
        healBonus > 0
          ? `Wounds bandaged & bleeding stopped (+${healBonus} Medic bonus)!`
          : 'Wounds bandaged — bleeding & blood-scent stopped!',
      );
      this.emitHud();
    } else if (this.bandage.active) {
      this.bandageWrapSoundAcc += dt;
      if (this.bandageWrapSoundAcc >= 1.15) {
        this.bandageWrapSoundAcc = 0;
        this.audio.playBandageWrap();
      }
    }

    const salvageTotal = Object.values(this.inventory).reduce((a, b) => a + b, 0);
    this.encumbrance = computeEncumbranceState({
      craftedPartsCount: this.craftedParts.length,
      contrabandCount: this.contrabandCount,
      salvageCount: salvageTotal,
      hasHeavyHarness: this.unlockedUpgrades.includes('gear_heavy_harness'),
    });
    const encMods = getEncumbranceMovementModifiers(this.encumbrance.tier);
    const detectorMoveMult = this.detectorActive ? 0.86 : 1.0;

    const weatherCfg = WEATHER_CONFIGS[this.weather];
    const injuredPenalty = this.vitals.status === 'injured' ? 0.38 : 1.0;
    const crouchMult = this.stealth.crouched ? 0.56 : 1.0;
    const bandageMoveMult = this.bandage.active ? 0.45 : 1.0;
    const baseSpeed =
      (wantsSprint ? 7.6 : 4.8) *
      weatherCfg.outdoorMoveMultiplier *
      injuredPenalty *
      crouchMult *
      bandageMoveMult *
      encMods.speedMult *
      detectorMoveMult;

    if (wantsSprint && (Math.abs(moveFwd) > 0.05 || Math.abs(moveStrafe) > 0.05)) {
      this.stamina = Math.max(0, this.stamina - 22 * encMods.staminaDrainMult * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 14 * artMods.staminaRegenMult * dt);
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

    // Collect Yuka desired velocities for all living Anomaly Creatures to drive their JoltPhysics rigid bodies
    this.creatureVelScratch.clear();
    for (const c of this.ai.creatures) {
      this.creatureVelScratch.set(c.id, c.dead ? { vx: 0, vz: 0 } : { vx: c.vehicle.velocity.x, vz: c.vehicle.velocity.z });
    }
    const stormWind =
      this.weather === 'ash_blizzard'
        ? { x: 2.2 + Math.sin(this.elapsedSec * 1.3) * 0.9, z: 0.9 + Math.cos(this.elapsedSec * 0.9) * 0.6 }
        : this.weather === 'fallout_storm'
          ? { x: 1.5 + Math.sin(this.elapsedSec * 0.9) * 0.7, z: 0.6 }
          : undefined;

    // Step real jrouwe/JoltPhysics WASM rigid-body simulation (player + living creatures + dynamic props + kinematic doors)
    this.physics.step(dt, _vec3.x, _vec3.z, this.creatureVelScratch, stormWind);

    // Sync JoltPhysics-resolved creature coordinates back to Yuka (skip dead corpses so fallen bodies remain in place)
    for (const c of this.ai.creatures) {
      if (c.dead) continue;
      const resolved = this.physics.getCreaturePosition(c.id);
      if (resolved) {
        c.vehicle.position.set(resolved.x, 0, resolved.z);
      }
    }

    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;
    const horizontalSpeed = Math.hypot(_vec3.x, _vec3.z);
    const indoors = this.isPlayerIndoors(px, pz);

    const isHiding = Boolean(this.stealth.hidingLockerId);
    const breathRes = stepBreathHold(this.stealth, isHiding && shiftHeld, dt);
    this.stealth = breathRes.stealth;
    if (breathRes.gasped) {
      this.recentImpulseNoise = Math.max(this.recentImpulseNoise, 58);
      this.audio.playPlayerHurt();
      this.setBanner('Out of breath! Audible gasp inside locker!');
    }
    const baseNoiseLevel = computePlayerNoiseLevel({
      horizontalSpeed,
      sprinting: wantsSprint,
      crouched: this.stealth.crouched,
      hidingInLocker: isHiding,
      holdingBreath: this.stealth.holdingBreath,
      flashlightOn: this.flashlightOn,
      operatorClass: this.operatorClass,
      weather: this.weather,
      recentImpulseNoise: this.recentImpulseNoise,
    });
    const bloodScent = computeBloodScentBonus(this.bandage.bleeding);
    const noiseLevel = Math.min(100, Math.round(baseNoiseLevel * artMods.noiseMult + bloodScent.noiseBoost));
    this.stealth = { ...this.stealth, noiseLevel };

    // Animate glowing floating Zone Artifacts & descending Mi-8 Supply Drop crate
    for (let i = 0; i < this.artifactNodes.length; i++) {
      const an = this.artifactNodes[i];
      if (an.taken) continue;
      an.core.position.y = an.baseY + Math.sin(this.elapsedSec * 2.6 + i * 2.1) * 0.14;
      an.core.rotation.y += dt * 1.45;
      an.ring.position.y = an.core.position.y;
      an.ring.rotation.z += dt * 2.1;
    }
    if (this.supplyDropNode) {
      const sd = this.supplyDropNode;
      if (!sd.landed) {
        sd.altitude = Math.max(0, sd.altitude - 3.6 * dt);
        sd.crateGroup.position.y = sd.altitude;
        sd.crateGroup.rotation.y += dt * 0.65;
        if (sd.altitude <= 0.02) {
          sd.landed = true;
          sd.crateGroup.position.y = 0;
          sd.chuteGroup.visible = false;
          this.audio.playDoorToggle(false, { x: sd.x, y: sd.groundY + 0.5, z: sd.z });
          this.setBanner('Mi-8 Supply Crate has touched down in Central Courtyard — loot it before anomalies swarm!');
        }
      }
      if (!sd.looted) {
        sd.flareTimer = Math.max(0, sd.flareTimer - dt);
        sd.smokeColumn.rotation.y += dt * 0.9;
        sd.smokeMat.opacity = 0.24 + Math.sin(this.elapsedSec * 7.5) * 0.08;
      }
    }

    // Spawn faint 3D crimson blood-drop markers when bleeding and moving
    if (this.bandage.bleeding && horizontalSpeed > 0.45 && !isHiding) {
      this.bloodDropAcc += dt;
      if (this.bloodDropAcc >= 1.35) {
        this.bloodDropAcc = 0;
        const dropY = this.terrain3d.storage.getHeightAt(px, pz) + 0.04;
        const dropMesh = new THREE.Mesh(this.bloodDropGeo, this.bloodDropMat);
        dropMesh.rotation.x = -Math.PI / 2;
        dropMesh.position.set(px + (Math.random() - 0.5) * 0.25, dropY, pz + (Math.random() - 0.5) * 0.25);
        this.scene.add(dropMesh);
        this.bloodDrops.push({ mesh: dropMesh, age: 0 });
        if (this.bloodDrops.length > 16) {
          const old = this.bloodDrops.shift();
          if (old) this.scene.remove(old.mesh);
        }
      }
    }
    for (let i = this.bloodDrops.length - 1; i >= 0; i--) {
      this.bloodDrops[i].age += dt;
      if (this.bloodDrops[i].age >= 32) {
        this.scene.remove(this.bloodDrops[i].mesh);
        this.bloodDrops.splice(i, 1);
      }
    }

    if (horizontalSpeed > 0.4 && !isHiding) {
      this.walkCycle += horizontalSpeed * dt * 2.1;
      this.stepDistAcc += horizontalSpeed * dt;
      if (this.stepDistAcc > (this.stealth.crouched ? 3.1 : 2.3)) {
        this.stepDistAcc = 0;
        this.audio.playFootstep(wantsSprint, indoors);
      }
    }

    const activeLocker = isHiding ? HIDING_LOCKERS.find((l) => l.id === this.stealth.hidingLockerId) : null;
    const camAnchorX = activeLocker ? activeLocker.x : px;
    const camAnchorZ = activeLocker ? activeLocker.z : pz;
    const groundOffsetY = activeLocker
      ? this.terrain3d.storage.getHeightAt(activeLocker.x, activeLocker.z)
      : this.physics.playerBody.position.y - 0.56;
    const stanceHeight =
      this.vitals.status === 'injured'
        ? 0.92
        : this.stealth.crouched
          ? 1.22
          : isHiding
            ? 1.56
            : 1.72;
    const eyeHeight = groundOffsetY + stanceHeight;
    const bobScale = 0.25 + 0.75 * this.userSettings.cameraShakeScale;
    const bobY = isHiding ? 0 : Math.sin(this.walkCycle) * 0.042 * bobScale * Math.min(1, horizontalSpeed / 4);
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

    if (this.cameraMode === 'third_person' && !isHiding) {
      this.localPlayerVisual.group.position.set(px, groundOffsetY, pz);
      this.localPlayerVisual.group.rotation.y = this.yaw + Math.PI;
      const isInj = this.vitals.status === 'injured';
      this.localPlayerVisual.bodyGroup.position.y = isInj ? -0.42 : this.stealth.crouched ? -0.28 : 0;
      this.localPlayerVisual.bodyGroup.rotation.x = isInj ? 0.42 : this.stealth.crouched ? 0.2 : 0;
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
      this.camera.position.set(camAnchorX + shakeVec.x, eyeHeight + bobY + shakeVec.y, camAnchorZ);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch + shakeVec.pitch;
      this.camera.rotation.z = shakeVec.roll;
    }

    // Flashlight battery drain & recharge + Blind Flashlight Flicker mutator + Gear Wear & Detector trade-off
    const wearFlashFlicker =
      this.gearWear.flashlightCondition < 40 && Math.sin(this.elapsedSec * 23.0) < -0.55 ? 0.28 : 1.0;
    const detectorDimMult = this.detectorActive ? 0.42 : 1.0;
    if (this.flashlightOn && this.flashlightBattery > 0) {
      this.flashlightBattery = Math.max(0, this.flashlightBattery - 0.45 * dt);
      const lowBatFlicker = this.flashlightBattery < 15 && Math.random() < 0.25 ? 0.3 : 1.0;
      const mutatorFlicker = computeFlashlightFlickerMult(
        this.elapsedSec,
        this.runConfig.mutators.includes('blind_flashlight'),
      );
      const flicker = lowBatFlicker * mutatorFlicker * wearFlashFlicker * detectorDimMult;
      this.flashlight.intensity = (4.8 + this.dynamoFlashBoost * 6.5) * flicker;
      this.fpArm.lensMat.emissiveIntensity = (2.4 + this.dynamoFlashBoost * 2.2) * flicker;
      this.localPlayerVisual.flashlightLensMat.emissiveIntensity = (2.4 + this.dynamoFlashBoost * 2.2) * flicker;
    } else {
      this.flashlight.intensity = 0;
      this.fpArm.lensMat.emissiveIntensity = 0.08;
      this.localPlayerVisual.flashlightLensMat.emissiveIntensity = 0.08;
      this.flashlightBattery = Math.min(100, this.flashlightBattery + 1.8 * dt);
    }
    const armSwayX = Math.cos(this.walkCycle * 0.5) * 0.012 * Math.min(1, horizontalSpeed / 4);
    const armSwayY = Math.sin(this.walkCycle) * 0.014 * Math.min(1, horizontalSpeed / 4) + Math.sin(this.elapsedSec * 1.8) * 0.004;
    this.fpArm.group.position.set(0.32 + armSwayX, -0.27 + armSwayY, -0.36);

    const hazardContact = isHiding
      ? { triggered: null, geigerBoost: 0, pullX: 0, pullZ: 0, damage: 0 }
      : evaluateHazardContact(
          px,
          pz,
          this.hazardNodes.map((h) => h.runtime),
        );
    if (hazardContact.triggered && this.hazardTriggerCooldown <= 0) {
      this.hazardTriggerCooldown = 2.4;
      const hitNode = this.hazardNodes.find((h) => h.runtime.id === hazardContact.triggered!.id);
      if (hitNode) {
        hitNode.runtime.dischargedTimer = 4.5;
        hitNode.revealedSec = 25;
      }
      const scaledHazardDamage = Math.max(1, Math.round(hazardContact.damage * artMods.electroDamageMult));
      this.vitals = {
        ...this.vitals,
        health: Math.max(1, this.vitals.health - scaledHazardDamage),
      };
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.85);
      this.audio.playPlayerHurt();
      this.audio.playBreakerSwitch();
      this.setBanner(
        `ANOMALY HAZARD: Caught in ${hazardContact.triggered.label}! Throw a Steel Bolt [G] to safely discharge!`,
      );
    }

    for (const c of this.ai.creatures) {
      if (this.creatureStunTimers.has(c.id)) continue;
      const cx = c.vehicle.position.x;
      const cz = c.vehicle.position.z;
      for (const hn of this.hazardNodes) {
        if (hn.runtime.kind !== 'electro' || hn.runtime.dischargedTimer > 0) continue;
        if (Math.hypot(cx - hn.runtime.x, cz - hn.runtime.z) <= hn.runtime.radius + 0.6) {
          this.creatureStunTimers.set(c.id, ELECTRO_CREATURE_STUN_SEC);
          hn.runtime.dischargedTimer = 6.5;
          hn.revealedSec = 25;
          this.blackBox = {
            ...this.blackBox,
            electroStuns: this.blackBox.electroStuns + 1,
            events: [
              ...this.blackBox.events,
              { t: Math.round(this.elapsedSec), x: Math.round(cx), z: Math.round(cz), kind: 'electro_stun', label: `${c.name} Stunned` },
            ],
          };
          this.audio.playBreakerSwitch();
          this.audio.playCreatureScreech({
            x: cx,
            y: this.terrain3d.storage.getHeightAt(cx, cz) + 1.4,
            z: cz,
          });
          this.setBanner(`ELECTRO-ARC TRAP: ${c.name} stunned for ${ELECTRO_CREATURE_STUN_SEC}s!`);
          break;
        }
      }
    }

    const nearHotspot = pz < -30;
    const maskStep = stepGasMask(this.gasMask, this.weather, nearHotspot || Boolean(hazardContact.triggered), dt);
    this.gasMask = maskStep.mask;
    const sealWearPenalty = this.gearWear.gasMaskSeal < 45 ? 1.24 : 1.0;
    const diffCfgStep = DIFFICULTY_CONFIGS[this.runConfig.difficulty] ?? DIFFICULTY_CONFIGS.standard;
    const radStep = stepRadiationClock(
      this.radiationTimeLeft,
      this.vitals,
      this.weather,
      nearHotspot,
      dt * diffCfgStep.radiationDrainMult * maskStep.radiationProtectionMult * sealWearPenalty,
    );
    this.radiationTimeLeft = radStep.radiationTimeLeft;
    this.vitals =
      artMods.radSicknessPerSec !== 0
        ? {
            ...radStep.vitals,
            radiationSickness: Math.max(
              0,
              Math.min(99, radStep.vitals.radiationSickness + artMods.radSicknessPerSec * dt),
            ),
          }
        : radStep.vitals;

    // Periodic Chernobyl Blowout / Emission Event cycle
    const isShelteredFromBlowout = indoors || isHiding;
    const blowoutStep = stepBlowoutCycle(this.blowout, dt, isShelteredFromBlowout, this.runConfig.difficulty);
    this.blowout = blowoutStep.next;
    if (blowoutStep.sirenStarted) {
      this.audio.playBlowoutSiren();
      this.triggerPaBroadcast(PA_BROADCAST_LINES.blowout_warning, 'blowout');
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.35);
      this.setBanner('BLOWOUT IMMINENT (25s) — GET INSIDE A BUILDING OR HIDING LOCKER!');
      this.callbacks.onSystemChat?.('CIVIL DEFENSE ALERT: Psionic Blowout emission incoming in 25 seconds — seek indoor concrete shelter!');
    }
    if (blowoutStep.waveStarted) {
      this.wasInActiveBlowout = true;
      this.audio.playBlowoutWave();
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.72);
      this.setBanner('CHERNOBYL BLOWOUT ACTIVE — STAY INDOORS UNTIL EMISSION CLEARS!');
    }
    if (blowoutStep.exposedDamage > 0) {
      const nextHp = this.vitals.health - blowoutStep.exposedDamage;
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.42);
      if (nextHp <= 0) {
        this.vitals = { ...this.vitals, health: 0, status: 'dead' };
        this.causeOfDeath = 'Lethal Chernobyl Blowout Emission';
        this.startEndingCutscene(resolveGameOverEndingKind('radiation'));
        return;
      }
      this.vitals = { ...this.vitals, health: nextHp };
    }
    if (blowoutStep.waveEnded) {
      if (this.wasInActiveBlowout) {
        this.wasInActiveBlowout = false;
        this.blackBox = {
          ...this.blackBox,
          blowoutsSurvived: this.blackBox.blowoutsSurvived + 1,
          events: [
            ...this.blackBox.events,
            { t: Math.round(this.elapsedSec), x: Math.round(px), z: Math.round(pz), kind: 'blowout', label: 'Blowout Survived' },
          ],
        };
      }
      this.triggerPaBroadcast(PA_BROADCAST_LINES.blowout_clear, 'clear');
      this.setBanner('Blowout emission subsiding — safe to resume surface operations.');
    }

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
        const res = resolveCreatureStrike(this.vitals, creature.damage);
        this.vitals = res.vitals;
        this.bandage = { ...this.bandage, bleeding: true, active: false, progressSec: 0 };
        this.blackBox = { ...this.blackBox, hitsTaken: this.blackBox.hitsTaken + 1 };
        this.gasMask = crackGasMaskVisor(this.gasMask);
        if (this.activeMinigame) {
          this.activeMinigame = null;
        }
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
            const bp = this.breakerPositions[offlineIdx];
            if (bp) {
              this.blackBox = {
                ...this.blackBox,
                events: [
                  ...this.blackBox.events,
                  { t: Math.round(this.elapsedSec), x: Math.round(bp.x), z: Math.round(bp.z), kind: 'breaker', label: `Breaker #${offlineIdx + 1}` },
                ],
              };
            }
            this.handleBreakerEscalation(this.breakers.filter(Boolean).length);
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
          const breachPos = {
            x: door.hingeWorldPos.x,
            y: door.hingeWorldPos.y + 1.2,
            z: door.hingeWorldPos.z,
          };
          const weld = this.doorWelds.get(door.id);
          if (weld && weld.strength > 0) {
            const adaptBreach = computeAdaptiveModifiers(this.adaptiveAi).weldBreachDamage;
            let remaining = weld.strength;
            let breached = false;
            for (let b = 0; b < adaptBreach && !breached; b++) {
              const slam = resolveDoorWeldSlam(remaining);
              remaining = slam.remainingStrength;
              breached = slam.breached;
            }
            weld.strength = remaining;
            this.audio.playSafeBreach();
            this.audio.playCreatureScreech(breachPos);
            this.cameraTrauma = Math.max(this.cameraTrauma, 0.72);
            if (!breached) {
              // Dim broken weld bars & keep door locked shut!
              for (let idxBar = remaining; idxBar < weld.barMats.length; idxBar++) {
                const barMat = weld.barMats[idxBar];
                if (barMat) barMat.emissiveIntensity = 0.08;
              }
              creature.doorBreachCooldown = 2.6;
              this.setBanner(
                adaptBreach > 1
                  ? `ADAPTED BREACH: ${creature.name} smashed 2 weld bars on ${buildingName}! (${remaining} left)`
                  : `WELD HOLDING: ${creature.name} slammed the ${buildingName} Door! (${remaining} hits left)`,
              );
              this.emitHud();
              return;
            }
            this.clearDoorWeld(door.id);
          }

          // Substation Door Mag-Lock holds the first anomaly slam with an electromagnetic shock!
          if (this.gridPowerMode === 'mag_locks' && this.magLockBoostedDoors.has(door.id)) {
            this.magLockBoostedDoors.delete(door.id);
            creature.doorBreachCooldown = 4.2;
            this.audio.playGridRouteSwitch();
            this.audio.playCreatureScreech(breachPos);
            this.cameraTrauma = Math.max(this.cameraTrauma, 0.55);
            this.setBanner(`MAG-LOCK HELD: ${buildingName} EM lock repelled ${creature.name} (capacitor discharged)!`);
            this.emitHud();
            return;
          }

          door.isOpen = true;
          door.lampMat.color.setHex(0xef5348);
          door.lampMat.emissive.setHex(0xd6281c);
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
          if (shouldOpen && this.doorWelds.has(door.id)) return;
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
      (() => {
        const esc = computeEscalationState(
          this.breakers.filter(Boolean).length,
          this.surgeTimeLeft,
          Boolean(this.holdout?.active),
        );
        const gridFxStep = computeGridPowerEffects(this.gridPowerMode, this.breakers.filter(Boolean).length);
        return {
          activeLures: this.activeLures.map((l) => ({
            id: l.id,
            kind: l.kind,
            x: l.x,
            z: l.z,
            radius: l.radius,
          })),
          escalationSpeedMult: esc.speedMult * (indoors ? 1.0 : gridFxStep.stalkerFloodlightSpeedMult),
          escalationDetectMult: esc.detectMult * diffCfgStep.creatureDetectMult,
          holdoutTarget: this.holdout?.active ? ESCAPE_MODE_INFO[this.escapeMode].position : null,
          playerHiddenInLocker: Boolean(this.stealth.hidingLockerId),
          playerNoiseLevel: this.stealth.noiseLevel,
          stunnedCreatureIds: this.stunnedIdsScratch,
        };
      })(),
    );

    // Periodic Acoustic "Mimic" Horror Variant — fake squadmate distress radio call from a prowling anomaly
    this.mimicAlertTimer = Math.max(0, this.mimicAlertTimer - dt);
    this.mimicCooldownSec -= dt;
    if (this.mimicCooldownSec <= 0 && this.ai.creatures.length > 0) {
      const candidate = this.ai.creatures.find((c) => {
        const d = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
        return d >= 14 && d <= 48;
      });
      if (candidate) {
        const dist = Math.hypot(candidate.vehicle.position.x - px, candidate.vehicle.position.z - pz);
        const squadNames = this.ai.bots.filter((b) => b.status !== 'dead').map((b) => b.name);
        const tx = buildMimicRadioTransmission(squadNames, dist, Math.floor(this.elapsedSec * 17));
        this.mimicAlertTimer = 5.5;
        this.mimicCooldownSec = 42 + Math.random() * 24;
        this.audio.playMimicVoiceLure(tx.text, {
          x: candidate.vehicle.position.x,
          y: this.terrain3d.storage.getHeightAt(candidate.vehicle.position.x, candidate.vehicle.position.z) + 1.4,
          z: candidate.vehicle.position.z,
        });
        this.callbacks.onMimicChat?.(tx.fakeSenderName, tx.text, tx.claimedDistanceMeters);
        this.setBanner('ANOMALOUS SIGNAL DETECTED — Cross-check CRT-4 Radar before trusting voice comms!');
      } else {
        this.mimicCooldownSec = 10;
      }
    }

    // ---- Step all 10 Peer-Inspired Survival Horror Systems ----
    this.rig = stepOperatorRig(this.rig, dt);
    this.gearWear = stepGearWear(this.gearWear, {
      dt,
      weather: this.weather,
      blowoutActive: this.blowout.phase === 'active',
      flashlightOn: this.flashlightOn,
      gasMaskEquipped: this.gasMask.equipped,
      hasReinforcedSeals: this.unlockedUpgrades.includes('gear_reinforced_seals'),
    });

    // Engineer Arc-Shock Tripwire mines proximity check against stalkers
    for (let i = this.tripwireMines.length - 1; i >= 0; i--) {
      const mine = this.tripwireMines[i];
      mine.timeLeft -= dt;
      let detonated = false;
      for (const c of this.ai.creatures) {
        if (Math.hypot(c.vehicle.position.x - mine.x, c.vehicle.position.z - mine.z) <= 2.3) {
          this.creatureStunTimers.set(c.id, Math.max(this.creatureStunTimers.get(c.id) ?? 0, mine.stunSec));
          this.audio.playBreakerSwitch();
          this.audio.playCreatureScreech({
            x: mine.x,
            y: this.terrain3d.storage.getHeightAt(mine.x, mine.z) + 1.4,
            z: mine.z,
          });
          this.setBanner(`ARC-SHOCK TRIPWIRE: ${c.name} electro-stunned for ${mine.stunSec.toFixed(1)}s!`);
          detonated = true;
          break;
        }
      }
      if (detonated || mine.timeLeft <= 0) {
        this.scene.remove(mine.group);
        this.tripwireMines.splice(i, 1);
      }
    }

    // Dormant "Sleeper" Nests evaluation (wakes on flashlight beam or >=55 dB noise)
    let awakeSleepersCount = 0;
    let nearAwakeSleeper = false;
    const pFwdX = -Math.sin(this.yaw);
    const pFwdZ = -Math.cos(this.yaw);
    for (const s of this.sleeperNodes) {
      if ((this.sleeperHp.get(s.id) ?? SLEEPER_NEST_MAX_HP) <= 0 || !s.group.visible) continue;
      if (s.stunnedTimer > 0) s.stunnedTimer = Math.max(0, s.stunnedTimer - dt);
      if (s.attackCooldown > 0) s.attackCooldown = Math.max(0, s.attackCooldown - dt);
      const dx = s.x - px;
      const dz = s.z - pz;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * pFwdX + dz * pFwdZ) / dist : 1;

      if (!s.awake && s.stunnedTimer <= 0 && !isHiding) {
        const wake = evaluateSleeperWake({
          distMeters: dist,
          noiseLevel: this.stealth.noiseLevel,
          flashlightOn: this.flashlightOn && !this.detectorActive,
          facingAlignmentDot: dot,
          alreadyAwake: false,
        });
        if (wake.shouldWake) {
          s.awake = true;
          this.sleepersSummary = {
            ...this.sleepersSummary,
            wokenThisRun: this.sleepersSummary.wokenThisRun + 1,
          };
          s.coreMat.color.setHex(0xef4444);
          s.coreMat.emissive.setHex(0xef4444);
          s.coreMat.emissiveIntensity = 2.6;
          s.ringMat.color.setHex(0xef4444);
          s.ringMat.opacity = 0.62;
          this.audio.playCreatureScreech({
            x: s.x,
            y: this.terrain3d.storage.getHeightAt(s.x, s.z) + 1.1,
            z: s.z,
          });
          this.recentImpulseNoise = Math.max(this.recentImpulseNoise, 72);
          this.setBanner(`SLEEPER AWAKENED (${wake.reason?.toUpperCase()}): ${s.label} screeching & pulsing psy-waves!`);
        }
      }

      if (s.awake) {
        awakeSleepersCount += 1;
        s.group.rotation.y += dt * (s.stunnedTimer > 0 ? 0.3 : 3.2);
        s.coreMat.emissiveIntensity = 1.6 + Math.sin(this.elapsedSec * 14) * 0.9;
        if (dist <= 11 && s.stunnedTimer <= 0) {
          nearAwakeSleeper = true;
          if (dist <= 2.4 && s.attackCooldown <= 0 && !isHiding) {
            s.attackCooldown = 3.2;
            const res = resolveCreatureStrike(this.vitals, 22);
            this.vitals = res.vitals;
            this.cameraTrauma = Math.max(this.cameraTrauma, 0.72);
            this.audio.playPlayerHurt();
            this.setBanner(`${s.label} lashed out! (${Math.round(this.vitals.health)} HP)`);
            if (res.outcome === 'killed') {
              this.causeOfDeath = `Slain by ${s.label}`;
              this.startEndingCutscene(resolveGameOverEndingKind('creature'));
              return;
            }
          }
        }
      } else {
        s.coreMat.emissiveIntensity = 0.45 + Math.sin(this.elapsedSec * 2.4 + s.x) * 0.25;
      }
    }
    this.sleepersSummary = {
      ...this.sleepersSummary,
      awake: awakeSleepersCount,
    };

    // Synchronized Bio-Scan Security Vaults (stand inside glowing ring; faster with squadmate)
    let anyScanningBio = false;
    this.bioScans = this.bioScans.map((vault) => {
      const spec = BIOSCAN_VAULT_SPECS.find((b) => b.id === vault.id);
      const radius = spec?.radius ?? 2.5;
      const playerIn = !isHiding && Math.hypot(px - vault.x, pz - vault.z) <= radius;
      const squadIn =
        this.ai.bots.some(
          (b) => b.status === 'alive' && Math.hypot(b.vehicle.position.x - vault.x, b.vehicle.position.z - vault.z) <= radius + 1.5,
        ) ||
        Array.from(this.remoteVisuals.values()).some(
          (r) => r.data.status === 'alive' && Math.hypot(r.data.x - vault.x, r.data.z - vault.z) <= radius + 1.5,
        );
      const step = stepBioScanVault(vault, playerIn, squadIn, dt);
      if (step.next.scanningNow) {
        anyScanningBio = true;
        this.recentImpulseNoise = Math.max(this.recentImpulseNoise, 48);
      }
      const node = this.bioScanNodes.find((n) => n.id === vault.id);
      if (node) {
        if (step.next.completed) {
          node.ringMat.color.setHex(0x4ade80);
          node.ringMat.opacity = 0.25;
          node.beamMat.opacity = 0.02;
        } else if (step.next.scanningNow) {
          node.ringMat.color.setHex(0xfacc15);
          node.ringMat.opacity = 0.85;
          node.beamMat.color.setHex(0xfacc15);
          node.beamMat.opacity = 0.24;
        } else {
          node.ringMat.color.setHex(0x38bdf8);
          node.ringMat.opacity = 0.55;
          node.beamMat.color.setHex(0x38bdf8);
          node.beamMat.opacity = 0.08;
        }
      }
      if (step.justCompleted) {
        this.inventory.circuit_board = (this.inventory.circuit_board ?? 0) + 2;
        this.inventory.fuel_cell = (this.inventory.fuel_cell ?? 0) + 2;
        this.psy = { ...this.psy, psyBlockPills: this.psy.psyBlockPills + 1 };
        this.contrabandCount += 1;
        this.audio.playSafeBreach();
        this.audio.playCraft();
        this.setBanner(
          `BIO-SCAN COMPLETE (${vault.label}): +2 Circuits, +2 Fuel Cells, +1 Psy-Block & +1 Contraband Core!`,
        );
      }
      return step.next;
    });
    if (anyScanningBio) {
      this.bioScanPulseAcc += dt;
      if (this.bioScanPulseAcc >= 0.75) {
        this.bioScanPulseAcc = 0;
        const activeV = this.bioScans.find((v) => v.scanningNow);
        this.audio.playBioScanPulse(activeV ? activeV.progressSec / Math.max(1, activeV.requiredSec) : 0.5);
      }
    }

    // Adaptive Stalker Learning AI: Locker Sweep check when player overuses lockers
    if (this.lockerRipCooldownSec > 0) this.lockerRipCooldownSec = Math.max(0, this.lockerRipCooldownSec - dt);
    const adaptStepMods = computeAdaptiveModifiers(this.adaptiveAi);
    if (isHiding && adaptStepMods.checksLockers && this.lockerRipCooldownSec <= 0) {
      const rippingCreature = this.ai.creatures.find(
        (c) => Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz) <= adaptStepMods.lockerRipThresholdMeters,
      );
      if (rippingCreature) {
        this.lockerRipCooldownSec = 14;
        const locker = HIDING_LOCKERS.find((l) => l.id === this.stealth.hidingLockerId);
        this.stealth = { ...this.stealth, hidingLockerId: null, holdingBreath: false };
        if (locker) {
          const gyL = this.terrain3d.storage.getHeightAt(locker.exitX, locker.exitZ);
          this.physics.teleportPlayer(locker.exitX, gyL + 0.56, locker.exitZ);
        }
        const hit = resolveCreatureStrike(this.vitals, 26);
        this.vitals = hit.vitals;
        this.cameraTrauma = 1.0;
        this.audio.playDoorToggle(true);
        this.audio.playCreatureScreech();
        this.setBanner(`ADAPTIVE STALKER: ${rippingCreature.name} learned your hiding habit and ripped the locker open!`);
        if (hit.outcome === 'killed') {
          this.causeOfDeath = `Pulled from locker by ${rippingCreature.name}`;
          this.startEndingCutscene(resolveGameOverEndingKind('creature'));
          return;
        }
      }
    }

    // Psy-Emission Sanity & 3D Phantom Stalker Hallucinations
    this.psy = stepPsySanity(this.psy, {
      dt,
      blowoutActive: this.blowout.phase === 'active',
      blowoutSheltered: isShelteredFromBlowout,
      mimicAlertActive: this.mimicAlertTimer > 0,
      deepReactorZone: nearHotspot,
      nearAwakeSleeper,
      indoorLitSafe: indoors && this.breakers.some(Boolean),
      creatureDist: aiRes.stalkerDist,
    });
    if (this.phantomNode) {
      if (this.phantomNode.active) {
        this.phantomNode.lifeSec -= dt;
        const pdx = px - this.phantomNode.x;
        const pdz = pz - this.phantomNode.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist > 1.8) {
          this.phantomNode.x += (pdx / pDist) * 3.8 * dt;
          this.phantomNode.z += (pdz / pDist) * 3.8 * dt;
        }
        const pyPh = this.terrain3d.storage.getHeightAt(this.phantomNode.x, this.phantomNode.z);
        this.phantomNode.group.position.set(this.phantomNode.x, pyPh, this.phantomNode.z);
        this.phantomNode.group.rotation.y = Math.atan2(pdx, pdz);

        // Shine direct flashlight beam at the Phantom to dissolve it cleanly!
        const toPhDot = pDist > 0.01 ? ((-pdx) * pFwdX + (-pdz) * pFwdZ) / pDist : 1;
        const hitByLight = this.flashlightOn && !this.detectorActive && pDist < 16 && toPhDot > 0.85;
        if (hitByLight || pDist < 1.9 || this.phantomNode.lifeSec <= 0 || this.psy.stability >= 55) {
          this.phantomNode.active = false;
          this.phantomNode.group.visible = false;
          this.phantomNode.respawnCooldown = 14;
          this.audio.playPhantomVanish();
          if (hitByLight) {
            this.setBanner('Psy-Phantom dissolved under flashlight beam!');
          } else if (pDist < 1.9) {
            this.cameraTrauma = Math.max(this.cameraTrauma, 0.55);
            this.setBanner('Psy-Hallucination rushed past — take Psy-Block [6]!');
          }
        }
        this.psy = {
          ...this.psy,
          activePhantomDist: this.phantomNode.active ? Math.round(pDist) : null,
        };
      } else {
        this.phantomNode.respawnCooldown = Math.max(0, this.phantomNode.respawnCooldown - dt);
        if (this.psy.stability < 45 && this.phantomNode.respawnCooldown <= 0 && !isHiding) {
          const spawnAng = this.yaw + (Math.random() - 0.5) * 1.1;
          this.phantomNode.x = px - Math.sin(spawnAng) * 14;
          this.phantomNode.z = pz - Math.cos(spawnAng) * 14;
          this.phantomNode.lifeSec = 8.5;
          this.phantomNode.active = true;
          this.phantomNode.group.visible = true;
          this.audio.playPhantomVanish();
        }
        if (this.psy.activePhantomDist !== null) {
          this.psy = { ...this.psy, activePhantomDist: null };
        }
      }
    }

    // Tiered Anomaly & Artifact Detector (Echo -> Veles) + Artifact Decloaking
    const detectorTargets: Array<{ id: string; kind: 'artifact' | 'sleeper' | 'contraband' | 'hazard'; x: number; z: number }> = [];
    for (const an of this.artifactNodes) {
      if (an.taken) continue;
      const spec = ZONE_ARTIFACTS[an.id];
      detectorTargets.push({ id: `art_${an.id}`, kind: 'artifact', x: spec.spawnPos.x, z: spec.spawnPos.z });
      const ad = Math.hypot(spec.spawnPos.x - px, spec.spawnPos.z - pz);
      const decloaked = (this.detectorActive && ad <= ARTIFACT_DECLOAK_RANGE_METERS) || ad <= 4.2 || (this.operatorClass === 'scout' && this.rig.activeEffectSec > 0);
      const ringMat = an.ring.material as THREE.MeshBasicMaterial;
      ringMat.opacity = decloaked ? 0.88 : 0.2;
      an.core.scale.setScalar(decloaked ? 1.15 : 0.65);
    }
    for (const s of this.sleeperNodes) {
      detectorTargets.push({ id: s.id, kind: 'sleeper', x: s.x, z: s.z });
    }
    for (const cn of this.contrabandNodes) {
      if (!cn.taken) detectorTargets.push({ id: cn.id, kind: 'contraband', x: cn.x, z: cn.z });
    }
    for (const hn of this.hazardNodes) {
      if (hn.runtime.dischargedTimer <= 0) {
        detectorTargets.push({ id: hn.runtime.id, kind: 'hazard', x: hn.runtime.x, z: hn.runtime.z });
      }
    }
    this.detectorState = computeDetectorReading(px, pz, this.yaw, this.detectorActive, this.detectorTier, detectorTargets);
    if (this.detectorActive && this.detectorState.signalStrength > 0.1) {
      this.detectorBeepAcc += dt;
      const interval = Math.max(0.18, 1.05 - this.detectorState.signalStrength * 0.85);
      if (this.detectorBeepAcc >= interval) {
        this.detectorBeepAcc = 0;
        this.audio.playDetectorPing(this.detectorState.signalStrength, this.detectorTier === 'veles');
      }
    }

    // Update CCTV Camera Feeds cooldowns & live sector anomaly counts
    for (const [cid, rem] of this.cctvFloodlightCooldowns.entries()) {
      if (rem <= dt) this.cctvFloodlightCooldowns.delete(cid);
      else this.cctvFloodlightCooldowns.set(cid, rem - dt);
    }
    for (const [cid, rem] of this.cctvMagLockCooldowns.entries()) {
      if (rem <= dt) this.cctvMagLockCooldowns.delete(cid);
      else this.cctvMagLockCooldowns.set(cid, rem - dt);
    }
    this.cctvFeeds = CCTV_CAMERAS.map((cam) => {
      let anomalies = 0;
      let nearestPos: { x: number; z: number } | null = null;
      let bestDist = Infinity;
      for (const c of this.ai.creatures) {
        if (c.dead) continue;
        const d = Math.hypot(c.vehicle.position.x - cam.lookX, c.vehicle.position.z - cam.lookZ);
        if (d <= cam.coverageRadius) {
          anomalies += 1;
          if (d < bestDist) {
            bestDist = d;
            nearestPos = { x: Math.round(c.vehicle.position.x), z: Math.round(c.vehicle.position.z) };
          }
        }
      }
      let sleepers = 0;
      for (const s of this.sleeperNodes) {
        if ((this.sleeperHp.get(s.id) ?? SLEEPER_NEST_MAX_HP) <= 0 || !s.group.visible) continue;
        if (Math.hypot(s.x - cam.lookX, s.z - cam.lookZ) <= cam.coverageRadius) sleepers += 1;
      }
      return {
        id: cam.id,
        label: cam.label,
        sector: cam.sector,
        x: cam.x,
        z: cam.z,
        anomaliesInRange: anomalies,
        nearestAnomalyPos: nearestPos,
        sleepersInRange: sleepers,
        floodlightPulseCooldownSec: Math.ceil(this.cctvFloodlightCooldowns.get(cam.id) ?? 0),
        magLockCooldownSec: Math.ceil(this.cctvMagLockCooldowns.get(cam.id) ?? 0),
      };
    });

    // Live Side Contracts evaluation
    this.contracts = evaluateSideContracts(this.contracts, {
      lockerHides: this.blackBox.lockerHides,
      contrabandCount: this.contrabandCount,
      bioScansCompleted: this.bioScans.filter((b) => b.completed).length,
      psyStability: this.psy.stability,
      sleepersWoken: this.sleepersSummary.wokenThisRun,
      ownedArtifactsCount: this.ownedArtifacts.length,
      victory: false,
    });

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

    // Step firearms timers, reload completion, locker door swings, tracer fade, and 3D FPS gun viewmodel
    const arsenalStep = stepArsenalTimers(this.arsenal, dt);
    this.arsenal = arsenalStep.nextArsenal;
    if (arsenalStep.reloadCompleted && this.arsenal.equippedId) {
      const sp = FIREARM_SPECS[this.arsenal.equippedId];
      const sl = this.arsenal.slots[this.arsenal.equippedId];
      this.setBanner(`${sp.name} reloaded (${sl?.magAmmo ?? 0}/${sl?.reserveAmmo ?? 0}).`);
    }

    for (const ln of this.lockerNodes) {
      if (ln.doorOpenTimer > 0) {
        ln.doorOpenTimer = Math.max(0, ln.doorOpenTimer - dt);
      }
      const targetAngle = ln.doorOpenTimer > 0 ? -1.45 : 0;
      ln.doorPivot.rotation.y = THREE.MathUtils.damp(ln.doorPivot.rotation.y, targetAngle, 7.5, dt);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.mat.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.mat.opacity = Math.max(0, (tr.life / tr.maxLife) * 0.92);
      }
    }

    this.weaponRecoil = THREE.MathUtils.damp(this.weaponRecoil, 0, 14, dt);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);

    if (this.weaponRig) {
      const showGun =
        this.phase === 'playing' &&
        this.cameraMode === 'first_person' &&
        !this.stealth.hidingLockerId &&
        this.arsenal.equippedId !== null;
      this.weaponRig.root.visible = showGun;
      if (showGun && this.arsenal.equippedId) {
        // Hide bare flashlight arm when wielding a 3D firearm so they never overlap
        this.fpArm.group.visible = false;
        for (const id of Object.keys(this.weaponRig.models) as Array<keyof typeof this.weaponRig.models>) {
          const active = id === this.arsenal.equippedId;
          this.weaponRig.models[id].visible = active;
          if (active && this.weaponRig.models[id].userData.muzzleLocal) {
            this.weaponRig.muzzleAnchor.position.copy(this.weaponRig.models[id].userData.muzzleLocal);
          }
        }
        const walkBob = horizontalSpeed > 0.25 ? Math.sin(this.elapsedSec * 9.5) * 0.009 : Math.sin(this.elapsedSec * 1.8) * 0.0025;
        const reloadDip = this.arsenal.reloading ? Math.sin(Math.min(1, this.arsenal.reloadElapsedSec * 2.2) * Math.PI) * 0.14 : 0;
        this.weaponRig.root.position.set(
          0.22 + walkBob * 0.55,
          -0.22 + Math.abs(walkBob) * 0.4 - reloadDip,
          -0.43 + this.weaponRecoil * 0.085,
        );
        this.weaponRig.root.rotation.set(
          this.weaponRecoil * 0.24 - reloadDip * 2.2,
          0,
          -reloadDip * 1.1,
        );
        const flashOn = this.muzzleFlashTimer > 0;
        this.weaponRig.muzzleFlashMesh.visible = flashOn;
        if (flashOn) {
          this.weaponRig.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
        }
        this.weaponRig.muzzleLight.intensity = flashOn ? 8.5 : 0;
      } else {
        this.weaponRig.muzzleFlashMesh.visible = false;
        this.weaponRig.muzzleLight.intensity = 0;
      }
    }

    // Sync all 4 Anomaly Creature real 3D GLB/GLTF skeletal AnimationMixers onto Terrain3D heightmap
    for (const c of this.ai.creatures) {
      const vis = this.creatureVisuals.get(c.id);
      if (!vis) continue;
      const cy = this.terrain3d.storage.getHeightAt(c.vehicle.position.x, c.vehicle.position.z);
      if (c.dead) {
        // Smoothly collapse killed mutant corpse flat onto the Chernobyl asphalt
        vis.group.position.set(c.vehicle.position.x, cy + 0.22, c.vehicle.position.z);
        vis.group.rotation.x = THREE.MathUtils.damp(vis.group.rotation.x, Math.PI * 0.48, 6.5, dt);
        vis.group.rotation.z = THREE.MathUtils.damp(vis.group.rotation.z, 0.22, 6.5, dt);
        continue;
      }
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
    const lightningFlash = this.atmosphere.update(
      dt,
      this.elapsedSec,
      this.weather,
      this.camera.position,
      powerRestored,
      this.blowout.intensity,
    );
    if (lightningFlash > 0.55 && this.lastThunderFlash <= 0.55) {
      this.audio.playThunder(this.blowout.intensity > 0.15 ? 0.85 : 0.65);
      if (this.blowout.intensity > 0.25) {
        this.cameraTrauma = Math.max(this.cameraTrauma, 0.22);
      }
    }
    this.lastThunderFlash = lightningFlash;
    this.rimLight.intensity = 0.52 + lightningFlash * 2.6 + this.blowout.intensity * 1.6;

    // Crimson sky/fog shift during Chernobyl Blowout storm
    if (this.scene.fog instanceof THREE.FogExp2) {
      const baseHex = WEATHER_CONFIGS[this.weather].skyColorHex;
      this.blowoutFogColor.setHex(baseHex);
      if (this.blowout.intensity > 0.01) {
        this.blowoutFogColor.lerp(this.blowoutCrimsonColor, this.blowout.intensity * 0.78);
      }
      this.scene.fog.color.copy(this.blowoutFogColor);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.blowoutFogColor);
      }
    }

    // Black Box tactical telemetry path sampling + close-call recording
    this.blackBox = appendBlackBoxPoint(this.blackBox, px, pz, this.elapsedSec);
    if (aiRes.stalkerDist < 6.5 && this.elapsedSec - this.lastCloseCallSec >= 15) {
      this.lastCloseCallSec = this.elapsedSec;
      this.blackBox = {
        ...this.blackBox,
        events: [
          ...this.blackBox.events,
          { t: Math.round(this.elapsedSec), x: Math.round(px), z: Math.round(pz), kind: 'close_call', label: 'Close Call' },
        ],
      };
    }

    const tension01 = Math.max(
      aiRes.stalkerDist < 28 ? 1 - aiRes.stalkerDist / 28 : 0,
      this.blowout.intensity * 0.85,
    );
    const radPct = Math.min(1, this.vitals.radiationSickness / 100);
    this.postPipeline?.update(this.elapsedSec, tension01, radPct);

    // Sync 3D HRTF spatial audio listener + procedural horror ambience & indoor reverb
    this.audio.updateListener(px, eyeHeight, pz, this.yaw);
    let nearestCreaturePos: { x: number; y: number; z: number } | undefined;
    let bestCreatureDist = Infinity;
    for (const c of this.ai.creatures) {
      if (c.dead) continue;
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
      (45 + this.vitals.radiationSickness * 4.5 + (nearHotspot ? 240 : 0) + hazardContact.geigerBoost) *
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

    const repairedCount = this.breakers.filter(Boolean).length;
    const escState = computeEscalationState(repairedCount, this.surgeTimeLeft, Boolean(this.holdout?.active));

    // Build live CRT Tactical Radar blips (breakers, workshop, active escape vehicle, squad, lures, nearby anomalies)
    const radarBlips: RadarBlipSnapshot[] = [];
    this.breakerPositions.forEach((bp, i) => {
      radarBlips.push({
        id: `brk_${i}`,
        kind: this.breakers[i] ? 'breaker_on' : 'breaker_off',
        x: bp.x,
        z: bp.z,
        label: `B${i + 1}`,
      });
    });
    radarBlips.push({
      id: 'workshop',
      kind: 'workshop',
      x: CRAFTING_WORKSHOP_LOCATION.x,
      z: CRAFTING_WORKSHOP_LOCATION.z,
      label: 'W',
    });
    const escPos = ESCAPE_MODE_INFO[this.escapeMode].position;
    radarBlips.push({
      id: 'escape',
      kind: 'escape',
      x: escPos.x,
      z: escPos.z,
      label: 'E',
    });
    for (const bot of this.ai?.bots ?? []) {
      if (bot.status === 'dead') continue;
      radarBlips.push({
        id: bot.id,
        kind: bot.status === 'injured' ? 'squad_injured' : 'squad',
        x: bot.vehicle.position.x,
        z: bot.vehicle.position.z,
      });
    }
    for (const r of this.remoteVisuals.values()) {
      if (r.data.status === 'dead') continue;
      radarBlips.push({
        id: r.data.id,
        kind: r.data.status === 'injured' ? 'squad_injured' : 'squad',
        x: r.data.x,
        z: r.data.z,
      });
    }
    for (const lure of this.activeLures) {
      radarBlips.push({
        id: lure.id,
        kind: lure.kind,
        x: lure.x,
        z: lure.z,
      });
    }
    for (const ping of this.activePings) {
      radarBlips.push({
        id: ping.id,
        kind: 'ping',
        x: ping.x,
        z: ping.z,
        label: ping.label.slice(0, 10),
      });
    }
    for (const an of this.artifactNodes) {
      if (an.taken) continue;
      const spec = ZONE_ARTIFACTS[an.id];
      radarBlips.push({
        id: `art_${an.id}`,
        kind: 'artifact',
        x: spec.spawnPos.x,
        z: spec.spawnPos.z,
        label: spec.shortLabel,
      });
    }
    if (this.supplyDropNode && !this.supplyDropNode.looted) {
      radarBlips.push({
        id: 'mi8_supply_drop',
        kind: 'supply_drop',
        x: this.supplyDropNode.x,
        z: this.supplyDropNode.z,
        label: 'DROP',
      });
    }
    const radarMaxRange = OPERATOR_CLASSES[this.operatorClass]?.radarRange ?? 72;
    for (const hn of this.hazardNodes) {
      const hd = Math.hypot(hn.runtime.x - px, hn.runtime.z - pz);
      if (hd <= radarMaxRange * 0.72 || hn.revealedSec > 0) {
        radarBlips.push({
          id: hn.runtime.id,
          kind: 'hazard',
          x: hn.runtime.x,
          z: hn.runtime.z,
          label: hn.runtime.kind === 'electro' ? '⚡' : '◎',
          intensity: hn.runtime.dischargedTimer > 0 ? 0.25 : 0.9,
        });
      }
    }
    if (this.stealth.noiseLevel >= 40) {
      radarBlips.push({
        id: 'player_noise_ripple',
        kind: 'noise',
        x: px,
        z: pz,
        intensity: this.stealth.noiseLevel / 100,
      });
    }
    const thermalScanActive = this.operatorClass === 'scout' && this.rig.activeEffectSec > 0;
    for (const s of this.sleeperNodes) {
      const sd = Math.hypot(s.x - px, s.z - pz);
      if (thermalScanActive || s.awake || sd <= (this.detectorTier === 'veles' && this.detectorActive ? 42 : 18)) {
        radarBlips.push({
          id: s.id,
          kind: 'sleeper',
          x: s.x,
          z: s.z,
          label: s.awake ? '!' : 'Z',
          intensity: s.awake ? 1 : 0.45,
        });
      }
    }
    for (const v of this.bioScans) {
      if (!v.completed) {
        radarBlips.push({
          id: v.id,
          kind: 'bioscan',
          x: v.x,
          z: v.z,
          label: 'BIO',
        });
      }
    }
    for (const cn of this.contrabandNodes) {
      if (!cn.taken && (thermalScanActive || this.detectorActive || Math.hypot(cn.x - px, cn.z - pz) <= 22)) {
        radarBlips.push({
          id: cn.id,
          kind: 'contraband',
          x: cn.x,
          z: cn.z,
          label: 'CR',
        });
      }
    }
    for (const mine of this.tripwireMines) {
      radarBlips.push({
        id: mine.id,
        kind: 'tripwire',
        x: mine.x,
        z: mine.z,
        label: 'ARC',
      });
    }
    for (const c of this.ai?.creatures ?? []) {
      if (c.dead) continue;
      const cd = Math.hypot(c.vehicle.position.x - px, c.vehicle.position.z - pz);
      const detectR = thermalScanActive ? 160 : Math.min(radarMaxRange, 56);
      if (cd <= detectR) {
        radarBlips.push({
          id: c.id,
          kind: 'anomaly',
          x: c.vehicle.position.x,
          z: c.vehicle.position.z,
          intensity: Math.max(0.25, 1 - cd / detectR),
        });
      }
    }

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
      difficulty: this.runConfig.difficulty,
      mutators: [...this.runConfig.mutators],
      dailyDate: this.runConfig.dailyDate,
      operatorClass: this.operatorClass,
      gasMask: { ...this.gasMask },
      stealth: { ...this.stealth },
      activeMinigame: this.activeMinigame,
      boltCooldownSec: this.boltCooldownSec,
      tactical: { ...this.tactical },
      escalationPhase: escState.phase,
      escalationLabel: escState.label,
      surgeTimeLeft: this.surgeTimeLeft,
      holdout: this.holdout ? { ...this.holdout } : null,
      radar: {
        playerX: px,
        playerZ: pz,
        playerYaw: this.yaw,
        maxRange: radarMaxRange,
        blips: radarBlips,
      },
      loreFoundInRun: this.loreFoundInRun,
      gamepadConnected: this.gamepadConnected,
      blowout: { ...this.blowout },
      dynamoCooldownSec: this.dynamoCooldownSec,
      activePings: [...this.activePings],
      blackBox: {
        ...this.blackBox,
        path: this.blackBox.path,
        events: this.blackBox.events,
      },
      indoorLightsPowered: repairedCount,
      paBroadcast: this.paBroadcast && Date.now() < this.paBroadcast.expiresAt ? { ...this.paBroadcast } : null,
      nearestShelter: (() => {
        if ((this.blowout.phase !== 'warning' && this.blowout.phase !== 'active') || this.blowout.sheltered) {
          return null;
        }
        let bestDoor = this.doors[0];
        let bestD = Infinity;
        for (const d of this.doors) {
          const dist = Math.hypot(d.outsideApproachPos.x - px, d.outsideApproachPos.z - pz);
          if (dist < bestD) {
            bestD = dist;
            bestDoor = d;
          }
        }
        if (!bestDoor) return null;
        return {
          label: bestDoor.buildingName,
          distanceMeters: Math.round(bestD),
          bearing: getCompassBearing(px, pz, bestDoor.outsideApproachPos.x, bestDoor.outsideApproachPos.z),
        };
      })(),
      ownedArtifacts: [...this.ownedArtifacts],
      equippedArtifacts: [...this.equippedArtifacts],
      gridPowerMode: this.gridPowerMode,
      radio: {
        ...this.radio,
        interceptedSafeCodes: [...this.radio.interceptedSafeCodes],
        supplyDropPos: this.radio.supplyDropPos ? { ...this.radio.supplyDropPos } : null,
      },
      bandage: { ...this.bandage },
      mimicAlertActive: this.mimicAlertTimer > 0,
      adaptiveAi: { ...this.adaptiveAi },
      psy: { ...this.psy },
      rig: { ...this.rig },
      detector: {
        ...this.detectorState,
        targets: [...this.detectorState.targets],
      },
      encumbrance: { ...this.encumbrance },
      bioScans: this.bioScans.map((v) => ({ ...v })),
      sleepers: { ...this.sleepersSummary },
      layoutVariant: this.layoutVariant,
      contracts: this.contracts.map((c) => ({ ...c })),
      gearWear: { ...this.gearWear },
      cctvFeeds: this.cctvFeeds.map((f) => ({
        ...f,
        nearestAnomalyPos: f.nearestAnomalyPos ? { ...f.nearestAnomalyPos } : null,
      })),
      nearSecurityDesk:
        Math.hypot(px - CCTV_SECURITY_DESK_POS.x, pz - CCTV_SECURITY_DESK_POS.z) <=
        CCTV_SECURITY_DESK_POS.interactRadius,
      weapons: buildWeaponsHudSnapshot(
        this.arsenal,
        (this.ai?.creatures ?? []).filter((c) => !c.dead).length,
        (this.ai?.creatures ?? []).length || 4,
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

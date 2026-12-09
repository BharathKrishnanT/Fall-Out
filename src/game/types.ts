export type GamePhase =
  | 'title'
  | 'cutscene'
  | 'playing'
  | 'paused'
  | 'ending_cutscene'
  | 'victory'
  | 'gameover';

export type EndingKind =
  | 'victory_truck'
  | 'victory_helicopter'
  | 'victory_railway'
  | 'gameover_creature'
  | 'gameover_radiation';

export type PlayMode = 'solo' | 'bots' | 'multiplayer';

export type EscapeMode = 'truck' | 'helicopter' | 'railway';

export type CameraViewMode = 'first_person' | 'third_person';

export type WeatherType = 'mist' | 'acid_rain' | 'fallout_storm' | 'ash_blizzard';

export type ResourceId =
  | 'lead_sheet'
  | 'steel_plate'
  | 'copper_wire'
  | 'circuit_board'
  | 'fuel_cell'
  | 'battery_pack'
  | 'turbine_bearing'
  | 'welding_rod'
  | 'bandage_roll'
  | 'antiseptic'
  | 'iodine_vial';

export type ToolId = 'bolt_cutters' | 'plasma_cutter';

export type ToolsMap = Record<ToolId, boolean>;

export type DifficultyId = 'standard' | 'hardcore' | 'nightmare';

export type MutatorId = 'permanent_blizzard' | 'blind_flashlight' | 'double_stalkers';

export type OperatorClassId = 'engineer' | 'medic' | 'scout';

export interface RunConfig {
  difficulty: DifficultyId;
  mutators: MutatorId[];
  dailyDate: string | null; // YYYY-MM-DD when playing a Daily Run
  operatorClass?: OperatorClassId;
}

export interface GasMaskState {
  equipped: boolean;
  filterPct: number; // 0..100
  spareFilters: number;
  crackLevel: 0 | 1 | 2 | 3;
  condensation: number; // 0..1
}

export interface StealthState {
  crouched: boolean;
  hidingLockerId: string | null;
  holdingBreath: boolean;
  breathPct: number; // 0..100
  noiseLevel: number; // 0..100
}

export type ActiveMinigame =
  | {
      kind: 'breaker';
      breakerIndex: 0 | 1 | 2;
      sequence: number[];
    }
  | {
      kind: 'safe';
      safeId: string;
      safeLabel: string;
      combination: [number, number, number];
    }
  | null;

export type EscalationPhase = 0 | 1 | 2 | 3;

export type BlowoutPhase = 'calm' | 'warning' | 'active' | 'recovering';

export interface BlowoutState {
  phase: BlowoutPhase;
  timerSec: number;
  totalPhaseSec: number;
  sheltered: boolean;
  cycleCount: number;
  intensity: number; // 0..1 visual sky/screen distortion
}

export type TacticalPingKind = 'danger' | 'objective' | 'regroup' | 'breach';

export interface TacticalPing {
  id: string;
  kind: TacticalPingKind;
  label: string;
  x: number;
  y: number;
  z: number;
  senderName: string;
  createdAt: number;
  expiresAt: number;
}

export type BlackBoxEventKind =
  | 'start'
  | 'breaker'
  | 'close_call'
  | 'locker'
  | 'blowout'
  | 'electro_stun'
  | 'escape'
  | 'death';

export interface BlackBoxEvent {
  kind: BlackBoxEventKind;
  x: number;
  z: number;
  t: number;
  label: string;
}

export interface BlackBoxTelemetry {
  path: Array<{ x: number; z: number; t: number }>;
  events: BlackBoxEvent[];
  hitsTaken: number;
  electroStuns: number;
  blowoutsSurvived: number;
  lockerHides: number;
  dynamoCranks: number;
  pingsSent: number;
}

export type BadgeId =
  | 'ghost_of_pripyat'
  | 'tesla_tactician'
  | 'storm_shelter'
  | 'nightmare_liquidator'
  | 'speed_evac'
  | 'pripyat_archivist';

export interface TacticalInventory {
  flares: number;
  decoys: number;
  doorWelders: number;
}

export interface ActiveHoldoutState {
  active: boolean;
  remainingSec: number;
  totalSec: number;
  label: string;
}

export interface RadarBlipSnapshot {
  id: string;
  kind:
    | 'breaker_off'
    | 'breaker_on'
    | 'workshop'
    | 'escape'
    | 'squad'
    | 'squad_injured'
    | 'anomaly'
    | 'flare'
    | 'decoy'
    | 'hazard'
    | 'noise'
    | 'ping'
    | 'artifact'
    | 'supply_drop'
    | 'sleeper'
    | 'bioscan'
    | 'contraband'
    | 'tripwire';
  x: number;
  z: number;
  label?: string;
  intensity?: number; // 0..1 for faint radiation/motion blips
}

export type ZoneArtifactId = 'cherenkov_shard' | 'lead_sponge' | 'static_core';

export type GridPowerMode = 'floodlights' | 'mag_locks' | 'evac_overcharge';

export type CareerUpgradeId =
  | 'rig_arc_capacitor'
  | 'rig_stim_canister'
  | 'rig_thermal_optics'
  | 'gear_heavy_harness'
  | 'gear_veles_blueprint'
  | 'gear_reinforced_seals';

export type DetectorTier = 'echo' | 'veles';

export type EncumbranceTier = 'light' | 'heavy' | 'overburdened';

export type SectorLayoutVariantId = 'standard_grid' | 'north_lockdown' | 'east_surge';

export type SideContractId =
  | 'zero_lockers'
  | 'hauler_two_cores'
  | 'bioscan_breach'
  | 'iron_mind'
  | 'silent_sleepers'
  | 'artifact_hunter';

export interface AdaptiveStalkerState {
  lockerHides: number;
  flaresThrown: number;
  doorsWelded: number;
  lockerSuspicion: number; // 0..100
  flareResistance: number; // 0..100
  breachAggression: number; // 0..100
  activeAdaptationLabel: string | null;
}

export interface PsySanityState {
  stability: number; // 0..100
  psyBlockPills: number;
  hallucinationIntensity: number; // 0..1
  activePhantomDist: number | null;
}

export interface OperatorRigState {
  classId: OperatorClassId;
  name: string;
  cooldownSec: number;
  maxCooldownSec: number;
  activeEffectSec: number;
  chargesUsed: number;
  upgraded: boolean;
}

export interface DetectorState {
  active: boolean;
  tier: DetectorTier;
  nearestTargetDist: number | null;
  nearestTargetKind: 'artifact' | 'sleeper' | 'contraband' | 'hazard' | null;
  nearestTargetRelAngle: number; // radians relative to player yaw
  signalStrength: number; // 0..1
  targets: Array<{
    id: string;
    kind: 'artifact' | 'sleeper' | 'contraband' | 'hazard';
    relX: number; // normalized -1..1 in player-local detector space
    relZ: number; // normalized -1..1 (forward is -1)
    distMeters: number;
  }>;
}

export interface EncumbranceState {
  carryWeightKg: number;
  maxWeightKg: number;
  tier: EncumbranceTier;
  contrabandCount: number;
  totalContrabandInSector: number;
  greedMultiplier: number;
}

export interface BioScanVaultHud {
  id: string;
  label: string;
  x: number;
  z: number;
  progressSec: number;
  requiredSec: number;
  completed: boolean;
  scanningNow: boolean;
}

export interface SleeperNestSummary {
  total: number;
  awake: number;
  wokenThisRun: number;
}

export interface SideContractState {
  id: SideContractId;
  title: string;
  description: string;
  rewardCredits: number;
  completed: boolean;
  failed: boolean;
}

export interface GearWearState {
  flashlightCondition: number; // 0..100
  gasMaskSeal: number; // 0..100
  breachToolsCondition: number; // 0..100
  repairKits: number;
  needsMaintenance: boolean;
}

export interface CctvCameraFeedHud {
  id: string;
  label: string;
  sector: string;
  x: number;
  z: number;
  anomaliesInRange: number;
  nearestAnomalyPos: { x: number; z: number } | null;
  sleepersInRange: number;
  floodlightPulseCooldownSec: number;
  magLockCooldownSec: number;
}

export interface FieldRadioState {
  frequencyMhz: number;
  supplyDropCalled: boolean;
  supplyDropActive: boolean;
  supplyDropLooted: boolean;
  supplyDropPos: { x: number; z: number } | null;
  interceptedSafeCodes: string[];
  lastPatrolIntel: string | null;
}

export interface BandageChannelState {
  active: boolean;
  progressSec: number;
  totalSec: number;
  bleeding: boolean;
}

export interface RadarSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  maxRange: number;
  blips: RadarBlipSnapshot[];
}

export type CraftedItemId =
  | 'lead_armor_kit'
  | 'diesel_injector'
  | 'ignition_relay'
  | 'rotor_actuator'
  | 'avionics_module'
  | 'kerosene_pump'
  | 'tunnel_override_key'
  | 'rail_drive_coil'
  | 'blast_door_charge'
  | 'first_aid_kit'
  | 'antirad_med'
  | 'psy_block'
  | 'bolt_cutters'
  | 'plasma_cutter'
  | 'veles_detector'
  | 'repair_kit'
  | 'tactical_flare'
  | 'acoustic_decoy'
  | 'door_welder'
  | 'charcoal_filter';

export type InventoryMap = Record<ResourceId, number>;

export interface Recipe {
  id: CraftedItemId;
  name: string;
  category: 'escape' | 'medical' | 'tool' | 'tactical';
  escapeMode?: EscapeMode;
  description: string;
  ingredients: Partial<Record<ResourceId, number>>;
}

export interface WeatherConfig {
  id: WeatherType;
  label: string;
  shortDesc: string;
  visibilityFactor: number;
  radiationDrainMultiplier: number;
  vehicleEfficiency: number;
  outdoorMoveMultiplier: number;
  stealthBonus: number;
  fogDensity: number;
  skyColorHex: number;
}

export type PlayerHealthStatus = 'alive' | 'injured' | 'dead';

export interface PlayerVitalState {
  health: number;
  maxHealth: number;
  status: PlayerHealthStatus;
  bleedoutTimer: number;
  radiationSickness: number; // 0 to 100
  firstAidKits: number;
  antiRadMeds: number;
  downedCount: number;
}

export type BotDirective =
  | 'scavenge'
  | 'fix_power'
  | 'escort_player'
  | 'revive_player'
  | 'regroup_escape'
  | 'evade_anomaly'
  | 'hide_indoors';

export type CharacterEmotionTier =
  | 'composed'
  | 'alert'
  | 'shaken'
  | 'panicked'
  | 'defiant'
  | 'protective';

export interface SquadMemberHud {
  id: string;
  name: string;
  role: string;
  isBot: boolean;
  health: number;
  status: PlayerHealthStatus;
  directive: string;
  distanceMeters: number;
  speaking?: boolean;
  mbti?: string;
  emotionTier?: CharacterEmotionTier;
  stress?: number;
  trust?: number;
  mentalNote?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  channel: 'proximity' | 'radio' | 'system';
  reception?: 'clear' | 'faint' | 'radio';
  distanceMeters?: number;
  isBot?: boolean;
  isMimic?: boolean;
  emotionTier?: CharacterEmotionTier;
  timestamp: number;
}

export interface QuickMessagePreset {
  id: string;
  label: string;
  text: string;
  hotkey: string;
}

export interface GameHudSnapshot {
  phase: GamePhase;
  playMode: PlayMode;
  escapeMode: EscapeMode;
  cameraMode: CameraViewMode;
  fillWithBots: boolean;
  weather: WeatherType;
  radiationTimeLeft: number; // seconds
  geigerCpm: number;
  vitals: PlayerVitalState;
  stamina: number; // 0 to 100
  flashlightOn: boolean;
  flashlightBattery: number; // 0 to 100
  breakers: [boolean, boolean, boolean];
  powerRestored: boolean;
  inventory: InventoryMap;
  tools: ToolsMap;
  craftedParts: CraftedItemId[];
  installedParts: CraftedItemId[];
  creatureDistance: number;
  creatureState: 'patrol' | 'investigate' | 'windup' | 'lunge' | 'retreat';
  nearbyPrompt: string | null;
  interactTargetId: string | null;
  squad: SquadMemberHud[];
  roomCode: string | null;
  playerPos: { x: number; z: number; yaw: number };
  elapsedSec: number;
  causeOfDeath: string | null;
  lastEventBanner: string | null;
  endingKind: EndingKind | null;
  endingCutsceneProgress: number;
  nearCraftingWorkshop: boolean;
  workshopDistanceMeters: number;
  difficulty: DifficultyId;
  mutators: MutatorId[];
  dailyDate: string | null;
  operatorClass: OperatorClassId;
  gasMask: GasMaskState;
  stealth: StealthState;
  activeMinigame: ActiveMinigame;
  boltCooldownSec: number;
  tactical: TacticalInventory;
  escalationPhase: EscalationPhase;
  escalationLabel: string;
  surgeTimeLeft: number;
  holdout: ActiveHoldoutState | null;
  radar: RadarSnapshot;
  loreFoundInRun: number;
  gamepadConnected: boolean;
  blowout: BlowoutState;
  dynamoCooldownSec: number;
  activePings: TacticalPing[];
  blackBox: BlackBoxTelemetry;
  indoorLightsPowered: number;
  paBroadcast: { text: string; tone: 'escalation' | 'blowout' | 'clear'; expiresAt: number } | null;
  nearestShelter: { label: string; distanceMeters: number; bearing: string } | null;
  ownedArtifacts: ZoneArtifactId[];
  equippedArtifacts: ZoneArtifactId[];
  gridPowerMode: GridPowerMode;
  radio: FieldRadioState;
  bandage: BandageChannelState;
  mimicAlertActive: boolean;
  adaptiveAi: AdaptiveStalkerState;
  psy: PsySanityState;
  rig: OperatorRigState;
  detector: DetectorState;
  encumbrance: EncumbranceState;
  bioScans: BioScanVaultHud[];
  sleepers: SleeperNestSummary;
  layoutVariant: SectorLayoutVariantId;
  contracts: SideContractState[];
  gearWear: GearWearState;
  cctvFeeds: CctvCameraFeedHud[];
  nearSecurityDesk: boolean;
  weapons: WeaponsHudState;
}

export type FirearmId = 'makarov_pm' | 'toz34_shotgun' | 'aks74u_carbine';

export interface WeaponSlotHud {
  id: FirearmId;
  name: string;
  shortLabel: string;
  caliber: string;
  magAmmo: number;
  magSize: number;
  reserveAmmo: number;
}

export interface WeaponsHudState {
  equippedId: FirearmId | null;
  owned: WeaponSlotHud[];
  reloading: boolean;
  reloadProgress: number; // 0..1
  fireCooldownSec: number;
  mutantsKilled: number;
  mutantsRemaining: number;
  mutantsTotal: number;
  hitMarkerKind: 'none' | 'hit' | 'crit' | 'kill';
  hitMarkerTimerSec: number;
  lastTargetName: string | null;
  lastTargetHpPct: number | null;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  status: PlayerHealthStatus;
  flashlightOn: boolean;
  speaking: boolean;
}

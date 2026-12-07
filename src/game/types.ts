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
  | 'bolt_cutters'
  | 'plasma_cutter';

export type InventoryMap = Record<ResourceId, number>;

export interface Recipe {
  id: CraftedItemId;
  name: string;
  category: 'escape' | 'medical' | 'tool';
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

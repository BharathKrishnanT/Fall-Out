import type {
  BotDirective,
  CraftedItemId,
  EscapeMode,
  InventoryMap,
  PlayMode,
  PlayerVitalState,
  QuickMessagePreset,
  Recipe,
  ResourceId,
  ToolId,
  ToolsMap,
  WeatherConfig,
  WeatherType,
} from './types';

export const DEFAULT_RADIATION_TIME_SEC = 720; // 12-minute balanced countdown
export const ANTIRAD_TIME_EXTENSION_SEC = 90;
export const BLEEDOUT_DURATION_SEC = 45;

export const RESOURCE_META: Record<ResourceId, { name: string; short: string; kind: 'salvage' | 'med' }> = {
  lead_sheet: { name: 'Lead Shield Plate', short: 'Lead', kind: 'salvage' },
  steel_plate: { name: 'Reinforced Steel', short: 'Steel', kind: 'salvage' },
  copper_wire: { name: 'High-Volt Copper', short: 'Wire', kind: 'salvage' },
  circuit_board: { name: 'Control PCB', short: 'PCB', kind: 'salvage' },
  fuel_cell: { name: 'Pressurized Fuel', short: 'Fuel', kind: 'salvage' },
  battery_pack: { name: 'Industrial Cell', short: 'Battery', kind: 'salvage' },
  turbine_bearing: { name: 'Precision Bearing', short: 'Bearing', kind: 'salvage' },
  welding_rod: { name: 'Arc Weld Rods', short: 'Weld', kind: 'salvage' },
  bandage_roll: { name: 'Sterile Gauze', short: 'Gauze', kind: 'med' },
  antiseptic: { name: 'Field Antiseptic', short: 'Antiseptic', kind: 'med' },
  iodine_vial: { name: 'Potassium Iodide', short: 'Iodine', kind: 'med' },
};

export const TOOL_META: Record<
  ToolId,
  { name: string; short: string; opens: string; description: string }
> = {
  bolt_cutters: {
    name: 'Heavy Bolt Cutters',
    short: 'Bolt Cutters',
    opens: 'Chained Steel Boxes',
    description: 'High-leverage steel shears for snapping padlocks and chains on heavy supply boxes.',
  },
  plasma_cutter: {
    name: 'Industrial Plasma Cutter',
    short: 'Plasma Cutter',
    opens: 'Armored Vault Safes',
    description: 'Pressurized thermal torch capable of slicing reinforced Soviet bunker vault bolts.',
  },
};

export const ESCAPE_MODE_INFO: Record<
  EscapeMode,
  {
    title: string;
    vehicleName: string;
    zoneName: string;
    summary: string;
    requiredParts: CraftedItemId[];
    weatherNote: string;
    position: { x: number; z: number };
  }
> = {
  truck: {
    title: 'Shielded Truck',
    vehicleName: 'KAMAZ-4310 Lead Transport',
    zoneName: 'West Motor Pool',
    summary: 'Armor and refuel the heavy decontamination transport to punch through the outer checkpoint.',
    requiredParts: ['lead_armor_kit', 'diesel_injector', 'ignition_relay'],
    weatherNote: 'Resists fallout storms once armored; slowed in ash blizzards.',
    position: { x: -34, z: -6 },
  },
  helicopter: {
    title: 'Evac Helicopter',
    vehicleName: 'Mi-8 Emergency Airlift',
    zoneName: 'East Concrete Helipad',
    summary: 'Restore helipad beacon power and rebuild the rotor hydraulics and avionics for vertical extraction.',
    requiredParts: ['rotor_actuator', 'avionics_module', 'kerosene_pump'],
    weatherNote: 'Fastest departure in clear mist; acid rain and storms delay spin-up.',
    position: { x: 34, z: -12 },
  },
  railway: {
    title: 'Underground Railway',
    vehicleName: 'Secret Metro Tunnel D-4',
    zoneName: 'North Reactor Tunnel D-4',
    summary: 'Unlock the subterranean blast doors and assemble the armored rail draisine beneath Reactor No. 4.',
    requiredParts: ['tunnel_override_key', 'rail_drive_coil', 'blast_door_charge'],
    weatherNote: 'Sheltered from surface blizzards, but demands heavy electrical salvage.',
    position: { x: 0, z: -42 },
  },
};

export const CRAFTING_WORKSHOP_LOCATION = {
  name: 'Sector 4 Crafting Workshop',
  x: -11.5,
  z: 18.2,
  interactRadius: 7.5,
} as const;

export function isWithinCraftingWorkshop(
  x: number,
  z: number,
  radius: number = CRAFTING_WORKSHOP_LOCATION.interactRadius,
): boolean {
  return Math.hypot(x - CRAFTING_WORKSHOP_LOCATION.x, z - CRAFTING_WORKSHOP_LOCATION.z) <= radius;
}

export interface PlayModeRules {
  mode: PlayMode;
  label: string;
  radiationTimeSec: number;
  startingFirstAid: number;
  startingAntiRad: number;
  botCount: number;
  strikeCooldownSec: number;
  summary: string;
}

export function getPlayModeRules(
  playMode: PlayMode,
  humanPlayerCount = 1,
  fillWithBots = true,
): PlayModeRules {
  if (playMode === 'solo') {
    return {
      mode: 'solo',
      label: 'SOLO',
      radiationTimeSec: 840, // 14-minute solo survival buffer
      startingFirstAid: 2,
      startingAntiRad: 2,
      botCount: 0,
      strikeCooldownSec: 6.5,
      summary: 'Lone liquidator · 14m timer · Extra First-Aid & Anti-Rad · Fairer solo creature pacing',
    };
  }
  if (playMode === 'multiplayer') {
    const humans = Math.max(1, Math.min(4, humanPlayerCount));
    const backfill = fillWithBots ? Math.max(0, 4 - humans) : 0;
    return {
      mode: 'multiplayer',
      label: '4P ONLINE',
      radiationTimeSec: DEFAULT_RADIATION_TIME_SEC,
      startingFirstAid: 1,
      startingAntiRad: 1,
      botCount: backfill,
      strikeCooldownSec: 5.5,
      summary: fillWithBots
        ? 'Synchronized 4-player WebSocket room with AI squad backfill for empty slots'
        : 'Synchronized 4-player WebSocket room — human operators only',
    };
  }
  return {
    mode: 'bots',
    label: 'CO-OP + BOTS',
    radiationTimeSec: DEFAULT_RADIATION_TIME_SEC,
    startingFirstAid: 1,
    startingAntiRad: 1,
    botCount: 3,
    strikeCooldownSec: 5.5,
    summary: '4-operator squad with 3 interactive InCharacter AI bots · Shared creature aggro & revives',
  };
}

export function getCompassBearing(fromX: number, fromZ: number, toX: number, toZ: number): string {
  const dx = toX - fromX;
  const dz = toZ - fromZ; // -Z is North in Three.js world space
  if (Math.hypot(dx, dz) < 2) return 'HERE';
  const angle = Math.atan2(dx, -dz); // 0 = North, +PI/2 = East
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((angle / (Math.PI * 2)) * 8 + 8)) % 8;
  return dirs[idx];
}

export const RECIPES: Recipe[] = [
  // Truck recipes
  {
    id: 'lead_armor_kit',
    name: 'Lead-Lined Armor Plate',
    category: 'escape',
    escapeMode: 'truck',
    description: 'Shields the cab against lethal Reactor 4 gamma bursts during highway extraction.',
    ingredients: { lead_sheet: 2, steel_plate: 2, welding_rod: 1 },
  },
  {
    id: 'diesel_injector',
    name: 'High-Pressure Injector',
    category: 'escape',
    escapeMode: 'truck',
    description: 'Replaces corroded fuel lines so the heavy V8 diesel turns over in freezing mist.',
    ingredients: { copper_wire: 2, fuel_cell: 1, circuit_board: 1 },
  },
  {
    id: 'ignition_relay',
    name: 'Shielded Ignition Core',
    category: 'escape',
    escapeMode: 'truck',
    description: 'EMP-hardened starter circuit immune to anomalous electromagnetic surges.',
    ingredients: { battery_pack: 1, copper_wire: 2, circuit_board: 1 },
  },
  // Helicopter recipes
  {
    id: 'rotor_actuator',
    name: 'Hydraulic Rotor Actuator',
    category: 'escape',
    escapeMode: 'helicopter',
    description: 'Restores main swashplate pitch control on the grounded Mi-8 airframe.',
    ingredients: { steel_plate: 2, turbine_bearing: 1, copper_wire: 1 },
  },
  {
    id: 'avionics_module',
    name: 'Shielded Avionics Unit',
    category: 'escape',
    escapeMode: 'helicopter',
    description: 'Lead-cased navigation gyro that stabilizes flight through radioactive interference.',
    ingredients: { circuit_board: 2, battery_pack: 1, lead_sheet: 1 },
  },
  {
    id: 'kerosene_pump',
    name: 'Pressurized Fuel Pump',
    category: 'escape',
    escapeMode: 'helicopter',
    description: 'Feeds aviation kerosene into twin Klimov turbines for emergency liftoff.',
    ingredients: { fuel_cell: 2, turbine_bearing: 1, welding_rod: 1 },
  },
  // Railway recipes
  {
    id: 'tunnel_override_key',
    name: 'Encrypted Track Override',
    category: 'escape',
    escapeMode: 'railway',
    description: 'Bypasses Soviet containment interlocks sealing Underground Line D-4.',
    ingredients: { circuit_board: 2, copper_wire: 1, battery_pack: 1 },
  },
  {
    id: 'rail_drive_coil',
    name: 'Traction Drive Coil',
    category: 'escape',
    escapeMode: 'railway',
    description: 'Rewinds the armored railcar motor for high-speed subterranean departure.',
    ingredients: { copper_wire: 2, steel_plate: 2, turbine_bearing: 1 },
  },
  {
    id: 'blast_door_charge',
    name: 'Thermite Seal Breacher',
    category: 'escape',
    escapeMode: 'railway',
    description: 'Cuts fused hydraulic bolts locking the outer subterranean bulkhead.',
    ingredients: { fuel_cell: 1, welding_rod: 1, lead_sheet: 1 },
  },
  // Medical recipes
  {
    id: 'first_aid_kit',
    name: 'Trauma First-Aid Kit',
    category: 'medical',
    description: 'Stops bleeding, restores +45 HP, or revives an injured operator.',
    ingredients: { bandage_roll: 1, antiseptic: 1 },
  },
  {
    id: 'antirad_med',
    name: 'Anti-Rad KI Injector',
    category: 'medical',
    description: 'Extends survival countdown by +90s and flushes 45% radiation poisoning.',
    ingredients: { iodine_vial: 1, antiseptic: 1 },
  },
  {
    id: 'psy_block',
    name: 'Psy-Block Stabilizer Pills',
    category: 'medical',
    description: 'Restores +55% Psy-Stability and disperses active phantom hallucinations ([6]).',
    ingredients: { iodine_vial: 1, bandage_roll: 1 },
  },
  // Breaching tool recipes (also scavengeable indoors!)
  {
    id: 'bolt_cutters',
    name: 'Heavy Bolt Cutters',
    category: 'tool',
    description: 'Cuts padlocks and security chains on locked steel supply boxes.',
    ingredients: { steel_plate: 2, welding_rod: 1 },
  },
  {
    id: 'plasma_cutter',
    name: 'Industrial Plasma Cutter',
    category: 'tool',
    description: 'Breaches heavy Soviet armored safes containing rare extraction assemblies.',
    ingredients: { battery_pack: 1, fuel_cell: 1, welding_rod: 1 },
  },
  {
    id: 'veles_detector',
    name: 'Veles Artifact Radar Scope',
    category: 'tool',
    description: 'Upgrades your handheld Echo clicker to a 42m phosphor scope tracking artifacts, sleepers & cores ([H]).',
    ingredients: { circuit_board: 1, battery_pack: 1, copper_wire: 1 },
  },
  {
    id: 'repair_kit',
    name: 'Field Maintenance Kit',
    category: 'tactical',
    description: 'Restores Flashlight dynamo, GP-5 mask seals & breaching tool condition to 100% in the field ([7]).',
    ingredients: { steel_plate: 1, copper_wire: 1 },
  },
  // Tactical defense & distraction gear (Craftable at the Workshop)
  {
    id: 'tactical_flare',
    name: 'Magnesium Lure Flare',
    category: 'tactical',
    description: 'Throwable thermal flare that lures nearby anomalies away from buildings and breakers for 12s.',
    ingredients: { fuel_cell: 1, copper_wire: 1 },
  },
  {
    id: 'acoustic_decoy',
    name: 'Soviet Acoustic Decoy',
    category: 'tactical',
    description: 'Deployable high-frequency radio emitter that draws creatures within 46m for 16s.',
    ingredients: { battery_pack: 1, copper_wire: 1, circuit_board: 1 },
  },
  {
    id: 'door_welder',
    name: 'Arc Door Welder Charge',
    category: 'tactical',
    description: 'Welds a closed steel door shut so even the Flayed Goliath needs 4 heavy slams to breach it.',
    ingredients: { welding_rod: 1, steel_plate: 1 },
  },
  {
    id: 'charcoal_filter',
    name: 'GP-5 Charcoal Filter',
    category: 'tactical',
    description: 'Replaceable Soviet gas mask canister restoring 100% filtration (-42% radiation drain while sealed).',
    ingredients: { iodine_vial: 1, lead_sheet: 1 },
  },
];

export const WEATHER_CONFIGS: Record<WeatherType, WeatherConfig> = {
  mist: {
    id: 'mist',
    label: 'Overcast Mist',
    shortDesc: 'Baseline radiation · Clear sightlines',
    visibilityFactor: 1.0,
    radiationDrainMultiplier: 1.0,
    vehicleEfficiency: 1.0,
    outdoorMoveMultiplier: 1.0,
    stealthBonus: 0,
    fogDensity: 0.017,
    skyColorHex: 0x161c22,
  },
  acid_rain: {
    id: 'acid_rain',
    label: 'Acid Rain Squall',
    shortDesc: '1.2x Rad · Masks footsteps · Wet prep',
    visibilityFactor: 0.72,
    radiationDrainMultiplier: 1.2,
    vehicleEfficiency: 0.85,
    outdoorMoveMultiplier: 0.94,
    stealthBonus: 0.28,
    fogDensity: 0.024,
    skyColorHex: 0x10171b,
  },
  fallout_storm: {
    id: 'fallout_storm',
    label: 'Fallout Ion Storm',
    shortDesc: '1.65x Rad · Severe interference',
    visibilityFactor: 0.56,
    radiationDrainMultiplier: 1.65,
    vehicleEfficiency: 0.72,
    outdoorMoveMultiplier: 0.9,
    stealthBonus: 0.15,
    fogDensity: 0.031,
    skyColorHex: 0x181b15,
  },
  ash_blizzard: {
    id: 'ash_blizzard',
    label: 'Graphite Ash Squall',
    shortDesc: '1.35x Rad · Heavy drag · Low vision',
    visibilityFactor: 0.48,
    radiationDrainMultiplier: 1.35,
    vehicleEfficiency: 0.78,
    outdoorMoveMultiplier: 0.82,
    stealthBonus: 0.35,
    fogDensity: 0.035,
    skyColorHex: 0x1b1e20,
  },
};

export const WEATHER_ORDER: WeatherType[] = ['mist', 'acid_rain', 'fallout_storm', 'ash_blizzard'];

export const QUICK_MESSAGES: QuickMessagePreset[] = [
  { id: 'revive', label: 'Need Revive', text: 'I am injured! Bring a first-aid kit now!', hotkey: 'F1' },
  { id: 'power', label: 'Fix Power', text: 'Focus on the Sector 4 power breakers!', hotkey: 'F2' },
  { id: 'follow', label: 'Follow Me', text: 'Squad, regroup and follow my lead.', hotkey: 'F3' },
  { id: 'calm', label: 'Stay Steady', text: 'Breathe, squad—stay calm, I trust you, we got this.', hotkey: 'F4' },
  { id: 'hide', label: 'Hide Indoors', text: 'Hide inside the nearest building and close the door!', hotkey: 'F5' },
  { id: 'extract', label: 'To Extraction', text: 'Head to the extraction zone immediately!', hotkey: 'F6' },
];

export function createEmptyInventory(): InventoryMap {
  return {
    lead_sheet: 1,
    steel_plate: 1,
    copper_wire: 1,
    circuit_board: 0,
    fuel_cell: 0,
    battery_pack: 0,
    turbine_bearing: 0,
    welding_rod: 1,
    bandage_roll: 1,
    antiseptic: 1,
    iodine_vial: 1,
  };
}

export function createInitialVitals(): PlayerVitalState {
  return {
    health: 100,
    maxHealth: 100,
    status: 'alive',
    bleedoutTimer: 0,
    radiationSickness: 0,
    firstAidKits: 1,
    antiRadMeds: 1,
    downedCount: 0,
  };
}

export function createInitialTools(): ToolsMap {
  return {
    bolt_cutters: false,
    plasma_cutter: false,
  };
}

export function canOpenContainer(
  containerKind: 'standard' | 'locked_box' | 'locked_safe',
  tools: ToolsMap,
): { canOpen: boolean; requiredTool: ToolId | null; toolName: string | null } {
  if (containerKind === 'standard') {
    return { canOpen: true, requiredTool: null, toolName: null };
  }
  const requiredTool: ToolId = containerKind === 'locked_box' ? 'bolt_cutters' : 'plasma_cutter';
  return {
    canOpen: Boolean(tools[requiredTool]),
    requiredTool,
    toolName: TOOL_META[requiredTool].name,
  };
}

export function getRecipesForMode(escapeMode: EscapeMode): Recipe[] {
  return RECIPES.filter(
    (r) =>
      r.category === 'medical' ||
      r.category === 'tool' ||
      r.category === 'tactical' ||
      r.escapeMode === escapeMode,
  );
}

export function canCraftRecipe(recipe: Recipe, inventory: InventoryMap): boolean {
  for (const [resKey, needed] of Object.entries(recipe.ingredients)) {
    const have = inventory[resKey as ResourceId] ?? 0;
    if (have < (needed ?? 0)) return false;
  }
  return true;
}

export function craftRecipe(
  recipe: Recipe,
  inventory: InventoryMap,
): { ok: boolean; inventory: InventoryMap } {
  if (!canCraftRecipe(recipe, inventory)) {
    return { ok: false, inventory };
  }
  const next: InventoryMap = { ...inventory };
  for (const [resKey, needed] of Object.entries(recipe.ingredients)) {
    const key = resKey as ResourceId;
    next[key] = Math.max(0, (next[key] ?? 0) - (needed ?? 0));
  }
  return { ok: true, inventory: next };
}

export function applyFirstAid(vitals: PlayerVitalState): { used: boolean; vitals: PlayerVitalState; message: string } {
  if (vitals.firstAidKits <= 0) {
    return { used: false, vitals, message: 'No First-Aid Kits left. Loot safes/boxes or craft at the Crafting Workshop.' };
  }
  if (vitals.status === 'dead') {
    return { used: false, vitals, message: 'Operator flatlined.' };
  }
  if (vitals.status === 'injured') {
    return {
      used: true,
      vitals: {
        ...vitals,
        status: 'alive',
        health: 65,
        bleedoutTimer: 0,
        firstAidKits: vitals.firstAidKits - 1,
      },
      message: 'Self-revived with Trauma First-Aid Kit (65 HP).',
    };
  }
  if (vitals.health >= vitals.maxHealth) {
    return { used: false, vitals, message: 'Health is already full.' };
  }
  const healed = Math.min(vitals.maxHealth, vitals.health + 45);
  return {
    used: true,
    vitals: {
      ...vitals,
      health: healed,
      firstAidKits: vitals.firstAidKits - 1,
    },
    message: `Applied First-Aid Kit (${Math.round(healed)} HP).`,
  };
}

export function applyAntiRad(
  vitals: PlayerVitalState,
  radiationTimeLeft: number,
): { used: boolean; vitals: PlayerVitalState; radiationTimeLeft: number; message: string } {
  if (vitals.antiRadMeds <= 0) {
    return {
      used: false,
      vitals,
      radiationTimeLeft,
      message: 'No Anti-Rad injectors left. Scavenge iodine & antiseptic.',
    };
  }
  if (vitals.status === 'dead') {
    return { used: false, vitals, radiationTimeLeft, message: 'Operator flatlined.' };
  }
  const nextTime = Math.min(DEFAULT_RADIATION_TIME_SEC + 180, radiationTimeLeft + ANTIRAD_TIME_EXTENSION_SEC);
  const nextRad = Math.max(0, vitals.radiationSickness - 45);
  return {
    used: true,
    vitals: {
      ...vitals,
      radiationSickness: nextRad,
      antiRadMeds: vitals.antiRadMeds - 1,
    },
    radiationTimeLeft: nextTime,
    message: `Potassium Iodide injected (+${ANTIRAD_TIME_EXTENSION_SEC}s survival time).`,
  };
}

/**
 * Creature strike rule:
 * - First lethal drop leaves the operator 'injured' (bleeding out) rather than instant kill
 *   so teammates, bots, or self First-Aid Kits can revive them.
 * - Subsequent strikes while 'injured' are fatal.
 */
export function resolveCreatureStrike(
  vitals: PlayerVitalState,
  damage = 45,
): { vitals: PlayerVitalState; outcome: 'wounded' | 'injured_downed' | 'killed' } {
  if (vitals.status === 'dead') {
    return { vitals, outcome: 'killed' };
  }
  if (vitals.status === 'injured') {
    return {
      vitals: { ...vitals, health: 0, status: 'dead', bleedoutTimer: 0 },
      outcome: 'killed',
    };
  }
  const remaining = vitals.health - damage;
  if (remaining > 0) {
    return {
      vitals: { ...vitals, health: remaining },
      outcome: 'wounded',
    };
  }
  // Leave player injured rather than killing immediately (up to 2 knockdowns before fatal)
  if (vitals.downedCount < 2) {
    return {
      vitals: {
        ...vitals,
        health: 15,
        status: 'injured',
        bleedoutTimer: BLEEDOUT_DURATION_SEC,
        downedCount: vitals.downedCount + 1,
      },
      outcome: 'injured_downed',
    };
  }
  return {
    vitals: { ...vitals, health: 0, status: 'dead', bleedoutTimer: 0 },
    outcome: 'killed',
  };
}

export function stepRadiationClock(
  radiationTimeLeft: number,
  vitals: PlayerVitalState,
  weather: WeatherType,
  nearHotspot: boolean,
  dt: number,
): { radiationTimeLeft: number; vitals: PlayerVitalState; diedOfRadiation: boolean } {
  const cfg = WEATHER_CONFIGS[weather];
  const hotspotMult = nearHotspot ? 1.55 : 1.0;
  const drain = dt * cfg.radiationDrainMultiplier * hotspotMult;
  const nextTime = Math.max(0, radiationTimeLeft - drain);

  const exposureRatio = 1 - Math.min(1, nextTime / DEFAULT_RADIATION_TIME_SEC);
  const nextSickness = Math.min(100, Math.max(vitals.radiationSickness, exposureRatio * 100));

  let nextVitals: PlayerVitalState = {
    ...vitals,
    radiationSickness: nextSickness,
  };

  if (nextVitals.status === 'injured') {
    const nextBleed = Math.max(0, nextVitals.bleedoutTimer - dt);
    if (nextBleed <= 0) {
      nextVitals = { ...nextVitals, status: 'dead', health: 0, bleedoutTimer: 0 };
    } else {
      nextVitals = { ...nextVitals, bleedoutTimer: nextBleed };
    }
  }

  if (nextTime <= 0 && nextVitals.status !== 'dead') {
    nextVitals = { ...nextVitals, status: 'dead', health: 0, radiationSickness: 100 };
    return { radiationTimeLeft: 0, vitals: nextVitals, diedOfRadiation: true };
  }

  return { radiationTimeLeft: nextTime, vitals: nextVitals, diedOfRadiation: false };
}

export function checkEscapeReady(
  escapeMode: EscapeMode,
  breakers: [boolean, boolean, boolean],
  installedParts: CraftedItemId[],
): { ready: boolean; powerCount: number; partsCount: number; totalParts: number } {
  const powerCount = breakers.filter(Boolean).length;
  const required = ESCAPE_MODE_INFO[escapeMode].requiredParts;
  const partsCount = required.filter((p) => installedParts.includes(p)).length;
  return {
    ready: powerCount === 3 && partsCount === required.length,
    powerCount,
    partsCount,
    totalParts: required.length,
  };
}

export function computeProximityReception(
  distanceMeters: number,
  channel: 'proximity' | 'radio',
): 'clear' | 'faint' | 'radio' {
  if (channel === 'radio') return 'radio';
  if (distanceMeters <= 18) return 'clear';
  if (distanceMeters <= 34) return 'faint';
  return 'radio';
}

export function interpretSquadCommand(text: string): {
  directive: BotDirective;
  botName: string;
  reply: string;
} {
  const lower = text.toLowerCase();
  if (/(revive|heal|med|injured|down|help|bleed)/i.test(lower)) {
    return {
      directive: 'revive_player',
      botName: 'Dr. Kovalenko',
      reply: 'Copy that — moving to your position with a trauma kit. Hang on!',
    };
  }
  if (/(power|breaker|light|generator|substation|switch)/i.test(lower)) {
    return {
      directive: 'fix_power',
      botName: 'Eng. Petrenko',
      reply: 'Moving to the nearest offline Sector 4 breaker box now.',
    };
  }
  if (/(follow|regroup|stay|cover|watch|behind)/i.test(lower)) {
    return {
      directive: 'escort_player',
      botName: 'Sgt. Volkov',
      reply: 'Forming up on your six. Keeping flashlights swept on the flanks.',
    };
  }
  if (/(extract|escape|truck|heli|chopper|rail|tunnel|train|leave)/i.test(lower)) {
    return {
      directive: 'regroup_escape',
      botName: 'Sgt. Volkov',
      reply: 'Rendezvous at the extraction point — bringing salvaged parts!',
    };
  }
  if (/(hide|shelter|indoor|inside|bunker|room|close.*door|take cover)/i.test(lower)) {
    return {
      directive: 'hide_indoors',
      botName: 'Sgt. Volkov',
      reply: 'Copy! Ducking into the nearest building and shutting the steel door behind us.',
    };
  }
  if (/(creature|monster|stalker|anomaly|run|contact)/i.test(lower)) {
    return {
      directive: 'hide_indoors',
      botName: 'Sgt. Volkov',
      reply: 'Eyes sharp! Getting into cover behind a steel door until it passes!',
    };
  }
  return {
    directive: 'scavenge',
    botName: 'Eng. Petrenko',
    reply: 'Roger. Sweeping the yard for lead plates, wiring, and iodine.',
  };
}

export function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

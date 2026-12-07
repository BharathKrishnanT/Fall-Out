import type {
  CraftedItemId,
  EscapeMode,
  InventoryMap,
  PlayMode,
  ResourceId,
  ToolsMap,
} from './types';
import {
  CRAFTING_WORKSHOP_LOCATION,
  ESCAPE_MODE_INFO,
  RECIPES,
  RESOURCE_META,
  canCraftRecipe,
  checkEscapeReady,
  createEmptyInventory,
  createInitialTools,
  getCompassBearing,
  getPlayModeRules,
  isWithinCraftingWorkshop,
} from './rules';

export interface BreakerLocation {
  index: 0 | 1 | 2;
  id: string;
  label: string;
  zone: string;
  x: number;
  z: number;
}

export const POWER_BREAKER_LOCATIONS: readonly BreakerLocation[] = [
  { index: 0, id: 'breaker_0', label: 'Breaker #1', zone: 'West Courtyard', x: -12, z: 6 },
  { index: 1, id: 'breaker_1', label: 'Breaker #2', zone: 'East Generator Yard', x: 21, z: 4 },
  { index: 2, id: 'breaker_2', label: 'Breaker #3', zone: 'North Substation', x: 0, z: -24 },
];

export type ChecklistStepStatus = 'done' | 'ready' | 'in_progress' | 'pending';

export interface ChecklistItem {
  id: string;
  label: string;
  detail: string;
  status: ChecklistStepStatus;
  statusText: string;
  canCraftNow?: boolean;
  partId?: CraftedItemId;
}

export interface ChecklistSection {
  id: 'power' | 'parts' | 'extract';
  stepNumber: number;
  title: string;
  progressText: string;
  completed: boolean;
  items: ChecklistItem[];
}

export interface ModeChecklist {
  escapeMode: EscapeMode;
  escapeTitle: string;
  vehicleName: string;
  zoneName: string;
  playMode: PlayMode;
  playModeLabel: string;
  playModeTip: string;
  completedSteps: number;
  totalSteps: number;
  nextAction: string;
  sections: ChecklistSection[];
  toolsSummary: {
    boltCutters: boolean;
    plasmaCutter: boolean;
  };
}

export interface BuildChecklistInput {
  escapeMode: EscapeMode;
  playMode: PlayMode;
  fillWithBots?: boolean;
  breakers: [boolean, boolean, boolean];
  inventory: InventoryMap;
  tools: ToolsMap;
  craftedParts: CraftedItemId[];
  installedParts: CraftedItemId[];
  playerPos?: { x: number; z: number };
  nearCraftingWorkshop?: boolean;
}

function formatBearing(
  playerPos: { x: number; z: number } | undefined,
  targetX: number,
  targetZ: number,
  fallback: string,
): string {
  if (!playerPos) return fallback;
  const dist = Math.round(Math.hypot(targetX - playerPos.x, targetZ - playerPos.z));
  const dir = getCompassBearing(playerPos.x, playerPos.z, targetX, targetZ);
  return dir === 'HERE' ? 'At target' : `${dist}m ${dir}`;
}

function formatIngredientsLine(
  ingredients: Partial<Record<ResourceId, number>>,
  inventory: InventoryMap,
  isPreview: boolean,
): string {
  return Object.entries(ingredients)
    .map(([resKey, needed]) => {
      const key = resKey as ResourceId;
      const req = needed ?? 0;
      const short = RESOURCE_META[key]?.short ?? key;
      if (isPreview) {
        return `${req} ${short}`;
      }
      const have = Math.min(req, inventory[key] ?? 0);
      return `${have}/${req} ${short}`;
    })
    .join(' · ');
}

function getPlayModeTip(playMode: PlayMode, fillWithBots: boolean): string {
  if (playMode === 'solo') {
    return 'Solo · 14m timer · Extra medkits — press [1] to self-revive if downed.';
  }
  if (playMode === 'multiplayer') {
    return fillWithBots
      ? '4P Online · Shared breakers & parts · Revive downed allies [E] · AI fills open slots.'
      : '4P Online · Shared breakers & vehicle installs · Revive downed allies [E].';
  }
  return 'Co-op + Bots · Command squad with F2 (Fix Power) & F6 (Extraction) or chat.';
}

function getExtractionActionLabel(escapeMode: EscapeMode): string {
  if (escapeMode === 'truck') return 'Board & launch Shielded Truck';
  if (escapeMode === 'helicopter') return 'Board & launch Evac Helicopter';
  return 'Breach D-4 & depart on Railcar';
}

export function buildModeChecklist(
  input: BuildChecklistInput,
  options?: { isPreview?: boolean },
): ModeChecklist {
  const isPreview = options?.isPreview ?? false;
  const {
    escapeMode,
    playMode,
    fillWithBots = true,
    breakers,
    inventory,
    tools,
    craftedParts,
    installedParts,
    playerPos,
  } = input;

  const escapeInfo = ESCAPE_MODE_INFO[escapeMode];
  const playRules = getPlayModeRules(playMode, 1, fillWithBots);
  const escapeReady = checkEscapeReady(escapeMode, breakers, installedParts);

  // Section 1: 3 Sector 4 Power Breakers
  const powerItems: ChecklistItem[] = POWER_BREAKER_LOCATIONS.map((b) => {
    const online = breakers[b.index];
    return {
      id: b.id,
      label: `${b.label} — ${b.zone}`,
      detail: online
        ? 'Grid relay energized'
        : `${formatBearing(playerPos, b.x, b.z, b.zone)} · Press [E] to flip switch`,
      status: online ? 'done' : 'pending',
      statusText: online ? 'Online' : 'Offline',
    };
  });

  const nearWorkshop =
    input.nearCraftingWorkshop ??
    (playerPos ? isWithinCraftingWorkshop(playerPos.x, playerPos.z) : false);
  const workshopLoc = playerPos
    ? formatBearing(
        playerPos,
        CRAFTING_WORKSHOP_LOCATION.x,
        CRAFTING_WORKSHOP_LOCATION.z,
        'West Courtyard',
      )
    : 'West Courtyard';

  // Section 2: Mode-specific 3 vehicle assemblies
  const partItems: ChecklistItem[] = escapeInfo.requiredParts.map((partId) => {
    const recipe = RECIPES.find((r) => r.id === partId);
    const name = recipe?.name ?? partId;
    const isInstalled = installedParts.includes(partId);
    const isCrafted = craftedParts.includes(partId);
    const craftableNow = !isInstalled && !isCrafted && Boolean(recipe && canCraftRecipe(recipe, inventory));

    let status: ChecklistStepStatus = 'pending';
    let statusText = 'Scavenge';
    let detail = recipe
      ? formatIngredientsLine(recipe.ingredients, inventory, isPreview)
      : 'Scavenge safes, boxes & rooms';

    if (isInstalled) {
      status = 'done';
      statusText = 'Installed';
      detail = `Mounted on ${escapeInfo.vehicleName}`;
    } else if (isCrafted) {
      status = 'ready';
      statusText = 'Install [E]';
      detail = `Carry to ${escapeInfo.zoneName} (${formatBearing(
        playerPos,
        escapeInfo.position.x,
        escapeInfo.position.z,
        escapeInfo.zoneName,
      )})`;
    } else if (craftableNow) {
      status = 'ready';
      statusText = nearWorkshop ? 'Workshop [E]' : 'At Workshop';
      detail = nearWorkshop
        ? `At Crafting Workshop — use bench [E] (${detail})`
        : `Ready — craft at Workshop (${workshopLoc})`;
    }

    return {
      id: `part_${partId}`,
      label: name,
      detail,
      status,
      statusText,
      canCraftNow: craftableNow,
      partId,
    };
  });

  // Section 3: Final Extraction Launch
  const extractLoc = playerPos
    ? formatBearing(playerPos, escapeInfo.position.x, escapeInfo.position.z, escapeInfo.zoneName)
    : null;
  const extractZoneWithBearing = extractLoc
    ? `${escapeInfo.zoneName} (${extractLoc})`
    : escapeInfo.zoneName;
  const extractItem: ChecklistItem = {
    id: `extract_${escapeMode}`,
    label: getExtractionActionLabel(escapeMode),
    detail: escapeReady.ready
      ? `All systems green · Go to ${extractZoneWithBearing} & press [E]`
      : `Requires 3/3 breakers & 3/3 installed parts at ${extractZoneWithBearing}`,
    status: escapeReady.ready ? 'ready' : 'pending',
    statusText: escapeReady.ready ? 'Ready [E]' : 'Locked',
  };

  const sections: ChecklistSection[] = [
    {
      id: 'power',
      stepNumber: 1,
      title: 'Restore Sector 4 Power',
      progressText: `${escapeReady.powerCount}/3`,
      completed: escapeReady.powerCount === 3,
      items: powerItems,
    },
    {
      id: 'parts',
      stepNumber: 2,
      title: `Assemble ${escapeInfo.title}`,
      progressText: `${escapeReady.partsCount}/${escapeReady.totalParts}`,
      completed: escapeReady.partsCount === escapeReady.totalParts,
      items: partItems,
    },
    {
      id: 'extract',
      stepNumber: 3,
      title: 'Launch Extraction',
      progressText: escapeReady.ready ? 'GO' : '0/1',
      completed: false,
      items: [extractItem],
    },
  ];

  // Overall checklist step counter: 3 breakers + 3 parts + 1 extraction launch = 7 steps
  const completedSteps = escapeReady.powerCount + escapeReady.partsCount;
  const totalSteps = 3 + escapeReady.totalParts + 1;

  // Determine single clearest next action for the player
  const craftedWaiting = partItems.find((p) => p.statusText === 'Install [E]');
  const craftablePart = partItems.find((p) => p.canCraftNow);
  const offlineBreaker = POWER_BREAKER_LOCATIONS.find((b) => !breakers[b.index]);

  let nextAction: string;
  if (escapeReady.ready) {
    nextAction = `Head to ${escapeInfo.zoneName} (${extractLoc}) and press [E] to escape!`;
  } else if (craftedWaiting) {
    nextAction = `Deliver ${craftedWaiting.label} to ${escapeInfo.zoneName} (${extractLoc}) [E].`;
  } else if (craftablePart) {
    nextAction = nearWorkshop
      ? `Use the Crafting Workshop bench [E] to assemble ${craftablePart.label}.`
      : `Visit Crafting Workshop (${workshopLoc}) to assemble ${craftablePart.label}.`;
  } else if (offlineBreaker) {
    const bLoc = formatBearing(playerPos, offlineBreaker.x, offlineBreaker.z, offlineBreaker.zone);
    nextAction = `Flip ${offlineBreaker.label} (${bLoc}) and loot safes & boxes for spares.`;
  } else {
    const missingPart = partItems.find((p) => p.status !== 'done');
    nextAction = missingPart
      ? `Loot safes & boxes for ${missingPart.label}, then craft at Workshop (${workshopLoc}).`
      : `Return to ${escapeInfo.zoneName} to launch extraction.`;
  }

  return {
    escapeMode,
    escapeTitle: escapeInfo.title,
    vehicleName: escapeInfo.vehicleName,
    zoneName: escapeInfo.zoneName,
    playMode,
    playModeLabel: playRules.label,
    playModeTip: getPlayModeTip(playMode, fillWithBots),
    completedSteps,
    totalSteps,
    nextAction,
    sections,
    toolsSummary: {
      boltCutters: tools.bolt_cutters,
      plasmaCutter: tools.plasma_cutter,
    },
  };
}

export function buildPreviewChecklist(
  escapeMode: EscapeMode,
  playMode: PlayMode,
  fillWithBots = true,
): ModeChecklist {
  return buildModeChecklist(
    {
      escapeMode,
      playMode,
      fillWithBots,
      breakers: [false, false, false],
      inventory: createEmptyInventory(),
      tools: createInitialTools(),
      craftedParts: [],
      installedParts: [],
    },
    { isPreview: true },
  );
}

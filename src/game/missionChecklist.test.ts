import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POWER_BREAKER_LOCATIONS,
  buildModeChecklist,
  buildPreviewChecklist,
} from './missionChecklist';
import { ESCAPE_MODE_INFO, createEmptyInventory, createInitialTools } from './rules';
import type { EscapeMode, PlayMode } from './types';

test('buildPreviewChecklist returns distinct 3-step roadmaps for every Escape Mode', () => {
  const modes: EscapeMode[] = ['truck', 'helicopter', 'railway'];
  const partSets = new Set<string>();

  for (const mode of modes) {
    const checklist = buildPreviewChecklist(mode, 'bots', true);
    assert.equal(checklist.escapeMode, mode);
    assert.equal(checklist.escapeTitle, ESCAPE_MODE_INFO[mode].title);
    assert.equal(checklist.sections.length, 3);
    assert.equal(checklist.sections[0].items.length, 3, `${mode} should list all 3 breakers`);
    assert.equal(checklist.sections[1].items.length, 3, `${mode} should list 3 required vehicle parts`);
    assert.equal(checklist.sections[2].items.length, 1, `${mode} should list final extraction step`);
    assert.equal(checklist.totalSteps, 7);
    assert.equal(checklist.completedSteps, 0);

    const partIds = checklist.sections[1].items.map((item) => item.partId).join(',');
    partSets.add(partIds);
  }

  assert.equal(partSets.size, 3, 'Each escape mode must have its own unique set of 3 vehicle parts');
});

test('buildPreviewChecklist provides tailored guidance for every Play Mode', () => {
  const playModes: PlayMode[] = ['solo', 'bots', 'multiplayer'];
  const tips = new Set<string>();

  for (const pm of playModes) {
    const checklist = buildPreviewChecklist('truck', pm, true);
    assert.equal(checklist.playMode, pm);
    assert.ok(checklist.playModeTip.length > 10);
    tips.add(checklist.playModeTip);
  }

  assert.equal(tips.size, 3, 'Solo, Co-op + Bots, and 4P Online must each have distinct guidance');
});

test('buildModeChecklist tracks live progression from scavenging to craftable, crafted, installed, and extraction ready', () => {
  const inv = createEmptyInventory();
  // Give enough materials to craft lead_armor_kit (2 lead, 2 steel, 1 weld)
  inv.lead_sheet = 2;
  inv.steel_plate = 2;
  inv.welding_rod = 1;

  // Step 1: 1 breaker online + 1 part ready to craft
  const mid = buildModeChecklist({
    escapeMode: 'truck',
    playMode: 'solo',
    breakers: [true, false, false],
    inventory: inv,
    tools: createInitialTools(),
    craftedParts: [],
    installedParts: [],
    playerPos: { x: 0, z: 24 },
  });

  assert.equal(mid.sections[0].progressText, '1/3');
  assert.equal(mid.sections[0].items[0].status, 'done');
  assert.equal(mid.sections[0].items[1].status, 'pending');
  assert.match(mid.sections[0].items[1].detail, /\d+m\s+[NSEW]/, 'Offline breaker should show live distance & compass bearing');

  const armorItem = mid.sections[1].items[0];
  assert.equal(armorItem.partId, 'lead_armor_kit');
  assert.equal(armorItem.status, 'ready');
  assert.equal(armorItem.statusText, 'At Workshop');
  assert.equal(armorItem.canCraftNow, true);
  assert.match(mid.nextAction, /Visit Crafting Workshop .* to assemble Lead-Lined Armor Plate/);

  // Inside the Crafting Workshop: prompts [E] workbench assembly directly
  const atWorkshop = buildModeChecklist({
    escapeMode: 'truck',
    playMode: 'solo',
    breakers: [true, false, false],
    inventory: inv,
    tools: createInitialTools(),
    craftedParts: [],
    installedParts: [],
    playerPos: { x: -11.5, z: 18.2 },
    nearCraftingWorkshop: true,
  });
  assert.equal(atWorkshop.sections[1].items[0].statusText, 'Workshop [E]');
  assert.match(atWorkshop.nextAction, /Use the Crafting Workshop bench \[E\] to assemble Lead-Lined Armor Plate/);

  // Step 2: Part crafted and carried in pack awaiting installation
  const crafted = buildModeChecklist({
    escapeMode: 'truck',
    playMode: 'solo',
    breakers: [true, true, false],
    inventory: createEmptyInventory(),
    tools: { bolt_cutters: true, plasma_cutter: false },
    craftedParts: ['lead_armor_kit'],
    installedParts: [],
    playerPos: { x: 0, z: 0 },
  });

  assert.equal(crafted.sections[1].items[0].status, 'ready');
  assert.equal(crafted.sections[1].items[0].statusText, 'Install [E]');
  assert.equal(crafted.toolsSummary.boltCutters, true);
  assert.match(crafted.nextAction, /Deliver Lead-Lined Armor Plate to West Motor Pool/);

  // Step 3: All 3 breakers online and all 3 helicopter parts installed -> ready to launch!
  const ready = buildModeChecklist({
    escapeMode: 'helicopter',
    playMode: 'bots',
    breakers: [true, true, true],
    inventory: createEmptyInventory(),
    tools: { bolt_cutters: true, plasma_cutter: true },
    craftedParts: [],
    installedParts: ['rotor_actuator', 'avionics_module', 'kerosene_pump'],
    playerPos: { x: 10, z: -12 },
  });

  assert.equal(ready.sections[0].completed, true);
  assert.equal(ready.sections[1].completed, true);
  assert.equal(ready.sections[2].items[0].status, 'ready');
  assert.equal(ready.sections[2].items[0].statusText, 'Ready [E]');
  assert.equal(ready.completedSteps, 6);
  assert.match(ready.nextAction, /East Concrete Helipad/);
  assert.equal(POWER_BREAKER_LOCATIONS.length, 3);
});

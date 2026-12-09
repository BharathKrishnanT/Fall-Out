import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANTIRAD_TIME_EXTENSION_SEC,
  DEFAULT_RADIATION_TIME_SEC,
  ESCAPE_MODE_INFO,
  RECIPES,
  WEATHER_CONFIGS,
  applyAntiRad,
  applyFirstAid,
  canCraftRecipe,
  canOpenContainer,
  checkEscapeReady,
  computeProximityReception,
  craftRecipe,
  createEmptyInventory,
  createInitialTools,
  createInitialVitals,
  formatClock,
  getRecipesForMode,
  interpretSquadCommand,
  resolveCreatureStrike,
  stepRadiationClock,
} from './rules';

test('each escape mode has 3 distinct vehicle recipes plus medical and breaching tool recipes', () => {
  for (const mode of ['truck', 'helicopter', 'railway'] as const) {
    const list = getRecipesForMode(mode);
    const escapeRecipes = list.filter((r) => r.category === 'escape');
    const medRecipes = list.filter((r) => r.category === 'medical');
    const toolRecipes = list.filter((r) => r.category === 'tool');
    assert.equal(escapeRecipes.length, 3);
    assert.equal(medRecipes.length, 3);
    assert.equal(toolRecipes.length, 3);
    assert.deepEqual(
      escapeRecipes.map((r) => r.id),
      ESCAPE_MODE_INFO[mode].requiredParts,
    );
  }
});

test('locked boxes require bolt cutters and armored safes require plasma cutter', () => {
  const tools = createInitialTools();
  assert.equal(canOpenContainer('standard', tools).canOpen, true);

  const boxLocked = canOpenContainer('locked_box', tools);
  assert.equal(boxLocked.canOpen, false);
  assert.equal(boxLocked.requiredTool, 'bolt_cutters');

  const safeLocked = canOpenContainer('locked_safe', tools);
  assert.equal(safeLocked.canOpen, false);
  assert.equal(safeLocked.requiredTool, 'plasma_cutter');

  const withCutters = { ...tools, bolt_cutters: true };
  assert.equal(canOpenContainer('locked_box', withCutters).canOpen, true);
  assert.equal(canOpenContainer('locked_safe', withCutters).canOpen, false);

  const withPlasma = { ...tools, plasma_cutter: true };
  assert.equal(canOpenContainer('locked_safe', withPlasma).canOpen, true);
});

test('complex crafting validates and deducts exact ingredients', () => {
  const inv = createEmptyInventory();
  const leadArmor = RECIPES.find((r) => r.id === 'lead_armor_kit')!;
  assert.equal(canCraftRecipe(leadArmor, inv), false);

  inv.lead_sheet = 2;
  inv.steel_plate = 2;
  inv.welding_rod = 1;
  assert.equal(canCraftRecipe(leadArmor, inv), true);

  const result = craftRecipe(leadArmor, inv);
  assert.equal(result.ok, true);
  assert.equal(result.inventory.lead_sheet, 0);
  assert.equal(result.inventory.steel_plate, 0);
  assert.equal(result.inventory.welding_rod, 0);
});

test('creature strike leaves player injured before killing, and first-aid revives them', () => {
  let vitals = createInitialVitals();
  const hit1 = resolveCreatureStrike(vitals, 45);
  assert.equal(hit1.outcome, 'wounded');
  assert.equal(hit1.vitals.health, 55);

  const hit2 = resolveCreatureStrike(hit1.vitals, 60);
  assert.equal(hit2.outcome, 'injured_downed');
  assert.equal(hit2.vitals.status, 'injured');
  assert.ok(hit2.vitals.bleedoutTimer > 0);

  const revived = applyFirstAid(hit2.vitals);
  assert.equal(revived.used, true);
  assert.equal(revived.vitals.status, 'alive');
  assert.equal(revived.vitals.health, 65);
  assert.equal(revived.vitals.firstAidKits, 0);

  // Striking while injured is fatal
  const fatal = resolveCreatureStrike(hit2.vitals, 45);
  assert.equal(fatal.outcome, 'killed');
  assert.equal(fatal.vitals.status, 'dead');
});

test('anti-rad medicine extends radiation countdown and reduces radiation sickness', () => {
  const vitals = { ...createInitialVitals(), radiationSickness: 60 };
  const res = applyAntiRad(vitals, 300);
  assert.equal(res.used, true);
  assert.equal(res.radiationTimeLeft, 300 + ANTIRAD_TIME_EXTENSION_SEC);
  assert.equal(res.vitals.radiationSickness, 15);
  assert.equal(res.vitals.antiRadMeds, 0);
});

test('dynamic weather accelerates radiation drain and kills when countdown hits zero', () => {
  const vitals = createInitialVitals();
  const mistStep = stepRadiationClock(DEFAULT_RADIATION_TIME_SEC, vitals, 'mist', false, 10);
  const stormStep = stepRadiationClock(DEFAULT_RADIATION_TIME_SEC, vitals, 'fallout_storm', false, 10);
  assert.ok(stormStep.radiationTimeLeft < mistStep.radiationTimeLeft);
  assert.equal(WEATHER_CONFIGS.fallout_storm.radiationDrainMultiplier > 1.5, true);

  const lethal = stepRadiationClock(2, vitals, 'fallout_storm', true, 5);
  assert.equal(lethal.diedOfRadiation, true);
  assert.equal(lethal.vitals.status, 'dead');
});

test('escape readiness requires both all 3 power breakers and all 3 crafted mode parts', () => {
  const partial = checkEscapeReady('helicopter', [true, true, false], [
    'rotor_actuator',
    'avionics_module',
    'kerosene_pump',
  ]);
  assert.equal(partial.ready, false);
  assert.equal(partial.powerCount, 2);

  const ready = checkEscapeReady('helicopter', [true, true, true], [
    'rotor_actuator',
    'avionics_module',
    'kerosene_pump',
  ]);
  assert.equal(ready.ready, true);
  assert.equal(ready.partsCount, 3);
});

test('proximity chat attenuation and smart bot command parser work accurately', () => {
  assert.equal(computeProximityReception(10, 'proximity'), 'clear');
  assert.equal(computeProximityReception(25, 'proximity'), 'faint');
  assert.equal(computeProximityReception(50, 'proximity'), 'radio');

  assert.equal(interpretSquadCommand('I am injured, need revive!').directive, 'revive_player');
  assert.equal(interpretSquadCommand('Go fix the power breaker').directive, 'fix_power');
  assert.equal(interpretSquadCommand('Follow me to the truck').directive, 'escort_player');
  assert.equal(formatClock(125), '02:05');
});

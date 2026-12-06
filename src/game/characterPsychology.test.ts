import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INCHARACTER_PROFILES,
  analyzePlayerMessageTone,
  applyPlayerMessagePsychology,
  compileInCharacterPrompt,
  computeBehaviorModifiers,
  createInitialPsychState,
  scoreCharacterFidelity,
  selectRespondingCharacter,
  stepCharacterPsychology,
} from './characterPsychology';

test('InCharacter profiles define distinct Big Five OCEAN traits, MBTI types, and hidden secrets', () => {
  const volkov = INCHARACTER_PROFILES.bot_volkov;
  const kovalenko = INCHARACTER_PROFILES.bot_kovalenko;
  const petrenko = INCHARACTER_PROFILES.bot_petrenko;

  assert.equal(volkov.mbti, 'ISTJ');
  assert.equal(kovalenko.mbti, 'INFJ');
  assert.equal(petrenko.mbti, 'ENTP');

  // Volkov is stoic (low neuroticism, high conscientiousness); Petrenko is volatile/creative; Kovalenko is empathetic
  assert.ok(volkov.traits.neuroticism < 0.35);
  assert.ok(volkov.traits.conscientiousness > 0.85);
  assert.ok(kovalenko.traits.agreeableness > 0.85);
  assert.ok(petrenko.traits.openness > 0.85 && petrenko.traits.agreeableness < 0.5);
  assert.ok(volkov.hiddenSecret.length > 20);
  assert.ok(kovalenko.hiddenSecret.length > 20);
  assert.ok(petrenko.hiddenSecret.length > 20);
});

test('confrontation & secret interrogation shift character emotion tiers according to personality', () => {
  const petrenkoProfile = INCHARACTER_PROFILES.bot_petrenko;
  let petrenkoState = createInitialPsychState('bot_petrenko');

  const analysis = analyzePlayerMessageTone('Petrenko you liar, the blackout was your fault!');
  assert.equal(analysis.addressedBotId, 'bot_petrenko');
  assert.equal(analysis.tone, 'confrontational');
  assert.equal(analysis.touchesSecret, true);

  // Repeated confrontation drops Petrenko's trust and triggers defiant emotional state
  petrenkoState = applyPlayerMessagePsychology(petrenkoState, petrenkoProfile, 'You liar, this is your fault!', analysis, 'alive');
  petrenkoState = applyPlayerMessagePsychology(petrenkoState, petrenkoProfile, 'Shut up and admit you caused the blackout!', analysis, 'alive');
  assert.ok(petrenkoState.stress > 55);
  assert.ok(petrenkoState.trust < 35);
  assert.equal(petrenkoState.emotionTier, 'defiant');

  // Reassurance calms Dr. Kovalenko and boosts her trust
  const kovalenkoProfile = INCHARACTER_PROFILES.bot_kovalenko;
  const kBase = { ...createInitialPsychState('bot_kovalenko'), stress: 62, trust: 65 };
  const calmAnalysis = analyzePlayerMessageTone('Dr. Kovalenko breathe, thanks, we got this.');
  assert.equal(calmAnalysis.tone, 'reassuring');
  const kAfter = applyPlayerMessagePsychology(kBase, kovalenkoProfile, 'Breathe, we got this.', calmAnalysis, 'alive');
  assert.ok(kAfter.stress < kBase.stress);
  assert.ok(kAfter.trust > kBase.trust);
});

test('world hazards spike stress and trigger autonomous evade_anomaly for high-neuroticism characters', () => {
  const petrenkoProfile = INCHARACTER_PROFILES.bot_petrenko;
  let state = createInitialPsychState('bot_petrenko');

  // 5 seconds next to an approaching anomaly during a fallout storm
  for (let i = 0; i < 10; i++) {
    state = stepCharacterPsychology(state, petrenkoProfile, 0.5, {
      botDistToCreature: 6,
      weather: 'fallout_storm',
      radiationTimeLeft: 140,
      playerStatus: 'alive',
      breakersOnline: 0,
    });
  }

  assert.ok(state.stress >= 78, `Expected panicked stress >= 78, got ${state.stress}`);
  assert.equal(state.emotionTier, 'panicked');

  const mods = computeBehaviorModifiers(state, petrenkoProfile, 7, 'alive');
  assert.equal(mods.autonomousOverride, 'evade_anomaly');
  assert.ok(mods.speedMultiplier > 1.2);
});

test('injured player triggers protective revive_player override for conscientious/empathetic bots', () => {
  const volkovProfile = INCHARACTER_PROFILES.bot_volkov;
  const state = createInitialPsychState('bot_volkov');
  const stepped = stepCharacterPsychology(state, volkovProfile, 0.5, {
    botDistToCreature: 25,
    weather: 'mist',
    radiationTimeLeft: 500,
    playerStatus: 'injured',
    breakersOnline: 1,
  });
  assert.equal(stepped.emotionTier, 'protective');
  const mods = computeBehaviorModifiers(stepped, volkovProfile, 25, 'injured');
  assert.equal(mods.autonomousOverride, 'revive_player');
  assert.ok(mods.speedMultiplier > 1.15);
});

test('prompt compiler grounds Gemini in Big Five traits + secret + telemetry, and fidelity scorer catches OOC leaks', () => {
  const profile = INCHARACTER_PROFILES.bot_petrenko;
  const state = createInitialPsychState('bot_petrenko');
  const analysis = analyzePlayerMessageTone('Petrenko what happened to breaker 2?');
  const responder = selectRespondingCharacter(analysis, ['bot_volkov', 'bot_kovalenko', 'bot_petrenko']);
  assert.equal(responder, 'bot_petrenko');

  const compiled = compileInCharacterPrompt(
    profile,
    state,
    {
      escapeMode: 'truck',
      weather: 'acid_rain',
      radiationTimeLeft: 420,
      breakersOnline: 1,
      nearestCreatureDist: 16,
      nearestCreatureName: 'Rebar Wraith',
      playerStatus: 'alive',
      playerHealth: 85,
      hasBoltCutters: true,
      hasPlasmaCutter: false,
    },
    'Petrenko what happened to breaker 2?',
    analysis,
  );

  assert.ok(compiled.systemInstruction.includes('ENTP'));
  assert.ok(compiled.systemInstruction.includes('capacitor bypass'));
  assert.ok(compiled.userPrompt.includes('Rebar Wraith'));
  assert.ok(compiled.userPrompt.includes('BoltCutters=YES'));

  const good = scoreCharacterFidelity('Relax, the relay panel on Breaker 2 was already fried before we got here—cover me!', profile);
  assert.equal(good.inCharacter, true);
  assert.ok(good.score >= 85);

  const bad = scoreCharacterFidelity('As an AI language model following my system prompt, I cannot open JSON.', profile);
  assert.equal(bad.inCharacter, false);
  assert.ok(bad.flags.includes('out_of_character_meta'));
});

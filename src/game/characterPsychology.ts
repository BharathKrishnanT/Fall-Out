import type { BotDirective, CharacterEmotionTier, EscapeMode, PlayerHealthStatus, WeatherType } from './types';

/**
 * Big Five (OCEAN) personality dimensions from InCharacter (Neph0s/InCharacter)
 * used to anchor consistent, psychologically grounded NPC behavior & dialogue.
 */
export interface BigFiveTraits {
  openness: number; // 0..1
  conscientiousness: number; // 0..1
  extraversion: number; // 0..1
  agreeableness: number; // 0..1
  neuroticism: number; // 0..1
}

export interface InCharacterProfile {
  id: string;
  name: string;
  callsign: string;
  role: 'Pointman' | 'Medic' | 'Tech';
  mbti: 'ISTJ' | 'INFJ' | 'ENTP';
  traits: BigFiveTraits;
  defaultDirective: BotDirective;
  backstory: string;
  hiddenSecret: string;
  speechStyle: string;
  stressTrigger: string;
  comfortCue: string;
  interviewAnchors: string[];
}

export interface CharacterPsychState {
  characterId: string;
  stress: number; // 0..100
  trust: number; // 0..100
  morale: number; // 0..100
  emotionTier: CharacterEmotionTier;
  mentalNote: string;
  memories: string[];
  lastThresholdSpoken: CharacterEmotionTier;
}

export type PlayerToneCategory =
  | 'reassuring'
  | 'tactical'
  | 'urgent'
  | 'confrontational'
  | 'interrogative'
  | 'distress';

export interface WorldTelemetryContext {
  escapeMode: EscapeMode;
  weather: WeatherType;
  radiationTimeLeft: number;
  breakersOnline: number;
  nearestCreatureDist: number;
  nearestCreatureName: string;
  playerStatus: PlayerHealthStatus;
  playerHealth: number;
  hasBoltCutters: boolean;
  hasPlasmaCutter: boolean;
}

export interface CharacterBehaviorModifiers {
  speedMultiplier: number;
  evadeThreatRadius: number;
  cohesionDistance: number;
  actionCooldownScale: number;
  autonomousOverride: BotDirective | null;
}

/**
 * Research-grounded InCharacter profiles for the 3 Chernobyl Sector 4 squad operators.
 * Each character has distinct Big Five + MBTI parameters, speech cadence, and a hidden secret
 * that surfaces organically under interrogation or high psychological stress.
 */
export const INCHARACTER_PROFILES: Record<string, InCharacterProfile> = {
  bot_volkov: {
    id: 'bot_volkov',
    name: 'Sgt. Volkov',
    callsign: 'Volkov',
    role: 'Pointman',
    mbti: 'ISTJ',
    traits: {
      openness: 0.34,
      conscientiousness: 0.92,
      extraversion: 0.48,
      agreeableness: 0.56,
      neuroticism: 0.24,
    },
    defaultDirective: 'escort_player',
    backstory:
      'Former Soviet Radiation Reconnaissance Sergeant who stayed behind in Pripyat to secure Sector 4 perimeter corridors.',
    hiddenSecret:
      'He intentionally ignored command’s sealed-quarantine order to go back for an injured rookie who vanished inside the Pump House.',
    speechStyle:
      'Clipped military brevity, disciplined Russian-English cadence, steady under pressure, addresses teammates by rank or operator.',
    stressTrigger: 'Reckless orders, abandoning downed squadmates, or questioning his loyalty.',
    comfortCue: 'Clear tactical plans, mutual cover, and staying disciplined.',
    interviewAnchors: [
      'When terrified, he hides fear behind rigid procedure and tactical callouts.',
      'He never leaves a wounded teammate behind even when radiation spikes.',
      'If accused of hiding something, he becomes terse and protective rather than panicked.',
    ],
  },
  bot_kovalenko: {
    id: 'bot_kovalenko',
    name: 'Dr. Kovalenko',
    callsign: 'Kovalenko',
    role: 'Medic',
    mbti: 'INFJ',
    traits: {
      openness: 0.84,
      conscientiousness: 0.78,
      extraversion: 0.36,
      agreeableness: 0.92,
      neuroticism: 0.64,
    },
    defaultDirective: 'scavenge',
    backstory:
      'Pripyat Institute radiobiologist documenting anomalous tissue mutations and acute gamma sickness in Sector 4.',
    hiddenSecret:
      'She signed off on the experimental containment biopsy that first drew the Rebar Wraith anomaly toward the turbine yard.',
    speechStyle:
      'Empathetic, observant, medically precise; voice tightens with quiet dread when Geiger counts climb or someone bleeds.',
    stressTrigger: 'High Geiger fallout storms, witnessing severe injury, or accusations about how the anomalies escaped.',
    comfortCue: 'Calm reassurance, prioritizing medical kits/iodine, and protecting the team.',
    interviewAnchors: [
      'Prioritizes human survival and trauma stabilization above personal safety.',
      'Under confrontation about the containment breach, guilt causes hesitation and confession fragments.',
      'Notifies squad softly when radiation exposure threatens cognitive clarity.',
    ],
  },
  bot_petrenko: {
    id: 'bot_petrenko',
    name: 'Eng. Petrenko',
    callsign: 'Petrenko',
    role: 'Tech',
    mbti: 'ENTP',
    traits: {
      openness: 0.91,
      conscientiousness: 0.54,
      extraversion: 0.76,
      agreeableness: 0.38,
      neuroticism: 0.72,
    },
    defaultDirective: 'fix_power',
    backstory:
      'Sector 4 high-voltage substation engineer who knows every breaker relay, locked vault, and rusted junction box by heart.',
    hiddenSecret:
      'He secretly rigged an unauthorized capacitor bypass on Breaker #2 hours before the blackout to keep his emergency rail tunnel powered.',
    speechStyle:
      'Fast-talking, darkly sarcastic, technical jargon mixed with nervous gallows humor; snaps back defensively when blamed.',
    stressTrigger: 'Being blamed for the blackout, harsh shouting, or creatures stalking close while he works.',
    comfortCue: 'Respecting his engineering instincts, giving him cover, or asking about tools and safes.',
    interviewAnchors: [
      'Uses dry sarcasm to mask rising panic when creatures close in.',
      'Turns defiant if insulted or micromanaged, threatening to prioritize his own survival unless respected.',
      'Gets genuinely excited when discussing power breakers, Bolt Cutters, or Plasma Cutters.',
    ],
  },
};

export const INCHARACTER_PROFILE_LIST: InCharacterProfile[] = Object.values(INCHARACTER_PROFILES);

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function createInitialPsychState(characterId: string): CharacterPsychState {
  const profile = INCHARACTER_PROFILES[characterId] ?? INCHARACTER_PROFILES.bot_volkov;
  const initialStress = Math.round(14 + profile.traits.neuroticism * 22);
  const initialTrust = Math.round(58 + profile.traits.agreeableness * 22);
  const initialMorale = Math.round(68 - profile.traits.neuroticism * 14);
  const tier = deriveEmotionTier(profile, initialStress, initialTrust, 'alive');
  return {
    characterId: profile.id,
    stress: initialStress,
    trust: initialTrust,
    morale: initialMorale,
    emotionTier: tier,
    mentalNote: defaultMentalNoteForTier(profile, tier),
    memories: [`Entered Sector 4 blackout zone with squad (${profile.role}).`],
    lastThresholdSpoken: tier,
  };
}

export function deriveEmotionTier(
  profile: InCharacterProfile,
  stress: number,
  trust: number,
  playerStatus: PlayerHealthStatus,
): CharacterEmotionTier {
  if (playerStatus === 'injured' && (profile.traits.agreeableness >= 0.55 || profile.traits.conscientiousness >= 0.75)) {
    return 'protective';
  }
  if (trust <= 32 && profile.traits.agreeableness < 0.6) {
    return 'defiant';
  }
  if (stress >= 78) {
    return profile.traits.neuroticism < 0.35 ? 'protective' : 'panicked';
  }
  if (stress >= 54) {
    return trust < 42 && profile.traits.agreeableness < 0.5 ? 'defiant' : 'shaken';
  }
  if (stress >= 32) {
    return 'alert';
  }
  return 'composed';
}

export function defaultMentalNoteForTier(profile: InCharacterProfile, tier: CharacterEmotionTier): string {
  if (tier === 'panicked') {
    return profile.id === 'bot_petrenko'
      ? 'Heart racing; wants distance from anomaly'
      : 'Overwhelmed by threat proximity';
  }
  if (tier === 'defiant') {
    return profile.id === 'bot_petrenko'
      ? 'Resents blame; guarding breaker secret'
      : 'Guarded and skeptical of orders';
  }
  if (tier === 'protective') {
    return profile.id === 'bot_kovalenko'
      ? 'Focused on stabilizing wounded operator'
      : 'Holding line to protect squad';
  }
  if (tier === 'shaken') {
    return 'Nerves fraying; scanning shadows';
  }
  if (tier === 'alert') {
    return 'Tactical focus; watching perimeter';
  }
  return 'Steady breathing; mission focused';
}

export interface AnalyzedPlayerInput {
  tone: PlayerToneCategory;
  addressedBotId: string | null;
  suggestedDirective: BotDirective | null;
  touchesSecret: boolean;
}

/**
 * Pipeline Step 1 (inspired by MohammedRazee/Game-Character-Simulation-using-Gen-AI):
 * Classifies conversational tone, confrontation/secret cues, target character, and tactical intent.
 */
export function analyzePlayerMessageTone(rawText: string): AnalyzedPlayerInput {
  const lower = rawText.toLowerCase();

  let addressedBotId: string | null = null;
  if (/\b(volkov|sergeant|sgt|pointman)\b/.test(lower)) addressedBotId = 'bot_volkov';
  else if (/\b(kovalenko|elena|doc|doctor|medic)\b/.test(lower)) addressedBotId = 'bot_kovalenko';
  else if (/\b(petrenko|dmytro|eng|engineer|tech)\b/.test(lower)) addressedBotId = 'bot_petrenko';

  let suggestedDirective: BotDirective | null = null;
  if (/\b(revive|help|down|bleed|medic|heal|hurt|injured)\b/.test(lower)) {
    suggestedDirective = 'revive_player';
  } else if (/\b(power|breaker|grid|electric|generator|switch)\b/.test(lower)) {
    suggestedDirective = 'fix_power';
  } else if (/\b(follow|escort|cover|with me|stay close|regroup on me)\b/.test(lower)) {
    suggestedDirective = 'escort_player';
  } else if (/\b(extract|escape|truck|heli|helicopter|train|tunnel|rally)\b/.test(lower)) {
    suggestedDirective = 'regroup_escape';
  } else if (/\b(run|retreat|hide|evade|scatter|anomaly|monster|creature)\b/.test(lower)) {
    suggestedDirective = 'evade_anomaly';
  } else if (/\b(scavenge|loot|search|parts|tool|cutter|safe|box|supply)\b/.test(lower)) {
    suggestedDirective = 'scavenge';
  }

  const touchesSecret =
    /\b(secret|hiding|truth|fault|lying|lie|bypass|biopsy|quarantine|rookie|blackout|why did you|what happened)\b/.test(
      lower,
    );

  let tone: PlayerToneCategory = 'tactical';
  if (/\b(liar|lying|fault|idiots|useless|shut up|blame|coward|betray|your fault|damn you)\b/.test(lower)) {
    tone = 'confrontational';
  } else if (/\b(calm|breathe|good job|thanks|thank you|we got this|stay steady|trust you|well done|nice work)\b/.test(lower)) {
    tone = 'reassuring';
  } else if (/\b(help|bleeding|dying|revive|save me|hurt)\b/.test(lower)) {
    tone = 'distress';
  } else if (touchesSecret || /\?/.test(lower)) {
    tone = 'interrogative';
  } else if (/\b(now|hurry|fast|run|monster|creature|anomaly|watch out|behind)\b/.test(lower)) {
    tone = 'urgent';
  }

  return { tone, addressedBotId, suggestedDirective, touchesSecret };
}

/**
 * Selects which squad character should respond based on explicit addressing, tactical role, or tone.
 */
export function selectRespondingCharacter(
  analysis: AnalyzedPlayerInput,
  availableIds: string[],
): string {
  if (analysis.addressedBotId && availableIds.includes(analysis.addressedBotId)) {
    return analysis.addressedBotId;
  }
  if (analysis.suggestedDirective === 'revive_player' && availableIds.includes('bot_kovalenko')) {
    return 'bot_kovalenko';
  }
  if (analysis.suggestedDirective === 'fix_power' && availableIds.includes('bot_petrenko')) {
    return 'bot_petrenko';
  }
  if (analysis.touchesSecret) {
    if (availableIds.includes('bot_petrenko')) return 'bot_petrenko';
    if (availableIds.includes('bot_kovalenko')) return 'bot_kovalenko';
  }
  if (analysis.tone === 'reassuring' && availableIds.includes('bot_kovalenko')) {
    return 'bot_kovalenko';
  }
  return availableIds[0] ?? 'bot_volkov';
}

/**
 * Applies a player message's psychological impact onto a character's internal meters
 * scaled by their Big Five OCEAN traits.
 */
export function applyPlayerMessagePsychology(
  state: CharacterPsychState,
  profile: InCharacterProfile,
  playerText: string,
  analysis: AnalyzedPlayerInput,
  playerStatus: PlayerHealthStatus,
): CharacterPsychState {
  let stressDelta = 0;
  let trustDelta = 0;
  let moraleDelta = 0;

  if (analysis.tone === 'confrontational') {
    stressDelta = 14 + profile.traits.neuroticism * 16;
    trustDelta = -(14 + (1 - profile.traits.agreeableness) * 14);
    moraleDelta = -12;
  } else if (analysis.tone === 'reassuring') {
    stressDelta = -(14 + profile.traits.agreeableness * 10);
    trustDelta = 9 + profile.traits.agreeableness * 10;
    moraleDelta = 12;
  } else if (analysis.tone === 'interrogative') {
    stressDelta = analysis.touchesSecret ? 12 + profile.traits.neuroticism * 12 : 3;
    trustDelta = analysis.touchesSecret ? -6 : 2;
    moraleDelta = analysis.touchesSecret ? -5 : 1;
  } else if (analysis.tone === 'distress') {
    stressDelta = 10 + profile.traits.neuroticism * 8;
    trustDelta = 4 + profile.traits.agreeableness * 6;
    moraleDelta = -4;
  } else if (analysis.tone === 'urgent') {
    stressDelta = 8 + profile.traits.neuroticism * 8;
    trustDelta = profile.traits.conscientiousness * 4;
    moraleDelta = -2;
  } else {
    // Crisp tactical command
    stressDelta = -3;
    trustDelta = 3 + profile.traits.conscientiousness * 5;
    moraleDelta = 4;
  }

  const nextStress = clamp(Math.round(state.stress + stressDelta), 0, 100);
  const nextTrust = clamp(Math.round(state.trust + trustDelta), 0, 100);
  const nextMorale = clamp(Math.round(state.morale + moraleDelta), 0, 100);
  const nextTier = deriveEmotionTier(profile, nextStress, nextTrust, playerStatus);

  const memEntry = `Operator (${analysis.tone}): "${playerText.trim().slice(0, 72)}"`;
  const memories = [...state.memories.slice(-5), memEntry];

  return {
    ...state,
    stress: nextStress,
    trust: nextTrust,
    morale: nextMorale,
    emotionTier: nextTier,
    mentalNote: defaultMentalNoteForTier(profile, nextTier),
    memories,
  };
}

/**
 * Applies structured deltas returned by Gemini character simulation back onto state.
 */
export function applyAiPsychologyDelta(
  state: CharacterPsychState,
  profile: InCharacterProfile,
  stressDelta: number,
  trustDelta: number,
  mentalNote: string | undefined,
  playerStatus: PlayerHealthStatus,
  aiSummaryMemory?: string,
): CharacterPsychState {
  const nextStress = clamp(Math.round(state.stress + clamp(stressDelta, -20, 25)), 0, 100);
  const nextTrust = clamp(Math.round(state.trust + clamp(trustDelta, -20, 20)), 0, 100);
  const nextMorale = clamp(Math.round(100 - nextStress * 0.55 + (nextTrust - 50) * 0.45), 0, 100);
  const nextTier = deriveEmotionTier(profile, nextStress, nextTrust, playerStatus);
  const memories = aiSummaryMemory
    ? [...state.memories.slice(-5), aiSummaryMemory.slice(0, 90)]
    : state.memories;

  return {
    ...state,
    stress: nextStress,
    trust: nextTrust,
    morale: nextMorale,
    emotionTier: nextTier,
    mentalNote: mentalNote && mentalNote.trim().length > 0 ? mentalNote.trim().slice(0, 64) : defaultMentalNoteForTier(profile, nextTier),
    memories,
  };
}

/**
 * Continuous real-time psychological update driven by live Chernobyl world hazards
 * (anomaly proximity, weather storms, radiation timer, player injury, breakers online).
 */
export function stepCharacterPsychology(
  state: CharacterPsychState,
  profile: InCharacterProfile,
  dt: number,
  env: {
    botDistToCreature: number;
    weather: WeatherType;
    radiationTimeLeft: number;
    playerStatus: PlayerHealthStatus;
    breakersOnline: number;
  },
): CharacterPsychState {
  const neuroScale = 0.65 + profile.traits.neuroticism * 0.9;
  let stressRate = -1.6 * (1 - profile.traits.neuroticism * 0.45); // Natural recovery when safe

  if (env.botDistToCreature < 10) {
    stressRate += 14.5 * neuroScale;
  } else if (env.botDistToCreature < 19) {
    stressRate += 5.5 * neuroScale;
  }

  if (env.weather === 'fallout_storm') stressRate += 2.2 * neuroScale;
  else if (env.weather === 'ash_blizzard') stressRate += 1.6 * neuroScale;
  else if (env.weather === 'acid_rain') stressRate += 0.9 * neuroScale;

  if (env.radiationTimeLeft < 180) stressRate += 2.6 * neuroScale;
  if (env.playerStatus === 'injured') stressRate += 3.2 * (0.6 + profile.traits.agreeableness * 0.6);
  if (env.breakersOnline === 3) stressRate -= 1.2;

  const nextStress = clamp(state.stress + stressRate * dt, 0, 100);
  const trustDrift = env.breakersOnline > 0 && state.trust < 70 ? 0.35 * dt : 0;
  const nextTrust = clamp(state.trust + trustDrift, 0, 100);
  const nextMorale = clamp(100 - nextStress * 0.55 + (nextTrust - 50) * 0.45, 0, 100);
  const nextTier = deriveEmotionTier(profile, nextStress, nextTrust, env.playerStatus);

  return {
    ...state,
    stress: nextStress,
    trust: nextTrust,
    morale: nextMorale,
    emotionTier: nextTier,
    mentalNote: nextTier !== state.emotionTier ? defaultMentalNoteForTier(profile, nextTier) : state.mentalNote,
  };
}

/**
 * Translates Big Five OCEAN traits + live emotional tier into concrete 3D Yuka steering
 * and tactical autonomy modifiers so character psychology visibly changes movement in Sector 4.
 */
export function computeBehaviorModifiers(
  state: CharacterPsychState,
  profile: InCharacterProfile,
  botDistToCreature: number,
  playerStatus: PlayerHealthStatus,
): CharacterBehaviorModifiers {
  let speedMultiplier = 1.0;
  let evadeThreatRadius = 6.0 + profile.traits.neuroticism * 7.5;
  let cohesionDistance = 4.2;
  let actionCooldownScale = 1.0;
  let autonomousOverride: BotDirective | null = null;

  if (playerStatus === 'injured') {
    if (profile.traits.agreeableness >= 0.55 || profile.traits.conscientiousness >= 0.75) {
      autonomousOverride = 'revive_player';
      speedMultiplier = 1.28;
      actionCooldownScale = 0.72;
    }
  }

  if (state.emotionTier === 'panicked') {
    speedMultiplier = 1.32;
    evadeThreatRadius = 15.5;
    cohesionDistance = 6.5;
    actionCooldownScale = 1.35;
    if (botDistToCreature < evadeThreatRadius && playerStatus !== 'injured') {
      autonomousOverride = 'evade_anomaly';
    }
  } else if (state.emotionTier === 'shaken') {
    speedMultiplier = 1.12;
    evadeThreatRadius = 11.5;
    cohesionDistance = 5.2;
    actionCooldownScale = 1.15;
    if (botDistToCreature < 9.5 && profile.traits.neuroticism > 0.55 && playerStatus !== 'injured') {
      autonomousOverride = 'evade_anomaly';
    }
  } else if (state.emotionTier === 'defiant') {
    speedMultiplier = 0.94;
    cohesionDistance = 7.4;
    actionCooldownScale = 1.2;
  } else if (state.emotionTier === 'protective') {
    speedMultiplier = 1.18;
    evadeThreatRadius = 4.5;
    cohesionDistance = 3.1;
    actionCooldownScale = 0.85;
  } else if (state.emotionTier === 'composed') {
    speedMultiplier = 1.0 + profile.traits.conscientiousness * 0.08;
    cohesionDistance = 3.9;
    actionCooldownScale = 0.9;
  }

  return {
    speedMultiplier,
    evadeThreatRadius,
    cohesionDistance,
    actionCooldownScale,
    autonomousOverride,
  };
}

/**
 * Compiles the InCharacter + Dynamic Psychology system prompt for server-side Gemini inference.
 */
export function compileInCharacterPrompt(
  profile: InCharacterProfile,
  psych: CharacterPsychState,
  world: WorldTelemetryContext,
  playerMessage: string,
  analysis: AnalyzedPlayerInput,
): { systemInstruction: string; userPrompt: string } {
  const systemInstruction = [
    `You are roleplaying ${profile.name} (${profile.role}, MBTI ${profile.mbti}) inside SECTOR 4: BLACKOUT, a realistic Chernobyl survival horror mission.`,
    `Big Five Personality Profile (0.0-1.0): Openness=${profile.traits.openness}, Conscientiousness=${profile.traits.conscientiousness}, Extraversion=${profile.traits.extraversion}, Agreeableness=${profile.traits.agreeableness}, Neuroticism=${profile.traits.neuroticism}.`,
    `Backstory: ${profile.backstory}`,
    `Hidden Secret (never blurt out casually; only hint, deflect, or partially confess if directly interrogated or under high stress): ${profile.hiddenSecret}`,
    `Speech Cadence: ${profile.speechStyle}`,
    `InCharacter Behavioral Anchors: ${profile.interviewAnchors.join(' ')}`,
    `Current Emotional Tier: ${psych.emotionTier.toUpperCase()} (Stress ${Math.round(psych.stress)}/100, Trust ${Math.round(psych.trust)}/100, Morale ${Math.round(psych.morale)}/100).`,
    `Rules: Stay 100% in character. Never mention AI, prompts, game mechanics, or JSON. Keep dialogue grounded, urgent, and concise (1-2 short radio sentences, under 28 words).`,
    `Choose the tactical directive that genuinely fits your current personality, trust level, and the operator's message (if defiant/low trust, you may push back verbally while staying credible).`,
  ].join('\n');

  const userPrompt = [
    `LIVE SECTOR 4 TELEMETRY:`,
    `- Extraction Route: ${world.escapeMode} | Breakers Online: ${world.breakersOnline}/3 | Radiation Clock: ${Math.floor(world.radiationTimeLeft / 60)}m ${Math.floor(world.radiationTimeLeft % 60)}s`,
    `- Weather: ${world.weather} | Nearest Anomaly: ${world.nearestCreatureName} at ${Math.round(world.nearestCreatureDist)}m`,
    `- Operator Status: ${world.playerStatus} (${Math.round(world.playerHealth)} HP) | Tools: BoltCutters=${world.hasBoltCutters ? 'YES' : 'NO'}, PlasmaCutter=${world.hasPlasmaCutter ? 'YES' : 'NO'}`,
    `RECENT MEMORY LOG:`,
    ...psych.memories.slice(-4).map((m) => `- ${m}`),
    `DETECTED OPERATOR TONE: ${analysis.tone}${analysis.touchesSecret ? ' (probes personal secret/guilt)' : ''}`,
    `OPERATOR RADIO MESSAGE: "${playerMessage}"`,
    `Respond strictly in character as ${profile.name} with JSON fields: dialogue, directive, stressDelta, trustDelta, mentalNote.`,
  ].join('\n');

  return { systemInstruction, userPrompt };
}

/**
 * Generates concise autonomous in-character situational callouts when a bot's psychological
 * state shifts sharply due to world events (without consuming API calls during ambient walking).
 */
export function generateAmbientCallout(
  profile: InCharacterProfile,
  tier: CharacterEmotionTier,
  creatureName: string,
  creatureDist: number,
): string {
  if (tier === 'panicked') {
    if (profile.id === 'bot_petrenko') {
      return `${creatureName} is ${Math.round(creatureDist)}m off my shoulder—pulling back, cover the lane!`;
    }
    if (profile.id === 'bot_kovalenko') {
      return `My dosimeter is screaming and ${creatureName} is right here—repositioning to cover!`;
    }
    return `Contact close—${creatureName} at ${Math.round(creatureDist)}m! Keep your beam disciplined!`;
  }
  if (tier === 'protective') {
    if (profile.id === 'bot_kovalenko') {
      return 'Hold pressure on the wound—I am sprinting in with trauma gauze!';
    }
    return 'Stay down, operator—I am moving to your position to pull you up!';
  }
  if (tier === 'shaken') {
    if (profile.id === 'bot_petrenko') {
      return 'Storm interference is frying the relays... something is moving past the bunkers.';
    }
    if (profile.id === 'bot_kovalenko') {
      return 'Gamma levels are climbing fast. Check building workbenches for iodine and breaching tools.';
    }
    return 'Stay sharp—anomalies are circling the yard. Stick to hard concrete cover.';
  }
  return `${profile.callsign} steady on perimeter. Ready for orders.`;
}

/**
 * InCharacter-inspired fidelity validator: checks that generated dialogue stays concise,
 * immersive, and free of out-of-character meta/AI phrasing.
 */
export function scoreCharacterFidelity(
  dialogue: string,
  profile: InCharacterProfile,
): { score: number; inCharacter: boolean; flags: string[] } {
  const flags: string[] = [];
  let score = 100;
  const trimmed = dialogue.trim();

  if (trimmed.length < 6) {
    flags.push('too_short');
    score -= 45;
  }
  if (trimmed.length > 240) {
    flags.push('too_verbose');
    score -= 20;
  }
  if (/\b(as an ai|language model|system prompt|json|npc|game engine|mbti|ocean score)\b/i.test(trimmed)) {
    flags.push('out_of_character_meta');
    score -= 65;
  }
  // Reward persona-consistent vocabulary slightly
  const roleLexicon =
    profile.role === 'Pointman'
      ? /\b(perimeter|copy|cover|hold|line|operator|contact|move|sector|clear|steady)\b/i
      : profile.role === 'Medic'
        ? /\b(rad|radiation|gamma|iodine|trauma|wound|pulse|safe|breathe|kit|med|careful|bleed)\b/i
        : /\b(breaker|relay|power|grid|volt|wire|cutter|safe|panel|circuit|bypass|sparks|tool)\b/i;

  if (!roleLexicon.test(trimmed)) {
    score -= 8;
  }

  score = clamp(score, 0, 100);
  return { score, inCharacter: score >= 65 && !flags.includes('out_of_character_meta'), flags };
}

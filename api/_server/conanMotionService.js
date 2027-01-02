import crypto from 'node:crypto';
import { getSharedGenAiClient } from './aiRouter.js';

const MOTION_MODEL = 'gemini-helium';
const MOTION_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const MOTION_TIMEOUT_MS = 40_000;

export const ALLOWED_CATEGORIES = new Set(['cartoon', 'educational', 'creative']);
export const ALLOWED_ASPECT_RATIOS = new Set(['16:9', '9:16', '1:1']);
export const ALLOWED_DURATION_PREFS = new Set(['short', 'standard', 'detailed']);
export const ALLOWED_STYLE_PRESETS = new Set([
  'flat_vector',
  'anime_cel',
  'lottie_minimal',
  'chalk_sketch',
  'cinematic_neon',
]);

export const STYLE_PRESET_DIRECTIONS = {
  flat_vector: {
    label: 'Flat Explainer 2D',
    cue: 'vibrant flat vector 2D explainer animation, clean geometric layers, smooth spring easing, bold color contrast, crisp motion graphics',
  },
  anime_cel: {
    label: 'Anime 2D Cel',
    cue: 'expressive 2D cel-shaded anime animation, dynamic speedlines, punchy squash-and-stretch acting, dramatic rim lighting, crisp line art',
  },
  lottie_minimal: {
    label: 'Crisp UI Motion',
    cue: 'minimalist modern web vector motion graphics, silky cubic-bezier eases, soft rounded cards, clean negative space, refined micro-animations',
  },
  chalk_sketch: {
    label: 'Chalkboard Sketch',
    cue: 'charming hand-drawn 2D chalkboard explainer animation, warm chalk strokes on dark slate, classroom diagram feel, cozy educational pacing',
  },
  cinematic_neon: {
    label: 'Cinematic Promo',
    cue: 'premium dark-stage 2D motion promo, anamorphic light flares, subtle volumetric glow, slow dramatic camera push, sleek letterbox framing',
  },
};

export const ALLOWED_EXPRESSIONS = new Set([
  'happy',
  'thinking',
  'explaining',
  'surprised',
  'excited',
  'confused',
  'curious',
  'serious',
  'celebrating',
  'speaking',
]);

export const ALLOWED_ACTIONS = new Set([
  'idle',
  'enter_left',
  'enter_right',
  'exit_left',
  'exit_right',
  'wave',
  'point',
  'explain',
  'think',
  'walk',
  'jump',
  'celebrate',
  'react_shock',
  'speak',
]);

export const ALLOWED_SUPPORTING = new Set([
  'none',
  'student_boy',
  'student_girl',
  'teacher',
  'friend_bot',
]);

export const ALLOWED_POSITIONS = new Set(['left', 'center', 'right', 'hidden']);

export const ALLOWED_BACKGROUNDS = new Set([
  'studio_dark',
  'studio_light',
  'classroom',
  'classroom_mysterious',
  'science_lab',
  'nature_park',
  'space_orbit',
  'anatomy_stage',
  'math_grid',
  'history_hall',
  'city_sunset',
  'brand_stage',
]);

export const ALLOWED_ASSETS = new Set([
  'none',
  'heart_pump',
  'photosynthesis',
  'gravity_orbits',
  'math_graph',
  'atom_model',
  'circuit_flow',
  'history_timeline',
  'mysterious_book',
  'chalkboard_mystery',
  'comic_burst',
  'conan_brand_logo',
  'product_showcase',
  'sound_waves',
  'rocket_launch',
]);

export const ALLOWED_CAMERA_MOVES = new Set([
  'static',
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'follow_mascot',
  'hero_push',
]);

export const ALLOWED_TRANSITIONS = new Set(['fade', 'slide_left', 'slide_up', 'zoom', 'wipe']);
export const ALLOWED_SPEAKERS = new Set(['narrator', 'conan', 'supporting']);
export const ALLOWED_EMOTIONS = new Set([
  'warm',
  'curious',
  'excited',
  'mysterious',
  'serious',
  'funny',
  'inspiring',
]);
export const ALLOWED_ROLES = new Set([
  'hook',
  'setup',
  'explanation',
  'demonstration',
  'dialogue',
  'twist',
  'recap',
  'outro',
]);

export const ALLOWED_VISUAL_MODES = new Set([
  '2d_standard',
  '3d_heart_exterior',
  '3d_heart_cutaway',
  '3d_heart_circulation',
  '3d_heart_valves',
  '3d_molecule',
  '3d_physics',
  '3d_math_graph',
]);

export const ALLOWED_FOCUS_TARGETS = new Set([
  'overview',
  'right_atrium',
  'right_ventricle',
  'left_atrium',
  'left_ventricle',
  'aorta',
  'vena_cava',
  'pulmonary',
  'valves',
  'septum',
  'apex',
]);

export const ALLOWED_LANGUAGES = new Set(['english', 'hinglish', 'hindi']);

export const MOTION_PIPELINE_STAGES = [
  { id: 'understanding', label: 'Understanding prompt' },
  { id: 'planning', label: 'Planning scenes' },
  { id: 'characters', label: 'Preparing characters' },
  { id: 'animating', label: 'Creating animation' },
  { id: 'voice', label: 'Synchronizing voice' },
  { id: 'rendering', label: 'Validating storyboard' },
  { id: 'finalizing', label: 'Finalizing production' },
];

function getGeminiApiKey() {
  return String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

function sanitizeText(raw, maxLen = 240) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeHexColor(raw, fallback) {
  const str = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(str)) return str;
  return fallback;
}

function pickEnum(raw, allowed, fallback) {
  const val = String(raw || '')
    .trim()
    .toLowerCase();
  return allowed.has(val) ? val : fallback;
}

function clampNumber(raw, min, max, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function extractJsonObject(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .trim();

  const tryParse = (s) => {
    try {
      return JSON.parse(s);
    } catch {
      // 1. Strip trailing commas before } or ] and control characters
      const pass1 = s
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/^\s*\/\/.*$/gm, '');
      try {
        return JSON.parse(pass1);
      } catch {
        // 2. Quote bare JS-style object keys on line starts / after { or ,
        const pass2 = pass1.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":');
        return JSON.parse(pass2);
      }
    }
  };

  try {
    return tryParse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return tryParse(cleaned.slice(start, end + 1));
    }
    throw new Error('AI Motion Director returned malformed JSON.');
  }
}

const SCENE_SCHEMA = {
  type: 'object',
  required: [
    'role',
    'title',
    'headline',
    'visualFocus',
    'durationSec',
    'backgroundId',
    'assetId',
    'assetLabels',
    'mascotPresent',
    'mascotPosition',
    'mascotExpression',
    'mascotAction',
    'supportingCharacter',
    'supportingPosition',
    'supportingName',
    'cameraMove',
    'transition',
    'accentColor',
    'narration',
    'subtitle',
    'dialogue',
    'sfxCue',
  ],
  properties: {
    role: { type: 'string', enum: Array.from(ALLOWED_ROLES) },
    title: { type: 'string' },
    headline: { type: 'string' },
    visualFocus: { type: 'string' },
    durationSec: { type: 'number' },
    backgroundId: { type: 'string', enum: Array.from(ALLOWED_BACKGROUNDS) },
    assetId: { type: 'string', enum: Array.from(ALLOWED_ASSETS) },
    assetLabels: {
      type: 'array',
      items: { type: 'string' },
    },
    mascotPresent: { type: 'boolean' },
    mascotPosition: { type: 'string', enum: Array.from(ALLOWED_POSITIONS) },
    mascotExpression: { type: 'string', enum: Array.from(ALLOWED_EXPRESSIONS) },
    mascotAction: { type: 'string', enum: Array.from(ALLOWED_ACTIONS) },
    mascotScale: { type: 'number' },
    supportingCharacter: { type: 'string', enum: Array.from(ALLOWED_SUPPORTING) },
    supportingPosition: { type: 'string', enum: Array.from(ALLOWED_POSITIONS) },
    supportingName: { type: 'string' },
    cameraMove: { type: 'string', enum: Array.from(ALLOWED_CAMERA_MOVES) },
    transition: { type: 'string', enum: Array.from(ALLOWED_TRANSITIONS) },
    accentColor: { type: 'string' },
    narration: { type: 'string' },
    subtitle: { type: 'string' },
    dialogue: {
      type: 'array',
      items: {
        type: 'object',
        required: ['speaker', 'text', 'emotion', 'delaySec'],
        properties: {
          speaker: { type: 'string', enum: Array.from(ALLOWED_SPEAKERS) },
          text: { type: 'string' },
          emotion: { type: 'string', enum: Array.from(ALLOWED_EMOTIONS) },
          delaySec: { type: 'number' },
        },
      },
    },
    sfxCue: { type: 'string' },
    higgsfieldPrompt: { type: 'string' },
    visualMode: { type: 'string', enum: Array.from(ALLOWED_VISUAL_MODES) },
    focusTarget: { type: 'string', enum: Array.from(ALLOWED_FOCUS_TARGETS) },
    scenePurpose: { type: 'string' },
    animationNotes: { type: 'string' },
    cameraOrbitDeg: { type: 'number' },
    cameraElevationDeg: { type: 'number' },
    cutawayAmount: { type: 'number' },
    showBloodFlow: { type: 'boolean' },
    highlightLabel: { type: 'string' },
  },
};

const FULL_MOTION_SCHEMA = {
  type: 'object',
  required: ['brief', 'scenes'],
  properties: {
    brief: {
      type: 'object',
      required: [
        'title',
        'subtitle',
        'category',
        'targetAudience',
        'tone',
        'visualTheme',
        'primaryColor',
        'secondaryColor',
        'coreMessage',
        'mascotRole',
        'soundDirection',
      ],
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        category: { type: 'string', enum: Array.from(ALLOWED_CATEGORIES) },
        targetAudience: { type: 'string' },
        tone: { type: 'string' },
        visualTheme: { type: 'string' },
        primaryColor: { type: 'string' },
        secondaryColor: { type: 'string' },
        coreMessage: { type: 'string' },
        mascotRole: { type: 'string' },
        soundDirection: { type: 'string' },
      },
    },
    scenes: {
      type: 'array',
      items: SCENE_SCHEMA,
    },
  },
};

const DIRECTOR_SYSTEM_INSTRUCTION = `You are CONAN MOTION, an award-winning AI Animation Director inside CONAN AI.
You turn a user's prompt into a structured, cohesive, visually intelligent 2D animated production featuring the official CONAN mascot (black hair, purple glasses, blue hoodie, yellow collar, red bow).

CRITICAL CREATIVE RULES:
1. Understand the prompt deeply BEFORE choosing category, theme, backgrounds, assets, camera, and pacing. Never output a generic template.
2. Categories:
   - "educational": Accurate scientific/math/history concepts with matching diagrams!
     * Heart / blood / circulation -> backgroundId "anatomy_stage", assetId "heart_pump", labels like ["Right Atrium", "Right Ventricle", "Lungs", "Left Atrium", "Left Ventricle", "Aorta"]
     * Photosynthesis / plants / leaf -> backgroundId "nature_park", assetId "photosynthesis", labels like ["Sunlight", "CO₂", "Water", "Chloroplast", "O₂", "Glucose"]
     * Gravity / orbits / planets / physics -> backgroundId "space_orbit", assetId "gravity_orbits"
     * Math / graphs / algebra / functions -> backgroundId "math_grid", assetId "math_graph"
     * Atoms / chemistry / molecules -> backgroundId "science_lab", assetId "atom_model"
     * Electricity / circuits / current -> backgroundId "science_lab", assetId "circuit_flow"
     * History / timeline / eras -> backgroundId "history_hall", assetId "history_timeline"
   - "cartoon": Comedy, mystery, emotional or character-driven storytelling!
     * Mysterious / haunted / funny classroom -> backgroundId "classroom_mysterious" or "classroom", assets "mysterious_book", "chalkboard_mystery", "comic_burst", supportingCharacter ("student_girl", "student_boy", "teacher", or "friend_bot").
     * Use playful pacing, expressive reactions ("surprised", "confused", "excited", "celebrating"), and natural dialogue!
     * IMPORTANT: If a scene uses "enter_left" or "enter_right", set dialogue[0].delaySec to at least 1.0 so the character never speaks before entering!
   - "creative": Brand promos, CONAN AI intros, social motion graphics, product showcases!
     * CONAN AI intro/promo -> backgroundId "brand_stage", assetId "conan_brand_logo" in hero/outro scenes, "product_showcase" and "sound_waves" for feature beats, "rocket_launch" for finale.
     * Crisp kinetic headlines, inspiring tone, smooth hero_push/zoom_in camera moves.
3. Structure, Pacing & Pro 2D Script Rules:
   - Produce 4 to 7 cohesive scenes matching the requested duration preference (short: 4 scenes ~22-28s, standard: 5 scenes ~30-38s, detailed: 6-7 scenes ~40-52s).
   - Flow like a high-retention animated explainer/short: Scroll-stopping Hook (2-second curiosity gap or punchline) -> Setup -> Visual Demonstration/Twist -> Clarity/Climax -> Memorable Recap/Outro.
   - Each scene durationSec: between 4.5 and 8.5 seconds.
   - Keep headlines punchy (3-6 kinetic words). Keep subtitle concise (max 110 chars) and natural for reading.
   - Write narration with natural rhythm, active verbs, vivid visual metaphors, and zero robotic filler (12-24 words per scene).
   - Include at least 1 lively dialogue line in character scenes with accurate speaker ("conan", "supporting", or "narrator") and emotion.
   - For EVERY scene, also write "higgsfieldPrompt": a rich 25-45 word cinema-grade 2D animation prompt describing subject action, framing/camera movement, lighting, color palette, and art style (NO text overlays or watermarks) ready for Higgsfield / AI video generators.
   - Ensure CONAN mascot is present in the first and last scenes, positioned so it does NOT block the main visual asset (e.g., if assetId != "none", place mascotPosition "left" or "right"; if assetId == "none", "center" works nicely).
   - Use ONLY the exact enum values listed below. Never output code, HTML, or script tags.

ALLOWED ENUMS:
- brief.category: "cartoon", "educational", "creative"
- brief.stylePreset: "flat_vector", "anime_cel", "lottie_minimal", "chalk_sketch", "cinematic_neon"
- scene.role: "hook", "setup", "explanation", "demonstration", "dialogue", "twist", "recap", "outro"
- scene.backgroundId: "studio_dark", "studio_light", "classroom", "classroom_mysterious", "science_lab", "nature_park", "space_orbit", "anatomy_stage", "math_grid", "history_hall", "city_sunset", "brand_stage"
- scene.assetId: "none", "heart_pump", "photosynthesis", "gravity_orbits", "math_graph", "atom_model", "circuit_flow", "history_timeline", "mysterious_book", "chalkboard_mystery", "comic_burst", "conan_brand_logo", "product_showcase", "sound_waves", "rocket_launch"
- scene.mascotPosition / supportingPosition: "left", "center", "right", "hidden"
- scene.mascotExpression: "happy", "thinking", "explaining", "surprised", "excited", "confused", "curious", "serious", "celebrating", "speaking"
- scene.mascotAction: "idle", "enter_left", "enter_right", "exit_left", "exit_right", "wave", "point", "explain", "think", "walk", "jump", "celebrate", "react_shock", "speak"
- scene.supportingCharacter: "none", "student_boy", "student_girl", "teacher", "friend_bot"
- scene.cameraMove: "static", "zoom_in", "zoom_out", "pan_left", "pan_right", "follow_mascot", "hero_push"
- scene.transition: "fade", "slide_left", "slide_up", "zoom", "wipe"
- scene.visualMode: "2d_standard", "3d_heart_exterior", "3d_heart_cutaway", "3d_heart_circulation", "3d_heart_valves", "3d_molecule", "3d_physics", "3d_math_graph"
- scene.focusTarget: "overview", "right_atrium", "right_ventricle", "left_atrium", "left_ventricle", "aorta", "vena_cava", "pulmonary", "valves", "septum", "apex"
- dialogue[].speaker: "narrator", "conan", "supporting"
- dialogue[].emotion: "warm", "curious", "excited", "mysterious", "serious", "funny", "inspiring"

CONAN MOTION 2.0 3D DIRECTING RULES:
- For human heart / blood / circulation prompts, vary visualMode across scenes ("3d_heart_exterior" -> "3d_heart_cutaway" -> "3d_heart_circulation" -> "3d_heart_valves" -> "3d_heart_circulation" -> "3d_heart_exterior") and vary focusTarget ("overview", "septum", "right_ventricle", "valves", "aorta") plus cameraOrbitDeg (-32 to +32) so EVERY cut feels like a real BBC/Apple documentary shot!
- For atom / molecule / chemistry prompts, use visualMode "3d_molecule". For gravity / orbit / planets, use "3d_physics". For graphs / functions / parabolas, use "3d_math_graph".
- Always include concise scenePurpose, animationNotes, and highlightLabel on every scene.
- Match the requested language naturally (english or Indian hinglish written cleanly in Roman script).

Return STRICT valid RFC 8259 JSON ONLY (double-quoted keys, no trailing commas) matching:
{
  "brief": { "title": "str", "subtitle": "str", "category": "educational", "stylePreset": "flat_vector", "targetAudience": "str", "tone": "str", "visualTheme": "str", "primaryColor": "#3b82f6", "secondaryColor": "#06b6d4", "coreMessage": "str", "mascotRole": "str", "soundDirection": "str" },
  "scenes": [ { "role": "hook", "title": "str", "headline": "str", "visualFocus": "str", "durationSec": 6, "backgroundId": "studio_dark", "assetId": "none", "assetLabels": ["str"], "mascotPresent": true, "mascotPosition": "left", "mascotExpression": "happy", "mascotAction": "wave", "mascotScale": 1, "supportingCharacter": "none", "supportingPosition": "hidden", "supportingName": "", "cameraMove": "zoom_in", "transition": "fade", "accentColor": "#3b82f6", "narration": "str", "subtitle": "str", "dialogue": [{ "speaker": "conan", "text": "str", "emotion": "warm", "delaySec": 0.4 }], "sfxCue": "soft whoosh", "higgsfieldPrompt": "Smooth cinematic shot description...", "visualMode": "3d_heart_exterior", "focusTarget": "overview", "scenePurpose": "str", "animationNotes": "str", "cameraOrbitDeg": -12, "cameraElevationDeg": 8, "cutawayAmount": 0.1, "showBloodFlow": true, "highlightLabel": "str" } ]
}`;

function inferFallbackAssetFromPrompt(prompt, category) {
  const p = String(prompt || '').toLowerCase();
  if (/heart|blood|circulat|arter|vein|ventric|atrium|pump/.test(p)) {
    return { bg: 'anatomy_stage', asset: 'heart_pump' };
  }
  if (/photosynth|plant|leaf|chlorophyll|chloroplast|glucose|sunlight/.test(p)) {
    return { bg: 'nature_park', asset: 'photosynthesis' };
  }
  if (/gravity|orbit|planet|newton|earth|moon|solar|space/.test(p)) {
    return { bg: 'space_orbit', asset: 'gravity_orbits' };
  }
  if (/math|graph|parabola|equation|quadratic|sine|algebra|function/.test(p)) {
    return { bg: 'math_grid', asset: 'math_graph' };
  }
  if (/atom|electron|proton|chemistry|molecule|periodic/.test(p)) {
    return { bg: 'science_lab', asset: 'atom_model' };
  }
  if (/circuit|electric|voltage|current|resistor|ohm/.test(p)) {
    return { bg: 'science_lab', asset: 'circuit_flow' };
  }
  if (/history|timeline|empire|century|war|ancient|india/.test(p)) {
    return { bg: 'history_hall', asset: 'history_timeline' };
  }
  if (/conan ai|brand|intro|launch|promo|logo|ad\b|showcase/.test(p)) {
    return { bg: 'brand_stage', asset: 'conan_brand_logo' };
  }
  if (/mysterious|mystery|classroom|spooky|ghost|funny|comedy|magic/.test(p)) {
    return { bg: 'classroom_mysterious', asset: 'chalkboard_mystery' };
  }
  if (category === 'creative') return { bg: 'brand_stage', asset: 'product_showcase' };
  if (category === 'cartoon') return { bg: 'classroom', asset: 'comic_burst' };
  return { bg: 'studio_dark', asset: 'product_showcase' };
}

function inferDefault3DVisuals(assetId, role, index) {
  if (assetId === 'heart_pump') {
    const seq = [
      { mode: '3d_heart_exterior', focus: 'overview', orbit: -14, elev: 8, cutaway: 0.06 },
      { mode: '3d_heart_cutaway', focus: 'septum', orbit: 8, elev: 10, cutaway: 0.86 },
      { mode: '3d_heart_circulation', focus: 'right_ventricle', orbit: -24, elev: 14, cutaway: 0.72 },
      { mode: '3d_heart_valves', focus: 'valves', orbit: 4, elev: 20, cutaway: 0.94 },
      { mode: '3d_heart_circulation', focus: 'aorta', orbit: 26, elev: 10, cutaway: 0.66 },
      { mode: '3d_heart_exterior', focus: 'overview', orbit: 12, elev: 6, cutaway: 0.14 },
    ];
    if (role === 'outro') return seq[5];
    return seq[index % seq.length];
  }
  if (assetId === 'atom_model') {
    return { mode: '3d_molecule', focus: 'overview', orbit: -18 + index * 14, elev: 12, cutaway: 0 };
  }
  if (assetId === 'gravity_orbits') {
    return { mode: '3d_physics', focus: 'overview', orbit: -12 + index * 18, elev: 20, cutaway: 0 };
  }
  if (assetId === 'math_graph') {
    return { mode: '3d_math_graph', focus: 'overview', orbit: -20 + index * 16, elev: 24, cutaway: 0 };
  }
  return { mode: '2d_standard', focus: 'overview', orbit: 0, elev: 8, cutaway: 0 };
}

function normalizeScene(rawScene, index, defaultCategory, promptHint, language = 'english') {
  const inferred = inferFallbackAssetFromPrompt(promptHint, defaultCategory);
  const mascotPresent = typeof rawScene?.mascotPresent === 'boolean' ? rawScene.mascotPresent : true;
  const assetId = pickEnum(rawScene?.assetId, ALLOWED_ASSETS, inferred.asset);
  const supportingCharacter = pickEnum(rawScene?.supportingCharacter, ALLOWED_SUPPORTING, 'none');

  let mascotPosition = pickEnum(
    rawScene?.mascotPosition,
    ALLOWED_POSITIONS,
    assetId !== 'none' ? 'left' : 'center',
  );
  if (!mascotPresent) mascotPosition = 'hidden';
  if (mascotPresent && mascotPosition === 'hidden') {
    mascotPosition = assetId !== 'none' ? 'left' : 'center';
  }
  if (mascotPresent && assetId !== 'none' && mascotPosition === 'center') {
    // Keep hero asset legible beside mascot
    mascotPosition = index % 2 === 0 ? 'left' : 'right';
  }

  let supportingPosition = pickEnum(
    rawScene?.supportingPosition,
    ALLOWED_POSITIONS,
    supportingCharacter !== 'none' ? (mascotPosition === 'left' ? 'right' : 'left') : 'hidden',
  );
  if (supportingCharacter === 'none') {
    supportingPosition = 'hidden';
  } else if (supportingPosition === 'hidden' || supportingPosition === mascotPosition) {
    supportingPosition = mascotPosition === 'left' ? 'right' : 'left';
  }

  const mascotAction = pickEnum(rawScene?.mascotAction, ALLOWED_ACTIONS, 'explain');
  const durationSec = Math.round(clampNumber(rawScene?.durationSec, 4, 9.5, 6) * 10) / 10;
  const minDialogueDelay =
    mascotAction === 'enter_left' || mascotAction === 'enter_right' ? 1.0 : 0.25;

  const rawDialogue = Array.isArray(rawScene?.dialogue) ? rawScene.dialogue : [];
  const dialogue = rawDialogue
    .slice(0, 3)
    .map((line, i) => {
      const speaker = pickEnum(line?.speaker, ALLOWED_SPEAKERS, i === 0 ? 'conan' : 'narrator');
      const finalSpeaker =
        speaker === 'supporting' && supportingCharacter === 'none' ? 'conan' : speaker;
      const text = sanitizeText(line?.text, 160);
      if (!text) return null;
      const defaultDelay = Math.min(
        Math.max(minDialogueDelay, minDialogueDelay + i * 2.1),
        Math.max(0.4, durationSec - 1.5),
      );
      const delaySec =
        Math.round(
          clampNumber(line?.delaySec, minDialogueDelay, Math.max(minDialogueDelay, durationSec - 1.2), defaultDelay) *
            10,
        ) / 10;
      return {
        speaker: finalSpeaker,
        text,
        emotion: pickEnum(line?.emotion, ALLOWED_EMOTIONS, 'warm'),
        delaySec,
      };
    })
    .filter(Boolean);

  const narration = sanitizeText(
    rawScene?.narration || (dialogue[0]?.text ?? rawScene?.subtitle ?? rawScene?.headline),
    260,
  );
  const subtitle = sanitizeText(
    rawScene?.subtitle || (dialogue[0]?.text ?? narration),
    125,
  );
  const assetLabels = Array.isArray(rawScene?.assetLabels)
    ? rawScene.assetLabels
        .map((l) => sanitizeText(l, 28))
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const cameraMove = pickEnum(rawScene?.cameraMove, ALLOWED_CAMERA_MOVES, 'zoom_in');
  const backgroundId = pickEnum(rawScene?.backgroundId, ALLOWED_BACKGROUNDS, inferred.bg);
  const visualFocus = sanitizeText(rawScene?.visualFocus || '', 120);
  const rawHfPrompt = sanitizeText(rawScene?.higgsfieldPrompt || '', 420);
  const fallbackHfPrompt = sanitizeText(
    `2D animated ${defaultCategory} scene set in ${backgroundId.replace(/_/g, ' ')}. ${visualFocus || rawScene?.headline || narration}. Expressive character acting with smooth ${cameraMove.replace(/_/g, ' ')} camera move, crisp lighting, clean frame, no text overlays.`,
    420,
  );

  const role = pickEnum(rawScene?.role, ALLOWED_ROLES, index === 0 ? 'hook' : 'explanation');
  const default3D = inferDefault3DVisuals(assetId, role, index);
  const visualMode = pickEnum(rawScene?.visualMode, ALLOWED_VISUAL_MODES, default3D.mode);
  const focusTarget = pickEnum(rawScene?.focusTarget, ALLOWED_FOCUS_TARGETS, default3D.focus);
  const cameraOrbitDeg = Math.round(clampNumber(rawScene?.cameraOrbitDeg, -55, 55, default3D.orbit));
  const cameraElevationDeg = Math.round(clampNumber(rawScene?.cameraElevationDeg, -10, 42, default3D.elev));
  const cutawayAmount = Math.round(clampNumber(rawScene?.cutawayAmount, 0, 1, default3D.cutaway) * 100) / 100;
  const showBloodFlow =
    typeof rawScene?.showBloodFlow === 'boolean'
      ? rawScene.showBloodFlow
      : visualMode.startsWith('3d_heart');

  return {
    id: `scene_${index + 1}_${crypto.randomBytes(2).toString('hex')}`,
    index,
    role,
    title: sanitizeText(rawScene?.title || `Scene ${index + 1}`, 48),
    headline: sanitizeText(rawScene?.headline || rawScene?.title || `Scene ${index + 1}`, 60),
    visualFocus,
    durationSec,
    startSec: 0,
    backgroundId,
    assetId,
    assetLabels,
    mascotPresent,
    mascotPosition,
    mascotExpression: pickEnum(rawScene?.mascotExpression, ALLOWED_EXPRESSIONS, 'explaining'),
    mascotAction,
    mascotScale: Math.round(clampNumber(rawScene?.mascotScale, 0.78, 1.22, 1) * 100) / 100,
    supportingCharacter,
    supportingPosition,
    supportingName: sanitizeText(
      rawScene?.supportingName ||
        (supportingCharacter === 'student_girl'
          ? 'Maya'
          : supportingCharacter === 'student_boy'
            ? 'Rohan'
            : supportingCharacter === 'teacher'
              ? 'Prof. Rao'
              : supportingCharacter === 'friend_bot'
                ? 'Spark'
                : ''),
      24,
    ),
    cameraMove,
    transition: pickEnum(rawScene?.transition, ALLOWED_TRANSITIONS, index === 0 ? 'fade' : 'slide_left'),
    accentColor: sanitizeHexColor(rawScene?.accentColor, '#3b82f6'),
    narration,
    subtitle,
    dialogue,
    sfxCue: sanitizeText(rawScene?.sfxCue || 'soft whoosh', 40),
    higgsfieldPrompt: rawHfPrompt || fallbackHfPrompt,
    visualMode,
    focusTarget,
    scenePurpose: sanitizeText(rawScene?.scenePurpose || `${role} — ${visualFocus || rawScene?.headline || ''}`, 140),
    animationNotes: sanitizeText(rawScene?.animationNotes || `Smooth ${cameraMove.replace(/_/g, ' ')} on ${visualMode.replace(/_/g, ' ')}`, 160),
    cameraOrbitDeg,
    cameraElevationDeg,
    cutawayAmount,
    showBloodFlow,
    highlightLabel: sanitizeText(rawScene?.highlightLabel || assetLabels[0] || '', 44),
    language: pickEnum(language, ALLOWED_LANGUAGES, 'english'),
  };
}

function recomputeTimeline(scenes) {
  let cursor = 0;
  const timed = scenes.map((s, idx) => {
    const startSec = Math.round(cursor * 10) / 10;
    const durationSec = Math.round(clampNumber(s.durationSec, 4, 9.5, 6) * 10) / 10;
    cursor += durationSec;
    return { ...s, index: idx, startSec, durationSec };
  });
  return {
    scenes: timed,
    totalDurationSec: Math.round(cursor * 10) / 10,
  };
}

export function runMotionQualityControl(project) {
  const checks = [];
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const hasScenes = scenes.length >= 3 && scenes.length <= 8;
  checks.push({
    name: 'Scene structure',
    passed: hasScenes,
    detail: `${scenes.length} storyboard scenes (${project.totalDurationSec}s total)`,
  });

  const mascotInBookends =
    scenes.length > 0 && Boolean(scenes[0].mascotPresent) && Boolean(scenes[scenes.length - 1].mascotPresent);
  checks.push({
    name: 'CONAN mascot continuity',
    passed: mascotInBookends,
    detail: mascotInBookends
      ? 'Mascot anchors opening and closing scenes'
      : 'Ensure mascot appears in intro and outro',
  });

  const allTextSafe = scenes.every(
    (s) =>
      !/<script|javascript:|eval\(|new Function/i.test(
        `${s.title} ${s.headline} ${s.narration} ${s.subtitle}`,
      ),
  );
  checks.push({
    name: 'Safety validation',
    passed: allTextSafe,
    detail: allTextSafe ? 'Structured enums & sanitized text only' : 'Unsafe text detected',
  });

  const dialogueSynced = scenes.every((s) =>
    (s.dialogue || []).every((d) =>
      s.mascotAction === 'enter_left' || s.mascotAction === 'enter_right'
        ? d.delaySec >= 0.9
        : d.delaySec >= 0,
    ),
  );
  checks.push({
    name: 'Dialogue entry timing',
    passed: dialogueSynced,
    detail: dialogueSynced ? 'Dialogue waits for character entrances' : 'Tight entry timing detected',
  });

  const flaggedSet = new Set();
  if (scenes.length > 0 && !scenes[0].mascotPresent) flaggedSet.add(0);
  if (scenes.length > 0 && !scenes[scenes.length - 1].mascotPresent) flaggedSet.add(scenes.length - 1);

  const relevantAssets = scenes.some((s) => s.assetId && s.assetId !== 'none');
  checks.push({
    name: 'Visual intelligence',
    passed: relevantAssets,
    detail: relevantAssets ? 'Subject-specific animated 3D/2D assets assigned' : 'No diagram or prop assets assigned',
  });

  // Anti-slideshow shot variety check
  let repeatedShots = 0;
  for (let i = 1; i < scenes.length; i++) {
    const prev = scenes[i - 1];
    const curr = scenes[i];
    if (
      prev.cameraMove === curr.cameraMove &&
      prev.visualMode === curr.visualMode &&
      prev.focusTarget === curr.focusTarget
    ) {
      repeatedShots++;
      flaggedSet.add(i);
    }
  }
  checks.push({
    name: 'Cinematic shot variety',
    passed: repeatedShots === 0,
    detail:
      repeatedShots === 0
        ? 'Distinct angle, camera move, or focal target on every cut'
        : `${repeatedShots} consecutive cut(s) repeat the same shot`,
  });

  // Narration length vs duration check
  const paceIssues = [];
  scenes.forEach((s, i) => {
    const words = String(s.narration || '').trim().split(/\s+/).filter(Boolean).length;
    if (words > 0 && words / 2.6 > (s.durationSec || 6) + 2.5) {
      paceIssues.push(i + 1);
      flaggedSet.add(i);
    }
  });
  checks.push({
    name: 'Narration pacing',
    passed: paceIssues.length === 0,
    detail:
      paceIssues.length === 0
        ? 'Voice narration fits cleanly inside allocated scene durations'
        : `Scene(s) ${paceIssues.join(', ')} narration may run tight`,
  });

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    passed: passedCount >= 5 && allTextSafe,
    score: Math.round((passedCount / checks.length) * 100),
    checks,
    flaggedSceneIndices: Array.from(flaggedSet).sort((a, b) => a - b),
  };
}

async function callGeminiMotionJson(inputPrompt, schema = FULL_MOTION_SCHEMA) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const { ai } = await getSharedGenAiClient(apiKey);
  if (!ai) {
    const err = new Error('Gemini SDK client could not be initialized on the server.');
    err.statusCode = 503;
    throw err;
  }

  const attemptCall = async (promptText, includeSchema, modelName) => {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const e = new Error('AI Motion Director timed out. Please try again.');
        e.statusCode = 504;
        reject(e);
      }, MOTION_TIMEOUT_MS);
    });

    try {
      const responseFormat = includeSchema && schema
        ? {
            type: 'text',
            mime_type: 'application/json',
            schema,
          }
        : {
            type: 'text',
            mime_type: 'application/json',
          };

      const callPromise = ai.interactions.create({
        model: modelName,
        input: promptText,
        system_instruction: DIRECTOR_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: responseFormat,
        store: false,
      });

      const interaction = await Promise.race([callPromise, timeoutPromise]);
      const rawText = interaction?.output_text || '';
      if (!rawText.trim()) {
        const err = new Error('AI Motion Director returned an empty response.');
        err.statusCode = 502;
        throw err;
      }
      return extractJsonObject(rawText);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  try {
    return await attemptCall(inputPrompt, true, MOTION_MODEL);
  } catch (err) {
    if (err?.statusCode === 503) {
      throw err;
    }
    // Graceful fallback to fast model without strict schema if primary model errors or times out
    return await attemptCall(
      `${inputPrompt}\n\nIMPORTANT: Return strictly valid RFC 8259 JSON with double-quoted property names, escaped quotes inside strings, and no trailing commas.`,
      false,
      MOTION_FALLBACK_MODEL,
    );
  }
}

export async function generateMotionProject({
  prompt,
  categoryHint = 'auto',
  stylePreset = 'auto',
  aspectRatio = '16:9',
  durationPref = 'standard',
  audience = 'students and general viewers',
  language = 'english',
}) {
  const cleanPrompt = sanitizeText(prompt, 600);
  if (cleanPrompt.length < 6) {
    const err = new Error('Please describe your animation in at least a short sentence.');
    err.statusCode = 400;
    throw err;
  }

  const safeRatio = pickEnum(aspectRatio, ALLOWED_ASPECT_RATIOS, '16:9');
  const safeDuration = pickEnum(durationPref, ALLOWED_DURATION_PREFS, 'standard');
  const safeLanguage = pickEnum(language, ALLOWED_LANGUAGES, 'english');
  const safeCategoryHint =
    categoryHint && categoryHint !== 'auto'
      ? pickEnum(categoryHint, ALLOWED_CATEGORIES, 'educational')
      : 'auto';
  const safeStyleHint =
    stylePreset && stylePreset !== 'auto'
      ? pickEnum(stylePreset, ALLOWED_STYLE_PRESETS, 'flat_vector')
      : 'auto';

  const targetSceneGuide =
    safeDuration === 'short'
      ? '4 scenes (~22-28 seconds total)'
      : safeDuration === 'detailed'
        ? '6 to 7 scenes (~40-52 seconds total)'
        : '5 scenes (~30-38 seconds total)';

  const styleLine =
    safeStyleHint !== 'auto'
      ? `2D ANIMATION STYLE: ${STYLE_PRESET_DIRECTIONS[safeStyleHint].label} (${STYLE_PRESET_DIRECTIONS[safeStyleHint].cue})`
      : '2D ANIMATION STYLE: Auto-pick best fit ("flat_vector", "anime_cel", "lottie_minimal", "chalk_sketch", or "cinematic_neon")';

  const langLine =
    safeLanguage === 'hinglish'
      ? 'NARRATION & DIALOGUE LANGUAGE: Natural Indian Hinglish (friendly Roman-script Hindi + English scientific terms).'
      : safeLanguage === 'hindi'
        ? 'NARRATION & DIALOGUE LANGUAGE: Simple, clear Hindi (Devanagari or clean Roman script).'
        : 'NARRATION & DIALOGUE LANGUAGE: Crisp, documentary English.';

  const userPrompt = [
    `USER ANIMATION PROMPT: "${cleanPrompt}"`,
    `CATEGORY PREFERENCE: ${safeCategoryHint === 'auto' ? 'Auto-detect best fit (educational, cartoon, or creative)' : safeCategoryHint}`,
    styleLine,
    langLine,
    `ASPECT RATIO: ${safeRatio}`,
    `TARGET PACING: ${targetSceneGuide}`,
    `TARGET AUDIENCE: ${sanitizeText(audience, 80) || 'students and curious viewers'}`,
    '',
    'Design the complete CONAN MOTION 2.0 creative brief and scene-by-scene storyboard JSON. Include visualMode, focusTarget, cameraOrbitDeg, scenePurpose, animationNotes, and a cinematic higgsfieldPrompt on every scene.',
  ].join('\n');

  const rawResult = await callGeminiMotionJson(userPrompt);
  const rawBrief = rawResult?.brief || {};
  const category =
    safeCategoryHint !== 'auto'
      ? safeCategoryHint
      : pickEnum(rawBrief.category, ALLOWED_CATEGORIES, 'educational');

  const defaultStyleForCategory =
    category === 'cartoon'
      ? 'anime_cel'
      : category === 'creative'
        ? 'cinematic_neon'
        : 'flat_vector';
  const resolvedStyle =
    safeStyleHint !== 'auto'
      ? safeStyleHint
      : pickEnum(rawBrief.stylePreset, ALLOWED_STYLE_PRESETS, defaultStyleForCategory);

  const defaultPrimary =
    category === 'creative' ? '#6366f1' : category === 'cartoon' ? '#f59e0b' : '#3b82f6';
  const defaultSecondary =
    category === 'creative' ? '#a855f7' : category === 'cartoon' ? '#ef4444' : '#06b6d4';

  const brief = {
    title: sanitizeText(rawBrief.title || cleanPrompt.slice(0, 52), 68),
    subtitle: sanitizeText(rawBrief.subtitle || `A CONAN MOTION ${category} production`, 110),
    category,
    stylePreset: resolvedStyle,
    targetAudience: sanitizeText(rawBrief.targetAudience || audience, 60),
    tone: sanitizeText(
      rawBrief.tone || (category === 'cartoon' ? 'playful & expressive' : category === 'creative' ? 'bold & cinematic' : 'clear & curious'),
      50,
    ),
    visualTheme: sanitizeText(rawBrief.visualTheme || STYLE_PRESET_DIRECTIONS[resolvedStyle].label, 60),
    primaryColor: sanitizeHexColor(rawBrief.primaryColor, defaultPrimary),
    secondaryColor: sanitizeHexColor(rawBrief.secondaryColor, defaultSecondary),
    coreMessage: sanitizeText(rawBrief.coreMessage || cleanPrompt, 150),
    mascotRole: sanitizeText(
      rawBrief.mascotRole ||
        (category === 'cartoon' ? 'Curious lead character' : category === 'creative' ? 'Brand host & guide' : 'Friendly visual guide'),
      70,
    ),
    soundDirection: sanitizeText(rawBrief.soundDirection || 'Warm narration with crisp cue accents', 90),
    language: safeLanguage,
    engineVersion: '2.0',
  };

  const rawScenes = Array.isArray(rawResult?.scenes) ? rawResult.scenes.slice(0, 8) : [];
  if (rawScenes.length === 0) {
    const err = new Error('AI Motion Director did not return any storyboard scenes.');
    err.statusCode = 502;
    throw err;
  }

  let normalizedScenes = rawScenes.map((s, idx) => normalizeScene(s, idx, category, cleanPrompt, safeLanguage));
  // Guarantee mascot anchors intro and outro
  if (!normalizedScenes[0].mascotPresent) {
    normalizedScenes[0].mascotPresent = true;
    normalizedScenes[0].mascotPosition = normalizedScenes[0].assetId !== 'none' ? 'left' : 'center';
  }
  const lastIdx = normalizedScenes.length - 1;
  if (!normalizedScenes[lastIdx].mascotPresent) {
    normalizedScenes[lastIdx].mascotPresent = true;
    normalizedScenes[lastIdx].mascotPosition =
      normalizedScenes[lastIdx].assetId !== 'none' ? 'left' : 'center';
  }

  const { scenes, totalDurationSec } = recomputeTimeline(normalizedScenes);
  const nowIso = new Date().toISOString();
  const project = {
    id: `motion_${crypto.randomBytes(6).toString('hex')}`,
    prompt: cleanPrompt,
    aspectRatio: safeRatio,
    stylePreset: resolvedStyle,
    createdAt: nowIso,
    updatedAt: nowIso,
    brief,
    scenes,
    totalDurationSec,
    model: 'CONAN Motion 2.0 Director',
  };

  const qcReport = runMotionQualityControl(project);
  project.qcReport = qcReport;

  return {
    jobId: `job_${crypto.randomBytes(6).toString('hex')}`,
    project,
    qcReport,
    pipelineStages: MOTION_PIPELINE_STAGES,
    model: 'CONAN Motion Director',
  };
}

export async function regenerateMotionScene({ project, sceneIndex, instruction = '' }) {
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const idx = Number(sceneIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= scenes.length) {
    const err = new Error('Invalid scene index for regeneration.');
    err.statusCode = 400;
    throw err;
  }

  const currentScene = scenes[idx];
  const prevScene = idx > 0 ? scenes[idx - 1] : null;
  const nextScene = idx < scenes.length - 1 ? scenes[idx + 1] : null;
  const category = pickEnum(project?.brief?.category, ALLOWED_CATEGORIES, 'educational');
  const cleanInstruction = sanitizeText(instruction, 280);

  const regenPrompt = [
    `PRODUCTION TITLE: "${sanitizeText(project?.brief?.title || project?.prompt, 80)}"`,
    `ORIGINAL PROMPT: "${sanitizeText(project?.prompt, 400)}"`,
    `CATEGORY: ${category}`,
    `REGENERATE SCENE #${idx + 1} OF ${scenes.length} (role: ${currentScene.role}).`,
    prevScene ? `PREVIOUS SCENE: "${prevScene.title}" — ${prevScene.narration}` : 'PREVIOUS SCENE: None (this is the opening scene).',
    `CURRENT SCENE TO REPLACE: "${currentScene.title}" — asset: ${currentScene.assetId}, bg: ${currentScene.backgroundId}, action: ${currentScene.mascotAction}, narration: ${currentScene.narration}`,
    nextScene ? `NEXT SCENE: "${nextScene.title}" — ${nextScene.narration}` : 'NEXT SCENE: None (this is the closing scene).',
    cleanInstruction ? `USER ADJUSTMENT REQUEST: "${cleanInstruction}"` : 'Make this scene fresher, clearer, and more visually expressive while preserving continuity.',
    'Return ONLY the JSON object for the single replacement scene.',
  ].join('\n');

  const rawScene = await callGeminiMotionJson(regenPrompt, SCENE_SCHEMA);
  const lang = pickEnum(project?.brief?.language, ALLOWED_LANGUAGES, 'english');
  const replacement = normalizeScene(rawScene, idx, category, project?.prompt || '', lang);
  replacement.id = `scene_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`;
  if ((idx === 0 || idx === scenes.length - 1) && !replacement.mascotPresent) {
    replacement.mascotPresent = true;
    replacement.mascotPosition = replacement.assetId !== 'none' ? 'left' : 'center';
  }

  const updatedRawScenes = scenes.map((s, i) => (i === idx ? replacement : s));
  const { scenes: timedScenes, totalDurationSec } = recomputeTimeline(updatedRawScenes);

  const updatedProject = {
    ...project,
    scenes: timedScenes,
    totalDurationSec,
    updatedAt: new Date().toISOString(),
  };
  const qcReport = runMotionQualityControl(updatedProject);
  updatedProject.qcReport = qcReport;

  return {
    scene: timedScenes[idx],
    project: updatedProject,
    qcReport,
    model: 'CONAN Motion Director',
  };
}

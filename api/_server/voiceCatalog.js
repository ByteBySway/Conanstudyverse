/**
 * CONAN AI — Shared Human Voice Catalog & Multi-Engine Neural TTS
 *
 * Engine priority (server-side keys only — never sent to browser):
 *   1. ElevenLabs owner voice clone (when requested & ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID set)
 *   2. ElevenLabs curated persona voice (when ELEVENLABS_API_KEY set)
 *   3. Gemini 3.8 Flash TTS (flagship expressive human voice) / Gemini 4 Live (native Indian Hinglish) / Gemini 3.8 Flash-Lite TTS
 *      with automatic 429-cooldown failover across engines & server LRU caching so replays are instant.
 */

import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { pcmToWavBuffer, streamGeminiLiveSpeech } from './geminiLiveTtsBridge.js';
import { normalizeTextForNaturalSpeech } from './speechNormalizer.js';

const TTS_FAST_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_EXPRESSIVE_MODEL = 'gemini-3.8-flash-tts';
const TTS_TIMEOUT_MS = 24_000;
const ELEVENLABS_TIMEOUT_MS = 22_000;
const RATE_LIMIT_COOLDOWN_MS = 25_000;
const MAX_CACHE_ENTRIES = 48;

// 8 distinct human personas — EVERY persona maps to its OWN unique Gemini neural voice
export const VOICE_PERSONAS = [
  {
    id: 'kabir',
    name: 'Kabir',
    role: 'Calm Mentor',
    gender: 'male',
    description: 'Warm, reassuring deeper voice for clear step-by-step explanations',
    geminiVoice: 'Charon',
    liveVoiceId: 'en-in-assistant-10',
    elevenLabsVoiceId: 'onwK4e9ZLuTAKqWW03F9', // Daniel
    fallbackPitch: 0.94,
    fallbackRate: 0.95,
    baseStyle:
      'Warm, calm, slightly deep young Indian male mentor speaking naturally like a caring older brother beside you, relaxed human breath pacing, genuine warmth, subtle pauses, never robotic or announcer-like',
  },
  {
    id: 'aarav',
    name: 'Aarav',
    role: 'Friendly Buddy',
    gender: 'male',
    description: 'Upbeat, youthful dost voice great for Hinglish & casual study chat',
    geminiVoice: 'Puck',
    liveVoiceId: 'en-in-commercial-6',
    elevenLabsVoiceId: 'TX3LPaxmHKxFdv7VOQHJ', // Liam
    fallbackPitch: 1.04,
    fallbackRate: 1.01,
    baseStyle:
      'Upbeat, friendly, youthful Indian male college buddy speaking with a subtle smile, lively conversational rhythm, effortless natural pauses, sounding like a smart close friend sharing a shortcut',
  },
  {
    id: 'ananya',
    name: 'Ananya',
    role: 'Warm Tutor',
    gender: 'female',
    description: 'Soft, clear, encouraging didi voice for lessons, doubts & revision',
    geminiVoice: 'Zephyr',
    liveVoiceId: 'en-in-podcaster-11',
    elevenLabsVoiceId: 'EXAVITQu4vr4xnSDxMaL', // Sarah
    fallbackPitch: 1.04,
    fallbackRate: 0.96,
    baseStyle:
      'Bright, warm, soft-spoken young Indian female tutor with natural human warmth, gentle encouraging tone, clear diction, and smooth unhurried breath phrasing, never stiff or mechanical',
  },
  {
    id: 'rohan',
    name: 'Rohan',
    role: 'Hype Coach',
    gender: 'male',
    description: 'Energetic, charismatic presenter for exam tips, hooks & reels',
    geminiVoice: 'Fenrir',
    liveVoiceId: 'en-in-tutor-1',
    elevenLabsVoiceId: 'N2lVS1w4EtoT3dr4eOWO', // Callum
    fallbackPitch: 0.98,
    fallbackRate: 1.04,
    baseStyle:
      'Energetic, expressive, charismatic young Indian male teacher and creator host with punchy natural emphasis, genuine enthusiasm, crisp flow, and authentic conversational warmth',
  },
  {
    id: 'aria',
    name: 'Aria',
    role: 'Studio Narrator',
    gender: 'female',
    description: 'Crisp, polished documentary voice for science concepts & explainers',
    geminiVoice: 'Kore',
    liveVoiceId: 'en-in-tutor-11',
    elevenLabsVoiceId: '21m00Tcm4TlvDq8ikWAM', // Rachel
    fallbackPitch: 0.99,
    fallbackRate: 0.97,
    baseStyle:
      'Crisp, articulate, polished studio female narrator with warm confidence, clean natural cadence, subtle emotional inflection, and effortless close-mic clarity',
  },
  {
    id: 'vikram',
    name: 'Vikram',
    role: 'Storyteller',
    gender: 'male',
    description: 'Rich, grounded baritone for history, stories & dramatic intros',
    geminiVoice: 'Orus',
    liveVoiceId: 'en-in-assistant-10',
    elevenLabsVoiceId: '2EiwWnXFnvU5JabPnv8n', // Clyde
    fallbackPitch: 0.9,
    fallbackRate: 0.93,
    baseStyle:
      'Rich, grounded, calm baritone male storyteller with thoughtful pauses, subtle emotional depth, natural breath rhythm, and cinematic warmth without sounding overly theatrical',
  },
  {
    id: 'maya',
    name: 'Maya',
    role: 'Lively Guide',
    gender: 'female',
    description: 'Breezy, expressive female voice for interactive animations & demos',
    geminiVoice: 'Aoede',
    liveVoiceId: 'en-in-podcaster-11',
    elevenLabsVoiceId: 'cgSgspJ2msm6clMCkdW9', // Jessica
    fallbackPitch: 1.06,
    fallbackRate: 1.0,
    baseStyle:
      'Breezy, expressive, sparkling young female voice with warm melodic inflection, crisp natural timing, gentle smile in the tone, and authentic conversational flow',
  },
  {
    id: 'dev',
    name: 'Dev',
    role: 'Witty Dost',
    gender: 'male',
    description: 'Playful, light-hearted voice for funny analogies & quick recaps',
    geminiVoice: 'Sadachbia',
    liveVoiceId: 'en-in-commercial-6',
    elevenLabsVoiceId: 'IKne3meq5aSn9XLyUdCD', // Charlie
    fallbackPitch: 1.02,
    fallbackRate: 1.02,
    baseStyle:
      'Playful, witty, light-hearted young Indian male friend with subtle humor, relaxed casual rhythm, light smile through the words, and completely natural human delivery',
  },
];

// 5 speaking delivery presets users can combine with any speaker
export const VOICE_STYLE_PRESETS = [
  {
    id: 'mentor',
    label: 'Calm Tutor',
    description: 'Patient, clear explanations with gentle breath pauses',
    promptCue:
      'teaching patiently with relaxed breath pauses, warm clarity, and gentle emphasis on key words',
    elevenStability: 0.44,
    elevenStyle: 0.34,
  },
  {
    id: 'friend',
    label: 'Best Friend',
    description: 'Casual, warm, smiling Hinglish conversation',
    promptCue:
      'talking casually like a close friend sitting beside you, warm smile in voice, relaxed natural rhythm, effortless everyday phrasing',
    elevenStability: 0.34,
    elevenStyle: 0.48,
  },
  {
    id: 'storyteller',
    label: 'Storyteller',
    description: 'Expressive highs & lows with engaging pacing',
    promptCue:
      'telling an engaging story with expressive pitch variation, thoughtful short pauses, and vivid human emotion',
    elevenStability: 0.3,
    elevenStyle: 0.58,
  },
  {
    id: 'revision',
    label: 'Quick Revision',
    description: 'Crisp, upbeat pace for fast exam recaps',
    promptCue:
      'giving a crisp, confident, slightly upbeat exam recap with clear stress on formulas and key points',
    elevenStability: 0.5,
    elevenStyle: 0.3,
  },
  {
    id: 'calm',
    label: 'Late-Night Calm',
    description: 'Soft, soothing, close-mic voice for deep focus',
    promptCue:
      'speaking softly and soothingly at a gentle unhurried close-mic pace, calm reassuring presence',
    elevenStability: 0.56,
    elevenStyle: 0.24,
  },
];

export const VOICE_QUALITY_MODES = [
  {
    id: 'ultra_human',
    label: 'Ultra Human',
    description: 'Most expressive, natural breathing & warmth (Gemini 3.8 Flash TTS)',
  },
  {
    id: 'live_hinglish',
    label: 'Live Hinglish',
    description: 'Native Indian Hinglish accent & fast response (Gemini 4 Live)',
  },
  {
    id: 'fast_hd',
    label: 'Fast HD',
    description: 'Quicker playback with balanced neural quality',
  },
];

export const DEFAULT_VOICE_PERSONA_ID = 'kabir';
export const DEFAULT_VOICE_STYLE_PRESET_ID = 'friend';
export const DEFAULT_VOICE_QUALITY_MODE = 'ultra_human';

export const VOICE_PERSONA_MAP = new Map(VOICE_PERSONAS.map((p) => [p.id, p]));
export const VOICE_STYLE_PRESET_MAP = new Map(VOICE_STYLE_PRESETS.map((s) => [s.id, s]));
export const VALID_QUALITY_MODES = new Set(VOICE_QUALITY_MODES.map((m) => m.id));
export const ALLOWED_ELEVENLABS_VOICE_IDS = new Set(
  VOICE_PERSONAS.map((p) => p.elevenLabsVoiceId),
);
export const ALLOWED_GEMINI_TTS_VOICES = new Set(VOICE_PERSONAS.map((p) => p.geminiVoice));

const EMOTION_STYLE_CUES = {
  warm: 'warm, reassuring, and genuinely friendly',
  curious: 'curious, intrigued, with an inviting rising inflection',
  excited: 'excited, vibrant, energetic, with genuine enthusiasm',
  mysterious: 'softly suspenseful, intriguing, slightly hushed and dramatic',
  serious: 'calm, focused, authoritative, and thoughtful',
  funny: 'playful, amused, lightly smiling through the words with crisp comic timing',
  inspiring: 'uplifting, confident, heartfelt, building gentle momentum',
};

const HINGLISH_HINT_RE =
  /\b(hai|hain|nahi|nahin|kyu|kyun|kya|kaise|kaisa|kaisi|samjho|samajh|yaar|bhai|dost|dekho|suno|karo|karte|karta|karti|hota|hoti|hote|mein|aur|bhi|matlab|abhi|yeh|woh|isko|usko|hum|tum|aap|tera|mera|apna|simple hai|easy hai|chalo|bilkul|bahut|thoda|lekin|agar|toh|phir|matlab|padhai|banate|banta|milega|milta|lagta|rakhna|yaad)\b/i;

export function detectSpeechLanguage(text, hintLanguage) {
  if (hintLanguage === 'hindi' || hintLanguage === 'hinglish' || hintLanguage === 'english') {
    if (hintLanguage === 'english' && text) {
      if (/[\u0900-\u097F]/.test(text)) return 'hindi';
      const matches = text.match(new RegExp(HINGLISH_HINT_RE.source, 'gi')) || [];
      if (matches.length >= 2) return 'hinglish';
    }
    return hintLanguage;
  }
  const sample = String(text || '');
  if (/[\u0900-\u097F]/.test(sample)) return 'hindi';
  const matches = sample.match(new RegExp(HINGLISH_HINT_RE.source, 'gi')) || [];
  return matches.length >= 2 ? 'hinglish' : 'english';
}

// Track temporary 429 cooldowns per model so requests fail over immediately instead of waiting/falling back to browser TTS
const modelCooldownUntil = new Map();

function isModelCoolingDown(modelKey) {
  const until = modelCooldownUntil.get(modelKey) || 0;
  return until > Date.now();
}

function markModelRateLimited(modelKey, err) {
  const msg = String(err?.message || err || '');
  if (/429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg)) {
    modelCooldownUntil.set(modelKey, Date.now() + RATE_LIMIT_COOLDOWN_MS);
  }
}

// Bounded server-side LRU audio cache — instant replay & preview without burning quota
const audioCache = new Map();

function buildCacheKey({ text, personaId, stylePresetId, qualityMode, language, voiceName, customStyle }) {
  const hash = createHash('sha1')
    .update(`${personaId}|${stylePresetId}|${qualityMode}|${language}|${voiceName || ''}|${customStyle || ''}|${text}`)
    .digest('hex');
  return hash;
}

function getCachedAudio(key) {
  const entry = audioCache.get(key);
  if (!entry) return null;
  // Refresh LRU order
  audioCache.delete(key);
  audioCache.set(key, entry);
  return entry;
}

function setCachedAudio(key, value) {
  if (!value?.audioBase64 || value.audioBase64.length > 2_800_000) return;
  if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = audioCache.keys().next().value;
    if (oldest) audioCache.delete(oldest);
  }
  audioCache.set(key, value);
}

let cachedAudioAi = null;
let cachedAudioAiKey = '';

function getAudioAi(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('GEMINI_API_KEY is not configured on the server.');
  if (cachedAudioAi && cachedAudioAiKey === key) return cachedAudioAi;
  // TTS via Interactions API requires v1beta
  cachedAudioAi = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedAudioAiKey = key;
  return cachedAudioAi;
}

export function resolveVoicePersona(personaId, fallbackGeminiVoice) {
  if (typeof personaId === 'string' && VOICE_PERSONA_MAP.has(personaId.trim())) {
    return VOICE_PERSONA_MAP.get(personaId.trim());
  }
  if (fallbackGeminiVoice) {
    const byGemini = VOICE_PERSONAS.find((p) => p.geminiVoice === fallbackGeminiVoice);
    if (byGemini) return byGemini;
  }
  return VOICE_PERSONA_MAP.get(DEFAULT_VOICE_PERSONA_ID);
}

export function resolveStylePreset(stylePresetId) {
  if (typeof stylePresetId === 'string' && VOICE_STYLE_PRESET_MAP.has(stylePresetId.trim())) {
    return VOICE_STYLE_PRESET_MAP.get(stylePresetId.trim());
  }
  return VOICE_STYLE_PRESET_MAP.get(DEFAULT_VOICE_STYLE_PRESET_ID);
}

export function resolveQualityMode(qualityMode) {
  if (typeof qualityMode === 'string' && VALID_QUALITY_MODES.has(qualityMode.trim())) {
    return qualityMode.trim();
  }
  return DEFAULT_VOICE_QUALITY_MODE;
}

/**
 * Picks a distinct human voice for each character role in CONAN Motion videos
 * so narrator, CONAN, and supporting characters sound like real different people.
 */
export function resolveMotionCastPersona(requestedPersonaId, speaker = 'narrator') {
  if (requestedPersonaId && requestedPersonaId !== 'auto' && VOICE_PERSONA_MAP.has(requestedPersonaId)) {
    const chosen = VOICE_PERSONA_MAP.get(requestedPersonaId);
    if (speaker === 'narrator') return chosen;
    if (speaker === 'conan') {
      return chosen.id === 'aarav' ? VOICE_PERSONA_MAP.get('dev') : VOICE_PERSONA_MAP.get('aarav');
    }
    return chosen.id === 'maya' ? VOICE_PERSONA_MAP.get('ananya') : VOICE_PERSONA_MAP.get('maya');
  }

  if (speaker === 'conan') return VOICE_PERSONA_MAP.get('aarav');
  if (speaker === 'supporting') return VOICE_PERSONA_MAP.get('maya');
  return VOICE_PERSONA_MAP.get('aria');
}

export function getVoiceEngineStatus() {
  const elevenKey = Boolean(String(process.env.ELEVENLABS_API_KEY || '').trim());
  const elevenCloneId = /^[A-Za-z0-9_-]{8,64}$/.test(
    String(process.env.ELEVENLABS_VOICE_ID || '').trim(),
  );
  const cartesiaReady = Boolean(
    String(process.env.CARTESIA_API_KEY || '').trim() &&
      String(process.env.CARTESIA_VOICE_ID || '').trim(),
  );
  const geminiReady = Boolean(String(process.env.GEMINI_API_KEY || '').trim());

  const activeEngine = elevenKey
    ? 'elevenlabs'
    : cartesiaReady
      ? 'cartesia'
      : geminiReady
        ? 'gemini_neural'
        : 'browser_tts';

  return {
    activeEngine,
    elevenLabsConfigured: elevenKey,
    cartesiaConfigured: cartesiaReady,
    cloneConfigured: elevenKey && elevenCloneId,
    geminiTtsAvailable: geminiReady,
  };
}

export function getPublicVoiceCatalog() {
  const status = getVoiceEngineStatus();
  return {
    ...status,
    defaultPersonaId: DEFAULT_VOICE_PERSONA_ID,
    defaultStylePresetId: DEFAULT_VOICE_STYLE_PRESET_ID,
    defaultQualityMode: DEFAULT_VOICE_QUALITY_MODE,
    personas: VOICE_PERSONAS.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      gender: p.gender,
      description: p.description,
      geminiVoice: p.geminiVoice,
      liveVoiceId: p.liveVoiceId,
      fallbackPitch: p.fallbackPitch,
      fallbackRate: p.fallbackRate,
    })),
    stylePresets: VOICE_STYLE_PRESETS.map((s) => ({
      id: s.id,
      label: s.label,
      description: s.description,
    })),
    qualityModes: VOICE_QUALITY_MODES,
  };
}

export function buildExpressiveStylePrompt({
  persona,
  stylePreset,
  emotion,
  language = 'english',
  customStyle,
}) {
  if (typeof customStyle === 'string' && customStyle.trim()) {
    return customStyle.replace(/\s+/g, ' ').trim().slice(0, 260);
  }
  const base = persona?.baseStyle || VOICE_PERSONA_MAP.get(DEFAULT_VOICE_PERSONA_ID).baseStyle;
  const presetCue = stylePreset?.promptCue ? `, ${stylePreset.promptCue}` : '';
  const emotionCue =
    typeof emotion === 'string' && EMOTION_STYLE_CUES[emotion.toLowerCase()]
      ? `, feeling ${EMOTION_STYLE_CUES[emotion.toLowerCase()]}`
      : '';
  const langCue =
    language === 'hindi'
      ? ', speaking natural everyday Hindi with authentic Indian intonation and warmth'
      : language === 'hinglish'
        ? ', speaking authentic Indian Hinglish with smooth effortless code-switching between Hindi and English words'
        : ', speaking clear natural Indian English with human warmth and relaxed cadence';
  return `${base}${presetCue}${emotionCue}${langCue}.`.slice(0, 320);
}

/**
 * Adds natural breath rhythm punctuation so TTS pauses thoughtfully instead of rushing like a robot.
 */
function humanizeSpeechCadence(text) {
  return String(text || '')
    .replace(/\s*:\s+/g, ', ')
    .replace(/\s*;\s+/g, '. ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([.!?]){2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function getLanguageCode(language) {
  // Using hi-IN for Hinglish ensures Hindi words are pronounced authentically instead of with a stiff foreign accent
  if (language === 'hindi' || language === 'hinglish') return 'hi-IN';
  return 'en-IN';
}

export async function synthesizeWithElevenLabsVoice({
  text,
  apiKey,
  voiceId,
  fastMode = false,
  engine = 'elevenlabs',
  emotion,
  stylePreset,
}) {
  const query = fastMode ? '?output_format=mp3_22050_48' : '?output_format=mp3_44100_128';
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}${query}`;
  const isExpressive = emotion === 'excited' || emotion === 'funny' || emotion === 'mysterious';

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': apiKey,
    },
    body: JSON.stringify({
      text,
      model_id: fastMode ? 'eleven_flash_v2_5' : 'eleven_multilingual_v2',
      voice_settings: {
        stability: stylePreset?.elevenStability ?? (isExpressive ? 0.34 : 0.44),
        similarity_boost: 0.78,
        style: stylePreset?.elevenStyle ?? (isExpressive ? 0.52 : 0.32),
        use_speaker_boost: true,
      },
    }),
    signal: AbortSignal.timeout(ELEVENLABS_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ElevenLabs ${res.status}: ${errText.slice(0, 160)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error('ElevenLabs returned empty audio.');

  return {
    ok: true,
    audioBase64: buf.toString('base64'),
    mimeType: 'audio/mpeg',
    engine,
    voiceUsed: voiceId,
  };
}

export async function synthesizeWithGeminiInteractionsTts({
  apiKey,
  text,
  voiceName,
  stylePrompt,
  language = 'english',
  expressive = true,
}) {
  const audioAi = getAudioAi(apiKey);
  const model = expressive ? TTS_EXPRESSIVE_MODEL : TTS_FAST_MODEL;
  const inputBlock = stylePrompt
    ? [
        {
          type: 'text',
          text,
          annotations: [{ type: 'speech_metadata', style: stylePrompt }],
        },
      ]
    : text;

  const interaction = await Promise.race([
    audioAi.interactions.create({
      model,
      input: inputBlock,
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: getLanguageCode(language),
            voice: voiceName,
          },
        ],
      },
      store: false,
    }),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Studio neural TTS timed out.')), TTS_TIMEOUT_MS),
    ),
  ]);

  const audio = interaction?.output_audio;
  if (!audio?.data) {
    throw new Error(`Gemini TTS (${model}) returned empty audio.`);
  }

  return {
    ok: true,
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
    engine: 'gemini_neural',
    voiceUsed: voiceName,
    modelUsed: model,
  };
}

async function synthesizeViaGeminiLive({ apiKey, text, liveVoiceId, language, stylePrompt }) {
  const chunks = [];
  await streamGeminiLiveSpeech({
    apiKey,
    text,
    voiceId: liveVoiceId,
    language,
    stylePrompt,
    onAudioChunk: (b64) => chunks.push(Buffer.from(b64, 'base64')),
  });
  const pcm = Buffer.concat(chunks);
  if (!pcm.length) {
    throw new Error('Gemini Live voice returned empty audio.');
  }
  const wav = pcmToWavBuffer(pcm, 24000, 1, 16);
  return {
    ok: true,
    audioBase64: wav.toString('base64'),
    mimeType: 'audio/wav',
    engine: 'gemini_live',
    voiceUsed: liveVoiceId,
    modelUsed: 'gemini-4-live',
  };
}

/**
 * Unified human-grade multi-engine synthesis with smart 429 cooldown failover & LRU cache.
 */
export async function synthesizeHumanSpeechWithFallback({
  text,
  persona,
  stylePreset,
  qualityMode = DEFAULT_VOICE_QUALITY_MODE,
  language,
  emotion,
  customStyle,
  overrideGeminiVoice,
  maxLen = 1400,
  skipElevenLabs = false,
}) {
  const normalized = humanizeSpeechCadence(normalizeTextForNaturalSpeech(text, maxLen));
  if (!normalized) {
    const err = new Error('No speakable text provided.');
    err.statusCode = 400;
    throw err;
  }

  const effectiveLang = detectSpeechLanguage(normalized, language);
  const resolvedPersona = persona || VOICE_PERSONA_MAP.get(DEFAULT_VOICE_PERSONA_ID);
  const resolvedPreset = stylePreset || VOICE_STYLE_PRESET_MAP.get(DEFAULT_VOICE_STYLE_PRESET_ID);
  const resolvedQuality = resolveQualityMode(qualityMode);
  const geminiVoice = overrideGeminiVoice || resolvedPersona.geminiVoice;

  const cacheKey = buildCacheKey({
    text: normalized,
    personaId: resolvedPersona.id,
    stylePresetId: resolvedPreset.id,
    qualityMode: resolvedQuality,
    language: effectiveLang,
    voiceName: geminiVoice,
    customStyle,
  });

  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // 1. ElevenLabs upgrade when server key is configured
  const elevenKey = String(process.env.ELEVENLABS_API_KEY || '').trim();
  if (!skipElevenLabs && elevenKey) {
    try {
      const result = await synthesizeWithElevenLabsVoice({
        text: normalized,
        apiKey: elevenKey,
        voiceId: resolvedPersona.elevenLabsVoiceId,
        fastMode: resolvedQuality === 'fast_hd',
        engine: 'elevenlabs',
        emotion,
        stylePreset: resolvedPreset,
      });
      const enriched = {
        ...result,
        personaId: resolvedPersona.id,
        personaName: resolvedPersona.name,
        stylePresetId: resolvedPreset.id,
        qualityMode: resolvedQuality,
        languageUsed: effectiveLang,
      };
      setCachedAudio(cacheKey, enriched);
      return enriched;
    } catch (err) {
      console.warn('[CONAN VOICE] ElevenLabs failed, falling back:', String(err?.message || err).slice(0, 140));
    }
  }

  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) {
    const err = new Error('Voice synthesis is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const stylePrompt = buildExpressiveStylePrompt({
    persona: resolvedPersona,
    stylePreset: resolvedPreset,
    emotion,
    language: effectiveLang,
    customStyle,
  });

  // Order engines based on quality mode + language so Hinglish always sounds authentically Indian
  const candidates =
    resolvedQuality === 'live_hinglish'
      ? ['live', 'flash_tts', 'flash_lite_tts']
      : resolvedQuality === 'fast_hd'
        ? ['flash_lite_tts', 'live', 'flash_tts']
        : ['flash_tts', 'live', 'flash_lite_tts'];

  let lastErr = null;
  for (const engineKind of candidates) {
    if (isModelCoolingDown(engineKind)) continue;
    try {
      let result;
      if (engineKind === 'flash_tts') {
        result = await synthesizeWithGeminiInteractionsTts({
          apiKey: geminiKey,
          text: normalized,
          voiceName: geminiVoice,
          stylePrompt,
          language: effectiveLang,
          expressive: true,
        });
      } else if (engineKind === 'flash_lite_tts') {
        result = await synthesizeWithGeminiInteractionsTts({
          apiKey: geminiKey,
          text: normalized,
          voiceName: geminiVoice,
          stylePrompt,
          language: effectiveLang,
          expressive: false,
        });
      } else {
        result = await synthesizeViaGeminiLive({
          apiKey: geminiKey,
          text: normalized,
          liveVoiceId: resolvedPersona.liveVoiceId,
          language: effectiveLang,
          stylePrompt,
        });
      }

      const enriched = {
        ...result,
        personaId: resolvedPersona.id,
        personaName: resolvedPersona.name,
        stylePresetId: resolvedPreset.id,
        qualityMode: resolvedQuality,
        languageUsed: effectiveLang,
      };
      setCachedAudio(cacheKey, enriched);
      return enriched;
    } catch (err) {
      lastErr = err;
      markModelRateLimited(engineKind, err);
      console.warn(
        `[CONAN VOICE] ${engineKind} failed, trying next:`,
        String(err?.message || err).slice(0, 140),
      );
    }
  }

  throw lastErr || new Error('Neural voice synthesis failed.');
}

export async function synthesizeMotionSceneVoice({
  text,
  voicePersonaId = 'auto',
  speaker = 'narrator',
  emotion = 'warm',
  language,
  stylePresetId,
  qualityMode,
}) {
  const persona = resolveMotionCastPersona(voicePersonaId, speaker);
  const stylePreset = stylePresetId
    ? resolveStylePreset(stylePresetId)
    : resolveStylePreset(speaker === 'narrator' ? 'storyteller' : 'friend');

  return synthesizeHumanSpeechWithFallback({
    text,
    persona,
    stylePreset,
    qualityMode: qualityMode || 'ultra_human',
    language,
    emotion,
    maxLen: 700,
  });
}

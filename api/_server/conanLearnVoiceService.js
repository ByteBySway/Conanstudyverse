import { getSharedGenAiClient } from './aiRouter.js';
import {
  pcmToWavBuffer,
  resolveLiveVoiceId,
  streamCartesiaSpeech,
  streamGeminiLiveSpeech,
} from './geminiLiveTtsBridge.js';
import { normalizeTextForNaturalSpeech } from './speechNormalizer.js';

const PREBUILT_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
const DEFAULT_CONAN_VOICE = 'Charon';
const VOICE_ANALYSIS_MODEL = 'gemini-3.1-flash-lite';
const TTS_STYLE_MODEL = 'gemini-3.8-flash-tts';
const TTS_FAST_MODEL = 'gemini-3.8-flash-lite-tts';
const VOICE_ANALYSIS_TIMEOUT_MS = 28_000;
const TTS_TIMEOUT_MS = 30_000;
const ELEVENLABS_TIMEOUT_MS = 25_000;

let cachedTtsClient = null;
let cachedTtsApiKey = '';

async function getTtsGenAiClient(apiKey) {
  const normalizedKey = String(apiKey || '').trim();
  if (!normalizedKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (cachedTtsClient && cachedTtsApiKey === normalizedKey) {
    return cachedTtsClient;
  }
  const mod = await import('@google/genai');
  const GoogleGenAI = mod.GoogleGenAI || mod.default?.GoogleGenAI;
  if (!GoogleGenAI) {
    throw new Error('GoogleGenAI SDK export unavailable.');
  }
  cachedTtsClient = new GoogleGenAI({
    apiKey: normalizedKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedTtsApiKey = normalizedKey;
  return cachedTtsClient;
}

function getGeminiApiKey() {
  return String(process.env.GEMINI_API_KEY || '').trim();
}

const ELEVENLABS_PRESET_VOICES = {
  Charon: 'onwK4e9ZLuTAKqWW03F9', // Daniel — calm, warm, steady mentor
  Puck: 'TX3LPaxmHKxFdv7VOQHJ', // Liam — friendly, youthful conversational buddy
  Zephyr: 'EXAVITQu4vr4xnSDxMaL', // Sarah — soft, warm, approachable tutor
  Fenrir: 'N2lVS1w4EtoT3dr4eOWO', // Callum — energetic, expressive coach
  Kore: '21m00Tcm4TlvDq8ikWAM', // Rachel — crisp, articulate studio narrator
};
const ALLOWED_ELEVENLABS_VOICE_IDS = new Set(Object.values(ELEVENLABS_PRESET_VOICES));

function getElevenLabsConfig() {
  const apiKey = String(process.env.ELEVENLABS_API_KEY || '').trim();
  const voiceId = String(process.env.ELEVENLABS_VOICE_ID || '').trim();
  const ownerVoiceName =
    String(process.env.CONAN_OWNER_VOICE_NAME || 'My Voice')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40) || 'My Voice';
  const voiceIdValid = /^[A-Za-z0-9_-]{8,64}$/.test(voiceId);
  return {
    apiKeyConfigured: Boolean(apiKey),
    configured: Boolean(apiKey && voiceIdValid),
    apiKey,
    voiceId,
    ownerVoiceName,
  };
}

function getCartesiaConfig() {
  const apiKey = String(process.env.CARTESIA_API_KEY || '').trim();
  const voiceId = String(process.env.CARTESIA_VOICE_ID || '').trim();
  return {
    configured: Boolean(apiKey && voiceId),
    apiKey,
    voiceId,
  };
}

export function getLearnVoiceCapabilities() {
  const eleven = getElevenLabsConfig();
  const cartesia = getCartesiaConfig();
  const geminiReady = Boolean(getGeminiApiKey());
  return {
    elevenLabsConfigured: eleven.apiKeyConfigured,
    cartesiaConfigured: cartesia.configured,
    cloneConfigured: eleven.configured,
    geminiLiveAvailable: geminiReady,
    primaryEngine: eleven.configured
      ? 'owner_clone'
      : eleven.apiKeyConfigured
        ? 'elevenlabs'
        : cartesia.configured
          ? 'cartesia'
          : geminiReady
            ? 'gemini_live'
            : 'browser_tts',
    neuralTtsAvailable: geminiReady || eleven.apiKeyConfigured || cartesia.configured,
    ownerVoiceName: eleven.ownerVoiceName,
  };
}

function cleanSpeechText(raw) {
  return normalizeTextForNaturalSpeech(raw, 1400);
}

function extractJsonObject(raw) {
  const text = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error('Could not parse voice analysis JSON.');
  }
}

export async function analyzeUserVoiceSample({ audioBase64, audioMimeType, label }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const cleanLabel =
    String(label || 'My Voice')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 36) || 'My Voice';

  const promptText = [
    'Listen carefully to this short voice sample of a teacher/student speaking.',
    'Choose the closest matching prebuilt voice from this exact list:',
    '- "Puck": upbeat, friendly, youthful male voice',
    '- "Charon": calm, deeper, steady male voice',
    '- "Fenrir": energetic, expressive, clear male voice',
    '- "Kore": firm, clear, articulate female voice',
    '- "Zephyr": bright, warm, approachable female voice',
    '',
    'Return ONLY a strict JSON object with these exact keys:',
    '{',
    '  "voiceName": "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr",',
    '  "stylePrompt": "Concise 10-24 word vocal delivery direction describing pace, warmth, tone, accent (e.g. Indian English / Hinglish), and energy so a TTS narrator sounds as close as possible to this speaker.",',
    '  "summary": "Short 6-14 word friendly summary of the detected vocal tone (e.g. Warm, natural Indian conversational tone at a steady pace)."',
    '}',
    'Do not include markdown fences or extra text.',
  ].join('\n');

  const clientWrap = await getSharedGenAiClient(apiKey);
  let rawText = '';

  const parts = [
    {
      inlineData: {
        mimeType: audioMimeType,
        data: audioBase64,
      },
    },
    { text: promptText },
  ];

  if (clientWrap?.ai?.models?.generateContent) {
    const response = await Promise.race([
      clientWrap.ai.models.generateContent({
        model: VOICE_ANALYSIS_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error('Voice analysis took too long to respond.')),
          VOICE_ANALYSIS_TIMEOUT_MS,
        ),
      ),
    ]);
    rawText =
      response?.text ||
      response?.candidates?.[0]?.content?.parts
        ?.filter((p) => typeof p?.text === 'string' && !p?.thought)
        .map((p) => p.text)
        .join('') ||
      '';
  } else {
    const restUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      VOICE_ANALYSIS_MODEL,
    )}:generateContent`;
    const restRes = await fetch(restUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(VOICE_ANALYSIS_TIMEOUT_MS),
    });
    if (!restRes.ok) {
      const errText = await restRes.text().catch(() => '');
      throw new Error(`Voice analysis REST ${restRes.status}: ${errText.slice(0, 180)}`);
    }
    const restJson = await restRes.json();
    rawText =
      restJson?.candidates?.[0]?.content?.parts
        ?.filter((p) => typeof p?.text === 'string' && !p?.thought)
        .map((p) => p.text)
        .join('') || '';
  }

  let parsed = null;
  try {
    parsed = extractJsonObject(rawText);
  } catch {
    parsed = null;
  }

  const voiceName = PREBUILT_VOICES.has(parsed?.voiceName)
    ? parsed.voiceName
    : DEFAULT_CONAN_VOICE;
  const stylePrompt =
    typeof parsed?.stylePrompt === 'string' && parsed.stylePrompt.trim()
      ? parsed.stylePrompt.replace(/\s+/g, ' ').trim().slice(0, 220)
      : 'Warm, calm, slightly deep young adult male voice, relaxed close-mic conversational pace, friendly clear clarity.';
  const summary =
    typeof parsed?.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.replace(/\s+/g, ' ').trim().slice(0, 140)
      : 'Matched your natural tone, clarity, and pacing.';

  return {
    ok: true,
    profile: {
      label: cleanLabel,
      voiceName,
      stylePrompt,
      summary,
    },
  };
}

async function synthesizeWithElevenLabs({
  text,
  apiKey,
  voiceId,
  fastMode = false,
  engine = 'owner_clone',
}) {
  const query = fastMode ? '?output_format=mp3_22050_32' : '?output_format=mp3_44100_128';
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}${query}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': apiKey,
    },
    body: JSON.stringify({
      text,
      // eleven_flash_v2_5 gives ultra-human Hindi/Hinglish/English speech in ~300-600ms
      model_id: fastMode ? 'eleven_flash_v2_5' : 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.42,
        similarity_boost: 0.78,
        style: 0.32,
        use_speaker_boost: true,
      },
    }),
    signal: AbortSignal.timeout(ELEVENLABS_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ElevenLabs ${res.status}: ${errText.slice(0, 180)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) {
    throw new Error('ElevenLabs returned empty audio.');
  }
  return {
    ok: true,
    audioBase64: buf.toString('base64'),
    mimeType: 'audio/mpeg',
    engine,
    voiceUsed: voiceId,
  };
}

function buildDefaultTutorStyle(language) {
  if (language === 'hindi') {
    return 'Warm, calm, slightly deep young adult male voice speaking natural Hindi like a close friend sitting beside you explaining from a notebook, relaxed conversational cadence, gentle natural pauses, never formal or robotic.';
  }
  if (language === 'english') {
    return 'Warm, calm, slightly deep young adult male voice speaking relaxed close-mic English like a smart friend sitting right beside you teaching from a mind map, friendly reassuring cadence, natural pauses, never stiff or robotic.';
  }
  return 'Warm, calm, slightly deep young adult male voice speaking natural Hinglish like a smart best friend sitting right beside you pointing at a mind map, relaxed encouraging cadence, gentle natural pauses, never robotic.';
}

async function callGeminiTtsOnce({ ttsAi, model, text, voiceName, stylePrompt }) {
  const part = stylePrompt
    ? {
        text,
        speechMetadata: {
          style: stylePrompt,
        },
      }
    : { text };

  const config = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName,
        },
      },
    },
  };

  const response = await Promise.race([
    ttsAi.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [part],
        },
      ],
      config,
    }),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Neural TTS took too long to respond.')), TTS_TIMEOUT_MS),
    ),
  ]);

  const parts = response?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p?.inlineData?.data);
  const audioBase64 = audioPart?.inlineData?.data || '';
  const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

  if (!audioBase64) {
    throw new Error(`Gemini TTS (${model}) returned empty audio.`);
  }

  return {
    ok: true,
    audioBase64,
    mimeType,
    engine: 'gemini_neural',
    voiceUsed: voiceName,
    modelUsed: model,
  };
}

/**
 * Real-time streaming speech synthesis returning raw 24kHz 16-bit LE PCM chunks via callbacks.
 * Primary engine: Gemini 4 Live (authentic native Hinglish/Hindi/English streaming audio).
 * Optional adapters: Cartesia Sonic (if CARTESIA_API_KEY + CARTESIA_VOICE_ID set).
 */
export async function streamLearnSpeech({
  text,
  language = 'hinglish',
  voiceName,
  liveVoiceId,
  stylePrompt,
  signal,
  onMeta,
  onAudioChunk,
  onTranscript,
}) {
  const cleanedText = cleanSpeechText(text);
  if (!cleanedText) {
    throw new Error('No speakable text provided.');
  }

  const safeVoice = PREBUILT_VOICES.has(voiceName) ? voiceName : DEFAULT_CONAN_VOICE;
  const resolvedLiveVoice = resolveLiveVoiceId(liveVoiceId, safeVoice);
  const cleanStyle =
    typeof stylePrompt === 'string' && stylePrompt.trim()
      ? stylePrompt.replace(/\s+/g, ' ').trim().slice(0, 220)
      : buildDefaultTutorStyle(language);

  const cartesia = getCartesiaConfig();
  if (cartesia.configured) {
    try {
      return await streamCartesiaSpeech({
        apiKey: cartesia.apiKey,
        text: cleanedText,
        voiceId: cartesia.voiceId,
        language,
        signal,
        onMeta,
        onAudioChunk,
      });
    } catch (err) {
      if (signal?.aborted) return { aborted: true, bytes: 0, sampleRate: 24000 };
      const safeMsg = String(err?.message || err || '').slice(0, 160);
      console.warn('[CONAN LEARN TTS STREAM] Cartesia failed, falling back to Gemini Live:', safeMsg);
    }
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  return await streamGeminiLiveSpeech({
    apiKey,
    text: cleanedText,
    voiceId: resolvedLiveVoice,
    language,
    stylePrompt: cleanStyle,
    signal,
    onMeta,
    onAudioChunk,
    onTranscript,
  });
}

export async function synthesizeLearnSpeech({
  text,
  language = 'hinglish',
  voiceSource = 'studio_ai',
  voiceName,
  liveVoiceId,
  stylePrompt,
  elevenLabsVoiceId,
  fastMode = false,
}) {
  const cleanedText = cleanSpeechText(text);
  if (!cleanedText) {
    throw new Error('No speakable text provided.');
  }

  const eleven = getElevenLabsConfig();
  const safeVoice = PREBUILT_VOICES.has(voiceName) ? voiceName : DEFAULT_CONAN_VOICE;

  // 1. Exact server-side cloned voice (ElevenLabs) when requested & configured
  if (voiceSource === 'owner_clone' && eleven.configured) {
    try {
      return await synthesizeWithElevenLabs({
        text: cleanedText,
        apiKey: eleven.apiKey,
        voiceId: eleven.voiceId,
        fastMode,
        engine: 'owner_clone',
      });
    } catch (err) {
      const safeMsg = String(err?.message || err || '').slice(0, 160);
      console.warn('[CONAN LEARN TTS] Owner clone failed, falling back:', safeMsg);
    }
  }

  // 2. ElevenLabs friendly human-like preset voices whenever ELEVENLABS_API_KEY is configured
  if (eleven.apiKeyConfigured) {
    const allowlistedId =
      typeof elevenLabsVoiceId === 'string' && ALLOWED_ELEVENLABS_VOICE_IDS.has(elevenLabsVoiceId)
        ? elevenLabsVoiceId
        : ELEVENLABS_PRESET_VOICES[safeVoice] || ELEVENLABS_PRESET_VOICES.Charon;
    try {
      return await synthesizeWithElevenLabs({
        text: cleanedText,
        apiKey: eleven.apiKey,
        voiceId: allowlistedId,
        fastMode,
        engine: 'elevenlabs',
      });
    } catch (err) {
      const safeMsg = String(err?.message || err || '').slice(0, 160);
      console.warn('[CONAN LEARN TTS] ElevenLabs preset failed, falling back to Gemini Live:', safeMsg);
    }
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Neither ELEVENLABS_API_KEY nor GEMINI_API_KEY is configured on the server.');
  }

  const cleanStyle =
    typeof stylePrompt === 'string' && stylePrompt.trim()
      ? stylePrompt.replace(/\s+/g, ' ').trim().slice(0, 220)
      : buildDefaultTutorStyle(language);

  // 3. Primary Gemini engine: Gemini 4 Live (authentic native Indian Hinglish/Hindi/English + higher quota)
  try {
    const chunks = [];
    const resolvedLiveVoice = resolveLiveVoiceId(liveVoiceId, safeVoice);
    await streamGeminiLiveSpeech({
      apiKey,
      text: cleanedText,
      voiceId: resolvedLiveVoice,
      language,
      stylePrompt: cleanStyle,
      onAudioChunk: (b64) => chunks.push(Buffer.from(b64, 'base64')),
    });
    const pcm = Buffer.concat(chunks);
    if (pcm.length > 0) {
      const wav = pcmToWavBuffer(pcm, 24000, 1, 16);
      return {
        ok: true,
        audioBase64: wav.toString('base64'),
        mimeType: 'audio/wav',
        engine: 'gemini_live',
        voiceUsed: resolvedLiveVoice,
      };
    }
  } catch (err) {
    const safeMsg = String(err?.message || err || '').slice(0, 160);
    console.warn('[CONAN LEARN TTS] Gemini Live unary fallback failed, trying legacy TTS:', safeMsg);
  }

  // 4. Legacy Gemini 3.8 TTS fallback
  const ttsAi = await getTtsGenAiClient(apiKey);
  const attemptOrder = fastMode
    ? [
        { model: TTS_FAST_MODEL, style: cleanStyle },
        { model: TTS_FAST_MODEL, style: '' },
      ]
    : [
        { model: TTS_STYLE_MODEL, style: cleanStyle },
        { model: TTS_FAST_MODEL, style: cleanStyle },
        { model: TTS_FAST_MODEL, style: '' },
      ];

  let lastErr = null;
  for (const attempt of attemptOrder) {
    try {
      return await callGeminiTtsOnce({
        ttsAi,
        model: attempt.model,
        text: cleanedText,
        voiceName: safeVoice,
        stylePrompt: attempt.style,
      });
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('Neural voice synthesis failed.');
}

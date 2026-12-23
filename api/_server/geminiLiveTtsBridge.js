import { GoogleGenAI, Modality } from '@google/genai';

const LIVE_MODEL = 'gemini-4-live';
const SAMPLE_RATE = 24000;
const SESSION_IDLE_TTL_MS = 120_000; // Keep warm 2 min for ~450ms TTFA
const TURN_TIMEOUT_MS = 28_000;
const MAX_POOLED_SESSIONS = 4;

// Verified native Hinglish / Indian English voices from Google's Live /voices catalog
export const ALLOWED_LIVE_VOICES = new Set([
  'en-in-assistant-10', // Kabir — 37yo calm reassuring Hinglish mentor
  'en-in-commercial-6', // Aarav — 26yo warm engaging Hinglish friend
  'en-in-podcaster-11', // Ananya — 33yo clear friendly Hinglish tutor
  'en-in-tutor-1',      // Rohan — 23yo energetic Hinglish teacher
  'en-in-tutor-11',     // Aria — 42yo crisp Hinglish mentor
  // Legacy Gemini prebuilt fallback names kept for backwards compatibility
  'Charon',
  'Puck',
  'Zephyr',
  'Fenrir',
  'Kore',
]);

const PREBUILT_TO_LIVE_VOICE = {
  Charon: 'en-in-assistant-10',
  Puck: 'en-in-commercial-6',
  Zephyr: 'en-in-podcaster-11',
  Fenrir: 'en-in-tutor-1',
  Kore: 'en-in-tutor-11',
};

let liveClient = null;
let liveClientKey = '';

function getLiveClient(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('GEMINI_API_KEY is not configured on the server.');
  if (liveClient && liveClientKey === key) return liveClient;
  liveClient = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  liveClientKey = key;
  return liveClient;
}

export function resolveLiveVoiceId(requestedLiveVoiceId, fallbackVoiceName) {
  if (requestedLiveVoiceId && ALLOWED_LIVE_VOICES.has(requestedLiveVoiceId)) {
    return requestedLiveVoiceId;
  }
  if (fallbackVoiceName && PREBUILT_TO_LIVE_VOICE[fallbackVoiceName]) {
    return PREBUILT_TO_LIVE_VOICE[fallbackVoiceName];
  }
  if (fallbackVoiceName && ALLOWED_LIVE_VOICES.has(fallbackVoiceName)) {
    return fallbackVoiceName;
  }
  return 'en-in-assistant-10';
}

function buildNarratorSystemInstruction(language, stylePrompt) {
  const langRule =
    language === 'hindi'
      ? 'Use crisp, natural, everyday Hindi pronunciation with authentic warmth.'
      : language === 'english'
        ? 'Use clear, natural Indian English pronunciation with warm conversational cadence.'
        : 'Use seamless, authentic Hinglish pronunciation — switching naturally between Hindi and English words like a real Indian study mentor.';
  const styleLine = stylePrompt
    ? `Vocal character: ${String(stylePrompt).slice(0, 180)}`
    : 'Vocal character: Warm, friendly, intelligent Indian tutor sitting beside the student.';

  return [
    'You are the dedicated live neural voice narrator for CONAN NEURO, an interactive visual classroom.',
    'Your ONLY job is to read aloud verbatim the EXACT script given by the user.',
    'Strict rules:',
    '- Read every word exactly as written. Do NOT answer, agree, comment, greet, summarize, or add extra words.',
    '- Do NOT read instructions, tags, markdown symbols, or punctuation names aloud.',
    '- Use human-like intonation, expressive emphasis on key concepts, natural breath pacing, and short pauses at commas and periods.',
    '- Begin speaking immediately with zero preamble.',
    langRule,
    styleLine,
  ].join('\n');
}

/**
 * Lightweight session pool: keeps warm Gemini 4 Live WebSocket connections keyed by
 * voiceId + language so subsequent utterances hit ~450-550ms Time-to-First-Audio.
 */
const pool = new Map();

function closeEntry(key) {
  const entry = pool.get(key);
  if (!entry) return;
  pool.delete(key);
  if (entry.idleTimer) clearTimeout(entry.idleTimer);
  entry.closed = true;
  try {
    entry.session?.close();
  } catch {
    // ignore
  }
}

function touchIdleTimer(key, entry) {
  if (entry.idleTimer) clearTimeout(entry.idleTimer);
  entry.idleTimer = setTimeout(() => {
    if (!entry.busy) closeEntry(key);
  }, SESSION_IDLE_TTL_MS);
  if (typeof entry.idleTimer.unref === 'function') entry.idleTimer.unref();
}

async function acquireSession({ apiKey, voiceId, language, stylePrompt }) {
  const key = `${voiceId}|${language}`;
  const existing = pool.get(key);
  if (existing && !existing.closed && !existing.busy) {
    existing.busy = true;
    if (existing.idleTimer) clearTimeout(existing.idleTimer);
    return { key, entry: existing, isWarm: true };
  }

  // Enforce bounded pool size
  if (pool.size >= MAX_POOLED_SESSIONS) {
    for (const [k, e] of pool.entries()) {
      if (!e.busy) {
        closeEntry(k);
        break;
      }
    }
  }

  // If the keyed session is currently busy (concurrent request), create a dedicated ephemeral session
  const ephemeral = Boolean(existing && existing.busy);
  const ai = getLiveClient(apiKey);
  const entry = {
    session: null,
    busy: true,
    closed: false,
    ephemeral,
    activeHandler: null,
    idleTimer: null,
  };

  const session = await ai.live.connect({
    model: LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      outputAudioTranscription: {},
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceId },
        },
      },
      systemInstruction: buildNarratorSystemInstruction(language, stylePrompt),
    },
    callbacks: {
      onmessage: (msg) => {
        if (entry.activeHandler) entry.activeHandler.onMessage(msg);
      },
      onerror: (err) => {
        entry.closed = true;
        if (entry.activeHandler) entry.activeHandler.onError(err);
        if (!ephemeral) pool.delete(key);
      },
      onclose: () => {
        entry.closed = true;
        if (entry.activeHandler) entry.activeHandler.onClose();
        if (!ephemeral) pool.delete(key);
      },
    },
  });

  entry.session = session;
  if (!ephemeral) {
    pool.set(key, entry);
  }
  return { key, entry, isWarm: false };
}

function releaseSession(key, entry, reusable) {
  entry.activeHandler = null;
  entry.busy = false;
  if (entry.ephemeral || !reusable || entry.closed) {
    try {
      entry.session?.close();
    } catch {
      // ignore
    }
    if (!entry.ephemeral && pool.get(key) === entry) {
      pool.delete(key);
    }
    return;
  }
  touchIdleTimer(key, entry);
}

/**
 * Streams raw 24kHz 16-bit LE PCM audio chunks from Gemini 4 Live.
 * Supports immediate abort/cancellation via AbortSignal so interrupted turns release cleanly.
 */
export async function streamGeminiLiveSpeech({
  apiKey,
  text,
  voiceId,
  language = 'hinglish',
  stylePrompt = '',
  signal,
  onMeta,
  onAudioChunk,
  onTranscript,
}) {
  if (signal?.aborted) return { aborted: true, bytes: 0, sampleRate: SAMPLE_RATE };

  const { key, entry, isWarm } = await acquireSession({
    apiKey,
    voiceId,
    language,
    stylePrompt,
  });

  onMeta?.({
    engine: 'gemini_live',
    model: LIVE_MODEL,
    voiceId,
    sampleRate: SAMPLE_RATE,
    warm: isWarm,
  });

  let bytes = 0;
  let reusable = true;
  let settled = false;

  try {
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', handleAbort);
      };

      const finish = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (err) reject(err);
        else resolve();
      };

      const timer = setTimeout(() => {
        reusable = false;
        finish(new Error('Gemini Live voice stream timed out.'));
      }, TURN_TIMEOUT_MS);

      const handleAbort = () => {
        // Close socket on abort so remaining queued audio stops immediately server-side
        reusable = false;
        finish();
      };

      if (signal) {
        if (signal.aborted) {
          handleAbort();
          return;
        }
        signal.addEventListener('abort', handleAbort, { once: true });
      }

      entry.activeHandler = {
        onMessage: (msg) => {
          if (settled) return;
          const sc = msg?.serverContent;
          if (sc?.outputTranscription?.text) {
            onTranscript?.(sc.outputTranscription.text);
          }
          for (const part of sc?.modelTurn?.parts ?? []) {
            if (part?.inlineData?.data) {
              const b64 = part.inlineData.data;
              bytes += Math.floor((b64.length * 3) / 4);
              onAudioChunk(b64);
            }
          }
          if (sc?.turnComplete) {
            finish();
          }
        },
        onError: (err) => {
          reusable = false;
          finish(err instanceof Error ? err : new Error('Gemini Live stream error.'));
        },
        onClose: () => {
          reusable = false;
          if (bytes > 0) finish();
          else finish(new Error('Gemini Live connection closed before audio arrived.'));
        },
      };

      try {
        entry.session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [{ text: `Read this script verbatim, word for word:\n\n${text}` }],
            },
          ],
          turnComplete: true,
        });
      } catch (sendErr) {
        reusable = false;
        finish(sendErr instanceof Error ? sendErr : new Error('Failed to send script to Gemini Live.'));
      }
    });
  } finally {
    releaseSession(key, entry, reusable && !signal?.aborted);
  }

  return { aborted: Boolean(signal?.aborted), bytes, sampleRate: SAMPLE_RATE };
}

/**
 * Wraps raw 16-bit mono PCM buffer into a valid WAV file buffer (44-byte RIFF header).
 */
export function pcmToWavBuffer(pcmBuffer, sampleRate = SAMPLE_RATE, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Optional Cartesia Sonic streaming adapter (active only when CARTESIA_API_KEY is configured).
 */
export async function streamCartesiaSpeech({
  apiKey,
  text,
  voiceId,
  language = 'hinglish',
  signal,
  onMeta,
  onAudioChunk,
}) {
  const langCode = language === 'hindi' ? 'hi' : 'en';
  const res = await fetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
      'Cartesia-Version': '2024-06-10',
    },
    body: JSON.stringify({
      model_id: 'sonic-multilingual',
      transcript: text,
      voice: { mode: 'id', id: voiceId },
      language: langCode,
      output_format: {
        container: 'raw',
        encoding: 'pcm_s16le',
        sample_rate: SAMPLE_RATE,
      },
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cartesia ${res.status}: ${errText.slice(0, 160)}`);
  }

  onMeta?.({
    engine: 'cartesia',
    model: 'sonic-multilingual',
    voiceId,
    sampleRate: SAMPLE_RATE,
    warm: true,
  });

  const reader = res.body.getReader();
  let bytes = 0;
  let leftover = Buffer.alloc(0);

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value?.byteLength) continue;
    const combined = leftover.length ? Buffer.concat([leftover, Buffer.from(value)]) : Buffer.from(value);
    // Keep 2-byte PCM sample alignment across chunk boundaries
    const alignedLen = combined.length - (combined.length % 2);
    if (alignedLen > 0) {
      const slice = combined.subarray(0, alignedLen);
      bytes += slice.length;
      onAudioChunk(slice.toString('base64'));
    }
    leftover = alignedLen < combined.length ? combined.subarray(alignedLen) : Buffer.alloc(0);
  }

  return { aborted: Boolean(signal?.aborted), bytes, sampleRate: SAMPLE_RATE };
}

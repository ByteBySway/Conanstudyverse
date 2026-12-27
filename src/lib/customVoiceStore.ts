export type LearnVoiceMode = 'owner_clone' | 'my_match' | 'studio_ai' | 'browser_tts';

export type GeminiPrebuiltVoice =
  | 'Puck'
  | 'Charon'
  | 'Kore'
  | 'Fenrir'
  | 'Zephyr'
  | 'Orus'
  | 'Aoede'
  | 'Sadachbia';

export type VoiceStylePresetId = 'mentor' | 'friend' | 'storyteller' | 'revision' | 'calm';
export type VoiceQualityMode = 'ultra_human' | 'live_hinglish' | 'fast_hd';

export interface CustomVoiceProfile {
  label: string;
  voiceName: GeminiPrebuiltVoice;
  stylePrompt: string;
  summary: string;
  mode: LearnVoiceMode;
  hasSample: boolean;
  sampleUpdatedAtIso: string;
}

const PROFILE_STORAGE_KEY = 'conan_learn_custom_voice_profile_v1';
const VOICE_MODE_STORAGE_KEY = 'conan_learn_voice_mode_v1';
const DB_NAME = 'conan_learn_custom_voices_db';
const DB_VERSION = 1;
const STORE_NAME = 'audio_blobs';
const PROFILE_SAMPLE_KEY = 'user_voice_sample_primary';
const LESSON_PREFIX = 'lesson_voice:';

const VALID_MODES = new Set<LearnVoiceMode>(['owner_clone', 'my_match', 'studio_ai', 'browser_tts']);
const VALID_VOICES = new Set<GeminiPrebuiltVoice>([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
  'Orus',
  'Aoede',
  'Sadachbia',
]);

function openVoiceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putBlob(key: string, blob: Blob): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function getBlob(key: string): Promise<Blob | null> {
  const db = await openVoiceDb();
  if (!db) return null;
  return new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        resolve(val instanceof Blob ? val : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function deleteBlob(key: string): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function loadCustomVoiceProfile(): CustomVoiceProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomVoiceProfile>;
    if (!parsed || typeof parsed !== 'object') return null;
    const voiceName: GeminiPrebuiltVoice = VALID_VOICES.has(parsed.voiceName as GeminiPrebuiltVoice)
      ? (parsed.voiceName as GeminiPrebuiltVoice)
      : 'Puck';
    const mode: LearnVoiceMode = VALID_MODES.has(parsed.mode as LearnVoiceMode)
      ? (parsed.mode as LearnVoiceMode)
      : 'my_match';
    return {
      label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label.trim() : 'My Voice',
      voiceName,
      stylePrompt: typeof parsed.stylePrompt === 'string' ? parsed.stylePrompt : '',
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      mode,
      hasSample: Boolean(parsed.hasSample),
      sampleUpdatedAtIso:
        typeof parsed.sampleUpdatedAtIso === 'string'
          ? parsed.sampleUpdatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveCustomVoiceProfile(profile: CustomVoiceProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.localStorage.removeItem(PROFILE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedVoiceMode(): LearnVoiceMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VOICE_MODE_STORAGE_KEY) as LearnVoiceMode | null;
    return raw && VALID_MODES.has(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveVoiceMode(mode: LearnVoiceMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

const VOICE_PERSONA_STORAGE_KEY = 'conan_voice_persona_id_v1';
const VOICE_STYLE_STORAGE_KEY = 'conan_voice_style_preset_id_v1';
const VOICE_QUALITY_STORAGE_KEY = 'conan_voice_quality_mode_v1';

const VALID_STYLE_PRESETS = new Set<VoiceStylePresetId>([
  'mentor',
  'friend',
  'storyteller',
  'revision',
  'calm',
]);
const VALID_QUALITY_MODES = new Set<VoiceQualityMode>([
  'ultra_human',
  'live_hinglish',
  'fast_hd',
]);

export function loadSavedVoicePersonaId(): string {
  if (typeof window === 'undefined') return 'kabir';
  try {
    const raw = window.localStorage.getItem(VOICE_PERSONA_STORAGE_KEY);
    return raw && /^[a-z0-9_-]{2,32}$/.test(raw) ? raw : 'kabir';
  } catch {
    return 'kabir';
  }
}

export function saveVoicePersonaId(personaId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_PERSONA_STORAGE_KEY, personaId);
  } catch {
    // ignore
  }
}

export function loadSavedVoiceStylePresetId(): VoiceStylePresetId {
  if (typeof window === 'undefined') return 'friend';
  try {
    const raw = window.localStorage.getItem(VOICE_STYLE_STORAGE_KEY) as VoiceStylePresetId | null;
    return raw && VALID_STYLE_PRESETS.has(raw) ? raw : 'friend';
  } catch {
    return 'friend';
  }
}

export function saveVoiceStylePresetId(presetId: VoiceStylePresetId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_STYLE_STORAGE_KEY, presetId);
  } catch {
    // ignore
  }
}

export function loadSavedVoiceQualityMode(): VoiceQualityMode {
  if (typeof window === 'undefined') return 'ultra_human';
  try {
    const raw = window.localStorage.getItem(VOICE_QUALITY_STORAGE_KEY) as VoiceQualityMode | null;
    return raw && VALID_QUALITY_MODES.has(raw) ? raw : 'ultra_human';
  } catch {
    return 'ultra_human';
  }
}

export function saveVoiceQualityMode(mode: VoiceQualityMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_QUALITY_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

/**
 * Scores available browser SpeechSynthesis voices to pick the most natural human-sounding
 * Indian/English voice when offline or when neural servers are unreachable.
 */
export function pickBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  language: 'hindi' | 'hinglish' | 'english' = 'hinglish',
  gender?: 'male' | 'female',
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -999;

  for (const v of voices) {
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase();
    let score = 0;

    if (language === 'hindi') {
      if (lang.startsWith('hi')) score += 60;
      else if (lang === 'en-in') score += 30;
    } else if (language === 'hinglish') {
      if (lang === 'en-in') score += 55;
      else if (lang.startsWith('hi')) score += 32;
      else if (lang.startsWith('en')) score += 15;
    } else {
      if (lang === 'en-in') score += 45;
      else if (lang.startsWith('en-gb') || lang.startsWith('en-us')) score += 35;
      else if (lang.startsWith('en')) score += 20;
    }

    // Strongly prefer neural / natural / online voices over robotic compact voices
    if (/natural|neural|online/.test(name)) score += 45;
    if (/google/.test(name)) score += 28;
    if (/neerja|prabhat|swara|madhur|rishi|lekha|veena|heera|ravi|samantha|daniel|aria|jenny|ava|andrew|brian/.test(name)) {
      score += 24;
    }
    if (/microsoft/.test(name) && /online|natural/.test(name)) score += 20;
    if (/espeak|festival|mbrola|compact|novelty|whisper/.test(name)) score -= 60;

    if (gender === 'female' && /neerja|swara|lekha|veena|heera|samantha|aria|jenny|ava|zira|female|woman/.test(name)) {
      score += 12;
    } else if (gender === 'male' && /prabhat|madhur|rishi|ravi|daniel|andrew|brian|david|male|man/.test(name)) {
      score += 12;
    }

    if (v.localService === false) score += 8; // cloud voices usually sound dramatically smoother
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }

  return best || voices[0] || null;
}

export async function saveUserVoiceSampleBlob(blob: Blob): Promise<void> {
  await putBlob(PROFILE_SAMPLE_KEY, blob);
}

export async function getUserVoiceSampleBlob(): Promise<Blob | null> {
  return getBlob(PROFILE_SAMPLE_KEY);
}

export async function deleteUserVoiceSampleBlob(): Promise<void> {
  await deleteBlob(PROFILE_SAMPLE_KEY);
}

export async function saveLessonVoiceBlob(turnId: string, blob: Blob): Promise<void> {
  await putBlob(`${LESSON_PREFIX}${turnId}`, blob);
}

export async function getLessonVoiceBlob(turnId: string): Promise<Blob | null> {
  return getBlob(`${LESSON_PREFIX}${turnId}`);
}

export async function deleteLessonVoiceBlob(turnId: string): Promise<void> {
  await deleteBlob(`${LESSON_PREFIX}${turnId}`);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function base64ToAudioBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

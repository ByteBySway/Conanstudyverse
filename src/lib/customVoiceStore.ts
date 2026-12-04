export type LearnVoiceMode = 'owner_clone' | 'my_match' | 'studio_ai' | 'browser_tts';

export type GeminiPrebuiltVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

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
const VALID_VOICES = new Set<GeminiPrebuiltVoice>(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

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

import type {
  NeuroChatThread,
  NeuroMemoryItem,
  NeuroPreferences,
} from './types';

const STORAGE_KEYS = {
  threads: 'conan_neuro_threads_v1',
  prefs: 'conan_neuro_prefs_v1',
  memories: 'conan_neuro_memories_v1',
} as const;

export const DEFAULT_NEURO_PREFS: NeuroPreferences = {
  displayName: 'Student',
  selectedClass: 'Class 10',
  board: 'CBSE',
  language: 'hinglish',
  voicePresetId: 'jarvis-kabir',
  autoSpeakVoiceReplies: true,
  continuousVoiceMode: false,
  useNeuralTtsWhenAvailable: true,
  consentMicProcessing: true,
  consentMemoryStorage: true,
};

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadNeuroThreads(): NeuroChatThread[] {
  const list = safeReadJson<NeuroChatThread[]>(STORAGE_KEYS.threads, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages))
    .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''));
}

export function saveNeuroThreads(threads: NeuroChatThread[]): void {
  // Strip large inline image data URLs before persisting so localStorage never overflows
  const sanitized = threads.slice(0, 40).map((thread) => ({
    ...thread,
    messages: thread.messages.slice(-60).map((msg) => ({
      ...msg,
      attachmentPreviewUrl:
        msg.attachmentPreviewUrl && msg.attachmentPreviewUrl.length > 1000
          ? undefined
          : msg.attachmentPreviewUrl,
    })),
  }));
  safeWriteJson(STORAGE_KEYS.threads, sanitized);
}

export function loadNeuroPrefs(): NeuroPreferences {
  const saved = safeReadJson<Partial<NeuroPreferences>>(STORAGE_KEYS.prefs, {});
  return { ...DEFAULT_NEURO_PREFS, ...saved };
}

export function saveNeuroPrefs(prefs: NeuroPreferences): void {
  safeWriteJson(STORAGE_KEYS.prefs, prefs);
}

export function loadNeuroMemories(): NeuroMemoryItem[] {
  const saved = safeReadJson<NeuroMemoryItem[]>(STORAGE_KEYS.memories, []);
  return Array.isArray(saved)
    ? saved.filter((m) => m && typeof m.id === 'string' && typeof m.text === 'string')
    : [];
}

export function saveNeuroMemories(memories: NeuroMemoryItem[]): void {
  safeWriteJson(STORAGE_KEYS.memories, memories.slice(0, 50));
}

export function exportNeuroDataJson(): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      product: 'CONAN NEURO PWA',
      preferences: loadNeuroPrefs(),
      memories: loadNeuroMemories(),
      threads: loadNeuroThreads(),
    },
    null,
    2,
  );
}

export function clearAllNeuroData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.threads);
    window.localStorage.removeItem(STORAGE_KEYS.prefs);
    window.localStorage.removeItem(STORAGE_KEYS.memories);
  } catch {
    // Ignore storage error
  }
}

export function createThreadId(): string {
  return `neuro_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function deriveThreadTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Study Session';
  return cleaned.length > 44 ? `${cleaned.slice(0, 44).trim()}…` : cleaned;
}

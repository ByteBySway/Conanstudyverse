import type {
  SkydivePrefs,
  SkydiveSavedNote,
  SkydiveThread,
} from './types';
import {
  DEFAULT_SKYDIVE_PREFS,
  SEEDED_SAMPLE_THREAD,
  SEEDED_SAVED_NOTES,
} from './sampleData';

const KEYS = {
  threads: 'conan_neuro_skydive_threads_v1',
  notes: 'conan_neuro_skydive_notes_v1',
  prefs: 'conan_neuro_skydive_prefs_v1',
  seeded: 'conan_neuro_skydive_seeded_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadSkydiveThreads(): SkydiveThread[] {
  if (typeof window === 'undefined') return [SEEDED_SAMPLE_THREAD];
  const wasSeeded = window.localStorage.getItem(KEYS.seeded) === '1';
  const stored = readJson<SkydiveThread[]>(KEYS.threads, []);
  if (!wasSeeded && stored.length === 0) {
    window.localStorage.setItem(KEYS.seeded, '1');
    writeJson(KEYS.threads, [SEEDED_SAMPLE_THREAD]);
    writeJson(KEYS.notes, SEEDED_SAVED_NOTES);
    return [SEEDED_SAMPLE_THREAD];
  }
  return Array.isArray(stored)
    ? stored.filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages))
    : [];
}

export function saveSkydiveThreads(threads: SkydiveThread[]): void {
  // Strip large inline image data URLs before persisting so localStorage stays fast and small
  const compact = threads.slice(0, 40).map((thread) => ({
    ...thread,
    messages: thread.messages.slice(-50).map((msg) => ({
      ...msg,
      attachments: msg.attachments?.map((att) => ({
        kind: att.kind,
        name: att.name,
        mimeType: att.mimeType,
        url: att.url,
        previewUrl:
          att.previewUrl && att.previewUrl.length < 600 ? att.previewUrl : undefined,
      })),
    })),
  }));
  writeJson(KEYS.threads, compact);
}

export function loadSkydiveNotes(): SkydiveSavedNote[] {
  const stored = readJson<SkydiveSavedNote[]>(KEYS.notes, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveSkydiveNotes(notes: SkydiveSavedNote[]): void {
  writeJson(KEYS.notes, notes.slice(0, 80));
}

export function loadSkydivePrefs(): SkydivePrefs {
  const saved = readJson<Partial<SkydivePrefs>>(KEYS.prefs, {});
  return { ...DEFAULT_SKYDIVE_PREFS, ...saved };
}

export function saveSkydivePrefs(prefs: SkydivePrefs): void {
  writeJson(KEYS.prefs, prefs);
}

export function exportSkydiveDataJson(): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      product: 'CONAN NEURO',
      preferences: loadSkydivePrefs(),
      savedNotes: loadSkydiveNotes(),
      threads: loadSkydiveThreads(),
    },
    null,
    2,
  );
}

export function clearSkydiveStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEYS.threads);
    window.localStorage.removeItem(KEYS.notes);
    window.localStorage.removeItem(KEYS.prefs);
    // Keep seeded='1' so clearing data truly leaves a clean workspace
    window.localStorage.setItem(KEYS.seeded, '1');
  } catch {
    // ignore
  }
}

export function createDiveId(): string {
  return `dive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function deriveDiveTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Dive';
  return clean.length > 40 ? `${clean.slice(0, 40).trim()}…` : clean;
}

import { DEFAULT_CLASSROOM_PREFS, SAMPLE_SESSION } from './sampleLesson';
import type { ClassroomPrefs, ClassroomSession } from './types';

const KEYS = {
  sessions: 'conan_neuro_classroom_sessions_v1',
  prefs: 'conan_neuro_classroom_prefs_v1',
  seeded: 'conan_neuro_classroom_seeded_v1',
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
    // ignore storage quota
  }
}

export function loadClassroomSessions(): ClassroomSession[] {
  if (typeof window === 'undefined') return [SAMPLE_SESSION];
  const wasSeeded = window.localStorage.getItem(KEYS.seeded) === '1';
  const stored = readJson<ClassroomSession[]>(KEYS.sessions, []);
  if (!wasSeeded && stored.length === 0) {
    window.localStorage.setItem(KEYS.seeded, '1');
    writeJson(KEYS.sessions, [SAMPLE_SESSION]);
    return [SAMPLE_SESSION];
  }
  return Array.isArray(stored) ? stored.filter((s) => s && typeof s.id === 'string') : [];
}

export function saveClassroomSessions(sessions: ClassroomSession[]): void {
  writeJson(KEYS.sessions, sessions.slice(0, 35));
}

export function loadClassroomPrefs(): ClassroomPrefs {
  const saved = readJson<Partial<ClassroomPrefs>>(KEYS.prefs, {});
  return { ...DEFAULT_CLASSROOM_PREFS, ...saved };
}

export function saveClassroomPrefs(prefs: ClassroomPrefs): void {
  writeJson(KEYS.prefs, prefs);
}

export function createSessionId(): string {
  return `cls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function deriveSessionTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Session';
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
}

export function clearClassroomSessions(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEYS.sessions);
    window.localStorage.setItem(KEYS.seeded, '1');
  } catch {
    // ignore
  }
}

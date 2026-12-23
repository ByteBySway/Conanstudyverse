import type { FlowModeId } from './flowModes';

export interface SavedFlowEntry {
  id: string;
  mode: FlowModeId;
  rawText: string;
  polishedText: string;
  createdAt: string;
}

export interface NeuroDailyTask {
  id: string;
  text: string;
  dueLabel?: string;
  done: boolean;
  createdAt: string;
}

const KEYS = {
  flowHistory: 'conan_neuro_flow_history_v1',
  dictionary: 'conan_neuro_dictionary_v1',
  tasks: 'conan_neuro_tasks_v1',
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

export function loadFlowHistory(): SavedFlowEntry[] {
  const list = readJson<SavedFlowEntry[]>(KEYS.flowHistory, []);
  return Array.isArray(list) ? list : [];
}

export function saveFlowHistory(entries: SavedFlowEntry[]): void {
  writeJson(KEYS.flowHistory, entries.slice(0, 60));
}

export function loadDictionary(): string[] {
  const list = readJson<string[]>(KEYS.dictionary, []);
  return Array.isArray(list) ? list.filter((w) => typeof w === 'string' && w.trim()) : [];
}

export function saveDictionary(words: string[]): void {
  writeJson(KEYS.dictionary, words.slice(0, 40));
}

export function loadDailyTasks(): NeuroDailyTask[] {
  const list = readJson<NeuroDailyTask[]>(KEYS.tasks, []);
  return Array.isArray(list) ? list : [];
}

export function saveDailyTasks(tasks: NeuroDailyTask[]): void {
  writeJson(KEYS.tasks, tasks.slice(0, 100));
}

export function clearDailyStore(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEYS.flowHistory);
    window.localStorage.removeItem(KEYS.dictionary);
    window.localStorage.removeItem(KEYS.tasks);
  } catch {
    // ignore
  }
}

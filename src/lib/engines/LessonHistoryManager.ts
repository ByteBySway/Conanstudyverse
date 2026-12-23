import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { ClassroomLesson, ClassroomMode } from '../classroom/types';
import { db } from '../firebaseClient';
import {
  buildLessonTimelineMap,
  formatTimestamp,
  sceneProgressToGlobalSec,
} from './TimelineSynchronizationEngine';

export const NEURO_LESSONS_COLLECTION = 'conan_neuro_lessons';
const LOCAL_STORAGE_KEY = 'conan_neuro_saved_lessons_v1';
const MAX_LOCAL_LESSONS = 40;
const MAX_CLOUD_LIST_LIMIT = 40;
const MAX_LESSON_JSON_CHARS = 115_000;
const MAX_TRANSCRIPT_PREVIEW_CHARS = 3_900;

export interface LessonTranscriptEntry {
  stepIndex: number;
  stepId: string;
  heading: string;
  startSec: number;
  endSec: number;
  timestampLabel: string;
  spokenText: string;
}

export interface LessonResumeState {
  stepIndex: number;
  progressRatio: number;
  globalTimeSec: number;
}

export interface SavedNeuroLessonRecord {
  id: string;
  userId: string;
  title: string;
  subtitle: string;
  mode: ClassroomMode;
  transcriptPreview: string;
  lesson: ClassroomLesson;
  sceneCount: number;
  totalDurationSec: number;
  resumeStepIndex: number;
  resumeProgressRatio: number;
  resumeGlobalSec: number;
  completed: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  source: 'cloud' | 'local';
}

const VALID_MODES = new Set<ClassroomMode>([
  'explain',
  'board',
  'voice',
  'document',
  'math',
  'science',
]);

const pendingResumeTimers = new Map<string, ReturnType<typeof setTimeout>>();

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || `lesson_${Date.now().toString(36)}`;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function readLocalRecords(): SavedNeuroLessonRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedNeuroLessonRecord =>
          Boolean(item && typeof item.id === 'string' && item.lesson && Array.isArray(item.lesson.steps)),
      )
      .slice(0, MAX_LOCAL_LESSONS);
  } catch {
    return [];
  }
}

function writeLocalRecords(records: SavedNeuroLessonRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const sorted = [...records]
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
      .slice(0, MAX_LOCAL_LESSONS);
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Gracefully skip if browser storage quota is full
  }
}

export function buildLessonTranscript(
  lesson: ClassroomLesson,
  speed = 1,
): { entries: LessonTranscriptEntry[]; searchableText: string; totalDurationSec: number } {
  const map = buildLessonTimelineMap(lesson, speed);
  const entries: LessonTranscriptEntry[] = map.windows.map((w) => ({
    stepIndex: w.stepIndex,
    stepId: w.stepId,
    heading: w.heading,
    startSec: w.startSec,
    endSec: w.endSec,
    timestampLabel: formatTimestamp(w.startSec),
    spokenText: w.spokenText,
  }));

  const searchableText = entries
    .map((e) => `${e.heading}: ${e.spokenText}`)
    .join('\n')
    .slice(0, MAX_TRANSCRIPT_PREVIEW_CHARS);

  return {
    entries,
    searchableText,
    totalDurationSec: map.totalDurationSec,
  };
}

function toCloudPayload(
  uid: string,
  lesson: ClassroomLesson,
  resume: LessonResumeState,
  completed: boolean,
  createdAtIso: string,
  updatedAtIso: string,
) {
  const id = sanitizeDocId(lesson.id);
  const mode: ClassroomMode = VALID_MODES.has(lesson.mode) ? lesson.mode : 'board';
  const transcript = buildLessonTranscript(lesson, 1);
  const safeJson = JSON.stringify(lesson);

  if (safeJson.length > MAX_LESSON_JSON_CHARS) {
    return null;
  }

  const maxStep = Math.max(0, lesson.steps.length - 1);
  const sceneCount = Math.max(1, Math.min(50, lesson.steps.length));
  const safeDuration = clamp(transcript.totalDurationSec, 0, 3600);
  const safeStepIndex = Math.round(clamp(resume.stepIndex, 0, maxStep));
  const safeRatio = Number(clamp(resume.progressRatio, 0, 1).toFixed(4));
  const safeGlobal = Number(clamp(resume.globalTimeSec, 0, 3600).toFixed(2));

  return {
    id,
    userId: uid,
    title: (lesson.title || 'Visual Lesson').trim().slice(0, 140) || 'Visual Lesson',
    subtitle: (lesson.subtitle || '').trim().slice(0, 240),
    mode,
    transcriptPreview: transcript.searchableText.slice(0, MAX_TRANSCRIPT_PREVIEW_CHARS),
    lessonJson: safeJson,
    sceneCount,
    totalDurationSec: safeDuration,
    resumeStepIndex: safeStepIndex,
    resumeProgressRatio: safeRatio,
    resumeGlobalSec: safeGlobal,
    completed: Boolean(completed),
    createdAtIso: createdAtIso.slice(0, 40),
    updatedAtIso: updatedAtIso.slice(0, 40),
  };
}

export async function saveLessonRecord(
  uid: string | null,
  lesson: ClassroomLesson,
  resume: Partial<LessonResumeState> = {},
  completed = false,
): Promise<SavedNeuroLessonRecord> {
  const safeId = sanitizeDocId(lesson.id);
  const nowIso = new Date().toISOString();
  const map = buildLessonTimelineMap(lesson, 1);
  const maxStep = Math.max(0, lesson.steps.length - 1);
  const stepIndex = Math.round(clamp(resume.stepIndex ?? 0, 0, maxStep));
  const progressRatio = Number(clamp(resume.progressRatio ?? 0, 0, 1).toFixed(4));
  const globalTimeSec = Number(
    clamp(
      resume.globalTimeSec ?? sceneProgressToGlobalSec(map, stepIndex, progressRatio),
      0,
      3600,
    ).toFixed(2),
  );

  const localList = readLocalRecords();
  const existing = localList.find((r) => r.id === safeId);
  const createdAtIso = existing?.createdAtIso || lesson.updatedAt || nowIso;
  const transcript = buildLessonTranscript(lesson, 1);

  const localRecord: SavedNeuroLessonRecord = {
    id: safeId,
    userId: uid || 'local_guest',
    title: (lesson.title || 'Visual Lesson').trim().slice(0, 140) || 'Visual Lesson',
    subtitle: (lesson.subtitle || '').trim().slice(0, 240),
    mode: VALID_MODES.has(lesson.mode) ? lesson.mode : 'board',
    transcriptPreview: transcript.searchableText,
    lesson: { ...lesson, id: safeId },
    sceneCount: Math.max(1, lesson.steps.length),
    totalDurationSec: map.totalDurationSec,
    resumeStepIndex: stepIndex,
    resumeProgressRatio: progressRatio,
    resumeGlobalSec: globalTimeSec,
    completed,
    createdAtIso,
    updatedAtIso: nowIso,
    source: 'local',
  };

  writeLocalRecords([localRecord, ...localList.filter((r) => r.id !== safeId)]);

  if (!uid) return localRecord;

  const cloudPayload = toCloudPayload(
    uid,
    { ...lesson, id: safeId },
    { stepIndex, progressRatio, globalTimeSec },
    completed,
    createdAtIso,
    nowIso,
  );
  if (!cloudPayload) return localRecord;

  try {
    const ref = doc(db, NEURO_LESSONS_COLLECTION, safeId);
    if (existing?.source === 'cloud') {
      await updateDoc(ref, {
        title: cloudPayload.title,
        subtitle: cloudPayload.subtitle,
        mode: cloudPayload.mode,
        transcriptPreview: cloudPayload.transcriptPreview,
        lessonJson: cloudPayload.lessonJson,
        sceneCount: cloudPayload.sceneCount,
        totalDurationSec: cloudPayload.totalDurationSec,
        resumeStepIndex: cloudPayload.resumeStepIndex,
        resumeProgressRatio: cloudPayload.resumeProgressRatio,
        resumeGlobalSec: cloudPayload.resumeGlobalSec,
        completed: cloudPayload.completed,
        updatedAtIso: cloudPayload.updatedAtIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...cloudPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const cloudRecord: SavedNeuroLessonRecord = { ...localRecord, source: 'cloud' };
    writeLocalRecords([cloudRecord, ...readLocalRecords().filter((r) => r.id !== safeId)]);
    return cloudRecord;
  } catch {
    return localRecord;
  }
}

/**
 * Debounced resume-position saver (>= 1.2s) so Firestore writes stay quota-safe
 * while local storage updates immediately on pause/scene-change/complete.
 */
export function scheduleLessonResumeUpdate(
  uid: string | null,
  lesson: ClassroomLesson,
  resume: LessonResumeState,
  completed = false,
): void {
  const safeId = sanitizeDocId(lesson.id);
  const nowIso = new Date().toISOString();
  const localList = readLocalRecords();
  const existing = localList.find((r) => r.id === safeId);

  if (existing) {
    const updatedLocal: SavedNeuroLessonRecord = {
      ...existing,
      resumeStepIndex: Math.max(0, Math.min(Math.max(0, lesson.steps.length - 1), Math.round(resume.stepIndex))),
      resumeProgressRatio: Number(clamp(resume.progressRatio, 0, 1).toFixed(4)),
      resumeGlobalSec: Number(clamp(resume.globalTimeSec, 0, 3600).toFixed(2)),
      completed: completed || existing.completed,
      updatedAtIso: nowIso,
    };
    writeLocalRecords([updatedLocal, ...localList.filter((r) => r.id !== safeId)]);
  }

  if (!uid) return;

  const prevTimer = pendingResumeTimers.get(safeId);
  if (prevTimer) clearTimeout(prevTimer);

  const timer = setTimeout(() => {
    pendingResumeTimers.delete(safeId);
    void saveLessonRecord(uid, lesson, resume, completed);
  }, 1200);

  pendingResumeTimers.set(safeId, timer);
}

export async function listLessons(uid: string | null): Promise<SavedNeuroLessonRecord[]> {
  const localRecords = readLocalRecords();
  if (!uid) {
    return [...localRecords].sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  }

  const byId = new Map<string, SavedNeuroLessonRecord>();
  for (const local of localRecords) {
    byId.set(local.id, local);
  }

  try {
    const q = query(
      collection(db, NEURO_LESSONS_COLLECTION),
      where('userId', '==', uid),
      limit(MAX_CLOUD_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.lessonJson !== 'string') continue;
      let parsedLesson: ClassroomLesson | null = null;
      try {
        parsedLesson = JSON.parse(data.lessonJson) as ClassroomLesson;
      } catch {
        continue;
      }
      if (!parsedLesson || !Array.isArray(parsedLesson.steps) || !Array.isArray(parsedLesson.elements)) {
        continue;
      }
      const record: SavedNeuroLessonRecord = {
        id: String(data.id || d.id),
        userId: String(data.userId || uid),
        title: String(data.title || parsedLesson.title || 'Visual Lesson'),
        subtitle: String(data.subtitle || ''),
        mode: VALID_MODES.has(data.mode as ClassroomMode) ? (data.mode as ClassroomMode) : 'board',
        transcriptPreview: String(data.transcriptPreview || ''),
        lesson: parsedLesson,
        sceneCount: Number(data.sceneCount || parsedLesson.steps.length),
        totalDurationSec: Number(data.totalDurationSec || 0),
        resumeStepIndex: Number(data.resumeStepIndex || 0),
        resumeProgressRatio: Number(data.resumeProgressRatio || 0),
        resumeGlobalSec: Number(data.resumeGlobalSec || 0),
        completed: Boolean(data.completed),
        createdAtIso: String(data.createdAtIso || parsedLesson.updatedAt || new Date().toISOString()),
        updatedAtIso: String(data.updatedAtIso || parsedLesson.updatedAt || new Date().toISOString()),
        source: 'cloud',
      };
      const existing = byId.get(record.id);
      if (!existing || record.updatedAtIso >= existing.updatedAtIso) {
        byId.set(record.id, record);
      }
    }
  } catch {
    // Offline or temporarily unavailable — gracefully return local cache
  }

  return Array.from(byId.values()).sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
}

export function searchLessons(
  records: SavedNeuroLessonRecord[],
  rawQuery: string,
): SavedNeuroLessonRecord[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return records;
  return records.filter((r) => {
    const haystack = `${r.title} ${r.subtitle} ${r.mode} ${r.transcriptPreview}`.toLowerCase();
    return haystack.includes(q);
  });
}

export async function deleteLessonRecord(
  uid: string | null,
  lessonId: string,
): Promise<void> {
  const safeId = sanitizeDocId(lessonId);
  const timer = pendingResumeTimers.get(safeId);
  if (timer) {
    clearTimeout(timer);
    pendingResumeTimers.delete(safeId);
  }
  writeLocalRecords(readLocalRecords().filter((r) => r.id !== safeId));
  if (!uid) return;
  try {
    await deleteDoc(doc(db, NEURO_LESSONS_COLLECTION, safeId));
  } catch {
    // Keep deletion resilient when offline
  }
}

export const LessonHistoryManager = {
  buildTranscript: buildLessonTranscript,
  saveLesson: saveLessonRecord,
  scheduleResumeUpdate: scheduleLessonResumeUpdate,
  listLessons,
  searchLessons,
  deleteLesson: deleteLessonRecord,
  collectionName: NEURO_LESSONS_COLLECTION,
  maxLessonJsonChars: MAX_LESSON_JSON_CHARS,
  maxTranscriptPreviewChars: MAX_TRANSCRIPT_PREVIEW_CHARS,
} as const;

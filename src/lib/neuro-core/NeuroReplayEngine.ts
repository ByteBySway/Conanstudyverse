import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebaseClient';
import type {
  CaptureSourceKind,
  CompletedExplanationRecord,
  LiveDiagramPayload,
  ScreenAnnotation,
  TranscriptEntry,
} from '../multimodal/types';

export const NEURO_SESSIONS_COLLECTION = 'conan_neuro_sessions';
const LOCAL_SESSIONS_KEY = 'conan_neuro_live_sessions_v1';
const LOCAL_PRIVACY_KEY = 'conan_neuro_privacy_prefs_v1';
const MAX_LOCAL_SESSIONS = 24;
const MAX_CLOUD_SESSIONS = 25;
const MAX_JSON_CHARS = 95_000;

export type NeuroRetentionPolicy = 'session_only' | '7d' | '30d';

export interface NeuroPrivacyPreferences {
  saveSessions: boolean;
  retention: NeuroRetentionPolicy;
}

export interface SavedNeuroLiveSession {
  id: string;
  userId: string;
  title: string;
  sourceKind: CaptureSourceKind;
  transcriptPreview: string;
  stepsJson: string;
  stepCount: number;
  annotationCount: number;
  retentionPolicy: NeuroRetentionPolicy;
  expiresAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
  source: 'cloud' | 'local';
  /** Hydrated steps (no raw video frames saved to Firestore) */
  steps: CompletedExplanationRecord[];
}

const DEFAULT_PRIVACY: NeuroPrivacyPreferences = {
  saveSessions: true,
  retention: '30d',
};

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || `neuro_sess_${Date.now().toString(36)}`;
}

function computeExpiryIso(retention: NeuroRetentionPolicy, fromMs = Date.now()): string {
  const days = retention === '7d' ? 7 : retention === 'session_only' ? 1 : 30;
  return new Date(fromMs + days * 24 * 60 * 60 * 1000).toISOString();
}

function stripRawImagesFromSteps(steps: CompletedExplanationRecord[]): CompletedExplanationRecord[] {
  // Never store raw screen frame data URLs in Firestore/localStorage replay history
  // to respect user privacy and keep documents well within the 1 MB limit.
  return steps.slice(0, 24).map((step) => ({
    ...step,
    framePreviewDataUrl: undefined,
    annotations: (step.annotations || []).slice(0, 18),
  }));
}

function safeParseSteps(json: string): CompletedExplanationRecord[] {
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is CompletedExplanationRecord =>
        Boolean(s && typeof s.id === 'string' && typeof s.title === 'string'),
    );
  } catch {
    return [];
  }
}

export function loadNeuroPrivacyPrefs(): NeuroPrivacyPreferences {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_PRIVACY };
  try {
    const raw = window.localStorage.getItem(LOCAL_PRIVACY_KEY);
    if (!raw) return { ...DEFAULT_PRIVACY };
    const parsed = JSON.parse(raw);
    const retention: NeuroRetentionPolicy =
      parsed?.retention === 'session_only' || parsed?.retention === '7d' || parsed?.retention === '30d'
        ? parsed.retention
        : '30d';
    return {
      saveSessions: typeof parsed?.saveSessions === 'boolean' ? parsed.saveSessions : true,
      retention,
    };
  } catch {
    return { ...DEFAULT_PRIVACY };
  }
}

export function saveNeuroPrivacyPrefs(prefs: NeuroPrivacyPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_PRIVACY_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalSessions(): SavedNeuroLiveSession[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const nowIso = new Date().toISOString();
    return parsed
      .filter(
        (s): s is SavedNeuroLiveSession =>
          Boolean(s && typeof s.id === 'string' && (!s.expiresAtIso || s.expiresAtIso > nowIso)),
      )
      .slice(0, MAX_LOCAL_SESSIONS);
  } catch {
    return [];
  }
}

function writeLocalSessions(sessions: SavedNeuroLiveSession[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const sorted = [...sessions]
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
      .slice(0, MAX_LOCAL_SESSIONS);
    window.localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(sorted));
  } catch {
    // ignore quota errors
  }
}

/**
 * NeuroReplayEngine handles persistent live-session replay, step-by-step navigation,
 * Firestore sync (owner-only, metadata/transcript/annotations/diagrams only — zero raw video),
 * retention policies, and explicit privacy deletion controls.
 */
export class NeuroReplayEngine {
  private prefs: NeuroPrivacyPreferences = loadNeuroPrivacyPrefs();

  getPrivacyPrefs(): NeuroPrivacyPreferences {
    return { ...this.prefs };
  }

  updatePrivacyPrefs(patch: Partial<NeuroPrivacyPreferences>): NeuroPrivacyPreferences {
    this.prefs = { ...this.prefs, ...patch };
    saveNeuroPrivacyPrefs(this.prefs);
    return this.getPrivacyPrefs();
  }

  buildSessionTitle(steps: CompletedExplanationRecord[], transcript: TranscriptEntry[]): string {
    const candidate =
      steps[0]?.title ||
      transcript.find((t) => t.role === 'user')?.text ||
      'Live Multimodal Session';
    const clean = candidate.trim().replace(/\s+/g, ' ');
    return clean.length > 90 ? `${clean.slice(0, 87).trim()}…` : clean;
  }

  async saveSession(options: {
    uid: string | null;
    sessionId: string;
    sourceKind: CaptureSourceKind;
    steps: CompletedExplanationRecord[];
    transcript: TranscriptEntry[];
  }): Promise<SavedNeuroLiveSession | null> {
    if (!this.prefs.saveSessions || this.prefs.retention === 'session_only') {
      return null;
    }
    if (options.steps.length === 0 && options.transcript.length === 0) {
      return null;
    }

    const id = sanitizeDocId(options.sessionId);
    const nowIso = new Date().toISOString();
    const expiresAtIso = computeExpiryIso(this.prefs.retention);
    const cleanedSteps = stripRawImagesFromSteps(options.steps);
    let stepsJson = JSON.stringify(cleanedSteps);
    if (stepsJson.length > MAX_JSON_CHARS) {
      stepsJson = JSON.stringify(cleanedSteps.slice(0, 8));
    }

    const annotationCount = cleanedSteps.reduce((acc, s) => acc + (s.annotations?.length || 0), 0);
    const transcriptPreview = (
      cleanedSteps.map((s) => `${s.title}: ${s.transcriptText}`).join('\n') ||
      options.transcript.map((t) => `${t.role}: ${t.text}`).join('\n')
    ).slice(0, 3900);
    const title = this.buildSessionTitle(cleanedSteps, options.transcript);

    const record: SavedNeuroLiveSession = {
      id,
      userId: options.uid || 'local_guest',
      title,
      sourceKind: options.sourceKind,
      transcriptPreview,
      stepsJson,
      stepCount: Math.max(1, cleanedSteps.length),
      annotationCount,
      retentionPolicy: this.prefs.retention,
      expiresAtIso,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      source: 'local',
      steps: cleanedSteps,
    };

    const existingLocal = readLocalSessions().filter((s) => s.id !== id);
    writeLocalSessions([record, ...existingLocal]);

    if (!options.uid) return record;

    try {
      const ref = doc(db, NEURO_SESSIONS_COLLECTION, id);
      await setDoc(ref, {
        id: record.id,
        userId: options.uid,
        title: record.title,
        sourceKind: record.sourceKind,
        transcriptPreview: record.transcriptPreview,
        stepsJson: record.stepsJson,
        stepCount: record.stepCount,
        annotationCount: record.annotationCount,
        retentionPolicy: record.retentionPolicy,
        expiresAtIso: record.expiresAtIso,
        createdAtIso: record.createdAtIso,
        updatedAtIso: record.updatedAtIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const cloudRecord: SavedNeuroLiveSession = { ...record, source: 'cloud' };
      writeLocalSessions([cloudRecord, ...existingLocal]);
      return cloudRecord;
    } catch (err) {
      console.warn('[NeuroReplayEngine] Cloud save skipped, kept locally:', err);
      return record;
    }
  }

  async listSessions(uid: string | null): Promise<SavedNeuroLiveSession[]> {
    const localList = readLocalSessions();
    if (!uid) return localList;

    try {
      const q = query(
        collection(db, NEURO_SESSIONS_COLLECTION),
        where('userId', '==', uid),
        limit(MAX_CLOUD_SESSIONS),
      );
      const snap = await getDocs(q);
      const nowIso = new Date().toISOString();
      const cloudList: SavedNeuroLiveSession[] = [];

      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (typeof data.expiresAtIso === 'string' && data.expiresAtIso < nowIso) {
          return;
        }
        const stepsJson = typeof data.stepsJson === 'string' ? data.stepsJson : '[]';
        cloudList.push({
          id: String(data.id || docSnap.id),
          userId: String(data.userId || uid),
          title: String(data.title || 'Live Session'),
          sourceKind: data.sourceKind === 'camera' ? 'camera' : 'screen',
          transcriptPreview: String(data.transcriptPreview || ''),
          stepsJson,
          stepCount: Number(data.stepCount) || 1,
          annotationCount: Number(data.annotationCount) || 0,
          retentionPolicy:
            data.retentionPolicy === '7d' || data.retentionPolicy === 'session_only'
              ? data.retentionPolicy
              : '30d',
          expiresAtIso: String(data.expiresAtIso || ''),
          createdAtIso: String(data.createdAtIso || ''),
          updatedAtIso: String(data.updatedAtIso || ''),
          source: 'cloud',
          steps: safeParseSteps(stepsJson),
        });
      });

      const mergedMap = new Map<string, SavedNeuroLiveSession>();
      for (const item of localList) mergedMap.set(item.id, item);
      for (const item of cloudList) mergedMap.set(item.id, item);
      return [...mergedMap.values()]
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
        .slice(0, MAX_CLOUD_SESSIONS);
    } catch (err) {
      console.warn('[NeuroReplayEngine] Could not load cloud sessions:', err);
      return localList;
    }
  }

  async deleteSession(uid: string | null, sessionId: string): Promise<void> {
    const safeId = sanitizeDocId(sessionId);
    writeLocalSessions(readLocalSessions().filter((s) => s.id !== safeId));
    if (!uid) return;
    try {
      await deleteDoc(doc(db, NEURO_SESSIONS_COLLECTION, safeId));
    } catch (err) {
      console.warn('[NeuroReplayEngine] Cloud delete failed:', err);
    }
  }

  async clearAllSessions(uid: string | null): Promise<void> {
    const localIds = readLocalSessions().map((s) => s.id);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LOCAL_SESSIONS_KEY);
    }
    if (!uid) return;
    try {
      const q = query(
        collection(db, NEURO_SESSIONS_COLLECTION),
        where('userId', '==', uid),
        limit(MAX_CLOUD_SESSIONS),
      );
      const snap = await getDocs(q);
      const deleteTargets = new Set<string>([...localIds]);
      snap.forEach((d) => deleteTargets.add(d.id));
      await Promise.all(
        [...deleteTargets].map((id) =>
          deleteDoc(doc(db, NEURO_SESSIONS_COLLECTION, sanitizeDocId(id))).catch(() => {}),
        ),
      );
    } catch (err) {
      console.warn('[NeuroReplayEngine] Clear cloud sessions failed:', err);
    }
  }

  /** Helper returning normalized step details for UI replay scrubber */
  getStepPlaybackPayload(
    record: CompletedExplanationRecord,
  ): {
    annotations: ScreenAnnotation[];
    diagram: LiveDiagramPayload | null;
    transcript: string;
    hasFrameSnapshot: boolean;
  } {
    return {
      annotations: (record.annotations || []).map((a) => ({ ...a, active: true })),
      diagram: record.diagram || null,
      transcript: record.transcriptText || '',
      hasFrameSnapshot: Boolean(record.framePreviewDataUrl),
    };
  }
}

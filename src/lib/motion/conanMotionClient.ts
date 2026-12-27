import { auth } from '../firebaseClient';
import type {
  HiggsfieldJobResponse,
  HiggsfieldResolution,
  HiggsfieldStatusResponse,
  MotionAspectRatio,
  MotionCategoryPreference,
  MotionDurationPref,
  MotionPipelineStage,
  MotionProject,
  MotionQcReport,
  MotionQuotaInfo,
  MotionScene,
  MotionStylePreset,
  MotionTtsResponse,
  MotionVoiceCatalogResponse,
  ResolvedMotionStylePreset,
} from '../../types/conanMotion';

const STORAGE_KEY_PREFIX = 'conan_motion_projects_v1_';

async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export interface PlanMotionResponse {
  jobId: string;
  project: MotionProject;
  qcReport: MotionQcReport;
  pipelineStages: MotionPipelineStage[];
  quota?: MotionQuotaInfo;
  model: string;
}

export async function fetchMotionQuota(): Promise<MotionQuotaInfo | null> {
  try {
    const headers = await getAuthHeader();
    const res = await fetch('/api/conan/motion/quota', { headers });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.ok && data?.quota ? (data.quota as MotionQuotaInfo) : null;
  } catch {
    return null;
  }
}

export async function requestMotionPlan(params: {
  prompt: string;
  categoryHint: MotionCategoryPreference;
  aspectRatio: MotionAspectRatio;
  durationPref: MotionDurationPref;
  stylePreset?: MotionStylePreset;
  audience?: string;
  signal?: AbortSignal;
}): Promise<PlanMotionResponse> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/conan/motion/plan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      prompt: params.prompt,
      categoryHint: params.categoryHint,
      aspectRatio: params.aspectRatio,
      durationPref: params.durationPref,
      stylePreset: params.stylePreset || 'auto',
      audience: params.audience,
    }),
    signal: params.signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not generate animation plan. Please try again.');
  }
  return data as PlanMotionResponse;
}

export async function requestRegenerateMotionScene(params: {
  project: MotionProject;
  sceneIndex: number;
  instruction?: string;
  signal?: AbortSignal;
}): Promise<{
  scene: MotionScene;
  project: MotionProject;
  qcReport: MotionQcReport;
  quota?: MotionQuotaInfo;
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/conan/motion/regenerate-scene', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      project: params.project,
      sceneIndex: params.sceneIndex,
      instruction: params.instruction || '',
    }),
    signal: params.signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not regenerate this scene. Please try again.');
  }
  return data;
}

function getStorageKey(uid?: string | null): string {
  return `${STORAGE_KEY_PREFIX}${uid || 'guest'}`;
}

export function loadSavedMotionProjects(uid?: string | null): MotionProject[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MotionProject[]) : [];
  } catch {
    return [];
  }
}

export function saveMotionProject(project: MotionProject, uid?: string | null): MotionProject[] {
  const list = loadSavedMotionProjects(uid);
  const next = [
    { ...project, updatedAt: new Date().toISOString() },
    ...list.filter((p) => p.id !== project.id),
  ].slice(0, 20);
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
  } catch {
    // ignore storage quota errors gracefully
  }
  return next;
}

export function deleteSavedMotionProject(projectId: string, uid?: string | null): MotionProject[] {
  const next = loadSavedMotionProjects(uid).filter((p) => p.id !== projectId);
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function fetchHiggsfieldStatus(): Promise<HiggsfieldStatusResponse | null> {
  try {
    const res = await fetch('/api/conan/motion/higgsfield/status');
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
    return {
      configured: Boolean(data.configured),
      defaultModel: String(data.defaultModel || ''),
      models: Array.isArray(data.models) ? data.models : [],
    };
  } catch {
    return null;
  }
}

export async function submitHiggsfieldRender(params: {
  prompt: string;
  stylePreset?: ResolvedMotionStylePreset;
  duration: number;
  aspectRatio: MotionAspectRatio;
  resolution: HiggsfieldResolution;
  modelId: string;
  generateAudio: boolean;
}): Promise<HiggsfieldJobResponse> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/conan/motion/higgsfield/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not start Higgsfield video render.');
  }
  return data as HiggsfieldJobResponse;
}

export async function pollHiggsfieldJob(requestId: string): Promise<HiggsfieldJobResponse> {
  const headers = await getAuthHeader();
  const res = await fetch(
    `/api/conan/motion/higgsfield/jobs/${encodeURIComponent(requestId)}`,
    { headers },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not check Higgsfield render status.');
  }
  return data as HiggsfieldJobResponse;
}

export async function fetchMotionVoices(): Promise<MotionVoiceCatalogResponse | null> {
  try {
    const res = await fetch('/api/conan/motion/voices', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok || !Array.isArray(data.personas)) return null;
    return {
      activeEngine: data.activeEngine || 'gemini_neural',
      elevenLabsConfigured: Boolean(data.elevenLabsConfigured),
      cartesiaConfigured: Boolean(data.cartesiaConfigured),
      cloneConfigured: Boolean(data.cloneConfigured),
      geminiTtsAvailable: Boolean(data.geminiTtsAvailable),
      defaultPersonaId: String(data.defaultPersonaId || 'kabir'),
      personas: data.personas,
    };
  } catch {
    return null;
  }
}

export async function requestMotionSceneTts(params: {
  text: string;
  voicePersonaId?: string;
  speaker?: 'narrator' | 'conan' | 'supporting';
  emotion?: string;
  language?: 'english' | 'hindi' | 'hinglish';
  stylePresetId?: string;
  qualityMode?: 'ultra_human' | 'live_hinglish' | 'fast_hd';
  signal?: AbortSignal;
}): Promise<MotionTtsResponse> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/conan/motion/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      text: params.text,
      voicePersonaId: params.voicePersonaId || 'auto',
      speaker: params.speaker || 'narrator',
      emotion: params.emotion || 'warm',
      language: params.language,
      stylePresetId: params.stylePresetId,
      qualityMode: params.qualityMode,
    }),
    signal: params.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.audioBase64) {
    throw new Error(data?.error || 'Could not synthesize voice narration.');
  }
  return data as MotionTtsResponse;
}


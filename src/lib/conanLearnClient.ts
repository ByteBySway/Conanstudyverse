import { auth } from './firebaseClient';
import type {
  CapturedDocumentSelection,
  LearnLanguage,
  LearnQuotaInfo,
  LearnTeachResponse,
  LearnTeachingMode,
  LearnUnderstandingAction,
} from '../types/learn';

export class ConanLearnApiError extends Error {
  status: number;
  code?: string;
  quota?: LearnQuotaInfo;

  constructor(message: string, status: number, code?: string, quota?: LearnQuotaInfo) {
    super(message);
    this.name = 'ConanLearnApiError';
    this.status = status;
    this.code = code;
    this.quota = quota;
  }
}

export interface RequestConanLearnParams {
  selection?: CapturedDocumentSelection | null;
  studentQuestion?: string;
  mode: LearnTeachingMode;
  language: LearnLanguage;
  selectedClass: string;
  board: string;
  action: LearnUnderstandingAction;
  history: Array<{ role: 'student' | 'conan'; text: string }>;
  signal?: AbortSignal;
}

export async function fetchLearnQuota(): Promise<LearnQuotaInfo | null> {
  try {
    const headers: Record<string, string> = {};
    const user = auth.currentUser;
    if (user) {
      try {
        const idToken = await user.getIdToken();
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
      } catch {
        // guest fallback
      }
    }
    const res = await fetch('/api/conan/learn/quota', {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; quota?: LearnQuotaInfo };
    return data?.ok && data.quota ? data.quota : null;
  } catch {
    return null;
  }
}

export async function requestConanLearnTeach(
  params: RequestConanLearnParams,
): Promise<LearnTeachResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // Attach Firebase token when signed in, while keeping CONAN LEARN free & open without forced sign-in
  const user = auth.currentUser;
  if (user) {
    try {
      const idToken = await user.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Fall back to guest free session if token refresh fails
    }
  }

  const response = await fetch('/api/conan/learn/teach', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      mode: params.mode,
      language: params.language,
      selectedClass: params.selectedClass,
      board: params.board,
      action: params.action,
      studentQuestion: params.studentQuestion?.trim() || undefined,
      extractedText: params.selection?.extractedText || undefined,
      surroundingContext: params.selection?.surroundingContext || undefined,
      documentName: params.selection?.documentName || undefined,
      pageNumber: params.selection?.pageNumber || 1,
      totalPages: params.selection?.totalPages || 1,
      selectionImage: params.selection?.base64Data
        ? {
            mimeType: params.selection.mimeType,
            data: params.selection.base64Data,
          }
        : undefined,
      history: params.history.slice(-8),
    }),
  });

  if (!response.ok) {
    let message = `CONAN LEARN request failed (HTTP ${response.status}).`;
    let code: string | undefined;
    let quota: LearnQuotaInfo | undefined;
    try {
      const errData = (await response.json()) as {
        error?: string;
        code?: string;
        quota?: LearnQuotaInfo;
      };
      if (errData?.error) message = errData.error;
      if (errData?.code) code = errData.code;
      if (errData?.quota) quota = errData.quota;
    } catch {
      // Keep default status message
    }
    throw new ConanLearnApiError(message, response.status, code, quota);
  }

  const data = (await response.json()) as LearnTeachResponse;
  if (!data?.ok) {
    throw new Error('CONAN LEARN returned an invalid response. Please retry.');
  }
  return data;
}

export interface LearnVoiceStatus {
  cloneConfigured: boolean;
  neuralTtsAvailable: boolean;
  ownerVoiceName: string;
}

export interface AnalyzedVoiceProfileResult {
  label: string;
  voiceName: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  stylePrompt: string;
  summary: string;
}

export interface LearnTtsAudioResult {
  audioBase64: string;
  mimeType: string;
  engine: 'owner_clone' | 'gemini_neural';
  voiceUsed?: string;
}

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const user = auth.currentUser;
  if (user) {
    try {
      const idToken = await user.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Guest fallback
    }
  }
  return headers;
}

export async function fetchLearnVoiceStatus(): Promise<LearnVoiceStatus> {
  const res = await fetch('/api/conan/learn/voice-status', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    return {
      cloneConfigured: false,
      neuralTtsAvailable: false,
      ownerVoiceName: 'My Voice',
    };
  }
  const data = (await res.json()) as Partial<LearnVoiceStatus> & { ok?: boolean };
  return {
    cloneConfigured: Boolean(data.cloneConfigured),
    neuralTtsAvailable: Boolean(data.neuralTtsAvailable),
    ownerVoiceName:
      typeof data.ownerVoiceName === 'string' && data.ownerVoiceName.trim()
        ? data.ownerVoiceName.trim()
        : 'My Voice',
  };
}

export async function analyzeLearnVoiceSample(params: {
  audioBase64: string;
  mimeType: string;
  label?: string;
}): Promise<AnalyzedVoiceProfileResult> {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch('/api/conan/learn/voice-profile', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      label: params.label || 'My Voice',
    }),
  });
  if (!res.ok) {
    let message = `Voice sample analysis failed (HTTP ${res.status}).`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) message = errData.error;
    } catch {
      // keep default
    }
    throw new Error(message);
  }
  const data = (await res.json()) as { ok?: boolean; profile?: AnalyzedVoiceProfileResult };
  if (!data?.ok || !data.profile) {
    throw new Error('Could not build a voice profile from this sample. Please try again.');
  }
  return data.profile;
}

export async function requestLearnTts(params: {
  text: string;
  language: LearnLanguage;
  voiceSource: 'owner_clone' | 'my_match' | 'studio_ai';
  voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  stylePrompt?: string;
  signal?: AbortSignal;
}): Promise<LearnTtsAudioResult> {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch('/api/conan/learn/tts', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      text: params.text,
      language: params.language,
      voiceSource: params.voiceSource,
      voiceName: params.voiceName,
      stylePrompt: params.stylePrompt,
    }),
  });
  if (!res.ok) {
    let message = `Voice synthesis failed (HTTP ${res.status}).`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) message = errData.error;
    } catch {
      // keep default
    }
    throw new Error(message);
  }
  const data = (await res.json()) as Partial<LearnTtsAudioResult> & { ok?: boolean };
  if (!data?.ok || !data.audioBase64) {
    throw new Error('Voice engine returned empty audio.');
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
    engine: data.engine === 'owner_clone' ? 'owner_clone' : 'gemini_neural',
    voiceUsed: data.voiceUsed,
  };
}


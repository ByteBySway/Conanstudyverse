/**
 * CONAN AI — Explainer Studio API Client
 * Attaches Firebase Auth ID tokens to protected endpoints and handles
 * authenticated MP4 streaming, downloads, and SRT caption exports.
 */

import { auth } from '../firebaseClient';
import { isNativeAndroidApp } from '../platform';
import type {
  CreateExplainerJobInput,
  ExplainerCapabilities,
  ExplainerCredits,
  ExplainerJob,
  ExplainerLanguage,
} from '../../types/explainerStudio';

const BASE = '/api/conan/explainer';

async function getAuthHeaders(entitlementToken = ''): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // let server return 401 cleanly
    }
  }
  if (entitlementToken) {
    headers['x-conan-entitlement'] = entitlementToken;
  }
  return headers;
}

export async function getFreshIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) return '';
  try {
    return await user.getIdToken();
  } catch {
    return '';
  }
}

export async function fetchExplainerCapabilities(): Promise<ExplainerCapabilities | null> {
  try {
    const res = await fetch(`${BASE}/capabilities`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as ExplainerCapabilities;
  } catch {
    return null;
  }
}

export async function fetchExplainerCredits(
  firestoreUsed = 0,
  entitlementToken = '',
): Promise<ExplainerCredits | null> {
  const headers = await getAuthHeaders(entitlementToken);
  if (!headers.Authorization) return null;
  try {
    const res = await fetch(`${BASE}/credits?firestoreUsed=${Math.max(0, Math.floor(firestoreUsed))}`, {
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok: boolean; credits?: ExplainerCredits };
    return data.ok && data.credits ? data.credits : null;
  } catch {
    return null;
  }
}

export async function requestExplainerVoicePreview(params: {
  text?: string;
  voicePersonaId: string;
  narrationStyle: string;
  language: ExplainerLanguage;
}): Promise<{ ok: boolean; audioBase64?: string; mimeType?: string; modelUsed?: string; error?: string }> {
  try {
    const res = await fetch(`${BASE}/voices/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Could not generate voice preview.' };
    }
    return data;
  } catch {
    return { ok: false, error: 'Network error while generating voice preview.' };
  }
}

export async function createExplainerJob(
  input: CreateExplainerJobInput,
): Promise<{ ok: boolean; duplicate?: boolean; job?: ExplainerJob; credits?: ExplainerCredits; error?: string }> {
  const headers = await getAuthHeaders(input.entitlementToken || '');
  if (!headers.Authorization) {
    return { ok: false, error: 'Please sign in with Google to generate Explainer Studio videos.' };
  }
  try {
    const res = await fetch(`${BASE}/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      duplicate?: boolean;
      job?: ExplainerJob;
      credits?: ExplainerCredits;
      error?: string;
    };
    if (!res.ok || !data.job) {
      return {
        ok: false,
        error: data.error || 'Could not start Explainer Studio generation.',
        credits: data.credits,
      };
    }
    return { ok: true, duplicate: data.duplicate, job: data.job, credits: data.credits };
  } catch {
    return { ok: false, error: 'Network error while contacting Explainer Studio.' };
  }
}

export async function fetchExplainerJob(jobId: string): Promise<ExplainerJob | null> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) return null;
  try {
    const res = await fetch(`${BASE}/jobs/${encodeURIComponent(jobId)}`, {
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok: boolean; job?: ExplainerJob };
    return data.ok && data.job ? data.job : null;
  } catch {
    return null;
  }
}

export async function fetchUserExplainerJobs(entitlementToken = ''): Promise<{
  jobs: ExplainerJob[];
  credits: ExplainerCredits | null;
}> {
  const headers = await getAuthHeaders(entitlementToken);
  if (!headers.Authorization) return { jobs: [], credits: null };
  try {
    const res = await fetch(`${BASE}/jobs`, { headers, cache: 'no-store' });
    if (!res.ok) return { jobs: [], credits: null };
    const data = (await res.json()) as {
      ok: boolean;
      jobs?: ExplainerJob[];
      credits?: ExplainerCredits;
    };
    return {
      jobs: Array.isArray(data.jobs) ? data.jobs : [],
      credits: data.credits || null,
    };
  } catch {
    return { jobs: [], credits: null };
  }
}

export function buildAuthenticatedVideoUrl(jobId: string, token: string, download = false): string {
  const suffix = download ? '&download=1' : '';
  return `${BASE}/jobs/${encodeURIComponent(jobId)}/video?token=${encodeURIComponent(token)}${suffix}`;
}

export async function downloadExplainerCaptionsSrt(jobId: string, filename = 'captions.srt'): Promise<boolean> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) return false;
  try {
    const res = await fetch(`${BASE}/jobs/${encodeURIComponent(jobId)}/captions.srt`, { headers });
    if (!res.ok) return false;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export async function downloadExplainerVideoMp4(jobId: string, title = 'conan-explainer'): Promise<boolean> {
  if (isNativeAndroidApp()) {
    const token = await getFreshIdToken();
    if (!token) return false;
    const url = new URL(buildAuthenticatedVideoUrl(jobId, token, true), window.location.origin).href;
    const a = document.createElement('a');
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  const headers = await getAuthHeaders();
  if (!headers.Authorization) return false;
  try {
    const res = await fetch(`${BASE}/jobs/${encodeURIComponent(jobId)}/video?download=1`, { headers });
    if (!res.ok) return false;
    const blob = await res.blob();
    const safeName =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'conan-explainer';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.mp4`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

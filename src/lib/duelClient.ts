import type { User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebaseClient';
import { isNativeAndroidApp } from './platform';

function getApiUrl(path: string): string {
  if (isNativeAndroidApp()) {
    return `https://conanstudy.co.in${path}`;
  }
  return path;
}
import type {
  DailyDropPayload,
  DailyDropResult,
  DuelCatalogMeta,
  DuelDifficulty,
  DuelPreview,
  DuelView,
  MyDuelSummary,
  PublicGrowthSummary,
  StudentDuelProfile,
} from '../types/duel';

const GUEST_SESSION_KEY = 'conan_duel_guest_token_v1';
const GUEST_NAME_KEY = 'conan_duel_guest_name_v1';
const REF_STORAGE_KEY = 'conan_referral_code_v1';

export function captureReferralFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    if (ref.length >= 3) {
      window.sessionStorage.setItem(REF_STORAGE_KEY, ref);
      return ref;
    }
    return window.sessionStorage.getItem(REF_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredGuestToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(GUEST_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredGuestName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(GUEST_NAME_KEY) || '';
  } catch {
    return '';
  }
}

function storeGuestSession(token: string, displayName: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GUEST_SESSION_KEY, token);
    window.sessionStorage.setItem(GUEST_NAME_KEY, displayName);
  } catch {
    // ignore storage errors
  }
}

async function buildAuthHeaders(
  user: User | null,
  preferredDisplayName = '',
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (user) {
    try {
      const idToken = await user.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // fall through
    }
  } else {
    const guestToken = getStoredGuestToken();
    if (guestToken) {
      headers['X-Conan-Guest-Token'] = guestToken;
    }
  }
  const safeName = preferredDisplayName.trim().slice(0, 28);
  if (safeName) {
    headers['X-Conan-Display-Name'] = safeName;
  }
  return headers;
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (HTTP ${res.status}).`);
  }
  return data;
}

export async function ensureGuestDuelSession(displayName: string): Promise<{
  token: string;
  displayName: string;
}> {
  const existingToken = getStoredGuestToken();
  const cleanName = displayName.trim().slice(0, 24) || 'Guest Player';
  if (existingToken && getStoredGuestName() === cleanName) {
    return { token: existingToken, displayName: cleanName };
  }
  const res = await fetch(getApiUrl('/api/duel/guest-session'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: cleanName }),
  });
  const data = await parseApiJson<{ token: string; displayName: string }>(res);
  storeGuestSession(data.token, data.displayName);
  return { token: data.token, displayName: data.displayName };
}

export async function fetchDuelCatalog(classLevel: string): Promise<DuelCatalogMeta> {
  const res = await fetch(
    getApiUrl(`/api/duel/catalog?classLevel=${encodeURIComponent(classLevel)}`),
  );
  const data = await parseApiJson<DuelCatalogMeta & { ok: true }>(res);
  return {
    classes: data.classes,
    difficulties: data.difficulties,
    questionCount: data.questionCount,
    timePerQuestionSec: data.timePerQuestionSec,
    maxScore: data.maxScore,
    subjects: data.subjects,
    chaptersBySubject: data.chaptersBySubject,
  };
}

export async function fetchDuelPreview(duelId: string): Promise<DuelPreview> {
  const res = await fetch(getApiUrl(`/api/duel/${encodeURIComponent(duelId)}/preview`));
  const data = await parseApiJson<{ preview: DuelPreview }>(res);
  return data.preview;
}

export async function fetchDuelState(
  duelId: string,
  user: User | null,
): Promise<DuelView> {
  const headers = await buildAuthHeaders(user);
  const res = await fetch(getApiUrl(`/api/duel/${encodeURIComponent(duelId)}`), { headers });
  const data = await parseApiJson<{ duel: DuelView }>(res);
  return data.duel;
}

export async function fetchMyDuels(user: User | null): Promise<MyDuelSummary[]> {
  const headers = await buildAuthHeaders(user);
  const res = await fetch(getApiUrl('/api/duel/mine'), { headers });
  const data = await parseApiJson<{ duels: MyDuelSummary[] }>(res);
  return data.duels || [];
}

export async function createDuelChallenge(params: {
  user: User | null;
  displayName: string;
  classLevel: string;
  subject: string;
  chapter?: string;
  difficulty: DuelDifficulty;
  allowAiFallback?: boolean;
}): Promise<DuelView> {
  if (!params.user) {
    await ensureGuestDuelSession(params.displayName);
  }
  const headers = await buildAuthHeaders(params.user, params.displayName);
  const res = await fetch(getApiUrl('/api/duel/create'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      displayName: params.displayName,
      classLevel: params.classLevel,
      subject: params.subject,
      chapter: params.chapter || '',
      difficulty: params.difficulty,
      allowAiFallback: Boolean(params.allowAiFallback),
    }),
  });
  const data = await parseApiJson<{ duel: DuelView }>(res);
  if (params.user && data.duel?.id) {
    void syncDuelSummaryToFirestore(params.user, data.duel);
  }
  return data.duel;
}

export async function joinDuelChallenge(params: {
  duelId: string;
  user: User | null;
  displayName: string;
}): Promise<DuelView> {
  if (!params.user) {
    await ensureGuestDuelSession(params.displayName);
  }
  const refCode = captureReferralFromUrl();
  const headers = await buildAuthHeaders(params.user, params.displayName);
  const res = await fetch(getApiUrl(`/api/duel/${encodeURIComponent(params.duelId)}/join`), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      displayName: params.displayName,
      refCode,
    }),
  });
  const data = await parseApiJson<{ duel: DuelView }>(res);
  if (params.user && data.duel?.id) {
    void syncParticipantToFirestore(params.user, data.duel, params.displayName);
  }
  return data.duel;
}

export async function submitDuelAnswer(params: {
  duelId: string;
  user: User | null;
  questionIndex: number;
  selectedIndex: number;
  clientElapsedMs: number;
}): Promise<{
  duel: DuelView;
  participantCompleted: boolean;
  duelCompleted: boolean;
  newlyUnlockedAchievements: Array<{ id: string; title: string; xpAwarded: number; unlockedAtIso: string }>;
}> {
  const headers = await buildAuthHeaders(params.user);
  const res = await fetch(getApiUrl(`/api/duel/${encodeURIComponent(params.duelId)}/answer`), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      questionIndex: params.questionIndex,
      selectedIndex: params.selectedIndex,
      clientElapsedMs: params.clientElapsedMs,
    }),
  });
  const data = await parseApiJson<{
    duel: DuelView;
    participantCompleted: boolean;
    duelCompleted: boolean;
    newlyUnlockedAchievements: Array<{ id: string; title: string; xpAwarded: number; unlockedAtIso: string }>;
  }>(res);

  if (params.user && data.duelCompleted && data.duel?.result?.receiptSignature) {
    void syncDuelResultToFirestore(params.user, data.duel);
    for (const ach of data.newlyUnlockedAchievements || []) {
      void syncAchievementToFirestore(params.user, ach);
    }
  }
  return data;
}

export async function fetchDailyDrop(user: User | null): Promise<DailyDropPayload> {
  const headers = await buildAuthHeaders(user);
  const res = await fetch(getApiUrl('/api/daily-drop'), { headers });
  const data = await parseApiJson<{ dailyDrop: DailyDropPayload }>(res);
  return data.dailyDrop;
}

export async function submitDailyDropAnswers(params: {
  user: User | null;
  displayName: string;
  quizAnswerIndex: number;
  teaserAnswerIndex: number;
  miniActivityDone: boolean;
}): Promise<{
  result: DailyDropResult;
  newlyUnlockedAchievements: Array<{ id: string; title: string; xpAwarded: number; unlockedAtIso: string }>;
  totalXp: number;
}> {
  if (!params.user) {
    await ensureGuestDuelSession(params.displayName);
  }
  const headers = await buildAuthHeaders(params.user, params.displayName);
  const res = await fetch(getApiUrl('/api/daily-drop/submit'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      quizAnswerIndex: params.quizAnswerIndex,
      teaserAnswerIndex: params.teaserAnswerIndex,
      miniActivityDone: params.miniActivityDone,
    }),
  });
  const data = await parseApiJson<{
    result: DailyDropResult;
    newlyUnlockedAchievements: Array<{ id: string; title: string; xpAwarded: number; unlockedAtIso: string }>;
    totalXp: number;
  }>(res);

  if (params.user) {
    for (const ach of data.newlyUnlockedAchievements || []) {
      void syncAchievementToFirestore(params.user, ach);
    }
  }
  return data;
}

export async function fetchMyDuelProfile(user: User | null): Promise<StudentDuelProfile | null> {
  if (!user && !getStoredGuestToken()) return null;
  try {
    const headers = await buildAuthHeaders(user);
    const res = await fetch(getApiUrl('/api/achievements/me'), { headers });
    if (!res.ok) return null;
    const data = await parseApiJson<{ profile: StudentDuelProfile }>(res);
    return data.profile;
  } catch {
    return null;
  }
}

export async function fetchPublicGrowthSummary(): Promise<PublicGrowthSummary | null> {
  try {
    const res = await fetch(getApiUrl('/api/growth/summary'));
    if (!res.ok) return null;
    const data = await parseApiJson<{ summary: PublicGrowthSummary }>(res);
    return data.summary;
  } catch {
    return null;
  }
}

export async function recordGrowthEvent(params: {
  user: User | null;
  event: 'duel_invited' | 'referral_converted';
  classLevel?: string;
  subject?: string;
  channel?: string;
  refCode?: string;
  duelId?: string;
}): Promise<void> {
  try {
    const headers = await buildAuthHeaders(params.user);
    await fetch(getApiUrl('/api/growth/event'), {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
  } catch {
    // non-fatal
  }
}

export async function submitSafetyReport(params: {
  user: User | null;
  targetType: 'duel' | 'question' | 'display_name' | 'daily_drop' | 'other';
  targetId: string;
  reason: string;
  details?: string;
}): Promise<{ reportId: string; message: string }> {
  const headers = await buildAuthHeaders(params.user);
  const res = await fetch(getApiUrl('/api/safety/report'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason,
      details: params.details || '',
    }),
  });
  return parseApiJson<{ reportId: string; message: string }>(res);
}

/**
 * Resilient live subscription: opens WebSocket to /ws/duel when available and
 * automatically falls back to lightweight REST polling (every 3.5s) on serverless hosts.
 */
export function subscribeToDuelUpdates(
  duelId: string,
  onRefresh: () => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let closed = false;
  let ws: WebSocket | null = null;
  let pollTimer: number | null = null;

  const startPolling = (intervalMs = 3500) => {
    if (pollTimer !== null || closed) return;
    pollTimer = window.setInterval(() => {
      if (!closed) onRefresh();
    }, intervalMs);
  };

  // Skip WebSocket inside cross-origin Capacitor shells where relative ws host differs
  const canTryWs =
    window.location.protocol === 'https:' || window.location.protocol === 'http:';

  if (canTryWs && typeof WebSocket !== 'undefined') {
    try {
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${wsProto}//${window.location.host}/ws/duel?duelId=${encodeURIComponent(duelId)}`);
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data || '{}')) as { type?: string };
          if (parsed.type === 'duel_updated') onRefresh();
        } catch {
          // ignore
        }
      };
      ws.onerror = () => {
        startPolling(3200);
      };
      ws.onclose = () => {
        if (!closed) startPolling(3500);
      };
    } catch {
      startPolling(3200);
    }
  } else {
    startPolling(3500);
  }

  // Gentle safety-net poll even when WebSocket is active
  const safetyTimer = window.setInterval(() => {
    if (!closed) onRefresh();
  }, 9000);

  return () => {
    closed = true;
    if (pollTimer !== null) window.clearInterval(pollTimer);
    window.clearInterval(safetyTimer);
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
  };
}

// Best-effort Firestore sync for authenticated students (keeps non-PII records durable)
async function syncDuelSummaryToFirestore(user: User, duel: DuelView): Promise<void> {
  try {
    await setDoc(doc(db, 'duels', duel.id), {
      duelId: duel.id,
      creatorUid: user.uid,
      createdByName: duel.createdByName.slice(0, 32),
      classLevel: duel.classLevel,
      subject: duel.subject,
      chapter: duel.chapter.slice(0, 120),
      difficulty: duel.difficulty,
      status: duel.status,
      questionCount: 5,
      createdAtIso: duel.createdAtIso,
    });
  } catch {
    // Non-fatal: authoritative server store already holds the duel
  }
}

async function syncParticipantToFirestore(
  user: User,
  duel: DuelView,
  displayName: string,
): Promise<void> {
  try {
    const id = `${duel.id}_${user.uid}`.slice(0, 120);
    await setDoc(doc(db, 'duelParticipants', id), {
      id,
      duelId: duel.id,
      uid: user.uid,
      role: duel.myRole || 'challenger',
      displayName: displayName.slice(0, 32),
      status: duel.myStatus || 'playing',
      joinedAtIso: new Date().toISOString(),
    });
  } catch {
    // Non-fatal
  }
}

async function syncDuelResultToFirestore(user: User, duel: DuelView): Promise<void> {
  try {
    const id = `${duel.id}_${user.uid}`.slice(0, 120);
    await setDoc(doc(db, 'duelResults', id), {
      id,
      duelId: duel.id,
      uid: user.uid,
      classLevel: duel.classLevel,
      subject: duel.subject,
      difficulty: duel.difficulty,
      score: Math.min(600, Math.max(0, Math.round(duel.myScore || 0))),
      correctCount: Math.min(5, Math.max(0, Math.round(duel.myCorrectCount || 0))),
      totalQuestions: 5,
      totalTimeMs: Math.max(0, Math.round(duel.myTotalTimeMs || 0)),
      didWin: Boolean(duel.result?.didIWin),
      isDraw: Boolean(duel.result?.isDraw),
      receiptSignature: duel.result?.receiptSignature || '',
      completedAtIso: duel.completedAtIso || new Date().toISOString(),
    });
  } catch {
    // Non-fatal
  }
}

async function syncAchievementToFirestore(
  user: User,
  ach: { id: string; title: string; xpAwarded: number; unlockedAtIso: string },
): Promise<void> {
  try {
    const id = `${user.uid}_${ach.id}`.slice(0, 120);
    await setDoc(doc(db, 'achievements', id), {
      id,
      uid: user.uid,
      achievementId: ach.id,
      title: ach.title.slice(0, 80),
      xpAwarded: Math.min(200, Math.max(0, Math.round(ach.xpAwarded))),
      unlockedAtIso: ach.unlockedAtIso,
    });
  } catch {
    // Non-fatal
  }
}

export function buildDuelShareUrl(duelId: string, referralCode = ''): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://conanstudy.co.in';
  const base = `${origin}/duel/${encodeURIComponent(duelId)}`;
  return referralCode ? `${base}?ref=${encodeURIComponent(referralCode)}` : base;
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

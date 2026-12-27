import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ConanProfileChangeLog,
  ConanProfileOrder,
  ConanQuizHistoryItem,
  ConanReferralHistoryItem,
  ConanStudentHubAccount,
  ConanWeeklyLeaderboardEntry,
  IstWeekInfo,
  LeaderboardClassLevel,
  PlanTierId,
  ProfileCustomizationField,
  PublicWeeklyLeaderboardRow,
  SubscriptionBadgeTier,
  UpiAppMethod,
} from '../types/conan';
import { auth, db, handleFirestoreError, OperationType } from './firebaseClient';

const STUDENT_HUB_COLLECTION = 'conan_student_hub';
const WEEKLY_LEADERBOARD_COLLECTION = 'conan_weekly_leaderboard';
const PROFILE_ORDERS_COLLECTION = 'conan_profile_orders';
const PROFILE_CHANGE_LOGS_COLLECTION = 'conan_profile_change_logs';

export const LEADERBOARD_CLASSES: readonly LeaderboardClassLevel[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

export const GOLD_BADGE_STAR_THRESHOLD = 500;
export const PLATINUM_BADGE_STAR_THRESHOLD = 1000;

const BADGE_RANK: Record<SubscriptionBadgeTier, number> = {
  silver: 0,
  gold: 1,
  platinum: 2,
};

export function deriveStarBadgeTier(lifetimeStars: number): SubscriptionBadgeTier {
  const safe = Math.max(0, Math.floor(Number(lifetimeStars) || 0));
  if (safe >= PLATINUM_BADGE_STAR_THRESHOLD) return 'platinum';
  if (safe >= GOLD_BADGE_STAR_THRESHOLD) return 'gold';
  return 'silver';
}

export function resolveHigherBadgeTier(
  a: SubscriptionBadgeTier,
  b: SubscriptionBadgeTier,
): SubscriptionBadgeTier {
  return (BADGE_RANK[a] ?? 0) >= (BADGE_RANK[b] ?? 0) ? a : b;
}

export interface PresetAvatarMeta {
  id: string;
  label: string;
  gradient: string;
  ring: string;
  glyph: string;
}

export const PRESET_AVATARS: readonly PresetAvatarMeta[] = [
  {
    id: 'preset:nebula',
    label: 'Nebula',
    gradient: 'from-indigo-500 via-violet-600 to-slate-900',
    ring: 'border-indigo-300/45',
    glyph: '✦',
  },
  {
    id: 'preset:orbit',
    label: 'Orbit',
    gradient: 'from-sky-500 via-blue-600 to-slate-900',
    ring: 'border-sky-300/45',
    glyph: '◎',
  },
  {
    id: 'preset:nova',
    label: 'Nova',
    gradient: 'from-amber-400 via-orange-500 to-rose-900',
    ring: 'border-amber-300/45',
    glyph: '✴',
  },
  {
    id: 'preset:prism',
    label: 'Prism',
    gradient: 'from-emerald-400 via-teal-600 to-slate-900',
    ring: 'border-emerald-300/45',
    glyph: '◈',
  },
  {
    id: 'preset:quasar',
    label: 'Quasar',
    gradient: 'from-fuchsia-500 via-purple-600 to-slate-900',
    ring: 'border-fuchsia-300/45',
    glyph: '✧',
  },
  {
    id: 'preset:comet',
    label: 'Comet',
    gradient: 'from-cyan-400 via-indigo-600 to-slate-900',
    ring: 'border-cyan-300/45',
    glyph: '☄',
  },
  {
    id: 'preset:aurora',
    label: 'Aurora',
    gradient: 'from-lime-400 via-emerald-600 to-slate-900',
    ring: 'border-lime-300/45',
    glyph: '❖',
  },
  {
    id: 'preset:zenith',
    label: 'Zenith',
    gradient: 'from-slate-300 via-slate-500 to-slate-900',
    ring: 'border-slate-200/50',
    glyph: '▲',
  },
];

export function getPresetAvatarMeta(photoUrl?: string | null): PresetAvatarMeta | null {
  if (!photoUrl || !photoUrl.startsWith('preset:')) return null;
  return PRESET_AVATARS.find((p) => p.id === photoUrl) || PRESET_AVATARS[0];
}

export function isLeaderboardClassLevel(val: string): val is LeaderboardClassLevel {
  return (LEADERBOARD_CLASSES as readonly string[]).includes(val);
}

export function classLevelToSlug(classLevel: LeaderboardClassLevel): string {
  return classLevel.toLowerCase().replace(/\s+/g, '_');
}

export function buildWeeklyLeaderboardDocId(
  weekKey: string,
  classLevel: LeaderboardClassLevel,
  uid: string,
): string {
  const safeWeek = weekKey.replace(/[^0-9-]/g, '').slice(0, 12);
  const safeClass = classLevelToSlug(classLevel);
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  return `${safeWeek}_${safeClass}_${safeUid}`.slice(0, 128);
}

export function getClientIstWeekInfo(nowMs = Date.now()): IstWeekInfo {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(nowMs + IST_OFFSET_MS);
  const dayOfWeek = istDate.getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const mondayIstShiftedMs = Date.UTC(
    istDate.getUTCFullYear(),
    istDate.getUTCMonth(),
    istDate.getUTCDate() - daysSinceMonday,
    0,
    0,
    0,
    0,
  );
  const weekStartUtcMs = mondayIstShiftedMs - IST_OFFSET_MS;
  const nextResetUtcMs = weekStartUtcMs + 7 * 24 * 60 * 60 * 1000;
  const mondayDate = new Date(mondayIstShiftedMs);
  const yyyy = mondayDate.getUTCFullYear();
  const mm = String(mondayDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(mondayDate.getUTCDate()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return {
    weekKey: `${yyyy}-${mm}-${dd}`,
    weekLabel: `Week of ${dd} ${monthNames[mondayDate.getUTCMonth()]} ${yyyy}`,
    timezone: 'Asia/Kolkata',
    resetScheduleLabel: 'Never resets to 0 (All-Time Cumulative)',
    weekStartUtcIso: new Date(weekStartUtcMs).toISOString(),
    nextResetUtcIso: new Date(nextResetUtcMs).toISOString(),
    msUntilReset: Math.max(0, nextResetUtcMs - nowMs),
  };
}

function makeReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `CONAN${clean.slice(0, 6) || 'STUDY1'}`;
}

async function getIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  return user.getIdToken();
}

export async function compressProfilePictureToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPEG, PNG, or WebP image file.');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Image is too large. Please select a photo under 6 MB.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = bitmapUrl;
    });

    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing unavailable.');

    const srcMin = Math.min(img.width, img.height);
    const sx = Math.max(0, Math.floor((img.width - srcMin) / 2));
    const sy = Math.max(0, Math.floor((img.height - srcMin) / 2));
    ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 58_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    if (dataUrl.length > 70_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    }
    if (dataUrl.length > 82_000) {
      throw new Error('Could not compress image small enough. Please choose a simpler photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/* ---------------- SERVER-AUTHORITATIVE API CALLS ---------------- */

export interface DailyStarLimitsSnapshot {
  dateKey: string;
  quizzesUsedToday: number;
  quizzesDailyLimit: number;
  quizzesRemainingToday: number;
  referralsUsedToday: number;
  referralsDailyLimit: number;
  referralsRemainingToday: number;
  studyTurnsUsedToday: number;
  studyTurnsDailyLimit: number;
}

export interface HubSyncResponse {
  weekInfo: IstWeekInfo;
  badge: {
    tier: SubscriptionBadgeTier;
    label: string;
    source?: string;
    planId: PlanTierId;
    subscriptionStatus: 'active' | 'expired' | 'cancelled';
    expiresAtIso: string | null;
    signature: string;
  };
  stars: {
    weeklyStars: number;
    lifetimeStars: number;
    currentWeekKey: string;
    dailyLimits?: DailyStarLimitsSnapshot;
  };
  customization: {
    nameChangeCount: number;
    avatarChangeCount: number;
    nextNameFeeInr: 0 | 5;
    nextAvatarFeeInr: 0 | 5;
    customizationStateToken: string;
    merchantUpiId: string;
    merchantName: string;
    qrImagePath: string;
    razorpayEnabled: boolean;
  };
  leaderboardDocId: string | null;
}

export async function syncStudentHubWithServer(params: {
  entitlementToken: string;
  displayName: string;
  photoUrl?: string;
  classLevel: string;
  lifetimeStars?: number;
  weeklyStars?: number;
  currentWeekKey?: string;
  nameChangeCount?: number;
  avatarChangeCount?: number;
  customizationStateToken?: string;
  badgeSignature?: string;
}): Promise<HubSyncResponse> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as HubSyncResponse & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not sync Student Hub with server.');
  }
  return data;
}

export async function verifyPublicLeaderboardOnServer(params: {
  classLevel: LeaderboardClassLevel;
  entries: ConanWeeklyLeaderboardEntry[];
}): Promise<{
  weekInfo: IstWeekInfo;
  classLevel: LeaderboardClassLevel;
  entries: PublicWeeklyLeaderboardRow[];
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/leaderboard/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    weekInfo: IstWeekInfo;
    classLevel: LeaderboardClassLevel;
    entries: PublicWeeklyLeaderboardRow[];
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not verify weekly leaderboard.');
  }
  return {
    weekInfo: data.weekInfo,
    classLevel: data.classLevel,
    entries: data.entries || [],
  };
}

export async function awardStarsOnServer(params: {
  source: 'ai_study_turn' | 'quiz_completion' | 'referral_bonus';
  actionId: string;
  stars: number;
  metadata?: Record<string, unknown>;
  entitlementToken: string;
  badgeSignature?: string;
  currentLifetimeStars: number;
  currentWeeklyStars: number;
  currentWeekKey: string;
}): Promise<{
  duplicate: boolean;
  starsAwarded: number;
  weeklyStars: number;
  lifetimeStars: number;
  currentWeekKey: string;
  dailyLimits?: DailyStarLimitsSnapshot;
  badge: {
    tier: SubscriptionBadgeTier;
    label: string;
    source?: string;
    signature: string;
  };
  weekInfo: IstWeekInfo;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/stars/award', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    duplicate: boolean;
    starsAwarded: number;
    weeklyStars: number;
    lifetimeStars: number;
    currentWeekKey: string;
    dailyLimits?: DailyStarLimitsSnapshot;
    badge: { tier: SubscriptionBadgeTier; label: string; source?: string; signature: string };
    weekInfo: IstWeekInfo;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not record weekly stars.');
  }
  return data;
}

export async function applyFreeProfileChangeOnServer(params: {
  targetField: ProfileCustomizationField;
  newValue: string;
  currentValue: string;
  customizationStateToken: string;
}): Promise<{
  applied: true;
  amountInr: 0;
  targetField: ProfileCustomizationField;
  appliedValue: string;
  nameChangeCount: number;
  avatarChangeCount: number;
  customizationStateToken: string;
  changeLog: ConanProfileChangeLog;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/profile/apply-free', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    applied?: true;
    amountInr?: 0;
    targetField?: ProfileCustomizationField;
    appliedValue?: string;
    nameChangeCount?: number;
    avatarChangeCount?: number;
    customizationStateToken?: string;
    changeLog?: ConanProfileChangeLog;
  };
  if (!res.ok || !data.ok || !data.changeLog) {
    throw new Error(data.error || 'Unable to apply free profile change.');
  }
  return {
    applied: true,
    amountInr: 0,
    targetField: data.targetField!,
    appliedValue: data.appliedValue!,
    nameChangeCount: data.nameChangeCount!,
    avatarChangeCount: data.avatarChangeCount!,
    customizationStateToken: data.customizationStateToken!,
    changeLog: data.changeLog,
  };
}

export async function createPaidProfileOrderOnServer(params: {
  targetField: ProfileCustomizationField;
  newValue: string;
  currentValue: string;
  confirmedPriceInr: 5;
  idempotencyKey: string;
  customizationStateToken: string;
}): Promise<{
  reusedExistingOrder: boolean;
  order: ConanProfileOrder;
  payment: {
    amountInr: 5;
    currency: 'INR';
    merchantUpiId: string;
    merchantName: string;
    qrImagePath: string;
    upiUri: string;
    googlePayUri: string;
    phonePeUri: string;
  };
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/profile/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    reusedExistingOrder?: boolean;
    order?: ConanProfileOrder;
    payment?: {
      amountInr: 5;
      currency: 'INR';
      merchantUpiId: string;
      merchantName: string;
      qrImagePath: string;
      upiUri: string;
      googlePayUri: string;
      phonePeUri: string;
    };
  };
  if (!res.ok || !data.ok || !data.order || !data.payment) {
    throw new Error(data.error || 'Unable to create ₹5 profile customization order.');
  }
  return {
    reusedExistingOrder: Boolean(data.reusedExistingOrder),
    order: data.order,
    payment: data.payment,
  };
}

export async function submitPaidProfileOrderUtrOnServer(params: {
  orderId: string;
  upiApp: UpiAppMethod;
  utrNumber: string;
}): Promise<{
  order: ConanProfileOrder;
  message: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/profile/submit-utr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    order?: ConanProfileOrder;
    message?: string;
  };
  if (!res.ok || !data.ok || !data.order) {
    throw new Error(data.error || 'Could not submit UPI UTR for profile change.');
  }
  return {
    order: data.order,
    message: data.message || 'UTR submitted for server verification.',
  };
}

export async function cancelPaidProfileOrderOnServer(params: {
  orderId: string;
  reason?: 'cancelled' | 'failed';
}): Promise<{
  order: ConanProfileOrder;
  message: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/profile/cancel-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    order?: ConanProfileOrder;
    message?: string;
  };
  if (!res.ok || !data.ok || !data.order) {
    throw new Error(data.error || 'Could not cancel order.');
  }
  return {
    order: data.order,
    message: data.message || 'Order cancelled without charge.',
  };
}

export async function verifyPaidProfileOrderAsAdmin(params: {
  orderId: string;
  targetUserId: string;
  targetField: ProfileCustomizationField;
  newValue: string;
  utrNumber: string;
  customizationStateToken?: string;
}): Promise<{
  applied: true;
  order: ConanProfileOrder;
  targetField: ProfileCustomizationField;
  appliedValue: string;
  nameChangeCount: number;
  avatarChangeCount: number;
  customizationStateToken: string;
  changeLog: ConanProfileChangeLog;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/admin/verify-profile-payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    applied?: true;
    order?: ConanProfileOrder;
    targetField?: ProfileCustomizationField;
    appliedValue?: string;
    nameChangeCount?: number;
    avatarChangeCount?: number;
    customizationStateToken?: string;
    changeLog?: ConanProfileChangeLog;
  };
  if (!res.ok || !data.ok || !data.order || !data.changeLog) {
    throw new Error(data.error || 'Could not verify ₹5 profile payment.');
  }
  return {
    applied: true,
    order: data.order,
    targetField: data.targetField!,
    appliedValue: data.appliedValue!,
    nameChangeCount: data.nameChangeCount!,
    avatarChangeCount: data.avatarChangeCount!,
    customizationStateToken: data.customizationStateToken!,
    changeLog: data.changeLog,
  };
}

export async function rejectPaidProfileOrderAsAdmin(params: {
  orderId: string;
  targetUserId: string;
}): Promise<void> {
  const token = await getIdToken();
  const res = await fetch('/api/hub/admin/reject-profile-payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not reject profile payment.');
  }
}

/* ---------------- FIRESTORE PERSISTENCE HELPERS ---------------- */

export async function ensureStudentHubAccount(params: {
  uid: string;
  initialPhotoUrl?: string;
  initialBadgeTier?: SubscriptionBadgeTier;
  initialBadgeSignature?: string;
  initialWeekKey?: string;
}): Promise<ConanStudentHubAccount> {
  const path = `${STUDENT_HUB_COLLECTION}/${params.uid}`;
  const ref = doc(db, STUDENT_HUB_COLLECTION, params.uid);
  try {
    const snap = await getDoc(ref);
    const activeWeekKey = params.initialWeekKey || getClientIstWeekInfo().weekKey;
    if (snap.exists()) {
      const existing = snap.data() as ConanStudentHubAccount;
      // Non-destructive weekly rollover check: NEVER deletes lifetimeStars, quizHistory, or referralHistory
      if (existing.currentWeekKey !== activeWeekKey) {
        const nowIso = new Date().toISOString();
        await updateDoc(ref, {
          weeklyStars: 0,
          currentWeekKey: activeWeekKey,
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existing,
          weeklyStars: 0,
          currentWeekKey: activeWeekKey,
          updatedAtIso: nowIso,
        };
      }
      return existing;
    }

    const nowIso = new Date().toISOString();
    const initial: ConanStudentHubAccount = {
      uid: params.uid,
      photoUrl: params.initialPhotoUrl || 'preset:nebula',
      lifetimeStars: 0,
      weeklyStars: 0,
      currentWeekKey: activeWeekKey,
      badgeTier: params.initialBadgeTier || 'silver',
      badgeSignature: params.initialBadgeSignature || '',
      nameChangeCount: 0,
      avatarChangeCount: 0,
      customizationStateToken: '',
      referralCode: makeReferralCode(params.uid),
      quizHistoryCount: 0,
      recentQuizzes: [],
      referralHistoryCount: 0,
      recentReferrals: [],
      updatedAtIso: nowIso,
    };

    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeStudentHubAccount(
  uid: string,
  onData: (hub: ConanStudentHubAccount | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const ref = doc(db, STUDENT_HUB_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as ConanStudentHubAccount);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `${STUDENT_HUB_COLLECTION}/${uid}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function updateStudentHubAccount(
  uid: string,
  patch: Partial<
    Pick<
      ConanStudentHubAccount,
      | 'photoUrl'
      | 'lifetimeStars'
      | 'weeklyStars'
      | 'currentWeekKey'
      | 'badgeTier'
      | 'badgeSignature'
      | 'nameChangeCount'
      | 'avatarChangeCount'
      | 'customizationStateToken'
      | 'quizHistoryCount'
      | 'recentQuizzes'
      | 'referralHistoryCount'
      | 'recentReferrals'
    >
  >,
): Promise<void> {
  const ref = doc(db, STUDENT_HUB_COLLECTION, uid);
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp(),
  };

  if (typeof patch.photoUrl === 'string' && patch.photoUrl.trim()) {
    payload.photoUrl = patch.photoUrl.trim().slice(0, 90000);
  }
  if (typeof patch.lifetimeStars === 'number') {
    payload.lifetimeStars = Math.max(0, Math.min(10_000_000, Math.floor(patch.lifetimeStars)));
  }
  if (typeof patch.weeklyStars === 'number') {
    payload.weeklyStars = Math.max(0, Math.min(1_000_000, Math.floor(patch.weeklyStars)));
  }
  if (typeof patch.currentWeekKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.currentWeekKey)) {
    payload.currentWeekKey = patch.currentWeekKey;
  }
  if (patch.badgeTier) payload.badgeTier = patch.badgeTier;
  if (typeof patch.badgeSignature === 'string') {
    payload.badgeSignature = patch.badgeSignature.slice(0, 1024);
  }
  if (typeof patch.nameChangeCount === 'number') {
    payload.nameChangeCount = Math.max(0, Math.min(1000, Math.floor(patch.nameChangeCount)));
  }
  if (typeof patch.avatarChangeCount === 'number') {
    payload.avatarChangeCount = Math.max(0, Math.min(1000, Math.floor(patch.avatarChangeCount)));
  }
  if (typeof patch.customizationStateToken === 'string') {
    payload.customizationStateToken = patch.customizationStateToken.slice(0, 1024);
  }
  if (typeof patch.quizHistoryCount === 'number') {
    payload.quizHistoryCount = Math.max(0, Math.min(100_000, Math.floor(patch.quizHistoryCount)));
  }
  if (Array.isArray(patch.recentQuizzes)) {
    payload.recentQuizzes = patch.recentQuizzes.slice(0, 25);
  }
  if (typeof patch.referralHistoryCount === 'number') {
    payload.referralHistoryCount = Math.max(0, Math.min(100_000, Math.floor(patch.referralHistoryCount)));
  }
  if (Array.isArray(patch.recentReferrals)) {
    payload.recentReferrals = patch.recentReferrals.slice(0, 25);
  }

  try {
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${STUDENT_HUB_COLLECTION}/${uid}`);
  }
}

export async function upsertWeeklyLeaderboardEntry(params: {
  uid: string;
  weekKey: string;
  classLevel: string;
  displayName: string;
  photoUrl: string;
  badgeTier: SubscriptionBadgeTier;
  badgeSignature: string;
  weeklyStars: number;
}): Promise<void> {
  if (!isLeaderboardClassLevel(params.classLevel)) return;
  const entryId = buildWeeklyLeaderboardDocId(params.weekKey, params.classLevel, params.uid);
  const nowIso = new Date().toISOString();
  const entry: ConanWeeklyLeaderboardEntry = {
    id: entryId,
    uid: params.uid,
    weekKey: params.weekKey,
    classLevel: params.classLevel,
    displayName: params.displayName.trim().slice(0, 60) || 'Student',
    photoUrl: (params.photoUrl || 'preset:nebula').slice(0, 90000),
    badgeTier: params.badgeTier,
    badgeSignature: (params.badgeSignature || '').slice(0, 1024),
    weeklyStars: Math.max(0, Math.min(1_000_000, Math.floor(params.weeklyStars))),
    updatedAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, WEEKLY_LEADERBOARD_COLLECTION, entryId), {
      ...entry,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${WEEKLY_LEADERBOARD_COLLECTION}/${entryId}`);
  }
}

export async function fetchRawWeeklyLeaderboardEntries(
  classLevel: LeaderboardClassLevel,
  _weekKey: string,
): Promise<ConanWeeklyLeaderboardEntry[]> {
  try {
    // Query on single indexed field `classLevel` (matches firestore.rules list guard).
    // Returns all cumulative entries (never resets to 0 across weeks); server deduplicates by uid.
    const q = query(
      collection(db, WEEKLY_LEADERBOARD_COLLECTION),
      where('classLevel', '==', classLevel),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ConanWeeklyLeaderboardEntry)
      .filter((entry) => Boolean(entry && entry.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, WEEKLY_LEADERBOARD_COLLECTION);
  }
}

export async function persistProfileOrderInFirestore(order: ConanProfileOrder): Promise<void> {
  try {
    await setDoc(doc(db, PROFILE_ORDERS_COLLECTION, order.id), {
      ...order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${PROFILE_ORDERS_COLLECTION}/${order.id}`);
  }
}

export async function updateProfileOrderInFirestore(
  orderId: string,
  patch: Partial<Pick<ConanProfileOrder, 'upiApp' | 'upiReferenceId' | 'receiptNumber' | 'status' | 'consumed'>>,
): Promise<void> {
  const payload: Record<string, unknown> = {
    ...patch,
    updatedAtIso: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, PROFILE_ORDERS_COLLECTION, orderId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${PROFILE_ORDERS_COLLECTION}/${orderId}`);
  }
}

export function subscribeUserProfileOrders(
  uid: string,
  onData: (orders: ConanProfileOrder[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, PROFILE_ORDERS_COLLECTION), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ConanProfileOrder);
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, PROFILE_ORDERS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function fetchAllProfileOrdersForAdmin(): Promise<ConanProfileOrder[]> {
  try {
    const snap = await getDocs(collection(db, PROFILE_ORDERS_COLLECTION));
    const list = snap.docs.map((d) => d.data() as ConanProfileOrder);
    list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, PROFILE_ORDERS_COLLECTION);
  }
}

export async function recordProfileChangeLogInFirestore(log: ConanProfileChangeLog): Promise<void> {
  try {
    await setDoc(doc(db, PROFILE_CHANGE_LOGS_COLLECTION, log.id), {
      ...log,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${PROFILE_CHANGE_LOGS_COLLECTION}/${log.id}`);
  }
}

export function subscribeUserProfileChangeLogs(
  uid: string,
  onData: (logs: ConanProfileChangeLog[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, PROFILE_CHANGE_LOGS_COLLECTION), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ConanProfileChangeLog);
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, PROFILE_CHANGE_LOGS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function recordQuizStarsAndSync(params: {
  uid: string;
  displayName: string;
  photoUrl: string;
  classLevel: string;
  entitlementToken: string;
  hub: ConanStudentHubAccount;
  subject: string;
  score: number;
  totalQuestions: number;
}): Promise<{
  starsEarned: number;
  weeklyStars: number;
  lifetimeStars: number;
  dailyLimits?: DailyStarLimitsSnapshot;
}> {
  const stars = Math.max(5, params.score * 10);
  const actionId = `quiz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const serverRes = await awardStarsOnServer({
    source: 'quiz_completion',
    actionId,
    stars,
    metadata: { subject: params.subject, score: params.score, totalQuestions: params.totalQuestions },
    entitlementToken: params.entitlementToken,
    badgeSignature: params.hub.badgeSignature || '',
    currentLifetimeStars: params.hub.lifetimeStars,
    currentWeeklyStars: params.hub.weeklyStars,
    currentWeekKey: params.hub.currentWeekKey,
  });

  const nextQuizItem: ConanQuizHistoryItem = {
    id: actionId,
    subject: params.subject,
    score: params.score,
    totalQuestions: params.totalQuestions,
    starsEarned: serverRes.starsAwarded,
    completedAtIso: new Date().toISOString(),
  };

  await updateStudentHubAccount(params.uid, {
    lifetimeStars: serverRes.lifetimeStars,
    weeklyStars: serverRes.weeklyStars,
    currentWeekKey: serverRes.currentWeekKey,
    badgeTier: serverRes.badge.tier,
    badgeSignature: serverRes.badge.signature,
    quizHistoryCount: (params.hub.quizHistoryCount || 0) + 1,
    recentQuizzes: [nextQuizItem, ...(params.hub.recentQuizzes || [])].slice(0, 25),
  });

  await upsertWeeklyLeaderboardEntry({
    uid: params.uid,
    weekKey: serverRes.currentWeekKey,
    classLevel: params.classLevel,
    displayName: params.displayName,
    photoUrl: params.photoUrl,
    badgeTier: serverRes.badge.tier,
    badgeSignature: serverRes.badge.signature,
    weeklyStars: serverRes.weeklyStars,
  });

  return {
    starsEarned: serverRes.starsAwarded,
    weeklyStars: serverRes.weeklyStars,
    lifetimeStars: serverRes.lifetimeStars,
    dailyLimits: serverRes.dailyLimits,
  };
}

export async function recordReferralStarsAndSync(params: {
  uid: string;
  displayName: string;
  photoUrl: string;
  classLevel: string;
  entitlementToken: string;
  hub: ConanStudentHubAccount;
  referredLabel: string;
}): Promise<{
  starsEarned: number;
  weeklyStars: number;
  lifetimeStars: number;
  dailyLimits?: DailyStarLimitsSnapshot;
  badge: {
    tier: SubscriptionBadgeTier;
    label: string;
    source?: string;
    signature: string;
  };
}> {
  const actionId = `ref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const serverRes = await awardStarsOnServer({
    source: 'referral_bonus',
    actionId,
    stars: 25,
    metadata: { referredLabel: params.referredLabel },
    entitlementToken: params.entitlementToken,
    badgeSignature: params.hub.badgeSignature || '',
    currentLifetimeStars: params.hub.lifetimeStars,
    currentWeeklyStars: params.hub.weeklyStars,
    currentWeekKey: params.hub.currentWeekKey,
  });

  const nextRefItem: ConanReferralHistoryItem = {
    id: actionId,
    referredLabel: params.referredLabel.trim().slice(0, 48) || 'Invited Classmate',
    starsEarned: serverRes.starsAwarded,
    createdAtIso: new Date().toISOString(),
  };

  await updateStudentHubAccount(params.uid, {
    lifetimeStars: serverRes.lifetimeStars,
    weeklyStars: serverRes.weeklyStars,
    currentWeekKey: serverRes.currentWeekKey,
    badgeTier: serverRes.badge.tier,
    badgeSignature: serverRes.badge.signature,
    referralHistoryCount: (params.hub.referralHistoryCount || 0) + 1,
    recentReferrals: [nextRefItem, ...(params.hub.recentReferrals || [])].slice(0, 25),
  });

  await upsertWeeklyLeaderboardEntry({
    uid: params.uid,
    weekKey: serverRes.currentWeekKey,
    classLevel: params.classLevel,
    displayName: params.displayName,
    photoUrl: params.photoUrl,
    badgeTier: serverRes.badge.tier,
    badgeSignature: serverRes.badge.signature,
    weeklyStars: serverRes.weeklyStars,
  });

  return {
    starsEarned: serverRes.starsAwarded,
    weeklyStars: serverRes.weeklyStars,
    lifetimeStars: serverRes.lifetimeStars,
    dailyLimits: serverRes.dailyLimits,
    badge: serverRes.badge,
  };
}

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type FirestoreSettings,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { LeaderboardEntry, UserCloudProgress } from '../types/studyverse';
import {
  dedupeInflight,
  getCachedValue,
  invalidateCacheKey,
  setCachedValue,
} from './cache';
import { computeAvgFocusHours, computeFocusXp, computeStudyRank } from './ranking';

const PROFILE_CACHE_PREFIX = 'sv_profile_v1_';
const LEADERBOARD_CACHE_KEY = 'sv_leaderboard_v1';
const PROFILE_TTL_MS = 10 * 60 * 1000;
const LEADERBOARD_TTL_MS = 45 * 1000;
const lastSyncedSignatures = new Map<string, string>();
const pendingSignupByEmail = new Map<string, { name: string; targetStream: string }>();
export const LEADERBOARD_UPDATED_EVENT = 'studyverse:leaderboard-updated';

export function readCachedCloudProfile(uid: string): UserCloudProgress | null {
  return getCachedValue<UserCloudProgress>(`${PROFILE_CACHE_PREFIX}${uid}`, 'local');
}

function writeCachedCloudProfile(profile: UserCloudProgress): void {
  setCachedValue(`${PROFILE_CACHE_PREFIX}${profile.uid}`, profile, PROFILE_TTL_MS, 'local');
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

type ExtendedFirestoreSettings = FirestoreSettings & {
  useFetchStreams?: boolean;
};

function createFirestoreClient() {
  const settings: ExtendedFirestoreSettings = {
    experimentalForceLongPolling: true,
    useFetchStreams: false,
  };
  try {
    return initializeFirestore(
      app,
      settings,
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreClient();
export const auth = getAuth(app);

// Ensure logged-in sessions survive page refreshes reliably
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback to default browser persistence if third-party storage is restricted
});

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const DEFAULT_FREE_QUERY_LIMIT = 5;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreUiError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Permission check blocked this action. Please sign in again and retry.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Unable to reach cloud database right now. Your progress is still saved locally.';
  }
  return fallback;
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Incorrect email or password. Please double-check your credentials and try again.';
  }
  if (code === 'auth/user-not-found') {
    return 'No StudyVerse account exists with this email. Switch to Sign Up to create a free account.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please switch to Log In instead.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address (for example: student@gmail.com).';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 6 characters.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Please contact support@conanstudyverse.in.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many login attempts. Please wait a minute before trying again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Firebase Auth. Check your internet connection and retry.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Google Sign-In popup was blocked by your browser. Please allow popups for this site or log in with Email & Password.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google Sign-In popup was closed before completing login. Try again or use Email & Password.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized in Firebase Auth yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, or contact the site owner.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In or enable Email/Password in Firebase Console.';
  }
  return msg || 'Authentication failed. Please try again.';
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}
void testConnection();

export function subscribeToAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signUpWithEmailPassword(params: {
  name: string;
  email: string;
  password: string;
  targetStream?: string;
}): Promise<User> {
  const trimmedName = params.name.trim().slice(0, 80);
  const normalizedEmail = params.email.trim().toLowerCase();
  const safeStream = (params.targetStream || 'Board Exam Mastery').trim().slice(0, 80) || 'Board Exam Mastery';

  if (trimmedName.length < 2) {
    throw new Error('Please enter your full name (at least 2 characters).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  pendingSignupByEmail.set(normalizedEmail, {
    name: trimmedName,
    targetStream: safeStream,
  });

  try {
    const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, params.password);
    try {
      await updateProfile(cred.user, { displayName: trimmedName });
    } catch {
      // Non-fatal; Firestore profile stores trimmedName authoritatively
    }
    // Best-effort verification email without blocking instant logged-in session
    void sendEmailVerification(cred.user).catch(() => {});
    return cred.user;
  } catch (err) {
    pendingSignupByEmail.delete(normalizedEmail);
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithEmailPassword(params: {
  email: string;
  password: string;
}): Promise<User> {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!params.password) {
    throw new Error('Please enter your password.');
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, normalizedEmail, params.password);
    return cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter your registered email address first.');
  }
  try {
    await sendPasswordResetEmail(auth, normalizedEmail);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signOutFirebase(): Promise<void> {
  const activeUid = auth.currentUser?.uid;
  await signOut(auth);
  if (activeUid) {
    invalidateCacheKey(`${PROFILE_CACHE_PREFIX}${activeUid}`);
    lastSyncedSignatures.delete(activeUid);
  }
  invalidateCacheKey(LEADERBOARD_CACHE_KEY);
}

export async function ensureUserCloudProfile(
  user: User,
  localWatchedIds: string[] = [],
  localWatchMinutes = 0,
  localFocusMinutes = 0,
  localFocusSessions = 0,
  overrideDisplayName?: string,
  overrideTargetStream?: string,
): Promise<UserCloudProgress> {
  const emailKey = (user.email || '').trim().toLowerCase();
  const pendingMeta = emailKey ? pendingSignupByEmail.get(emailKey) : undefined;
  const resolvedOverrideName = overrideDisplayName || pendingMeta?.name;
  const resolvedOverrideStream = overrideTargetStream || pendingMeta?.targetStream;

  return dedupeInflight(`ensure-profile:${user.uid}`, async () => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const leaderboardRef = doc(db, 'leaderboard_entries', user.uid);

    let existingSnap;
    try {
      existingSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    if (existingSnap.exists()) {
      const d = existingSnap.data();
      const mins = Number(d.focusMinutes || 0);
      const sessions = Number(d.focusSessions || (mins > 0 ? 1 : 0));
      const focusXp = Number(d.focusXp ?? computeFocusXp(mins));
      const watchMins = Number(d.watchMinutes || 0);
      const displayName = String(
        d.displayName || overrideDisplayName || user.displayName || 'Class 10 Scholar',
      ).slice(0, 80);
      const targetStream = String(
        d.targetStream || overrideTargetStream || 'Board Exam Mastery',
      ).slice(0, 80);

      const hydrated: UserCloudProgress = {
        uid: String(d.uid || user.uid),
        displayName,
        email: String(d.email || user.email || ''),
        targetStream,
        watchedVideoIds: Array.isArray(d.watchedVideoIds) ? d.watchedVideoIds.slice(0, 200) : [],
        watchMinutes: watchMins,
        focusMinutes: mins,
        focusSessions: sessions,
        focusXp,
        aiQueriesUsed: Number(d.aiQueriesUsed || 0),
        freeQueryLimit: Number(d.freeQueryLimit || DEFAULT_FREE_QUERY_LIMIT),
        isProUnlocked: Boolean(d.isProUnlocked),
        quizzesCompleted: Number(d.quizzesCompleted || 0),
        quizTotalCorrect: Number(d.quizTotalCorrect || 0),
        quizTotalQuestions: Number(d.quizTotalQuestions || 0),
        upiReferenceId: String(d.upiReferenceId || ''),
      };

      // Guarantee existing registered user has a matching leaderboard entry
      try {
        const lbSnap = await getDoc(leaderboardRef);
        if (!lbSnap.exists()) {
          const rank = computeStudyRank({
            watchMinutes: watchMins,
            focusMinutes: mins,
            focusXp,
          });
          await setDoc(leaderboardRef, {
            uid: user.uid,
            displayName: displayName.slice(0, 60),
            targetStream,
            watchMinutes: watchMins,
            focusMinutes: mins,
            focusSessions: sessions,
            focusXp,
            avgFocusHours: computeAvgFocusHours(mins, sessions),
            quizzesCompleted: 0,
            quizAccuracy: 0,
            rankScore: rank.rankScore,
            rankTier: rank.rankTier,
            updatedAt: serverTimestamp(),
          });
          invalidateCacheKey(LEADERBOARD_CACHE_KEY);
        }
      } catch {
        // Non-fatal; next sync will reconcile leaderboard_entries
      }

      writeCachedCloudProfile(hydrated);
      return hydrated;
    }

    const safeName = (
      resolvedOverrideName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'Class 10 Scholar'
    )
      .trim()
      .slice(0, 80) || 'Class 10 Scholar';
    const safeEmail = (user.email || 'student@studyverse.app').slice(0, 120);
    const safeStream = (resolvedOverrideStream || 'Board Exam Mastery').trim().slice(0, 80) || 'Board Exam Mastery';
    if (emailKey) pendingSignupByEmail.delete(emailKey);
    const safeWatched = localWatchedIds.slice(0, 200);
    const safeWatchMins = Math.max(0, Math.min(100000, Math.round(localWatchMinutes)));
    const safeFocusMins = Math.max(0, Math.min(100000, Math.round(localFocusMinutes)));
    const safeFocusSessions = Math.max(
      safeFocusMins > 0 ? 1 : 0,
      Math.min(100000, Math.round(localFocusSessions)),
    );
    const safeFocusXp = computeFocusXp(safeFocusMins);
    const avgFocusHours = computeAvgFocusHours(safeFocusMins, safeFocusSessions);

    const rank = computeStudyRank({
      watchMinutes: safeWatchMins,
      focusMinutes: safeFocusMins,
      focusXp: safeFocusXp,
    });

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid: user.uid,
      displayName: safeName,
      email: safeEmail,
      targetStream: safeStream,
      watchedVideoIds: safeWatched,
      watchMinutes: safeWatchMins,
      focusMinutes: safeFocusMins,
      focusSessions: safeFocusSessions,
      focusXp: safeFocusXp,
      aiQueriesUsed: 0,
      freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
      isProUnlocked: false,
      quizzesCompleted: 0,
      quizTotalCorrect: 0,
      quizTotalQuestions: 0,
      upiReferenceId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(leaderboardRef, {
      uid: user.uid,
      displayName: safeName.slice(0, 60),
      targetStream: safeStream,
      watchMinutes: safeWatchMins,
      focusMinutes: safeFocusMins,
      focusSessions: safeFocusSessions,
      focusXp: safeFocusXp,
      avgFocusHours,
      quizzesCompleted: 0,
      quizAccuracy: 0,
      rankScore: rank.rankScore,
      rankTier: rank.rankTier,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    const created: UserCloudProgress = {
      uid: user.uid,
      displayName: safeName,
      email: safeEmail,
      targetStream: safeStream,
      watchedVideoIds: safeWatched,
      watchMinutes: safeWatchMins,
      focusMinutes: safeFocusMins,
      focusSessions: safeFocusSessions,
      focusXp: safeFocusXp,
      aiQueriesUsed: 0,
      freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
      isProUnlocked: false,
      quizzesCompleted: 0,
      quizTotalCorrect: 0,
      quizTotalQuestions: 0,
      upiReferenceId: '',
    };
    writeCachedCloudProfile(created);
    invalidateCacheKey(LEADERBOARD_CACHE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LEADERBOARD_UPDATED_EVENT));
    }
    return created;
  });
}

export async function syncStudyProgressToCloud(params: {
  uid: string;
  displayName: string;
  targetStream: string;
  watchedVideoIds: string[];
  watchMinutes: number;
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
}): Promise<void> {
  // Never sync if no active Firebase Auth session owns params.uid
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    return;
  }

  const safeName = params.displayName.trim().slice(0, 80) || 'Class 10 Scholar';
  const safeStream = params.targetStream.trim().slice(0, 80) || 'Board Exam Mastery';
  const safeWatched = params.watchedVideoIds.slice(0, 200);
  const safeWatchMins = Math.max(0, Math.min(100000, Math.round(params.watchMinutes)));
  const safeFocusMins = Math.max(0, Math.min(100000, Math.round(params.focusMinutes)));
  const safeFocusSessions = Math.max(
    safeFocusMins > 0 ? 1 : 0,
    Math.min(100000, Math.round(params.focusSessions)),
  );
  const safeFocusXp = Math.max(0, Math.min(100000, Math.round(params.focusXp)));
  const avgFocusHours = computeAvgFocusHours(safeFocusMins, safeFocusSessions);

  const signature = `${safeName}|${safeStream}|${safeWatchMins}|${safeFocusMins}|${safeFocusSessions}|${safeFocusXp}|${safeWatched.join(',')}`;
  if (lastSyncedSignatures.get(params.uid) === signature) {
    return;
  }

  const rank = computeStudyRank({
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    focusXp: safeFocusXp,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', params.uid), {
    displayName: safeName,
    targetStream: safeStream,
    watchedVideoIds: safeWatched,
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    focusSessions: safeFocusSessions,
    focusXp: safeFocusXp,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'leaderboard_entries', params.uid), {
    uid: params.uid,
    displayName: safeName.slice(0, 60),
    targetStream: safeStream,
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    focusSessions: safeFocusSessions,
    focusXp: safeFocusXp,
    avgFocusHours,
    quizzesCompleted: 0,
    quizAccuracy: 0,
    rankScore: rank.rankScore,
    rankTier: rank.rankTier,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    lastSyncedSignatures.set(params.uid, signature);
    invalidateCacheKey(LEADERBOARD_CACHE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LEADERBOARD_UPDATED_EVENT));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
  }
}

export async function fetchLeaderboard(forceRefresh = false): Promise<LeaderboardEntry[]> {
  if (!forceRefresh) {
    const cached = getCachedValue<LeaderboardEntry[]>(LEADERBOARD_CACHE_KEY, 'session');
    if (cached) return cached;
  }

  return dedupeInflight('leaderboard:top50', async () => {
    const path = 'leaderboard_entries';
    try {
      const q = query(
        collection(db, path),
        where('rankScore', '>=', 0),
        orderBy('rankScore', 'desc'),
        limit(50),
      );
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => {
          const raw = d.data() as LeaderboardEntry;
          const mins = Math.max(0, Number(raw.focusMinutes || 0));
          const sessions = Math.max(mins > 0 ? 1 : 0, Number(raw.focusSessions || 0));
          const avgHrs =
            typeof raw.avgFocusHours === 'number'
              ? raw.avgFocusHours
              : computeAvgFocusHours(mins, sessions);
          const xp =
            typeof raw.focusXp === 'number' ? raw.focusXp : computeFocusXp(mins);
          return {
            ...raw,
            focusMinutes: mins,
            focusSessions: sessions,
            focusXp: xp,
            avgFocusHours: avgHrs,
          };
        })
        .filter((entry) => Boolean(entry.uid && entry.displayName));

      setCachedValue(LEADERBOARD_CACHE_KEY, rows, LEADERBOARD_TTL_MS, 'session');
      return rows;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  });
}

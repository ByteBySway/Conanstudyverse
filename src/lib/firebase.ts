import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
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
const LEADERBOARD_TTL_MS = 60 * 1000;
const lastSyncedSignatures = new Map<string, string>();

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
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  const activeUid = auth.currentUser?.uid;
  await signOut(auth);
  if (activeUid) {
    invalidateCacheKey(`${PROFILE_CACHE_PREFIX}${activeUid}`);
    lastSyncedSignatures.delete(activeUid);
  }
}

export async function ensureUserCloudProfile(
  user: User,
  localWatchedIds: string[] = [],
  localWatchMinutes = 0,
  localFocusMinutes = 0,
  localFocusSessions = 0,
): Promise<UserCloudProgress> {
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
      const hydrated: UserCloudProgress = {
        uid: String(d.uid || user.uid),
        displayName: String(d.displayName || user.displayName || 'Class 10 Scholar').slice(0, 80),
        email: String(d.email || user.email || ''),
        targetStream: String(d.targetStream || 'Board Exam Mastery').slice(0, 80),
        watchedVideoIds: Array.isArray(d.watchedVideoIds) ? d.watchedVideoIds.slice(0, 200) : [],
        watchMinutes: Number(d.watchMinutes || 0),
        focusMinutes: mins,
        focusSessions: sessions,
        focusXp: Number(d.focusXp ?? computeFocusXp(mins)),
        aiQueriesUsed: Number(d.aiQueriesUsed || 0),
        freeQueryLimit: Number(d.freeQueryLimit || DEFAULT_FREE_QUERY_LIMIT),
        isProUnlocked: Boolean(d.isProUnlocked),
        quizzesCompleted: Number(d.quizzesCompleted || 0),
        quizTotalCorrect: Number(d.quizTotalCorrect || 0),
        quizTotalQuestions: Number(d.quizTotalQuestions || 0),
        upiReferenceId: String(d.upiReferenceId || ''),
      };
      writeCachedCloudProfile(hydrated);
      return hydrated;
    }

    const safeName = (user.displayName || user.email?.split('@')[0] || 'Class 10 Scholar').slice(0, 80);
    const safeEmail = (user.email || 'student@studyverse.app').slice(0, 120);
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
      targetStream: 'Board Exam Mastery',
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
      targetStream: 'Board Exam Mastery',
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
      targetStream: 'Board Exam Mastery',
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
  }
}

export async function fetchLeaderboard(forceRefresh = false): Promise<LeaderboardEntry[]> {
  if (!forceRefresh) {
    const cached = getCachedValue<LeaderboardEntry[]>(LEADERBOARD_CACHE_KEY, 'session');
    if (cached) return cached;
  }

  return dedupeInflight('leaderboard:top30', async () => {
    const path = 'leaderboard_entries';
    try {
      const q = query(
        collection(db, path),
        where('rankScore', '>=', 0),
        orderBy('rankScore', 'desc'),
        limit(30),
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => {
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
      });
      setCachedValue(LEADERBOARD_CACHE_KEY, rows, LEADERBOARD_TTL_MS, 'session');
      return rows;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  });
}

import { initializeApp } from 'firebase/app';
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
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BillingConfig,
  LeaderboardEntry,
  QuizAttemptRecord,
  SubjectId,
  UserCloudProgress,
} from '../types/studyverse';
import { computeConanRank } from './ranking';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OWNER_ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';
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
  await signOut(auth);
}

export async function ensureUserCloudProfile(
  user: User,
  localWatchedIds: string[] = [],
  localWatchMinutes = 0,
  localFocusMinutes = 0,
): Promise<UserCloudProgress> {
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
    return {
      uid: String(d.uid || user.uid),
      displayName: String(d.displayName || user.displayName || 'Class 10 Scholar').slice(0, 80),
      email: String(d.email || user.email || ''),
      targetStream: String(d.targetStream || 'Board Exam Mastery').slice(0, 80),
      watchedVideoIds: Array.isArray(d.watchedVideoIds) ? d.watchedVideoIds.slice(0, 200) : [],
      watchMinutes: Number(d.watchMinutes || 0),
      focusMinutes: Number(d.focusMinutes || 0),
      aiQueriesUsed: Number(d.aiQueriesUsed || 0),
      freeQueryLimit: Number(d.freeQueryLimit || DEFAULT_FREE_QUERY_LIMIT),
      isProUnlocked: Boolean(d.isProUnlocked),
      quizzesCompleted: Number(d.quizzesCompleted || 0),
      quizTotalCorrect: Number(d.quizTotalCorrect || 0),
      quizTotalQuestions: Number(d.quizTotalQuestions || 0),
      upiReferenceId: String(d.upiReferenceId || ''),
    };
  }

  const safeName = (user.displayName || user.email?.split('@')[0] || 'Class 10 Scholar').slice(0, 80);
  const safeEmail = (user.email || 'student@studyverse.app').slice(0, 120);
  const safeWatched = localWatchedIds.slice(0, 200);
  const safeWatchMins = Math.max(0, Math.min(100000, Math.round(localWatchMinutes)));
  const safeFocusMins = Math.max(0, Math.min(100000, Math.round(localFocusMinutes)));

  const rank = computeConanRank({
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    quizzesCompleted: 0,
    quizTotalCorrect: 0,
    quizTotalQuestions: 0,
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
    quizzesCompleted: 0,
    quizAccuracy: rank.quizAccuracy,
    rankScore: rank.rankScore,
    rankTier: rank.rankTier,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  return {
    uid: user.uid,
    displayName: safeName,
    email: safeEmail,
    targetStream: 'Board Exam Mastery',
    watchedVideoIds: safeWatched,
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    aiQueriesUsed: 0,
    freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
    isProUnlocked: false,
    quizzesCompleted: 0,
    quizTotalCorrect: 0,
    quizTotalQuestions: 0,
    upiReferenceId: '',
  };
}

export async function syncStudyProgressToCloud(params: {
  uid: string;
  displayName: string;
  targetStream: string;
  watchedVideoIds: string[];
  watchMinutes: number;
  focusMinutes: number;
  quizzesCompleted: number;
  quizTotalCorrect: number;
  quizTotalQuestions: number;
}): Promise<void> {
  const safeName = params.displayName.trim().slice(0, 80) || 'Class 10 Scholar';
  const safeStream = params.targetStream.trim().slice(0, 80) || 'Board Exam Mastery';
  const safeWatched = params.watchedVideoIds.slice(0, 200);
  const safeWatchMins = Math.max(0, Math.min(100000, Math.round(params.watchMinutes)));
  const safeFocusMins = Math.max(0, Math.min(100000, Math.round(params.focusMinutes)));

  const rank = computeConanRank({
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    quizzesCompleted: params.quizzesCompleted,
    quizTotalCorrect: params.quizTotalCorrect,
    quizTotalQuestions: params.quizTotalQuestions,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', params.uid), {
    displayName: safeName,
    targetStream: safeStream,
    watchedVideoIds: safeWatched,
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'leaderboard_entries', params.uid), {
    uid: params.uid,
    displayName: safeName.slice(0, 60),
    targetStream: safeStream,
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    quizzesCompleted: params.quizzesCompleted,
    quizAccuracy: rank.quizAccuracy,
    rankScore: rank.rankScore,
    rankTier: rank.rankTier,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
  }
}

export async function incrementAiQueryCount(uid: string, nextCount: number): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      aiQueriesUsed: nextCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordQuizResultToCloud(params: {
  uid: string;
  displayName: string;
  targetStream: string;
  watchMinutes: number;
  focusMinutes: number;
  prevQuizzesCompleted: number;
  prevTotalCorrect: number;
  prevTotalQuestions: number;
  subjectId: SubjectId;
  chapterId: string;
  chapterTitle: string;
  score: number;
  totalQuestions: number;
  fromWatchedTopic: boolean;
}): Promise<{
  quizzesCompleted: number;
  quizTotalCorrect: number;
  quizTotalQuestions: number;
}> {
  const nextQuizzesCompleted = params.prevQuizzesCompleted + 1;
  const nextCorrect = params.prevTotalCorrect + params.score;
  const nextTotalQ = params.prevTotalQuestions + params.totalQuestions;
  const accuracyPercent = Math.round((params.score / Math.max(1, params.totalQuestions)) * 100);
  const attemptId = `quiz_${params.uid.slice(0, 12)}_${Date.now()}`;

  const rank = computeConanRank({
    watchMinutes: params.watchMinutes,
    focusMinutes: params.focusMinutes,
    quizzesCompleted: nextQuizzesCompleted,
    quizTotalCorrect: nextCorrect,
    quizTotalQuestions: nextTotalQ,
  });

  const batch = writeBatch(db);
  batch.set(doc(db, 'quiz_attempts', attemptId), {
    attemptId,
    userId: params.uid,
    subjectId: params.subjectId,
    chapterId: params.chapterId.slice(0, 80),
    chapterTitle: params.chapterTitle.slice(0, 140),
    score: params.score,
    totalQuestions: params.totalQuestions,
    accuracyPercent,
    fromWatchedTopic: params.fromWatchedTopic,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.uid), {
    quizzesCompleted: nextQuizzesCompleted,
    quizTotalCorrect: nextCorrect,
    quizTotalQuestions: nextTotalQ,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'leaderboard_entries', params.uid), {
    uid: params.uid,
    displayName: params.displayName.trim().slice(0, 60) || 'Class 10 Scholar',
    targetStream: params.targetStream.trim().slice(0, 80) || 'Board Exam Mastery',
    watchMinutes: Math.max(0, Math.round(params.watchMinutes)),
    focusMinutes: Math.max(0, Math.round(params.focusMinutes)),
    quizzesCompleted: nextQuizzesCompleted,
    quizAccuracy: rank.quizAccuracy,
    rankScore: rank.rankScore,
    rankTier: rank.rankTier,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `quiz_attempts/${attemptId}`);
  }

  return {
    quizzesCompleted: nextQuizzesCompleted,
    quizTotalCorrect: nextCorrect,
    quizTotalQuestions: nextTotalQ,
  };
}

export async function fetchQuizAttemptsForUser(uid: string): Promise<QuizAttemptRecord[]> {
  const path = 'quiz_attempts';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as QuizAttemptRecord)
      .sort((a, b) => String(b.attemptId).localeCompare(String(a.attemptId)))
      .slice(0, 15);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard_entries';
  try {
    const q = query(
      collection(db, path),
      where('rankScore', '>=', 0),
      orderBy('rankScore', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitUpiPaymentUnlock(params: {
  uid: string;
  upiNumber: string;
  utrReference: string;
  amountInr: number;
}): Promise<string> {
  const cleanUtr = params.utrReference.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32);
  if (cleanUtr.length < 8) {
    throw new Error('Please enter a valid 8 to 32 character UPI Transaction / UTR Reference.');
  }

  const submissionId = `upi_${params.uid.slice(0, 12)}_${Date.now()}`;
  const batch = writeBatch(db);

  batch.set(doc(db, 'payment_submissions', submissionId), {
    submissionId,
    userId: params.uid,
    upiNumber: params.upiNumber.slice(0, 60),
    utrReference: cleanUtr,
    amountInr: Math.max(1, Math.min(10000, Math.round(params.amountInr))),
    status: 'recorded',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.uid), {
    isProUnlocked: true,
    upiReferenceId: submissionId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payment_submissions/${submissionId}`);
  }

  return submissionId;
}

export async function fetchBillingConfig(): Promise<BillingConfig | null> {
  const envNumber = (import.meta.env.VITE_OWNER_UPI_NUMBER as string | undefined) || '';
  const envUpiId = (import.meta.env.VITE_OWNER_UPI_ID as string | undefined) || '';

  if (auth.currentUser) {
    const path = 'app_config/billing';
    try {
      const snap = await getDoc(doc(db, 'app_config', 'billing'));
      if (snap.exists()) {
        const d = snap.data();
        return {
          upiNumber: String(d.upiNumber || envNumber),
          upiId: String(d.upiId || envUpiId),
          merchantName: String(d.merchantName || 'STUDYVERSE Class 10'),
          amountInr: Number(d.amountInr || 99),
          freeQueryLimit: Number(d.freeQueryLimit || DEFAULT_FREE_QUERY_LIMIT),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (envNumber || envUpiId) {
    return {
      upiNumber: envNumber || envUpiId,
      upiId: envUpiId || `${envNumber}@upi`,
      merchantName: 'STUDYVERSE Class 10',
      amountInr: 99,
      freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
    };
  }

  return null;
}

export async function saveOwnerBillingConfig(config: BillingConfig): Promise<void> {
  const path = 'app_config/billing';
  try {
    await setDoc(doc(db, 'app_config', 'billing'), {
      upiNumber: config.upiNumber.trim().slice(0, 40),
      upiId: config.upiId.trim().slice(0, 80),
      merchantName: config.merchantName.trim().slice(0, 60) || 'STUDYVERSE Class 10',
      amountInr: Math.max(1, Math.min(5000, Math.round(config.amountInr))),
      freeQueryLimit: Math.max(1, Math.min(50, Math.round(config.freeQueryLimit))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

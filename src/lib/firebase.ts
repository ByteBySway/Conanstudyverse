import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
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
  deleteDoc,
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
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { mergePyqPapers, OFFICIAL_CBSE_PYQ_CATALOG } from '../data/pyqCatalog';
import type {
  AgeCategory,
  ConsentCategory,
  ConsentHistoryEntry,
  ConsentPreferences,
  DataExportRequestRecord,
  DeletionRequestRecord,
  LeaderboardEntry,
  ParentalConsentRecord,
  ParentalConsentStatus,
  PyqPaperRecord,
  PyqSubjectSlug,
  SecurityIncidentNotice,
  SubjectId,
  UserCloudProgress,
} from '../types/studyverse';
import { setAnalyticsConsent } from './analytics';
import {
  dedupeInflight,
  getCachedValue,
  invalidateCacheKey,
  setCachedValue,
} from './cache';
import { DPDP_POLICY_VERSION } from './legalConfig';
import { computeAvgFocusHours, computeFocusXp, computeStudyRank } from './ranking';

const PROFILE_CACHE_PREFIX = 'sv_profile_v1_';
const LEADERBOARD_CACHE_KEY = 'sv_leaderboard_v1';
const PYQ_CACHE_KEY = 'sv_pyq_catalog_v1';
const PROFILE_TTL_MS = 10 * 60 * 1000;
const LEADERBOARD_TTL_MS = 45 * 1000;
const PYQ_TTL_MS = 3 * 60 * 1000;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';
export const LEADERBOARD_UPDATED_EVENT = 'studyverse:leaderboard-updated';

interface PendingSignupMeta {
  name: string;
  username?: string;
  classLevel?: string;
  board?: string;
  targetStream: string;
  ageCategory: AgeCategory;
  parentEmail: string;
  consentPrefs: ConsentPreferences;
}

const lastSyncedSignatures = new Map<string, string>();
const pendingSignupByEmail = new Map<string, PendingSignupMeta>();
const pendingEconomyBootstrapByUid = new Map<
  string,
  { fullName: string; username: string; classLevel: string; board: string; ageCategory: AgeCategory }
>();

export function popPendingEconomyBootstrap(uid: string) {
  const val = pendingEconomyBootstrapByUid.get(uid);
  if (val) pendingEconomyBootstrapByUid.delete(uid);
  return val || null;
}

export async function resendCurrentUserVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('Please sign in first.');
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUserAuth(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await auth.currentUser.reload();
  return Boolean(auth.currentUser.emailVerified);
}

export function readCachedCloudProfile(uid: string): UserCloudProgress | null {
  return getCachedValue<UserCloudProgress>(`${PROFILE_CACHE_PREFIX}${uid}`, 'local');
}

function writeCachedCloudProfile(profile: UserCloudProgress): void {
  setCachedValue(`${PROFILE_CACHE_PREFIX}${profile.uid}`, profile, PROFILE_TTL_MS, 'local');
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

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

export function isFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes("backend didn't respond") ||
    msg.includes('unavailable') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch')
  );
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
    return 'Permission check blocked this action. Please sign in with a verified account and retry.';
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
  const upperMsg = msg.toUpperCase();

  if (
    code === 'auth/operation-not-allowed' ||
    upperMsg.includes('PASSWORD_LOGIN_DISABLED') ||
    upperMsg.includes('OPERATION_NOT_ALLOWED')
  ) {
    return 'Email/Password login is disabled in Firebase Console right now (PASSWORD_LOGIN_DISABLED). Use "Continue with Google" above for instant 1-click Sign Up / Log In, or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Incorrect email or password. Please double-check your credentials and try again.';
  }
  if (code === 'auth/user-not-found') {
    return 'No StudyVerse account exists with this email. Switch to Sign Up or use Continue with Google.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Log In or use Continue with Google.';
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
  if (code === 'auth/requires-recent-login') {
    return 'For security, please log out and log back in briefly before deleting your account.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute before trying again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Firebase Auth. Check your internet connection and retry.';
  }
  if (code === 'auth/popup-blocked' || upperMsg.includes('POPUP_BLOCKED')) {
    return 'Google Sign-In popup was blocked by the browser or preview frame. Allow popups or open StudyVerse in a new browser tab to sign in cleanly.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google Sign-In popup was closed before completing login. Click Continue with Google to retry.';
  }
  if (code === 'auth/unauthorized-domain' || upperMsg.includes('UNAUTHORIZED_DOMAIN')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized in Firebase Auth yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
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
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore backend unreachable right now; continuing with local cache.');
    }
  }
}
void testConnection();

export function subscribeToAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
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
  username?: string;
  classLevel?: string;
  board?: string;
  email: string;
  password: string;
  targetStream?: string;
  ageCategory: AgeCategory;
  parentEmail?: string;
  consentPrefs: ConsentPreferences;
}): Promise<User> {
  const trimmedName = params.name.trim().slice(0, 80);
  const safeUsername = (params.username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
  const safeClassLevel = params.classLevel || 'Class 10';
  const safeBoard = params.board || 'CBSE';
  const normalizedEmail = params.email.trim().toLowerCase();
  const safeStream =
    (params.targetStream || `${safeClassLevel} · ${safeBoard}`).trim().slice(0, 80) || 'Board Exam Mastery';
  const normalizedParentEmail = (params.parentEmail || '').trim().toLowerCase().slice(0, 120);

  if (trimmedName.length < 2) {
    throw new Error('Please enter your full name (at least 2 characters).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  if (!params.consentPrefs.essentialAccount || !params.consentPrefs.cloudSync) {
    throw new Error(
      'Please review and check the explicit Privacy & Account Data Sync consent box before creating an account.',
    );
  }
  if (params.ageCategory === 'under_18') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedParentEmail)) {
      throw new Error(
        'Students under 18 must provide a Parent or Guardian email address for Verifiable Parental Consent.',
      );
    }
    if (normalizedParentEmail === normalizedEmail) {
      throw new Error(
        'Parent / Guardian email must belong to an adult guardian, not the student account email.',
      );
    }
  }

  // Under India DPDP Child Protection: never enable marketing or targeted profiling for under-18
  const safeConsentPrefs: ConsentPreferences = {
    essentialAccount: true,
    cloudSync: Boolean(params.consentPrefs.cloudSync),
    analyticsMeasurement: Boolean(params.consentPrefs.analyticsMeasurement),
    marketingUpdates:
      params.ageCategory === 'under_18' ? false : Boolean(params.consentPrefs.marketingUpdates),
    updatedAt: new Date().toISOString(),
  };

  setAnalyticsConsent(safeConsentPrefs.analyticsMeasurement);

  pendingSignupByEmail.set(normalizedEmail, {
    name: trimmedName,
    username: safeUsername,
    classLevel: safeClassLevel,
    board: safeBoard,
    targetStream: safeStream,
    ageCategory: params.ageCategory,
    parentEmail: params.ageCategory === 'under_18' ? normalizedParentEmail : '',
    consentPrefs: safeConsentPrefs,
  });

  try {
    const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, params.password);
    pendingEconomyBootstrapByUid.set(cred.user.uid, {
      fullName: trimmedName,
      username: safeUsername,
      classLevel: safeClassLevel,
      board: safeBoard,
      ageCategory: params.ageCategory,
    });
    try {
      await updateProfile(cred.user, { displayName: trimmedName });
    } catch {
      // Non-fatal; Firestore profile stores trimmedName authoritatively
    }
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

function buildDefaultConsentPrefs(): ConsentPreferences {
  return {
    essentialAccount: true,
    cloudSync: true,
    analyticsMeasurement: true,
    marketingUpdates: false,
    updatedAt: new Date().toISOString(),
  };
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
      if (isFirestoreOfflineError(error)) {
        const cached = readCachedCloudProfile(user.uid);
        if (cached) {
          console.warn('Firestore offline during profile load; using cached cloud profile.');
          return cached;
        }
        const safeName =
          (
            resolvedOverrideName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Class 10 Scholar'
          )
            .trim()
            .slice(0, 80) || 'Class 10 Scholar';
        const safeStream =
          (resolvedOverrideStream || 'Board Exam Mastery').trim().slice(0, 80) ||
          'Board Exam Mastery';
        const safeFocusMins = Math.max(0, Math.min(100000, Math.round(localFocusMinutes)));
        const safeFocusSessions = Math.max(
          safeFocusMins > 0 ? 1 : 0,
          Math.min(100000, Math.round(localFocusSessions)),
        );
        console.warn('Firestore offline during profile load; operating with local profile state.');
        return {
          uid: user.uid,
          displayName: safeName,
          email: (user.email || 'student@studyverse.app').slice(0, 120),
          targetStream: safeStream,
          watchedVideoIds: localWatchedIds.slice(0, 200),
          watchMinutes: Math.max(0, Math.min(100000, Math.round(localWatchMinutes))),
          focusMinutes: safeFocusMins,
          focusSessions: safeFocusSessions,
          focusXp: computeFocusXp(safeFocusMins),
          penaltyXp: 0,
          aiQueriesUsed: 0,
          freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
          isProUnlocked: false,
          quizzesCompleted: 0,
          quizTotalCorrect: 0,
          quizTotalQuestions: 0,
          upiReferenceId: '',
          ageCategory: pendingMeta?.ageCategory || 'under_18',
          parentalConsentStatus:
            pendingMeta?.ageCategory === 'under_18' && pendingMeta?.parentEmail
              ? 'pending'
              : 'not_required',
          parentEmail: pendingMeta?.parentEmail || undefined,
          consentPrefs: pendingMeta?.consentPrefs || buildDefaultConsentPrefs(),
          privacyPolicyVersion: DPDP_POLICY_VERSION,
        };
      }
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
      const consentPrefs: ConsentPreferences = d.consentPrefs
        ? {
            essentialAccount: Boolean(d.consentPrefs.essentialAccount),
            cloudSync: Boolean(d.consentPrefs.cloudSync),
            analyticsMeasurement: Boolean(d.consentPrefs.analyticsMeasurement),
            marketingUpdates: Boolean(d.consentPrefs.marketingUpdates),
            updatedAt: d.consentPrefs.updatedAt ? String(d.consentPrefs.updatedAt) : undefined,
          }
        : buildDefaultConsentPrefs();

      setAnalyticsConsent(consentPrefs.analyticsMeasurement);

      const penaltyXp = Math.max(0, Number(d.penaltyXp || 0));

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
        penaltyXp,
        aiQueriesUsed: Number(d.aiQueriesUsed || 0),
        freeQueryLimit: Number(d.freeQueryLimit || DEFAULT_FREE_QUERY_LIMIT),
        isProUnlocked: Boolean(d.isProUnlocked),
        quizzesCompleted: Number(d.quizzesCompleted || 0),
        quizTotalCorrect: Number(d.quizTotalCorrect || 0),
        quizTotalQuestions: Number(d.quizTotalQuestions || 0),
        upiReferenceId: String(d.upiReferenceId || ''),
        ageCategory: (d.ageCategory as AgeCategory) || undefined,
        parentalConsentStatus: (d.parentalConsentStatus as ParentalConsentStatus) || 'not_required',
        parentEmail: d.parentEmail ? String(d.parentEmail) : undefined,
        consentPrefs,
        privacyPolicyVersion: d.privacyPolicyVersion ? String(d.privacyPolicyVersion) : DPDP_POLICY_VERSION,
      };

      const existingQuizzesCompleted = Number(d.quizzesCompleted || 0);
      const existingQuizTotalCorrect = Number(d.quizTotalCorrect || 0);
      const existingQuizTotalQuestions = Number(d.quizTotalQuestions || 0);

      // Guarantee existing registered user has a matching leaderboard entry
      try {
        const lbSnap = await getDoc(leaderboardRef);
        if (!lbSnap.exists()) {
          const rank = computeStudyRank({
            watchMinutes: watchMins,
            focusMinutes: mins,
            focusXp,
            penaltyXp,
            quizzesCompleted: existingQuizzesCompleted,
            quizTotalCorrect: existingQuizTotalCorrect,
            quizTotalQuestions: existingQuizTotalQuestions,
          });
          await setDoc(leaderboardRef, {
            uid: user.uid,
            displayName: displayName.slice(0, 60),
            targetStream,
            watchMinutes: watchMins,
            focusMinutes: mins,
            focusSessions: sessions,
            focusXp,
            penaltyXp,
            avgFocusHours: computeAvgFocusHours(mins, sessions),
            quizzesCompleted: existingQuizzesCompleted,
            quizAccuracy: rank.quizAccuracy,
            rankScore: rank.rankScore,
            rankTier: rank.rankTier,
            updatedAt: serverTimestamp(),
          });
          invalidateCacheKey(LEADERBOARD_CACHE_KEY);
        }
      } catch {
        // Non-fatal
      }

      writeCachedCloudProfile(hydrated);
      return hydrated;
    }

    const safeName =
      (
        resolvedOverrideName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Class 10 Scholar'
      )
        .trim()
        .slice(0, 80) || 'Class 10 Scholar';
    const safeEmail = (user.email || 'student@studyverse.app').slice(0, 120);
    const safeStream =
      (resolvedOverrideStream || 'Board Exam Mastery').trim().slice(0, 80) || 'Board Exam Mastery';
    const ageCategory: AgeCategory = pendingMeta?.ageCategory || 'under_18';
    const parentEmail = pendingMeta?.parentEmail || '';
    const parentalConsentStatus: ParentalConsentStatus =
      ageCategory === 'under_18' && parentEmail ? 'pending' : 'not_required';
    const consentPrefs: ConsentPreferences =
      pendingMeta?.consentPrefs || buildDefaultConsentPrefs();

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
      penaltyXp: 0,
      aiQueriesUsed: 0,
      freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
      isProUnlocked: false,
      quizzesCompleted: 0,
      quizTotalCorrect: 0,
      quizTotalQuestions: 0,
      upiReferenceId: '',
      ageCategory,
      parentalConsentStatus,
      parentEmail,
      consentPrefs,
      privacyPolicyVersion: DPDP_POLICY_VERSION,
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
      penaltyXp: 0,
      avgFocusHours,
      quizzesCompleted: 0,
      quizAccuracy: 0,
      rankScore: rank.rankScore,
      rankTier: rank.rankTier,
      updatedAt: serverTimestamp(),
    });

    const nowIso = new Date().toISOString();
    const initialCategories: Array<{ category: ConsentCategory; granted: boolean }> = [
      { category: 'essential_account', granted: consentPrefs.essentialAccount },
      { category: 'cloud_sync', granted: consentPrefs.cloudSync },
      { category: 'analytics_measurement', granted: consentPrefs.analyticsMeasurement },
      { category: 'marketing_updates', granted: consentPrefs.marketingUpdates },
    ];
    initialCategories.forEach(({ category, granted }) => {
      const logId = `signup_${category}_${Date.now()}`;
      batch.set(doc(db, 'users', user.uid, 'consent_logs', logId), {
        id: logId,
        category,
        granted,
        source: 'signup',
        policyVersion: DPDP_POLICY_VERSION,
        timestampIso: nowIso,
        createdAt: serverTimestamp(),
      });
    });

    if (ageCategory === 'under_18' && parentEmail) {
      batch.set(doc(db, 'parental_consents', user.uid), {
        consentId: user.uid,
        childUid: user.uid,
        childDisplayName: safeName,
        parentEmail,
        parentConfirmedAdult: false,
        verificationMethod: 'adult_email_auth_match',
        status: 'pending',
        purposeSummary:
          'Cloud sync of Class 10 study progress, Focus Studio hours, and pseudonymous leaderboard display under India DPDP Child Protection safeguards (zero targeted ads).',
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }
      console.warn('Firestore offline during new profile write; local state retained for sync.');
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
      penaltyXp: 0,
      aiQueriesUsed: 0,
      freeQueryLimit: DEFAULT_FREE_QUERY_LIMIT,
      isProUnlocked: false,
      quizzesCompleted: 0,
      quizTotalCorrect: 0,
      quizTotalQuestions: 0,
      upiReferenceId: '',
      ageCategory,
      parentalConsentStatus,
      parentEmail: parentEmail || undefined,
      consentPrefs,
      privacyPolicyVersion: DPDP_POLICY_VERSION,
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
  quizzesCompleted?: number;
  quizTotalCorrect?: number;
  quizTotalQuestions?: number;
}): Promise<void> {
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

  const cachedProfile = readCachedCloudProfile(params.uid);
  const safePenaltyXp = Math.max(0, Math.min(500000, Math.round(cachedProfile?.penaltyXp ?? 0)));
  const safeQuizzesCompleted = Math.max(
    0,
    Math.min(10000, Math.round(params.quizzesCompleted ?? cachedProfile?.quizzesCompleted ?? 0)),
  );
  const safeQuizTotalCorrect = Math.max(
    0,
    Math.min(
      200000,
      Math.round(params.quizTotalCorrect ?? cachedProfile?.quizTotalCorrect ?? 0),
    ),
  );
  const safeQuizTotalQuestions = Math.max(
    safeQuizTotalCorrect,
    Math.min(
      200000,
      Math.round(params.quizTotalQuestions ?? cachedProfile?.quizTotalQuestions ?? 0),
    ),
  );

  const signature = `${safeName}|${safeStream}|${safeWatchMins}|${safeFocusMins}|${safeFocusSessions}|${safeFocusXp}|${safePenaltyXp}|${safeQuizzesCompleted}|${safeQuizTotalCorrect}|${safeQuizTotalQuestions}|${safeWatched.join(',')}`;
  if (lastSyncedSignatures.get(params.uid) === signature) {
    return;
  }

  const rank = computeStudyRank({
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    focusXp: safeFocusXp,
    penaltyXp: safePenaltyXp,
    quizzesCompleted: safeQuizzesCompleted,
    quizTotalCorrect: safeQuizTotalCorrect,
    quizTotalQuestions: safeQuizTotalQuestions,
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
    penaltyXp: safePenaltyXp,
    avgFocusHours,
    quizzesCompleted: safeQuizzesCompleted,
    quizAccuracy: rank.quizAccuracy,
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
    if (isFirestoreOfflineError(error)) {
      console.warn('Study progress cloud sync deferred while Firestore is offline.');
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
  }
}

export async function recordQuizAttemptToCloud(params: {
  uid: string;
  displayName: string;
  targetStream: string;
  watchMinutes: number;
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
  subjectId: SubjectId;
  chapterId: string;
  chapterTitle: string;
  sessionScore: number;
  sessionQuestions: number;
  totalUniqueCorrect: number;
  totalQuestionsAttempted: number;
  fromWatchedTopic?: boolean;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== params.uid) {
    return;
  }

  const userRef = doc(db, 'users', params.uid);
  const leaderboardRef = doc(db, 'leaderboard_entries', params.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Quiz attempt cloud sync deferred while Firestore is offline.');
      return;
    }
    handleFirestoreError(error, OperationType.GET, `users/${params.uid}`);
  }

  if (!existingSnap.exists()) {
    return;
  }

  const d = existingSnap.data();
  const prevCompleted = Math.max(0, Number(d.quizzesCompleted || 0));
  const prevCorrect = Math.max(0, Number(d.quizTotalCorrect || 0));
  const prevQuestions = Math.max(0, Number(d.quizTotalQuestions || 0));
  const safePenaltyXp = Math.max(0, Math.min(500000, Number(d.penaltyXp || 0)));

  const safeSessionQuestions = Math.max(1, Math.min(20, Math.round(params.sessionQuestions)));
  const safeSessionScore = Math.max(0, Math.min(safeSessionQuestions, Math.round(params.sessionScore)));

  const nextCompleted = Math.min(10000, prevCompleted + 1);
  const nextCorrect = Math.min(200000, Math.max(prevCorrect, Math.round(params.totalUniqueCorrect)));
  const nextQuestions = Math.min(
    200000,
    Math.max(prevQuestions + safeSessionQuestions, Math.round(params.totalQuestionsAttempted), nextCorrect),
  );

  const safeName = params.displayName.trim().slice(0, 60) || 'Class 10 Scholar';
  const safeStream = params.targetStream.trim().slice(0, 80) || 'Board Exam Mastery';
  const safeWatchMins = Math.max(0, Math.min(100000, Math.round(params.watchMinutes)));
  const safeFocusMins = Math.max(0, Math.min(100000, Math.round(params.focusMinutes)));
  const safeFocusSessions = Math.max(
    safeFocusMins > 0 ? 1 : 0,
    Math.min(100000, Math.round(params.focusSessions)),
  );
  const safeFocusXp = Math.max(0, Math.min(100000, Math.round(params.focusXp)));
  const avgFocusHours = computeAvgFocusHours(safeFocusMins, safeFocusSessions);

  const rank = computeStudyRank({
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    focusXp: safeFocusXp,
    penaltyXp: safePenaltyXp,
    quizzesCompleted: nextCompleted,
    quizTotalCorrect: nextCorrect,
    quizTotalQuestions: nextQuestions,
  });

  const batch = writeBatch(db);
  batch.update(userRef, {
    quizzesCompleted: nextCompleted,
    quizTotalCorrect: nextCorrect,
    quizTotalQuestions: nextQuestions,
    updatedAt: serverTimestamp(),
  });

  batch.set(leaderboardRef, {
    uid: params.uid,
    displayName: safeName,
    targetStream: safeStream,
    watchMinutes: safeWatchMins,
    focusMinutes: safeFocusMins,
    focusSessions: safeFocusSessions,
    focusXp: safeFocusXp,
    penaltyXp: safePenaltyXp,
    avgFocusHours,
    quizzesCompleted: nextCompleted,
    quizAccuracy: rank.quizAccuracy,
    rankScore: rank.rankScore,
    rankTier: rank.rankTier,
    updatedAt: serverTimestamp(),
  });

  if (currentUser.emailVerified) {
    const attemptId = `q_${params.chapterId}_${Date.now()}`
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 120);
    batch.set(doc(db, 'quiz_attempts', attemptId), {
      attemptId,
      userId: params.uid,
      subjectId: params.subjectId,
      chapterId: params.chapterId.slice(0, 80),
      chapterTitle: params.chapterTitle.trim().slice(0, 140) || params.chapterId,
      score: safeSessionScore,
      totalQuestions: safeSessionQuestions,
      accuracyPercent: Math.min(100, Math.round((safeSessionScore / safeSessionQuestions) * 100)),
      fromWatchedTopic: Boolean(params.fromWatchedTopic),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    const cached = readCachedCloudProfile(params.uid);
    if (cached) {
      writeCachedCloudProfile({
        ...cached,
        quizzesCompleted: nextCompleted,
        quizTotalCorrect: nextCorrect,
        quizTotalQuestions: nextQuestions,
      });
    }
    invalidateCacheKey(LEADERBOARD_CACHE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LEADERBOARD_UPDATED_EVENT));
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Quiz attempt cloud commit deferred while Firestore is offline.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function applyStudyVerseExpPenalty(uid: string, amount = 5): Promise<number> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    return 0;
  }

  const penaltyStep = Math.max(1, Math.min(5, Math.round(amount)));
  const userRef = doc(db, 'users', uid);
  const leaderboardRef = doc(db, 'leaderboard_entries', uid);
  const cached = readCachedCloudProfile(uid);

  let nextPenaltyXp = Math.min(500000, Math.max(0, Number(cached?.penaltyXp || 0)) + penaltyStep);

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      return nextPenaltyXp;
    }
    const d = userSnap.data();
    const prevPenalty = Math.max(0, Number(d.penaltyXp || 0));
    nextPenaltyXp = Math.min(500000, prevPenalty + penaltyStep);

    const watchMins = Math.max(0, Number(d.watchMinutes || 0));
    const focusMins = Math.max(0, Number(d.focusMinutes || 0));
    const focusSessions = Math.max(focusMins > 0 ? 1 : 0, Number(d.focusSessions || 0));
    const focusXp = Number(d.focusXp ?? computeFocusXp(focusMins));
    const quizzesCompleted = Math.max(0, Number(d.quizzesCompleted || 0));
    const quizTotalCorrect = Math.max(0, Number(d.quizTotalCorrect || 0));
    const quizTotalQuestions = Math.max(quizTotalCorrect, Number(d.quizTotalQuestions || 0));
    const safeName = String(d.displayName || currentUser.displayName || 'Class 10 Scholar').slice(0, 60);
    const safeStream = String(d.targetStream || 'Board Exam Mastery').slice(0, 80);

    const rank = computeStudyRank({
      watchMinutes: watchMins,
      focusMinutes: focusMins,
      focusXp,
      penaltyXp: nextPenaltyXp,
      quizzesCompleted,
      quizTotalCorrect,
      quizTotalQuestions,
    });

    const batch = writeBatch(db);
    batch.update(userRef, {
      penaltyXp: nextPenaltyXp,
      updatedAt: serverTimestamp(),
    });
    batch.set(leaderboardRef, {
      uid,
      displayName: safeName,
      targetStream: safeStream,
      watchMinutes: watchMins,
      focusMinutes: focusMins,
      focusSessions,
      focusXp,
      penaltyXp: nextPenaltyXp,
      avgFocusHours: computeAvgFocusHours(focusMins, focusSessions),
      quizzesCompleted,
      quizAccuracy: rank.quizAccuracy,
      rankScore: rank.rankScore,
      rankTier: rank.rankTier,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    lastSyncedSignatures.delete(uid);

    if (cached) {
      writeCachedCloudProfile({
        ...cached,
        penaltyXp: nextPenaltyXp,
      });
    }
    invalidateCacheKey(LEADERBOARD_CACHE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LEADERBOARD_UPDATED_EVENT));
    }
    return nextPenaltyXp;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      if (cached) {
        writeCachedCloudProfile({ ...cached, penaltyXp: nextPenaltyXp });
      }
      return nextPenaltyXp;
    }
    console.warn('Could not persist StudyVerse EXP penalty:', error);
    return nextPenaltyXp;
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
      if (isFirestoreOfflineError(error)) {
        console.warn('Leaderboard fetch skipped while Firestore is offline.');
        return getCachedValue<LeaderboardEntry[]>(LEADERBOARD_CACHE_KEY, 'session') || [];
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  });
}

// ================= 10 YEARS PYQ BANK (FIRESTORE + STORAGE) =================

export async function fetchPublishedPyqPapers(forceRefresh = false): Promise<PyqPaperRecord[]> {
  if (!forceRefresh) {
    const cached = getCachedValue<PyqPaperRecord[]>(PYQ_CACHE_KEY, 'session');
    if (cached) return cached;
  }

  return dedupeInflight('pyq:published', async () => {
    try {
      const q = query(
        collection(db, 'pyqPapers'),
        where('isPublished', '==', true),
        where('isVerified', '==', true),
      );
      const snap = await getDocs(q);
      const firestoreRows = snap.docs.map((d) => d.data() as PyqPaperRecord);
      const merged = mergePyqPapers(firestoreRows);
      setCachedValue(PYQ_CACHE_KEY, merged, PYQ_TTL_MS, 'session');
      return merged;
    } catch {
      // Fall back gracefully to verified official CBSE baseline catalog if network/offline
      return OFFICIAL_CBSE_PYQ_CATALOG;
    }
  });
}

export async function fetchAllPyqPapersForAdmin(): Promise<PyqPaperRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'pyqPapers'));
    const firestoreRows = snap.docs.map((d) => d.data() as PyqPaperRecord);
    const mergedMap = new Map<string, PyqPaperRecord>();
    OFFICIAL_CBSE_PYQ_CATALOG.forEach((p) => mergedMap.set(p.id, p));
    firestoreRows.forEach((p) => mergedMap.set(p.id, p));
    return Array.from(mergedMap.values()).sort((a, b) => b.year - a.year);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'pyqPapers');
  }
}

export async function savePyqPaper(paper: PyqPaperRecord): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in as a verified StudyVerse Admin to manage PYQ papers.');
  }
  const cleanId = paper.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (!cleanId) throw new Error('Invalid paper ID.');

  const payload: Record<string, unknown> = {
    id: cleanId,
    subject: paper.subject,
    subjectSlug: paper.subjectSlug,
    class: 10,
    year: Math.round(paper.year),
    examinationType: paper.examinationType,
    paperSet: paper.paperSet.trim().slice(0, 120),
    mathematicsType: paper.subjectSlug === 'mathematics' ? paper.mathematicsType || null : null,
    downloadType: paper.downloadType,
    downloadUrl: paper.downloadUrl.trim().slice(0, 1000),
    sourceUrl: paper.sourceUrl.trim().slice(0, 1000),
    sourceAttribution: paper.sourceAttribution.trim().slice(0, 200),
    fileSize: paper.fileSize.trim().slice(0, 40),
    isVerified: Boolean(paper.isVerified),
    isPublished: Boolean(paper.isPublished),
    createdAt: paper.createdAt || new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };

  if (paper.markingSchemeUrl?.trim()) {
    payload.markingSchemeUrl = paper.markingSchemeUrl.trim().slice(0, 1000);
  }
  if (paper.storagePath?.trim()) {
    payload.storagePath = paper.storagePath.trim().slice(0, 300);
  }

  try {
    await setDoc(doc(db, 'pyqPapers', cleanId), payload);
    invalidateCacheKey(PYQ_CACHE_KEY);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pyqPapers/${cleanId}`);
  }
}

export async function deletePyqPaper(paperId: string, storagePath?: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in as a verified Admin to delete PYQ papers.');
  }
  try {
    await deleteDoc(doc(db, 'pyqPapers', paperId));
    if (storagePath) {
      await deleteObject(storageRef(storage, storagePath)).catch(() => {});
    }
    invalidateCacheKey(PYQ_CACHE_KEY);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pyqPapers/${paperId}`);
  }
}

export async function uploadAuthorizedPyqPdf(
  file: File,
  subjectSlug: PyqSubjectSlug,
  paperId: string,
  onProgress?: (percent: number) => void,
): Promise<{ downloadUrl: string; storagePath: string; fileSize: string }> {
  if (!auth.currentUser) {
    throw new Error('Admin sign-in is required before uploading PDFs.');
  }
  if (file.type !== 'application/pdf') {
    throw new Error('Only verified PDF files (.pdf) are allowed.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('PDF exceeds maximum 25 MB limit.');
  }

  const safeId = paperId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
  const path = `pyq_papers/${subjectSlug}/${safeId}_${Date.now()}.pdf`;
  const fileRef = storageRef(storage, path);

  const task = uploadBytesResumable(fileRef, file, {
    contentType: 'application/pdf',
    customMetadata: {
      uploadedByUid: auth.currentUser.uid,
      subjectSlug,
    },
  });

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      () => resolve(),
    );
  });

  const downloadUrl = await getDownloadURL(task.snapshot.ref);
  const sizeLabel =
    file.size >= 1048576
      ? `${(file.size / 1048576).toFixed(1)} MB PDF`
      : `${Math.max(1, Math.round(file.size / 1024))} KB PDF`;

  return {
    downloadUrl,
    storagePath: path,
    fileSize: sizeLabel,
  };
}

// ================= DPDP PRIVACY, CONSENT & PARENTAL WORKFLOWS =================

export async function updateConsentPreference(params: {
  uid: string;
  nextPrefs: ConsentPreferences;
  changedCategory: ConsentCategory;
  granted: boolean;
  source?: 'privacy_center' | 'parental_consent';
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    throw new Error('Please sign in to manage your consent preferences.');
  }

  setAnalyticsConsent(params.nextPrefs.analyticsMeasurement);
  const nowIso = new Date().toISOString();
  const logId = `${params.changedCategory}_${Date.now()}`;

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', params.uid), {
    consentPrefs: {
      ...params.nextPrefs,
      updatedAt: nowIso,
    },
    privacyPolicyVersion: DPDP_POLICY_VERSION,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', params.uid, 'consent_logs', logId), {
    id: logId,
    category: params.changedCategory,
    granted: params.granted,
    source: params.source || 'privacy_center',
    policyVersion: DPDP_POLICY_VERSION,
    timestampIso: nowIso,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    invalidateCacheKey(`${PROFILE_CACHE_PREFIX}${params.uid}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}/consent_logs/${logId}`);
  }
}

export async function fetchConsentHistory(uid: string): Promise<ConsentHistoryEntry[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return [];
  try {
    const q = query(
      collection(db, 'users', uid, 'consent_logs'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ConsentHistoryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/consent_logs`);
  }
}

export async function saveChildParentalConsentRequest(params: {
  childUid: string;
  childDisplayName: string;
  parentEmail: string;
}): Promise<ParentalConsentRecord> {
  if (!auth.currentUser || auth.currentUser.uid !== params.childUid) {
    throw new Error('Sign in with the student account to update parent contact details.');
  }
  const cleanParentEmail = params.parentEmail.trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanParentEmail)) {
    throw new Error('Please enter a valid Parent or Guardian email address.');
  }
  if (cleanParentEmail === (auth.currentUser.email || '').toLowerCase()) {
    throw new Error('Parent / Guardian email must differ from the student account email.');
  }

  const nowIso = new Date().toISOString();
  const ref = doc(db, 'parental_consents', params.childUid);
  const existing = await getDoc(ref);

  const record: ParentalConsentRecord = {
    consentId: params.childUid,
    childUid: params.childUid,
    childDisplayName: params.childDisplayName.trim().slice(0, 80) || 'Class 10 Scholar',
    parentEmail: cleanParentEmail,
    parentConfirmedAdult: false,
    verificationMethod: 'adult_email_auth_match',
    status: 'pending',
    purposeSummary:
      'Verifiable Parental Consent for Under-18 cloud progress sync & pseudonymous Leaderboard participation (zero targeted ads or marketing profiling).',
    createdAtIso: existing.exists() ? String(existing.data().createdAtIso || nowIso) : nowIso,
  };

  const batch = writeBatch(db);
  if (existing.exists()) {
    batch.update(ref, {
      parentEmail: cleanParentEmail,
      parentConfirmedAdult: false,
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(ref, {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'users', params.childUid), {
    ageCategory: 'under_18',
    parentEmail: cleanParentEmail,
    parentalConsentStatus: 'pending',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    invalidateCacheKey(`${PROFILE_CACHE_PREFIX}${params.childUid}`);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `parental_consents/${params.childUid}`);
  }
}

export async function fetchParentalConsentRecord(
  consentId: string,
): Promise<ParentalConsentRecord | null> {
  if (!auth.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, 'parental_consents', consentId));
    return snap.exists() ? (snap.data() as ParentalConsentRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `parental_consents/${consentId}`);
  }
}

export async function verifyOrRevokeParentalConsentAsParent(params: {
  consentId: string;
  action: 'verified' | 'revoked';
}): Promise<ParentalConsentRecord> {
  const parentUser = auth.currentUser;
  if (!parentUser || !parentUser.emailVerified) {
    throw new Error(
      'Verifiable Parental Consent requires signing in with a verified Google/Email adult account matching the registered Parent Email.',
    );
  }

  const ref = doc(db, 'parental_consents', params.consentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Parental consent request was not found.');
  }
  const existing = snap.data() as ParentalConsentRecord;
  if (parentUser.uid === existing.childUid) {
    throw new Error(
      'The student account cannot self-verify parental consent. Please sign out and sign in using the Parent/Guardian email account.',
    );
  }
  if ((parentUser.email || '').toLowerCase() !== existing.parentEmail.toLowerCase()) {
    throw new Error(
      `Signed-in email (${parentUser.email}) does not match the nominated Parent/Guardian email (${existing.parentEmail}).`,
    );
  }

  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(ref, {
    parentUid: parentUser.uid,
    parentConfirmedAdult: true,
    status: params.action,
    ...(params.action === 'verified' ? { verifiedAtIso: nowIso } : { revokedAtIso: nowIso }),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', existing.childUid), {
    parentalConsentStatus: params.action,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...existing,
      parentUid: parentUser.uid,
      parentConfirmedAdult: true,
      status: params.action,
      ...(params.action === 'verified' ? { verifiedAtIso: nowIso } : { revokedAtIso: nowIso }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parental_consents/${params.consentId}`);
  }
}

export async function exportMyStudyData(
  uid: string,
  localSnapshot: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sign in to export your personal study data.');
  }

  const [profileSnap, lbSnap, logsSnap, pcSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDoc(doc(db, 'leaderboard_entries', uid)),
    getDocs(query(collection(db, 'users', uid, 'consent_logs'), orderBy('createdAt', 'desc'), limit(50))),
    getDoc(doc(db, 'parental_consents', uid)).catch(() => null),
  ]);

  const exportedAtIso = new Date().toISOString();
  const reqId = `exp_${uid.slice(0, 12)}_${Date.now()}`;
  const sectionsIncluded = [
    'user_profile',
    'leaderboard_entry',
    'consent_history',
    'parental_consent',
    'local_browser_study_progress',
  ];

  await setDoc(doc(db, 'data_export_requests', reqId), {
    requestId: reqId,
    userId: uid,
    status: 'completed',
    exportedAtIso,
    sectionsIncluded,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  return {
    exportMetadata: {
      requestId: reqId,
      exportedAtIso,
      dpdpPolicyVersion: DPDP_POLICY_VERSION,
      platform: 'STUDYVERSE (conanstudy.co.in)',
    },
    cloudProfile: profileSnap.exists() ? profileSnap.data() : null,
    leaderboardEntry: lbSnap.exists() ? lbSnap.data() : null,
    consentHistory: logsSnap.docs.map((d) => d.data()),
    parentalConsentRecord: pcSnap && pcSnap.exists() ? pcSnap.data() : null,
    localBrowserProgress: localSnapshot,
  };
}

export async function requestAndExecuteAccountDeletion(
  uid: string,
  reason = 'User requested DPDP right to erasure',
): Promise<{ deletedAuth: boolean; status: DeletionRequestRecord['status'] }> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) {
    throw new Error('Please sign in to delete your account.');
  }

  const reqId = `del_${uid.slice(0, 12)}_${Date.now()}`;
  const createdAtIso = new Date().toISOString();
  const reqRef = doc(db, 'deletion_requests', reqId);

  await setDoc(reqRef, {
    requestId: reqId,
    userId: uid,
    email: (user.email || 'deleted@studyverse.app').slice(0, 120),
    reason: reason.trim().slice(0, 240) || 'User requested DPDP erasure',
    status: 'requested',
    createdAtIso,
    createdAt: serverTimestamp(),
  });

  // Delete consent logs subcollection, leaderboard entry, parental consent, and user profile
  try {
    const logsSnap = await getDocs(collection(db, 'users', uid, 'consent_logs'));
    const batch = writeBatch(db);
    logsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'leaderboard_entries', uid));
    batch.delete(doc(db, 'parental_consents', uid));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }

  invalidateCacheKey(`${PROFILE_CACHE_PREFIX}${uid}`);
  invalidateCacheKey(LEADERBOARD_CACHE_KEY);
  lastSyncedSignatures.delete(uid);

  try {
    await deleteUser(user);
    await updateDoc(reqRef, {
      status: 'completed',
      completedAtIso: new Date().toISOString(),
    }).catch(() => {});
    return { deletedAuth: true, status: 'completed' };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/requires-recent-login') {
      await updateDoc(reqRef, { status: 'pending_reauth' }).catch(() => {});
      return { deletedAuth: false, status: 'pending_reauth' };
    }
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function fetchPublicSecurityIncidents(): Promise<SecurityIncidentNotice[]> {
  try {
    const q = query(collection(db, 'security_incidents'), where('isPublicNotice', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SecurityIncidentNotice)
      .sort((a, b) => b.reportedAtIso.localeCompare(a.reportedAtIso));
  } catch {
    return [];
  }
}

export async function adminFetchAllSecurityIncidents(): Promise<SecurityIncidentNotice[]> {
  try {
    const snap = await getDocs(collection(db, 'security_incidents'));
    return snap.docs
      .map((d) => d.data() as SecurityIncidentNotice)
      .sort((a, b) => b.reportedAtIso.localeCompare(a.reportedAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'security_incidents');
  }
}

export async function adminPublishSecurityIncident(
  notice: Omit<SecurityIncidentNotice, 'incidentId' | 'reportedAtIso'> & { incidentId?: string },
): Promise<void> {
  if (!auth.currentUser) throw new Error('Admin sign-in required.');
  const incidentId =
    (notice.incidentId || `inc_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const reportedAtIso = new Date().toISOString();
  await setDoc(doc(db, 'security_incidents', incidentId), {
    incidentId,
    title: notice.title.trim().slice(0, 140),
    severity: notice.severity,
    summary: notice.summary.trim().slice(0, 800),
    affectedDataCategories: notice.affectedDataCategories.slice(0, 12),
    remediationSteps: notice.remediationSteps.trim().slice(0, 800),
    isPublicNotice: Boolean(notice.isPublicNotice),
    reportedAtIso,
    createdAt: serverTimestamp(),
  });
}

export async function adminFetchDataRequests(): Promise<{
  deletions: DeletionRequestRecord[];
  exports: DataExportRequestRecord[];
}> {
  const [delSnap, expSnap] = await Promise.all([
    getDocs(collection(db, 'deletion_requests')).catch(() => null),
    getDocs(collection(db, 'data_export_requests')).catch(() => null),
  ]);
  const deletions = delSnap
    ? delSnap.docs
        .map((d) => d.data() as DeletionRequestRecord)
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
    : [];
  const exports = expSnap
    ? expSnap.docs
        .map((d) => d.data() as DataExportRequestRecord)
        .sort((a, b) => b.exportedAtIso.localeCompare(a.exportedAtIso))
    : [];
  return { deletions, exports };
}

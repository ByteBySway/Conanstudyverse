import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAdditionalUserInfo,
  getAuth,
  getRedirectResult,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isNativeAndroidApp, isNativeApp } from './platform';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

function createFirestoreClient(): Firestore {
  const dbId = firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      dbId,
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        },
        dbId,
      );
    } catch {
      return getFirestore(app, dbId);
    }
  }
}

export const db = createFirestoreClient();
export const auth = getAuth(app);

// Keep sessions persistent across app and browser restarts
void setPersistence(auth, browserLocalPersistence).catch(() => undefined);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isEmbeddedAndroidWebView(): boolean {
  if (isNativeAndroidApp() || isNativeApp()) return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /;\s*wv\)|Version\/\d+\.\d+.*Chrome\/|Capacitor|\bWebView\b/i.test(ua);
}

/**
 * Alias retained for callers checking embedded/mobile WebView environments.
 */
export function isLikelyMobileWebView(): boolean {
  return isEmbeddedAndroidWebView();
}

/**
 * Signs in with Google seamlessly on both Android APK and web browsers:
 *   - On Capacitor native (Android APK): opens the native Google account chooser
 *     via @capacitor-firebase/authentication, obtains the idToken, and signs into
 *     Firebase JS Auth with signInWithCredential (zero browser redirect).
 *   - On web browsers: uses signInWithPopup with redirect fallback if blocked.
 */
export async function signInWithGoogleSmart(
  preferRedirect = false,
): Promise<UserCredential | null> {
  if (isNativeApp() || isNativeAndroidApp()) {
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result.credential?.idToken;
    if (!idToken) {
      const err = new Error(
        'Could not complete Google Sign-In. Please try again.',
      ) as Error & { code: string };
      err.code = 'auth/missing-id-token';
      throw err;
    }
    const credential = GoogleAuthProvider.credential(idToken);
    return signInWithCredential(auth, credential);
  }

  if (preferRedirect) {
    await signInWithRedirect(auth, googleProvider);
    return null;
  }

  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

/**
 * Signs out from both Firebase Web Auth and the native Capacitor plugin (when running inside the APK)
 * so the Google account chooser appears cleanly the next time a user taps Continue with Google.
 */
export async function signOutConan(): Promise<void> {
  if (isNativeApp() || isNativeAndroidApp()) {
    await FirebaseAuthentication.signOut().catch(() => undefined);
  }
  await signOut(auth);
}

let pendingRedirectResultPromise: Promise<{
  credential: UserCredential;
  isNewUser: boolean;
} | null> | null = null;

export function consumeGoogleRedirectResult(): Promise<{
  credential: UserCredential;
  isNewUser: boolean;
} | null> {
  if (isNativeApp() || isNativeAndroidApp()) {
    return Promise.resolve(null);
  }
  if (!pendingRedirectResultPromise) {
    pendingRedirectResultPromise = getRedirectResult(auth).then((credential) => {
      if (!credential) return null;
      return {
        credential,
        isNewUser: Boolean(getAdditionalUserInfo(credential)?.isNewUser),
      };
    });
  }
  return pendingRedirectResultPromise;
}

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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreErrorForUi(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (!raw) return fallback;

  let underlying = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: unknown; operationType?: unknown };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      underlying = parsed.error.trim();
    }
  } catch {
    // Not structured FirestoreErrorInfo JSON; keep raw message
  }

  const lower = underlying.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission_denied')) {
    return 'Permission denied while accessing your workspace data. Please sign in again and retry.';
  }
  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Daily cloud database quota reached. Quota resets tomorrow — please try again later.';
  }
  if (
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('unavailable')
  ) {
    return 'Unable to reach your cloud workspace right now. Check your internet connection and retry.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'That study item could not be found. It may have been deleted.';
  }
  return underlying.length > 220 ? `${underlying.slice(0, 217)}...` : underlying;
}

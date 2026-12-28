import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAdditionalUserInfo,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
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
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isLikelyMobileWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /;\s*wv\)|Version\/\d+\.\d+.*Chrome\/|Capacitor/i.test(ua);
}

/**
 * Signs in with Google reliably across desktop browsers, mobile browsers, and Android WebView.
 * Uses redirect directly in native Android/WebView (where popups often open blank windows) and
 * falls back from popup to redirect if a browser blocks popups or does not support them.
 * Returns null when a redirect navigation has been initiated.
 */
export async function signInWithGoogleSmart(
  preferRedirect = false,
): Promise<UserCredential | null> {
  if (preferRedirect || isLikelyMobileWebView()) {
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

let pendingRedirectResultPromise: Promise<{
  credential: UserCredential;
  isNewUser: boolean;
} | null> | null = null;

export function consumeGoogleRedirectResult(): Promise<{
  credential: UserCredential;
  isNewUser: boolean;
} | null> {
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

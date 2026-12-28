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
import { isNativeAndroidApp } from './platform';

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

// Keep sessions persistent across WebView/browser restarts without fragile session-only storage
void setPersistence(auth, browserLocalPersistence).catch(() => undefined);

export const googleProvider = new GoogleAuthProvider();
// Keep only standard prompt parameter — never append duplicate or malformed redirect_uri params
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const WEBVIEW_GOOGLE_BLOCKED_CODE = 'auth/webview-google-blocked';

type NativeBridgeWindow = Window & {
  Android?: {
    getGoogleIdToken?: () => string | null | undefined | Promise<string | null | undefined>;
    signInWithGoogle?: () => unknown | Promise<unknown>;
  };
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      GoogleAuth?: {
        signIn?: () => Promise<{ authentication?: { idToken?: string }; idToken?: string }>;
      };
    };
  };
  ReactNativeWebView?: unknown;
  cordova?: unknown;
  conanAndroidGoogleSignIn?: () => Promise<string | { idToken?: string } | null | undefined>;
};

export function isEmbeddedAndroidWebView(): boolean {
  if (isNativeAndroidApp()) return true;
  if (typeof window === 'undefined') return false;
  const win = window as NativeBridgeWindow;
  if (win.Capacitor?.isNativePlatform?.()) return true;
  if (
    Boolean(win.Android) ||
    Boolean(win.ReactNativeWebView) ||
    Boolean(win.cordova) ||
    typeof win.conanAndroidGoogleSignIn === 'function'
  ) {
    return true;
  }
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

function createWebViewBlockedError(): Error & { code: string } {
  const err = new Error(
    'Google Sign-In is blocked inside embedded Android WebView. Use Email & Password, Guest Mode, or open conanstudy.co.in in your browser.',
  ) as Error & { code: string };
  err.code = WEBVIEW_GOOGLE_BLOCKED_CODE;
  return err;
}

function extractIdToken(result: unknown): string | null {
  if (typeof result === 'string' && result.trim()) {
    return result.trim();
  }
  if (result && typeof result === 'object') {
    const obj = result as {
      idToken?: unknown;
      authentication?: { idToken?: unknown };
    };
    if (typeof obj.authentication?.idToken === 'string' && obj.authentication.idToken.trim()) {
      return obj.authentication.idToken.trim();
    }
    if (typeof obj.idToken === 'string' && obj.idToken.trim()) {
      return obj.idToken.trim();
    }
  }
  return null;
}

/**
 * Returns true if a native Google Sign-In plugin or Android JavaScript bridge is present.
 */
export function hasNativeGoogleSignInBridge(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as NativeBridgeWindow;
  return Boolean(
    win.Capacitor?.Plugins?.GoogleAuth?.signIn ||
      typeof win.conanAndroidGoogleSignIn === 'function' ||
      win.Android?.getGoogleIdToken ||
      win.Android?.signInWithGoogle,
  );
}

/**
 * Attempts native Google Sign-In when a Capacitor plugin or Android bridge is installed,
 * exchanging the returned ID token with Firebase via signInWithCredential.
 */
export async function tryNativeGoogleSignIn(): Promise<UserCredential | null> {
  if (typeof window === 'undefined') return null;
  const win = window as NativeBridgeWindow;
  const pluginSignIn = win.Capacitor?.Plugins?.GoogleAuth?.signIn;
  const customBridge = win.conanAndroidGoogleSignIn;
  const androidBridge = win.Android?.getGoogleIdToken ?? win.Android?.signInWithGoogle;

  if (!pluginSignIn && !customBridge && !androidBridge) {
    return null;
  }

  const rawResult = pluginSignIn
    ? await pluginSignIn()
    : customBridge
      ? await customBridge()
      : await androidBridge!.call(win.Android);

  const idToken = extractIdToken(rawResult);
  if (!idToken) {
    throw createWebViewBlockedError();
  }
  const credential = GoogleAuthProvider.credential(idToken);
  return signInWithCredential(auth, credential);
}

/**
 * Signs in with Google safely across desktop browsers, mobile browsers, and Android APK/WebView.
 * Inside embedded Android WebView:
 *   1. Uses native Google Sign-In + signInWithCredential if a native plugin/bridge is present.
 *   2. Never invokes signInWithPopup or raw WebView signInWithRedirect (which trigger Google 400).
 * On normal web browsers: uses signInWithPopup with redirect fallback only if popups are blocked.
 */
export async function signInWithGoogleSmart(
  preferRedirect = false,
): Promise<UserCredential | null> {
  if (isEmbeddedAndroidWebView()) {
    const nativeCredential = await tryNativeGoogleSignIn();
    if (nativeCredential) {
      return nativeCredential;
    }
    throw createWebViewBlockedError();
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

let pendingRedirectResultPromise: Promise<{
  credential: UserCredential;
  isNewUser: boolean;
} | null> | null = null;

export function consumeGoogleRedirectResult(): Promise<{
  credential: UserCredential;
  isNewUser: boolean;
} | null> {
  if (isEmbeddedAndroidWebView()) {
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

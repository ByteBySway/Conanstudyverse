import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, ExternalLink, Eye, EyeOff, Loader2, Mail } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { ensureConanProfile } from '../lib/conanFirestore';
import {
  WEBVIEW_GOOGLE_BLOCKED_CODE,
  auth,
  consumeGoogleRedirectResult,
  formatFirestoreErrorForUi,
  hasNativeGoogleSignInBridge,
  isEmbeddedAndroidWebView,
  signInWithGoogleSmart,
} from '../lib/firebaseClient';
import { isNativeAndroidApp } from '../lib/platform';
import type { PublicPageView } from '../lib/seo';
import type { ConanClassLevel } from '../types/conan';
import { ConanLogoMark } from './ConanLogoMark';

type AuthMode = 'login' | 'signup' | 'forgot';

const CLASS_OPTIONS: ConanClassLevel[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Competitive Exams',
];

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a minute before trying again.';
    case 'auth/operation-not-allowed':
      return 'Email & Password sign-in is not yet enabled in Firebase Authentication. Use "Continue with Google" below, or enable the Email/Password provider in Firebase Console > Authentication > Sign-in method.';
    case WEBVIEW_GOOGLE_BLOCKED_CODE:
      return 'Google Sign-In is disabled inside the Android WebView to prevent Google 400 errors. Please sign in with Email & Password, continue as a Guest, or open conanstudy.co.in in Chrome.';
    default:
      return formatFirestoreErrorForUi(err, msg || 'Authentication failed. Please try again.');
  }
}

interface AuthScreenProps {
  onBackToHome: () => void;
  onAuthenticated: () => void;
  onContinueAsGuest?: () => void;
  onNavigatePage?: (view: PublicPageView) => void;
}

export function AuthScreen({
  onBackToHome,
  onAuthenticated,
  onContinueAsGuest,
  onNavigatePage,
}: AuthScreenProps) {
  const isNativeAndroid = isNativeAndroidApp();
  const isEmbeddedWebView = isNativeAndroid || isEmbeddedAndroidWebView();
  const showWebViewFallbackOnly = isEmbeddedWebView && !hasNativeGoogleSignInBridge();
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [selectedClass, setSelectedClass] = useState<ConanClassLevel>('Class 10');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resetSentMessage, setResetSentMessage] = useState('');

  const handleModeSwitch = (next: AuthMode) => {
    setMode(next);
    setErrorMessage('');
    setResetSentMessage('');
  };

  useEffect(() => {
    if (isEmbeddedWebView) return;
    let active = true;
    void consumeGoogleRedirectResult()
      .then(async (res) => {
        if (!active || !res) return;
        setIsGoogleLoading(true);
        await ensureConanProfile(res.credential.user);
        if (res.isNewUser) {
          trackEvent('sign_up', { method: 'google' });
        }
        onAuthenticated();
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(formatFirebaseAuthError(err));
        }
      })
      .finally(() => {
        if (active) setIsGoogleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEmbeddedWebView, onAuthenticated]);

  const handleGoogleSignIn = async () => {
    if (isGoogleLoading || isSubmitting) return;
    setErrorMessage('');
    setResetSentMessage('');
    setIsGoogleLoading(true);
    let redirecting = false;
    try {
      const cred = await signInWithGoogleSmart(false);
      if (!cred) {
        // Redirect initiated on regular browser — navigating to Google Sign-In
        redirecting = true;
        return;
      }
      await ensureConanProfile(cred.user);
      onAuthenticated();
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      if (!redirecting) {
        setIsGoogleLoading(false);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setResetSentMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setIsSubmitting(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setResetSentMessage(
          `Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`,
        );
      } catch (err) {
        setErrorMessage(formatFirebaseAuthError(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        const cleanName = displayName.trim();
        if (cleanName.length < 2) {
          setErrorMessage('Please enter your name (at least 2 characters).');
          setIsSubmitting(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: cleanName });
        await ensureConanProfile(cred.user, {
          displayName: cleanName,
          selectedClass,
        });
        trackEvent('sign_up', { method: 'email' });
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        await ensureConanProfile(cred.user);
      }
      onAuthenticated();
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        colorScheme: 'dark',
        backgroundColor: '#06070b',
        backgroundImage:
          'radial-gradient(ellipse 65% 40% at 50% 0%, rgba(16,185,129,0.08), rgba(99,102,241,0.05) 45%, transparent 75%)',
      }}
      className="relative flex min-h-dvh flex-col justify-between overflow-x-hidden overflow-y-auto overscroll-y-contain bg-[#06070b] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#f5f7ff] sm:px-6"
    >
      <div
        className={`relative z-10 mx-auto flex w-full max-w-5xl items-center ${
          isNativeAndroid ? 'justify-center' : 'justify-between'
        }`}
      >
        {!isNativeAndroid && (
          <button
            type="button"
            onClick={onBackToHome}
            className="conan-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/12 bg-white/[0.03] px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        )}

        <div className="inline-flex items-center gap-2.5">
          <ConanLogoMark className="h-8 w-8" />
          <span className="font-display text-sm font-semibold tracking-[0.22em] text-white">
            CONAN AI
          </span>
        </div>
      </div>

      <main className="relative z-10 mx-auto my-6 w-full max-w-md sm:my-8">
        <div className="rounded-3xl border border-white/10 bg-[#0d0f14] p-5 sm:p-8">
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <ConanLogoMark className="h-14 w-14 rounded-2xl border border-emerald-400/20" />
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl">
              {mode === 'login'
                ? 'Welcome to CONAN AI'
                : mode === 'signup'
                  ? 'Create your free account'
                  : 'Reset your password'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {mode === 'login'
                ? 'Sign in to save your chats and upload photos — or try free as a guest below.'
                : mode === 'signup'
                  ? 'Takes less than 30 seconds. Free forever for everyday questions and study help.'
                  : 'Enter your email and we will send you a link to pick a new password.'}
            </p>
          </div>

          {mode !== 'forgot' && (
            <>
              {showWebViewFallbackOnly ? (
                <div className="mt-6 rounded-2xl border border-emerald-400/25 bg-emerald-500/8 p-3.5 text-left">
                  <p className="text-xs font-semibold text-emerald-200">
                    Fastest sign-in inside the Android app
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Google blocks embedded WebView logins (Error 400). Use{' '}
                    <span className="font-medium text-white">Email &amp; Password</span> below or{' '}
                    <span className="font-medium text-white">Guest Mode</span> right away.
                  </p>
                  <a
                    href="https://conanstudy.co.in/auth?open_external=1"
                    className="mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-[#09120f] px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:border-emerald-300/60 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Open Google Sign-In in Browser</span>
                  </a>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleLoading || isSubmitting}
                  className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 disabled:opacity-50"
                >
                  {isGoogleLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google (Easiest)</span>
                </button>
              )}

              {onContinueAsGuest && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={onContinueAsGuest}
                    disabled={isSubmitting || isGoogleLoading}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/10 px-4 py-2.5 text-sm font-semibold text-indigo-100 transition-colors hover:border-indigo-300/60 hover:bg-indigo-500/20 hover:text-white disabled:opacity-50"
                  >
                    Try Free Without Signing In (Guest)
                  </button>
                  <p className="mt-1.5 text-center text-xs text-slate-400">
                    5 free chats &amp; 3 study images · Chats are not saved
                  </p>
                </div>
              )}

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-xs font-medium text-slate-400">or use email</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              <div className="mb-4 grid grid-cols-2 rounded-xl border border-white/10 bg-[#06080f] p-1">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('login')}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-white/14 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('signup')}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                    mode === 'signup'
                      ? 'bg-white/14 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="conan-auth-name"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Full Name
                  </label>
                  <input
                    id="conan-auth-name"
                    type="text"
                    autoComplete="name"
                    autoCapitalize="words"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="conan-dark-input min-h-[46px] w-full rounded-xl border border-white/14 bg-[#06080f] px-3.5 py-2.5 text-base text-white caret-[#10b981] placeholder:text-slate-400 focus:border-indigo-400/70 focus:outline-none sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="conan-auth-class"
                    className="mb-1.5 block text-xs font-medium text-slate-200"
                  >
                    Class / Learning Level
                  </label>
                  <select
                    id="conan-auth-class"
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value as ConanClassLevel)}
                    className="min-h-[46px] w-full rounded-xl border border-white/14 bg-[#06080f] px-3.5 py-2.5 text-base text-white focus:border-indigo-400/70 focus:outline-none sm:text-sm"
                  >
                    {CLASS_OPTIONS.map((cls) => (
                      <option key={cls} value={cls} className="bg-[#0b0e17] text-white">
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="conan-auth-email"
                className="mb-1.5 block text-xs font-medium text-slate-200"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="conan-auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="conan-dark-input min-h-[46px] w-full rounded-xl border border-white/14 bg-[#06080f] py-2.5 pr-3.5 pl-10 text-base text-white caret-[#10b981] placeholder:text-slate-400 focus:border-indigo-400/70 focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="conan-auth-password"
                    className="block text-xs font-medium text-slate-200"
                  >
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('forgot')}
                      className="text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="conan-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="conan-dark-input min-h-[46px] w-full rounded-xl border border-white/14 bg-[#06080f] py-2.5 pr-11 pl-3.5 text-base text-white caret-[#10b981] placeholder:text-slate-400 focus:border-indigo-400/70 focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-300 hover:text-white"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
              >
                {errorMessage}
              </div>
            )}

            {resetSentMessage && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-indigo-400/35 bg-indigo-500/12 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-100"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
                <span>{resetSentMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isGoogleLoading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/12 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-white/20 disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {mode === 'login'
                  ? 'Sign In with Email'
                  : mode === 'signup'
                    ? 'Create Free Account'
                    : 'Send Reset Link'}
              </span>
            </button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className="w-full py-2 text-center text-sm font-medium text-slate-300 hover:text-white"
              >
                Back to Sign In
              </button>
            )}
          </form>
        </div>
      </main>

      <footer className="relative z-10 space-y-2 text-center text-[11px] text-slate-500">
        <p>
          By continuing, you acknowledge our{' '}
          <button
            type="button"
            onClick={() => onNavigatePage?.('terms')}
            className="text-slate-300 underline underline-offset-2 hover:text-white"
          >
            Terms of Service
          </button>
          ,{' '}
          <button
            type="button"
            onClick={() => onNavigatePage?.('privacy-policy')}
            className="text-slate-300 underline underline-offset-2 hover:text-white"
          >
            Privacy Policy
          </button>
          , and{' '}
          <button
            type="button"
            onClick={() => onNavigatePage?.('dpdp-compliance')}
            className="text-slate-300 underline underline-offset-2 hover:text-white"
          >
            DPDP Act 2023 Compliance
          </button>
          . Students under 18 should use CONAN AI with parental consent.
        </p>
        <p>Your study chats and account settings stay private to your authenticated session.</p>
      </footer>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { ensureConanProfile } from '../lib/conanFirestore';
import {
  auth,
  consumeGoogleRedirectResult,
  formatFirestoreErrorForUi,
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

function getPasswordStrength(value: string): {
  score: number;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (!value) {
    return { score: 0, label: '', barClass: 'bg-white/10', textClass: 'text-slate-400' };
  }
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 12) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Weak', barClass: 'bg-rose-400', textClass: 'text-rose-300' };
  }
  if (score === 2) {
    return { score: 2, label: 'Fair', barClass: 'bg-amber-400', textClass: 'text-amber-300' };
  }
  if (score === 3) {
    return { score: 3, label: 'Good', barClass: 'bg-sky-400', textClass: 'text-sky-300' };
  }
  return { score: 4, label: 'Strong', barClass: 'bg-emerald-400', textClass: 'text-emerald-300' };
}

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
    case 'auth/missing-id-token':
      return 'Could not complete Google Sign-In. Please try again.';
    default: {
      const lower = msg.toLowerCase();
      if (lower.includes('cancel')) {
        return 'Google sign-in was canceled before finishing.';
      }
      if (lower.includes('not implemented')) {
        return 'Please install the latest CONAN AI Android APK update to enable Google Sign-In.';
      }
      if (
        lower.includes('developer_error') ||
        lower.includes('no credential') ||
        lower.includes('getcredentialexception') ||
        lower.includes('10:')
      ) {
        return 'Google Sign-In is still finishing setup for this Android app. Please add your app fingerprint and google-services.json in Firebase Console, then rebuild the APK.';
      }
      return formatFirestoreErrorForUi(err, msg || 'Authentication failed. Please try again.');
    }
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
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [selectedClass, setSelectedClass] = useState<ConanClassLevel>('Class 10');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorSource, setErrorSource] = useState<'google' | 'form'>('form');
  const [resetSentMessage, setResetSentMessage] = useState('');
  const passwordStrength = getPasswordStrength(password);

  const handleModeSwitch = (next: AuthMode) => {
    setMode(next);
    setErrorMessage('');
    setErrorSource('form');
    setResetSentMessage('');
    setConfirmPassword('');
  };

  useEffect(() => {
    if (isNativeAndroid) return;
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
          setErrorSource('google');
          setErrorMessage(formatFirebaseAuthError(err));
        }
      })
      .finally(() => {
        if (active) setIsGoogleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isNativeAndroid, onAuthenticated]);

  const handleGoogleSignIn = async () => {
    if (isGoogleLoading || isSubmitting) return;
    setErrorMessage('');
    setErrorSource('google');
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
      void ensureConanProfile(cred.user).catch(() => undefined);
      onAuthenticated();
    } catch (err) {
      setErrorSource('google');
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
    setErrorSource('form');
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

    if (mode === 'login' && password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      const cleanName = displayName.trim();
      if (cleanName.length < 2) {
        setErrorMessage('Please enter your name (at least 2 characters).');
        return;
      }
      if (password.length < 8) {
        setErrorMessage('Please choose a password with at least 8 characters for better security.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match. Please re-enter the same password.');
        return;
      }
      if (!acceptedTerms) {
        setErrorMessage('Please agree to the Terms, Privacy Policy, and DPDP consent notice to continue.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        const cleanName = displayName.trim();
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
        void ensureConanProfile(cred.user, {
          displayName: cleanName,
          selectedClass,
        }).catch(() => undefined);
        void sendEmailVerification(cred.user).catch(() => undefined);
        trackEvent('sign_up', { method: 'email' });
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        void ensureConanProfile(cred.user).catch(() => undefined);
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
        ...(isNativeAndroid
          ? {}
          : {
              backgroundImage:
                'radial-gradient(ellipse 65% 40% at 50% 0%, rgba(16,185,129,0.08), rgba(99,102,241,0.05) 45%, transparent 75%)',
            }),
      }}
      className="relative flex min-h-dvh touch-pan-y flex-col justify-between overflow-x-clip bg-[#06070b] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#f5f7ff] sm:px-6"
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

              {errorMessage && errorSource === 'google' && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                >
                  {errorMessage}
                </div>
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
                    minLength={mode === 'signup' ? 8 : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup' ? 'At least 8 characters' : 'Enter your password'
                    }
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

                {mode === 'signup' && password.length > 0 && (
                  <div className="mt-2 space-y-1" aria-live="polite">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-1 rounded-full transition-colors ${
                            passwordStrength.score >= step
                              ? passwordStrength.barClass
                              : 'bg-white/10'
                          }`}
                        />
                      ))}
                    </div>
                    <p className={`text-[11px] font-medium ${passwordStrength.textClass}`}>
                      Strength: {passwordStrength.label}
                      {password.length < 8 ? ' — use 8+ characters' : ''}
                    </p>
                  </div>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="conan-auth-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-slate-200"
                >
                  Confirm Password
                </label>
                <input
                  id="conan-auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className={`conan-dark-input min-h-[46px] w-full rounded-xl border bg-[#06080f] px-3.5 py-2.5 text-base text-white caret-[#10b981] placeholder:text-slate-400 focus:outline-none sm:text-sm ${
                    confirmPassword && confirmPassword !== password
                      ? 'border-rose-400/70 focus:border-rose-400'
                      : 'border-white/14 focus:border-indigo-400/70'
                  }`}
                />
                {confirmPassword && confirmPassword !== password && (
                  <p className="mt-1 text-[11px] text-rose-300">Passwords do not match</p>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs leading-relaxed text-slate-300">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 accent-emerald-500"
                />
                <span>
                  I agree to the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onNavigatePage?.('terms');
                    }}
                    className="font-medium text-white underline underline-offset-2"
                  >
                    Terms
                  </button>
                  ,{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onNavigatePage?.('privacy-policy');
                    }}
                    className="font-medium text-white underline underline-offset-2"
                  >
                    Privacy Policy
                  </button>
                  , and{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onNavigatePage?.('dpdp-compliance');
                    }}
                    className="font-medium text-white underline underline-offset-2"
                  >
                    DPDP Act 2023
                  </button>{' '}
                  notice (under 18 with parental consent).
                </span>
              </label>
            )}

            {errorMessage && errorSource === 'form' && (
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
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-indigo-400 disabled:opacity-50"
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

            <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Secured with Firebase Auth &amp; encrypted HTTPS</span>
            </div>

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

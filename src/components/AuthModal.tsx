import { memo, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  requestPasswordReset,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../lib/firebase';
import type { AgeCategory } from '../types/studyverse';
import {
  CIRCLE_BOARDS,
  CIRCLE_CLASS_WORLDS,
  type CircleBoard,
  type CircleClassLevel,
} from '../types/studyCircle';

export type AuthModalMode = 'login' | 'signup' | 'reset';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'signup';
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onAuthSuccess: (mode: 'login' | 'signup') => void;
  onOpenPrivacyPolicy?: () => void;
}

const TARGET_STREAMS = [
  'Board Exam Mastery',
  '95%+ Topper Track',
  'Maths & Science Focus',
  'SST & Full Syllabus',
] as const;

export const AuthModal = memo(function AuthModal({
  isOpen,
  initialMode = 'login',
  onClose,
  onGoogleSignIn,
  onAuthSuccess,
  onOpenPrivacyPolicy,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [classLevel, setClassLevel] = useState<CircleClassLevel>('Class 10');
  const [board, setBoard] = useState<CircleBoard>('CBSE');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetStream, setTargetStream] = useState<string>(TARGET_STREAMS[0]);
  const [showPassword, setShowPassword] = useState(false);

  // DPDP Registration & Child-Protection States (NEVER preselected for marketing or privacy consent)
  const [ageCategory, setAgeCategory] = useState<AgeCategory>('under_18');
  const [parentEmail, setParentEmail] = useState('');
  const [essentialConsentAccepted, setEssentialConsentAccepted] = useState(false);
  const [analyticsConsentAccepted, setAnalyticsConsentAccepted] = useState(false);
  const [marketingConsentAccepted, setMarketingConsentAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const modalScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setInfoMessage(null);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setEssentialConsentAccepted(false);
      setAnalyticsConsentAccepted(false);
      setMarketingConsentAccepted(false);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if ((error || infoMessage) && modalScrollRef.current) {
      modalScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [error, infoMessage]);

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setError(null);
    setInfoMessage(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting || googleSubmitting) return;

    setError(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address (e.g. aarav@gmail.com).');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await requestPasswordReset(trimmedEmail);
        setInfoMessage(
          'Password reset link sent! Check your email inbox (and spam folder), then log in with your new password.',
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send password reset email.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      const normalizedUser = username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      if (normalizedUser.length < 3) {
        setError('Please enter a Study Circle username (at least 3 letters or numbers).');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter the same password.');
        return;
      }
      if (!essentialConsentAccepted) {
        setError(
          'Please tick the explicit Account & Privacy Consent checkbox to create a cloud-synced account.',
        );
        return;
      }
      if (ageCategory === 'under_18') {
        const cleanParent = parentEmail.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanParent)) {
          setError(
            'Under-18 students must enter a Parent or Guardian email address for Verifiable Parental Consent.',
          );
          return;
        }
        if (cleanParent === trimmedEmail.toLowerCase()) {
          setError('Parent / Guardian email cannot be the same as the student email.');
          return;
        }
      }

      setSubmitting(true);
      try {
        await signUpWithEmailPassword({
          name: name.trim(),
          username: normalizedUser,
          classLevel,
          board,
          email: trimmedEmail,
          password,
          targetStream: `${classLevel} · ${board} · ${targetStream}`,
          ageCategory,
          parentEmail: ageCategory === 'under_18' ? parentEmail.trim() : undefined,
          consentPrefs: {
            essentialAccount: true,
            cloudSync: essentialConsentAccepted,
            analyticsMeasurement: analyticsConsentAccepted,
            marketingUpdates: ageCategory === 'under_18' ? false : marketingConsentAccepted,
          },
        });
        onAuthSuccess('signup');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sign up failed. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // mode === 'login'
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailPassword({
        email: trimmedEmail,
        password,
      });
      onAuthSuccess('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (submitting || googleSubmitting) return;
    setError(null);
    setInfoMessage(null);
    setGoogleSubmitting(true);
    try {
      await onGoogleSignIn();
      onAuthSuccess('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="StudyVerse Account Login and Sign Up"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#05070d]/90"
          />

          <motion.div
            ref={modalScrollRef}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e5c158]/35 bg-[#0a0d16] p-6 shadow-2xl sm:p-7"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                  STUDYVERSE ACCOUNT
                </p>
                <h2 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea] sm:text-3xl">
                  {mode === 'signup'
                    ? 'Create Student Account'
                    : mode === 'reset'
                      ? 'Reset Password'
                      : 'Welcome Back, Scholar'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Login Modal"
                className="rounded-lg border border-white/10 bg-[#05070d] p-2 text-slate-400 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Mode Switcher */}
            {mode !== 'reset' && (
              <>
                {/* Primary 1-Click Google Sign-In / Sign-Up */}
                <div className="mt-5 rounded-xl border border-[#e5c158]/35 bg-[#05070d] p-3.5">
                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={() => void handleGoogleClick()}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#e5c158] px-4 py-2.5 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-60"
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {googleSubmitting
                        ? 'Connecting Google Account...'
                        : mode === 'signup'
                          ? 'Continue with Google (Instant Sign Up)'
                          : 'Continue with Google (Instant Log In)'}
                    </span>
                  </button>
                  <p className="mt-2 text-center text-[11px] leading-relaxed text-slate-400">
                    Fastest 1-click access for both new &amp; returning students — automatically syncs
                    progress &amp; Leaderboard score.
                  </p>
                </div>

                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-500">
                    OR EMAIL &amp; PASSWORD
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <div
                  role="tablist"
                  aria-label="Authentication Mode"
                  className="grid grid-cols-2 rounded-xl border border-white/10 bg-[#05070d] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => switchMode('login')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                      mode === 'login'
                        ? 'bg-[#e5c158] text-[#05070d]'
                        : 'text-slate-300 hover:text-[#f4f1ea]'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    onClick={() => switchMode('signup')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                      mode === 'signup'
                        ? 'bg-[#e5c158] text-[#05070d]'
                        : 'text-slate-300 hover:text-[#f4f1ea]'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>
              </>
            )}

            {/* Status / Error Banner */}
            {error && (
              <div
                role="alert"
                className="mt-4 space-y-2.5 rounded-xl border border-rose-500/40 bg-rose-950/35 px-3.5 py-3 text-xs leading-relaxed text-rose-200"
              >
                <p>{error}</p>
                {error.includes('PASSWORD_LOGIN_DISABLED') && (
                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={() => void handleGoogleClick()}
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-[#e5c158] px-3 py-1.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-60"
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Continue with Google Instead</span>
                  </button>
                )}
                {error.toLowerCase().includes('popup was blocked') && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-rose-300/40 bg-[#05070d]/80 px-3 py-1.5 text-xs font-semibold text-[#f4f1ea] hover:border-[#e5c158]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    <span>Open StudyVerse in New Tab</span>
                  </a>
                )}
              </div>
            )}

            {infoMessage && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
              {mode === 'signup' && (
                <>
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300">
                      Full Name
                    </label>
                    <div className="relative mt-1.5">
                      <User
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        autoComplete="name"
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Sharma"
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] pl-9 pr-3 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-username"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Username (for Study Circle)
                    </label>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                        @
                      </span>
                      <input
                        id="auth-username"
                        type="text"
                        required
                        autoComplete="username"
                        maxLength={32}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. aarav_10"
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] pl-8 pr-3 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-class"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Class World
                      </label>
                      <select
                        id="auth-class"
                        value={classLevel}
                        onChange={(e) => setClassLevel(e.target.value as CircleClassLevel)}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-sm text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                      >
                        {CIRCLE_CLASS_WORLDS.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="auth-board"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Board
                      </label>
                      <select
                        id="auth-board"
                        value={board}
                        onChange={(e) => setBoard(e.target.value as CircleBoard)}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-sm text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                      >
                        {CIRCLE_BOARDS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@gmail.com"
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] pl-9 pr-3 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] font-medium text-[#e5c158] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter password'}
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] pl-9 pr-10 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-[#e5c158]"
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

              {mode === 'signup' && (
                <>
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Confirm Password
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] pl-9 pr-3 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-goal"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Academic Goal Track
                    </label>
                    <select
                      id="auth-goal"
                      value={targetStream}
                      onChange={(e) => setTargetStream(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-sm text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                    >
                      {TARGET_STREAMS.map((goal) => (
                        <option key={goal} value={goal}>
                          {goal}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* India DPDP Child Protection Age Category */}
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#05070d] p-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#e5c158]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>DATA MINIMIZATION &amp; AGE CHECK (DPDP ACT)</span>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAgeCategory('under_18');
                          setMarketingConsentAccepted(false);
                        }}
                        className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          ageCategory === 'under_18'
                            ? 'border-[#e5c158] bg-[#e5c158]/15 text-[#e5c158]'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        Student Under 18
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgeCategory('adult_18_plus')}
                        className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          ageCategory === 'adult_18_plus'
                            ? 'border-[#e5c158] bg-[#e5c158]/15 text-[#e5c158]'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        18 Years or Above
                      </button>
                    </div>

                    {ageCategory === 'under_18' && (
                      <div>
                        <label
                          htmlFor="auth-parent-email"
                          className="block text-[11px] font-medium text-slate-300"
                        >
                          Parent / Guardian Email (For Verifiable Consent)
                        </label>
                        <input
                          id="auth-parent-email"
                          type="email"
                          required
                          maxLength={120}
                          value={parentEmail}
                          onChange={(e) => setParentEmail(e.target.value)}
                          placeholder="parent.guardian@gmail.com"
                          className="mt-1 min-h-[40px] w-full rounded-lg border border-white/15 bg-[#0a0d16] px-3 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                        />
                        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                          We never collect phone numbers, home addresses, or Aadhaar. Targeted ads
                          and marketing are disabled automatically for Under-18 accounts.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Explicit Unselected DPDP Consent Checkboxes */}
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#05070d] p-3.5 text-[11px] leading-relaxed text-slate-300">
                    <label className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={essentialConsentAccepted}
                        onChange={(e) => setEssentialConsentAccepted(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0"
                      />
                      <span>
                        <strong className="text-[#f4f1ea]">Required Consent:</strong> I consent to
                        StudyVerse processing only my name, email, study goal, and Focus stats for
                        cloud account sync under the{' '}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPrivacyPolicy?.();
                          }}
                          className="font-semibold text-[#e5c158] underline-offset-2 hover:underline"
                        >
                          DPDP Privacy Policy
                        </button>
                        .
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 text-slate-400">
                      <input
                        type="checkbox"
                        checked={analyticsConsentAccepted}
                        onChange={(e) => setAnalyticsConsentAccepted(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0"
                      />
                      <span>
                        <strong className="text-slate-200">Optional Analytics:</strong> Allow
                        anonymized study usage measurement (no ads or PII tracking).
                      </span>
                    </label>

                    {ageCategory === 'adult_18_plus' && (
                      <label className="flex items-start gap-2.5 text-slate-400">
                        <input
                          type="checkbox"
                          checked={marketingConsentAccepted}
                          onChange={(e) => setMarketingConsentAccepted(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0"
                        />
                        <span>
                          <strong className="text-slate-200">Optional Updates:</strong> Receive
                          exam release updates (optional, withdrawable anytime).
                        </span>
                      </label>
                    )}
                  </div>
                </>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="min-h-[44px] w-full rounded-xl bg-[#e5c158] px-4 py-2.5 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-60"
              >
                {submitting
                  ? mode === 'signup'
                    ? 'Creating Account...'
                    : mode === 'reset'
                      ? 'Sending Reset Link...'
                      : 'Logging In...'
                  : mode === 'signup'
                    ? 'Create Account & Continue'
                    : mode === 'reset'
                      ? 'Send Password Reset Email'
                      : 'Log In to Dashboard'}
              </button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-center text-xs font-medium text-slate-400 hover:text-[#e5c158]"
                >
                  Back to Log In
                </button>
              )}
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
});

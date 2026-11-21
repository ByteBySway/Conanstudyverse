import { memo, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  requestPasswordReset,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../lib/firebase';

export type AuthModalMode = 'login' | 'signup' | 'reset';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'signup';
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onAuthSuccess: (mode: 'login' | 'signup') => void;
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
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetStream, setTargetStream] = useState<string>(TARGET_STREAMS[0]);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setInfoMessage(null);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
    }
  }, [isOpen, initialMode]);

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
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter the same password.');
        return;
      }

      setSubmitting(true);
      try {
        await signUpWithEmailPassword({
          name: name.trim(),
          email: trimmedEmail,
          password,
          targetStream,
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
              <div
                role="tablist"
                aria-label="Authentication Mode"
                className="mt-5 grid grid-cols-2 rounded-xl border border-white/10 bg-[#05070d] p-1"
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
            )}

            {/* Status / Error Banner */}
            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
              >
                {error}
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
                      Class 10 Goal Track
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

                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Your unique verified <strong className="text-[#f4f1ea]">User ID</strong> is
                    created automatically so only your account can update your Focus XP and
                    Leaderboard rank.
                  </p>
                </>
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

            {/* Divider & Google Sign-In */}
            {mode !== 'reset' && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-500">
                    OR QUICK SIGN-IN
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <button
                  type="button"
                  disabled={submitting || googleSubmitting}
                  onClick={() => void handleGoogleClick()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#05070d] px-4 py-2.5 text-xs font-semibold text-[#f4f1ea] transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158] disabled:opacity-60"
                >
                  <UserCheck className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                  <span>{googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}</span>
                </button>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
});

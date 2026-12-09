import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import type {
  QuizDefinition,
  QuizProgressRecord,
  QuizSubmissionResult,
} from '../../types/quiz';
import { SubscriptionBadge } from '../SubscriptionBadge';

interface QuizPlayerModalProps {
  quiz: QuizDefinition;
  progress: QuizProgressRecord | null;
  submitting: boolean;
  submitError: string;
  result: QuizSubmissionResult | null;
  onSubmit: (answers: number[], durationSec: number) => Promise<void>;
  onRetry: () => void;
  onClose: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function QuizPlayerModal({
  quiz,
  progress,
  submitting,
  submitError,
  result,
  onSubmit,
  onRetry,
  onClose,
}: QuizPlayerModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState<number | null>(quiz.timeLimitSec);
  const startTimeRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);

  const totalQuestions = quiz.questions.length;
  const maxAttempts = quiz.maxAttempts || 3;
  const currentAttemptNumber = Math.min(maxAttempts, (progress?.attemptsUsed ?? 0) + 1);
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === totalQuestions && totalQuestions > 0;

  // Reset local state when starting a fresh attempt or switching quiz
  useEffect(() => {
    if (result) return;
    setCurrentIndex(0);
    setAnswers({});
    setElapsedSec(0);
    setRemainingSec(quiz.timeLimitSec);
    startTimeRef.current = Date.now();
    autoSubmittedRef.current = false;
  }, [quiz.id, quiz.timeLimitSec, result]);

  // Live timer (elapsed + optional countdown)
  useEffect(() => {
    if (result || submitting) return;
    const timer = window.setInterval(() => {
      const nextElapsed = Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000));
      setElapsedSec(nextElapsed);
      if (quiz.timeLimitSec !== null) {
        const nextRemaining = Math.max(0, quiz.timeLimitSec - nextElapsed);
        setRemainingSec(nextRemaining);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quiz.timeLimitSec, result, submitting]);

  // Auto-submit if timed quiz reaches 0 and all questions answered, otherwise highlight warning
  useEffect(() => {
    if (
      quiz.timeLimitSec !== null &&
      remainingSec === 0 &&
      !result &&
      !submitting &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      const filledAnswers = quiz.questions.map((_, idx) =>
        typeof answers[idx] === 'number' ? answers[idx] : 0,
      );
      void onSubmit(filledAnswers, Math.max(1, quiz.timeLimitSec));
    }
  }, [answers, onSubmit, quiz.questions, quiz.timeLimitSec, remainingSec, result, submitting]);

  const currentQuestion = quiz.questions[currentIndex];
  const progressPercent = useMemo(() => {
    if (totalQuestions === 0) return 0;
    return Math.round((answeredCount / totalQuestions) * 100);
  }, [answeredCount, totalQuestions]);

  const handleSelectOption = (optIndex: number) => {
    if (submitting || result) return;
    setAnswers((prev) => ({ ...prev, [currentIndex]: optIndex }));
  };

  const handleTriggerSubmit = async () => {
    if (!allAnswered || submitting) return;
    const ordered = quiz.questions.map((_, idx) => answers[idx]);
    const duration = Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000));
    await onSubmit(ordered, duration);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Quiz: ${quiz.title}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-amber-300/20 bg-[#080c17] shadow-[0_32px_120px_rgba(0,0,0,0.85)]">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#0c1121] px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
              <span className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                {quiz.classLevel} · {quiz.subject}
              </span>
              <span className="rounded-md border border-amber-300/30 bg-amber-400/15 px-2 py-0.5 text-amber-200">
                {quiz.category}
              </span>
              {!result && (
                <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-tabular text-slate-300">
                  Attempt {currentAttemptNumber} / {maxAttempts}
                </span>
              )}
            </div>
            <h3 className="mt-1.5 truncate font-display text-base font-semibold text-white sm:text-lg">
              {quiz.title}
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!result && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono-tabular text-xs font-semibold ${
                  remainingSec !== null && remainingSec <= 30
                    ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                    : 'border-white/10 bg-black/30 text-slate-200'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>
                  {remainingSec !== null ? formatTimer(remainingSec) : formatTimer(elapsedSec)}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quiz"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {submitError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* COMPLETION & EXPLANATIONS SCREEN */}
          {result ? (
            <div className="space-y-5">
              {/* Hero Score & Reward Breakdown */}
              <div className="rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/[0.12] via-[#0c1324] to-amber-500/[0.09] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Quiz Completed · Attempt {result.attempt.attemptNumber} of{' '}
                        {result.progress.maxAttempts}
                      </span>
                    </span>
                    <h4 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                      {result.attempt.score} / {result.attempt.totalQuestions}{' '}
                      <span className="text-lg font-semibold text-emerald-300">
                        ({result.attempt.accuracyPercent}%)
                      </span>
                    </h4>
                    <p className="mt-1 text-xs text-slate-300">
                      Best Score: {result.progress.bestScore}/{result.progress.totalQuestions} (
                      {result.progress.bestAccuracy}%) · Time: {formatTimer(result.attempt.durationSec)}
                    </p>
                  </div>

                  {/* Verified Star Reward Pill */}
                  <div className="rounded-2xl border border-amber-300/35 bg-[#090e1c]/90 px-4 py-3 text-right">
                    <p className="text-[10px] font-semibold tracking-wider text-amber-200/80 uppercase">
                      Stars Credited
                    </p>
                    <p className="mt-1 flex items-center justify-end gap-1.5 font-display text-2xl font-bold text-amber-300">
                      <Star className="h-5 w-5 fill-amber-300 text-amber-300" aria-hidden="true" />
                      <span>+{result.totalStarsAwarded}</span>
                    </p>
                    <div className="mt-1 space-y-0.5 text-[11px]">
                      <p
                        className={
                          result.completionStarsAwarded > 0
                            ? 'text-emerald-300'
                            : 'text-slate-400'
                        }
                      >
                        {result.completionStarsAwarded > 0
                          ? '+15 ★ First Completion Reward'
                          : 'First completion +15 ★ already claimed'}
                      </p>
                      <p
                        className={
                          result.perfectBonusAwarded > 0
                            ? 'text-amber-200'
                            : 'text-slate-400'
                        }
                      >
                        {result.perfectBonusAwarded > 0
                          ? '+5 ★ Perfect Score Bonus!'
                          : result.alreadyClaimedPerfect
                            ? 'Perfect bonus +5 ★ already claimed once'
                            : result.progress.perfectBonusClaimed
                              ? 'Perfect bonus +5 ★ unlocked on earlier attempt'
                              : 'Score 100% to unlock +5 ★ once'}
                      </p>
                    </div>
                  </div>
                </div>

                {result.upgradedBadge?.unlockedNewTier && (
                  <div
                    className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                      result.upgradedBadge.tier === 'platinum'
                        ? 'border-cyan-200/45 bg-gradient-to-r from-cyan-400/15 via-indigo-400/12 to-white/10'
                        : 'border-amber-300/45 bg-gradient-to-r from-amber-400/18 via-yellow-300/12 to-amber-500/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles
                        className={`h-4 w-4 shrink-0 ${
                          result.upgradedBadge.tier === 'platinum'
                            ? 'text-cyan-200'
                            : 'text-amber-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-bold text-white">
                          {result.upgradedBadge.tier === 'platinum'
                            ? '1,000+ ★ Milestone Reached — Platinum Elite Unlocked!'
                            : '500+ ★ Milestone Reached — Gold Badge Unlocked!'}
                        </p>
                        <p className="text-[11px] text-slate-300">
                          Your new prestige badge is now live across your profile and weekly leaderboard.
                        </p>
                      </div>
                    </div>
                    <SubscriptionBadge tier={result.upgradedBadge.tier} size="sm" />
                  </div>
                )}

                {/* Attempts & Action Buttons */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div className="flex items-center gap-2 text-xs">
                    {result.remainingAttempts > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-200">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {result.remainingAttempts} attempt
                          {result.remainingAttempts === 1 ? '' : 's'} remaining for this quiz
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-200">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          All {result.progress.maxAttempts} attempts used — further attempts locked
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {result.remainingAttempts > 0 && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/25"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Try Again ({result.remainingAttempts} left)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#060913] transition-colors hover:bg-amber-100"
                    >
                      <span>Back to Quiz Library</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Detailed Answer Key & NCERT Explanations */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <h4 className="font-display text-sm font-semibold text-white">
                    Verified Answer Key &amp; Explanations
                  </h4>
                </div>

                {result.reviews.map((item, idx) => (
                  <div
                    key={item.questionId}
                    className={`rounded-2xl border p-4 ${
                      item.isCorrect
                        ? 'border-emerald-400/25 bg-emerald-500/[0.05]'
                        : 'border-rose-400/25 bg-rose-500/[0.05]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs font-semibold text-white sm:text-sm">
                        <span className="mr-1.5 font-mono-tabular text-amber-300">Q{idx + 1}.</span>
                        {item.prompt}
                      </p>
                      {item.isCorrect ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Correct
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          Incorrect
                        </span>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {item.options.map((opt, optIdx) => {
                        const isCorrectOpt = optIdx === item.correctIndex;
                        const isUserPicked = optIdx === item.selectedIndex;
                        return (
                          <div
                            key={`${item.questionId}-${optIdx}`}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                              isCorrectOpt
                                ? 'border-emerald-400/50 bg-emerald-500/15 font-semibold text-emerald-100'
                                : isUserPicked
                                  ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                                  : 'border-white/8 bg-black/25 text-slate-400'
                            }`}
                          >
                            <span className="font-mono-tabular text-[11px] font-bold">
                              {OPTION_LETTERS[optIdx]}.
                            </span>
                            <span className="flex-1">{opt}</span>
                            {isCorrectOpt && (
                              <span className="text-[10px] text-emerald-300 uppercase">Answer</span>
                            )}
                            {isUserPicked && !isCorrectOpt && (
                              <span className="text-[10px] text-rose-300 uppercase">Yours</span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <p className="mt-3 rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs leading-relaxed text-slate-200">
                      <span className="font-semibold text-amber-200">Explanation: </span>
                      {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* ACTIVE QUESTION PLAYER */
            <div className="space-y-5">
              {/* Progress Bar & Question Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>
                    Question <strong className="text-white">{currentIndex + 1}</strong> of{' '}
                    {totalQuestions}
                  </span>
                  <span className="font-mono-tabular text-emerald-300">
                    {answeredCount}/{totalQuestions} answered ({progressPercent}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {quiz.questions.map((q, idx) => {
                    const isAnswered = typeof answers[idx] === 'number';
                    const isActive = idx === currentIndex;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        className={`h-8 w-8 rounded-lg border font-mono-tabular text-xs font-semibold transition-colors ${
                          isActive
                            ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                            : isAnswered
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                              : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reward Notice Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3.5 py-2 text-[11px] text-amber-100">
                <span>
                  {progress?.completionRewardClaimed
                    ? 'First completion +15 ★ already earned on this quiz.'
                    : 'Earn +15 ★ on first completion.'}
                </span>
                <span className="text-emerald-200">
                  {progress?.perfectBonusClaimed
                    ? 'Perfect +5 ★ bonus unlocked ✓'
                    : 'Score 100% for +5 ★ bonus (once)'}
                </span>
              </div>

              {/* Active Question Card */}
              {currentQuestion && (
                <div className="rounded-2xl border border-white/10 bg-[#0d1324] p-4 sm:p-5">
                  <p className="text-xs font-medium tracking-wide text-emerald-300/90 uppercase">
                    {quiz.chapter}
                  </p>
                  <h4 className="mt-2 font-display text-base leading-snug font-semibold text-white sm:text-lg">
                    {currentQuestion.prompt}
                  </h4>

                  <div className="mt-4 grid grid-cols-1 gap-2.5">
                    {currentQuestion.options.map((opt, optIdx) => {
                      const picked = answers[currentIndex] === optIdx;
                      return (
                        <button
                          key={`${currentQuestion.id}-opt-${optIdx}`}
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSelectOption(optIdx)}
                          className={`group flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all ${
                            picked
                              ? 'border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                              : 'border-white/10 bg-[#070b15] text-slate-200 hover:border-amber-300/40 hover:bg-white/[0.04]'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono-tabular text-xs font-bold transition-colors ${
                              picked
                                ? 'border-emerald-300 bg-emerald-400 text-[#050811]'
                                : 'border-white/15 bg-white/[0.04] text-slate-300 group-hover:border-amber-300/50'
                            }`}
                          >
                            {OPTION_LETTERS[optIdx]}
                          </span>
                          <span className="flex-1 leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Footer Navigation & Submit */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={currentIndex === 0 || submitting}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-2">
                  {currentIndex < totalQuestions - 1 ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setCurrentIndex((i) => Math.min(totalQuestions - 1, i + 1))}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/25"
                    >
                      <span>Next Question</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={!allAnswered || submitting}
                    onClick={() => void handleTriggerSubmit()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 px-5 py-2 text-xs font-bold text-[#050811] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Grading &amp; Crediting Stars...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Submit Quiz ({answeredCount}/{totalQuestions})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

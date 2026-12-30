import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Loader2,
  Lock,
  PartyPopper,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
  Wand2,
  XCircle,
} from 'lucide-react';
import type { QuizSubmissionResult } from '../../types/quiz';
import { SubscriptionBadge } from '../SubscriptionBadge';

export interface ParsedQuestionTag {
  tag: string | null;
  cleanPrompt: string;
  tone: 'amber' | 'emerald' | 'cyan' | 'indigo';
}

const QUESTION_TAG_RE =
  /^\[(Board PYQ Pattern|PYQ Pattern|NCERT Concept|NCERT Activity|Case-Based|Assertion[–-]Reason)\]\s*/i;

export function parseQuizQuestionTag(prompt: string): ParsedQuestionTag {
  const match = prompt.match(QUESTION_TAG_RE);
  if (!match) {
    return { tag: null, cleanPrompt: prompt, tone: 'emerald' };
  }
  const rawTag = match[1].replace(/\s+/g, ' ').trim();
  const lower = rawTag.toLowerCase();
  const tone: ParsedQuestionTag['tone'] = lower.includes('pyq')
    ? 'amber'
    : lower.includes('case')
      ? 'cyan'
      : lower.includes('assertion')
        ? 'indigo'
        : 'emerald';
  return {
    tag: rawTag,
    cleanPrompt: prompt.slice(match[0].length).trim() || prompt,
    tone,
  };
}

export function getQuestionTagClasses(tone: ParsedQuestionTag['tone']): string {
  switch (tone) {
    case 'amber':
      return 'border-amber-300/35 bg-amber-400/15 text-amber-200';
    case 'cyan':
      return 'border-cyan-300/35 bg-cyan-400/15 text-cyan-200';
    case 'indigo':
      return 'border-indigo-300/35 bg-indigo-400/15 text-indigo-200';
    default:
      return 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200';
  }
}

interface ConfettiPiece {
  id: number;
  xStart: number;
  xDrift: number;
  yPeak: number;
  yFall: number;
  rotate: number;
  scale: number;
  delay: number;
  duration: number;
  color: string;
  shape: 'ribbon' | 'dot' | 'diamond';
}

const PALETTES = {
  perfect: ['#fde047', '#34d399', '#38bdf8', '#f59e0b', '#f8fafc', '#a78bfa'],
  high: ['#34d399', '#fbbf24', '#38bdf8', '#6ee7b7', '#fde68a'],
  mid: ['#38bdf8', '#34d399', '#818cf8', '#fde68a'],
  encourage: ['#fbbf24', '#818cf8', '#34d399'],
} as const;

function buildConfettiPieces(accuracy: number, burstKey: number): ConfettiPiece[] {
  const count = accuracy === 100 ? 42 : accuracy >= 80 ? 32 : accuracy >= 60 ? 22 : 14;
  const palette =
    accuracy === 100
      ? PALETTES.perfect
      : accuracy >= 80
        ? PALETTES.high
        : accuracy >= 60
          ? PALETTES.mid
          : PALETTES.encourage;

  const shapes: ConfettiPiece['shape'][] = ['ribbon', 'dot', 'diamond'];

  return Array.from({ length: count }, (_, idx) => {
    const seed = (idx + 1) * 37 + burstKey * 19;
    const rand = (n: number) => {
      const x = Math.sin(seed * n) * 10000;
      return x - Math.floor(x);
    };
    const angle = (rand(1.3) - 0.5) * 2; // -1 to 1
    return {
      id: idx,
      xStart: 50 + (rand(2.1) - 0.5) * 16,
      xDrift: angle * (120 + rand(3.7) * 220),
      yPeak: -(65 + rand(4.3) * 115),
      yFall: 170 + rand(5.1) * 180,
      rotate: (rand(6.2) > 0.5 ? 1 : -1) * (240 + rand(7.1) * 420),
      scale: 0.75 + rand(8.4) * 0.6,
      delay: rand(9.1) * 0.28,
      duration: 1.9 + rand(10.7) * 1.1,
      color: palette[idx % palette.length],
      shape: shapes[idx % shapes.length],
    };
  });
}

function getTierMeta(accuracy: number) {
  if (accuracy === 100) {
    return {
      badge: 'PERFECT SCORE',
      headline: 'Unstoppable Mastery!',
      subtitle: '100% accuracy — you unlocked maximum glory on this topic.',
      ringStart: '#fde047',
      ringEnd: '#34d399',
      glowClass:
        'border-amber-300/40 bg-gradient-to-br from-amber-500/[0.16] via-[#0c1324] to-emerald-500/[0.14]',
      icon: Crown,
      iconBg: 'bg-amber-400/20 text-amber-200 ring-amber-300/45',
    };
  }
  if (accuracy >= 80) {
    return {
      badge: 'OUTSTANDING',
      headline: 'Brilliant Job!',
      subtitle: 'Strong command of the chapter — almost at a perfect streak.',
      ringStart: '#34d399',
      ringEnd: '#38bdf8',
      glowClass:
        'border-emerald-400/35 bg-gradient-to-br from-emerald-500/[0.14] via-[#0c1324] to-sky-500/[0.1]',
      icon: Trophy,
      iconBg: 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/40',
    };
  }
  if (accuracy >= 60) {
    return {
      badge: 'GREAT PROGRESS',
      headline: 'Well Played!',
      subtitle: 'Solid understanding — review the explanations to hit 100% next.',
      ringStart: '#38bdf8',
      ringEnd: '#34d399',
      glowClass:
        'border-sky-400/30 bg-gradient-to-br from-sky-500/[0.12] via-[#0c1324] to-emerald-500/[0.08]',
      icon: Award,
      iconBg: 'bg-sky-500/20 text-sky-200 ring-sky-400/40',
    };
  }
  return {
    badge: 'KEEP GOING',
    headline: 'Good Practice Run!',
    subtitle: 'Every mistake teaches a key concept. Check the solutions and try a fresh set!',
    ringStart: '#fbbf24',
    ringEnd: '#818cf8',
    glowClass:
      'border-indigo-400/30 bg-gradient-to-br from-indigo-500/[0.12] via-[#0c1324] to-amber-500/[0.08]',
    icon: Target,
    iconBg: 'bg-indigo-500/20 text-indigo-200 ring-indigo-400/40',
  };
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface QuizCelebrationBannerProps {
  result: QuizSubmissionResult;
  onRetry: () => void;
  onClose: () => void;
  onGenerateFreshSameTopic?: () => void;
  generatingFresh?: boolean;
  freshError?: string;
}

export function QuizCelebrationBanner({
  result,
  onRetry,
  onClose,
  onGenerateFreshSameTopic,
  generatingFresh = false,
  freshError = '',
}: QuizCelebrationBannerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [burstKey, setBurstKey] = useState(1);
  const [displayAccuracy, setDisplayAccuracy] = useState(0);
  const [displayScore, setDisplayScore] = useState(0);

  const accuracy = result.attempt.accuracyPercent;
  const totalQuestions = result.attempt.totalQuestions;
  const score = result.attempt.score;
  const incorrectCount = Math.max(0, totalQuestions - score);
  const tier = getTierMeta(accuracy);
  const TierIcon = tier.icon;

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (Math.min(100, Math.max(0, accuracy)) / 100) * circumference;

  const confettiPieces = useMemo(
    () => (prefersReducedMotion ? [] : buildConfettiPieces(accuracy, burstKey)),
    [accuracy, burstKey, prefersReducedMotion],
  );

  // Smooth count-up for score & accuracy
  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayAccuracy(accuracy);
      setDisplayScore(score);
      return;
    }
    const start = performance.now();
    const duration = 950;
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayAccuracy(Math.round(accuracy * eased));
      setDisplayScore(Math.round(score * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [accuracy, prefersReducedMotion, score]);

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      className={`relative overflow-hidden rounded-2xl border p-5 sm:p-6 ${tier.glowClass}`}
    >
      {/* Celebratory ambient halo */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.6 }}
        animate={prefersReducedMotion ? undefined : { opacity: [0, 0.65, 0.25], scale: [0.6, 1.25, 1] }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -top-20 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${tier.ringStart}55, transparent 70%)` }}
      />

      {/* GPU-accelerated Confetti Burst Overlay */}
      {!prefersReducedMotion && (
        <div
          key={burstKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {confettiPieces.map((piece) => (
            <motion.span
              key={piece.id}
              initial={{
                x: 0,
                y: 42,
                scale: 0,
                rotate: 0,
                opacity: 1,
              }}
              animate={{
                x: [0, piece.xDrift * 0.65, piece.xDrift],
                y: [42, piece.yPeak, piece.yFall],
                scale: [0, piece.scale, piece.scale * 0.85],
                rotate: piece.rotate,
                opacity: [1, 1, 0],
              }}
              transition={{
                duration: piece.duration,
                delay: piece.delay,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                left: `${piece.xStart}%`,
                top: '36%',
                backgroundColor: piece.color,
              }}
              className={
                piece.shape === 'dot'
                  ? 'absolute h-2 w-2 rounded-full'
                  : piece.shape === 'diamond'
                    ? 'absolute h-2.5 w-2.5 rotate-45 rounded-[2px]'
                    : 'absolute h-1.5 w-3.5 rounded-[1px]'
              }
            />
          ))}
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Score Ring + Celebratory Heading */}
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
              <defs>
                <linearGradient id="quiz-celebrate-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={tier.ringStart} />
                  <stop offset="100%" stopColor={tier.ringEnd} />
                </linearGradient>
              </defs>
              <circle
                cx="56"
                cy="56"
                r={radius}
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="9"
                fill="none"
              />
              <motion.circle
                cx="56"
                cy="56"
                r={radius}
                stroke="url(#quiz-celebrate-ring)"
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                initial={prefersReducedMotion ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: targetOffset }}
                transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-bold tabular-nums text-white">
                {displayAccuracy}%
              </span>
              <span className="font-mono-tabular text-[11px] font-semibold text-emerald-200">
                {displayScore}/{totalQuestions}
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <motion.span
                initial={prefersReducedMotion ? false : { scale: 0, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 18, delay: 0.12 }}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full ring-1 ${tier.iconBg}`}
              >
                <TierIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </motion.span>
              <span className="rounded-md border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-200 uppercase">
                {tier.badge}
              </span>
              <span className="text-[11px] font-medium text-slate-300">
                Attempt {result.attempt.attemptNumber} of {result.progress.maxAttempts}
              </span>
              {!prefersReducedMotion && (
                <button
                  type="button"
                  onClick={() => setBurstKey((k) => k + 1)}
                  title="Replay celebration animation"
                  aria-label="Replay celebration animation"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-amber-200 transition-colors hover:bg-white/[0.12]"
                >
                  <PartyPopper className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <motion.h4
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.14 }}
              className="mt-2 font-display text-xl font-bold tracking-tight text-white sm:text-2xl"
            >
              {tier.headline}
            </motion.h4>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-300">
              {tier.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Verified Stars Credited Card */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.22 }}
          className="shrink-0 rounded-2xl border border-amber-300/35 bg-[#070b16]/90 px-4 py-3 text-center sm:text-right"
        >
          <p className="text-[10px] font-semibold tracking-wider text-amber-200/80 uppercase">
            Stars Credited
          </p>
          <p className="mt-1 flex items-center justify-center gap-1.5 font-display text-2xl font-bold tabular-nums text-amber-300 sm:justify-end">
            <Star className="h-5 w-5 fill-amber-300 text-amber-300" aria-hidden="true" />
            <span>+{result.totalStarsAwarded}</span>
          </p>
          <div className="mt-1 space-y-0.5 text-[11px]">
            <p className={result.completionStarsAwarded > 0 ? 'text-emerald-300' : 'text-slate-400'}>
              {result.completionStarsAwarded > 0
                ? '+15 ★ First Completion'
                : 'Completion +15 ★ claimed'}
            </p>
            <p className={result.perfectBonusAwarded > 0 ? 'text-amber-200' : 'text-slate-400'}>
              {result.perfectBonusAwarded > 0
                ? '+5 ★ Perfect Bonus!'
                : result.alreadyClaimedPerfect || result.progress.perfectBonusClaimed
                  ? 'Perfect bonus unlocked ✓'
                  : 'Hit 100% for +5 ★'}
            </p>
          </div>
        </motion.div>
      </div>

      {/* Quick Score Breakdown Strip */}
      <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-400/20 bg-black/25 px-3 py-2 text-center">
          <p className="flex items-center justify-center gap-1 text-[10px] font-medium text-emerald-300 uppercase">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Correct
          </p>
          <p className="mt-0.5 font-mono-tabular text-sm font-bold text-white">{score}</p>
        </div>
        <div className="rounded-xl border border-rose-400/20 bg-black/25 px-3 py-2 text-center">
          <p className="flex items-center justify-center gap-1 text-[10px] font-medium text-rose-300 uppercase">
            <XCircle className="h-3 w-3" aria-hidden="true" />
            Incorrect
          </p>
          <p className="mt-0.5 font-mono-tabular text-sm font-bold text-white">{incorrectCount}</p>
        </div>
        <div className="rounded-xl border border-amber-300/20 bg-black/25 px-3 py-2 text-center">
          <p className="flex items-center justify-center gap-1 text-[10px] font-medium text-amber-200 uppercase">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            Best Score
          </p>
          <p className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
            {result.progress.bestScore}/{result.progress.totalQuestions}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-center">
          <p className="flex items-center justify-center gap-1 text-[10px] font-medium text-slate-300 uppercase">
            <Clock className="h-3 w-3 text-sky-300" aria-hidden="true" />
            Time Taken
          </p>
          <p className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
            {formatTimer(result.attempt.durationSec)}
          </p>
        </div>
      </div>

      {/* Prestige Badge Upgrade Callout */}
      {result.upgradedBadge?.unlockedNewTier && (
        <div
          className={`relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
            result.upgradedBadge.tier === 'platinum'
              ? 'border-cyan-200/45 bg-gradient-to-r from-cyan-400/15 via-indigo-400/12 to-white/10'
              : 'border-amber-300/45 bg-gradient-to-r from-amber-400/18 via-yellow-300/12 to-amber-500/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles
              className={`h-4 w-4 shrink-0 ${
                result.upgradedBadge.tier === 'platinum' ? 'text-cyan-200' : 'text-amber-300'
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

      {freshError && (
        <p className="relative z-10 mt-3 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {freshError}
        </p>
      )}

      {/* Footer Actions */}
      <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <div className="flex items-center gap-2 text-xs">
          {result.remainingAttempts > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {result.remainingAttempts} attempt
                {result.remainingAttempts === 1 ? '' : 's'} remaining for this set
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-200">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                All {result.progress.maxAttempts} attempts used — try fresh AI questions!
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onGenerateFreshSameTopic && (
            <button
              type="button"
              disabled={generatingFresh}
              onClick={onGenerateFreshSameTopic}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 px-4 py-2 text-xs font-bold text-[#050811] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generatingFresh ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Generating New Set...</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Questions (Same Topic)</span>
                </>
              )}
            </button>
          )}

          {result.remainingAttempts > 0 && (
            <button
              type="button"
              disabled={generatingFresh}
              onClick={onRetry}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry ({result.remainingAttempts} left)</span>
            </button>
          )}

          <button
            type="button"
            disabled={generatingFresh}
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] disabled:opacity-50"
          >
            <span>Back to Library</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}

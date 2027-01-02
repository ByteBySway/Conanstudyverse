import { useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { useRef } from 'react';
import { CONAN_EASE, TactileShimmerButton } from './BentoSpotlightCard';

/* -------------------------------------------------------------------------- */
/* Demo 1: Auto-typing exam prompt bar that bursts into a crisp answer card   */
/* -------------------------------------------------------------------------- */

const SAMPLE_PROMPTS = [
  {
    q: 'State Ohm’s law with formula and SI unit.',
    subject: 'Physics · Class 10',
    formula: 'V = I × R',
    steps: [
      'Current (I) is directly proportional to potential difference (V) at constant temperature.',
      'SI unit of resistance (R) is the Ohm (Ω) = 1 V / A.',
    ],
  },
  {
    q: 'Find the roots of x² − 5x + 6 = 0.',
    subject: 'Mathematics · Quadratic Equations',
    formula: 'x = 2, x = 3',
    steps: [
      'Split the middle term: x² − 2x − 3x + 6 = 0.',
      'Factorise: (x − 2)(x − 3) = 0 ⇒ x = 2 or 3.',
    ],
  },
  {
    q: 'Balance: Fe + H₂O → Fe₃O₄ + H₂',
    subject: 'Chemistry · Chemical Reactions',
    formula: '3Fe + 4H₂O → Fe₃O₄ + 4H₂',
    steps: [
      'Match iron (3 on both sides) and oxygen (4 on both sides).',
      'Balance hydrogen atoms with 4H₂ on the right.',
    ],
  },
] as const;

interface LiveTypingPromptDemoProps {
  promptInput: string;
  onPromptChange: (value: string) => void;
  onSubmitPrompt: (e: React.FormEvent) => void;
  onLaunchSample: (prompt: string) => void;
}

export function LiveTypingPromptDemo({
  promptInput,
  onPromptChange,
  onSubmitPrompt,
  onLaunchSample,
}: LiveTypingPromptDemoProps) {
  const prefersReduced = useReducedMotion();
  const [sampleIndex, setSampleIndex] = useState(0);
  const [typedText, setTypedText] = useState<string>(SAMPLE_PROMPTS[0].q);
  const [showAnswer, setShowAnswer] = useState(true);
  const [isFocused, setIsFocused] = useState(false);

  const activeSample = SAMPLE_PROMPTS[sampleIndex];

  useEffect(() => {
    if (prefersReduced || isFocused || promptInput.trim().length > 0) {
      return;
    }

    let cancelled = false;
    let charIdx = 0;
    let timerId = 0;

    setShowAnswer(false);
    setTypedText('');

    const full = SAMPLE_PROMPTS[sampleIndex].q;

    const typeNext = () => {
      if (cancelled) return;
      charIdx += 1;
      setTypedText(full.slice(0, charIdx));
      if (charIdx < full.length) {
        timerId = window.setTimeout(typeNext, 34);
      } else {
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          setShowAnswer(true);
          timerId = window.setTimeout(() => {
            if (cancelled) return;
            setSampleIndex((prev) => (prev + 1) % SAMPLE_PROMPTS.length);
          }, 3400);
        }, 280);
      }
    };

    timerId = window.setTimeout(typeNext, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [sampleIndex, prefersReduced, isFocused, promptInput]);

  return (
    <div className="mt-6 flex flex-1 flex-col justify-between gap-4">
      {/* Live auto-typing preview window */}
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#08080a] p-4">
        <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
          <span className="truncate font-medium text-[#a5b4fc]">{activeSample.subject}</span>
          <button
            type="button"
            onClick={() => onLaunchSample(activeSample.q)}
            className="shrink-0 whitespace-nowrap font-medium text-slate-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818cf8]"
          >
            Try this prompt
          </button>
        </div>

        <div className="mt-2.5 flex min-h-[26px] items-center text-sm font-medium text-slate-100">
          <span className="truncate">{typedText || '\u00A0'}</span>
          {!prefersReduced && !showAnswer && !isFocused && (
            <motion.span
              aria-hidden="true"
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 0.75, repeat: Infinity }}
              className="ml-0.5 inline-block h-4 w-[2px] shrink-0 bg-[#a5b4fc]"
            />
          )}
        </div>

        <AnimatePresence mode="wait">
          {showAnswer ? (
            <motion.div
              key={sampleIndex}
              initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="mt-3 rounded-lg border border-[#818cf8]/22 bg-[#6366f1]/[0.05] p-3"
            >
              <p className="font-mono-tabular text-xs font-semibold text-[#a5b4fc]">
                {activeSample.formula}
              </p>
              <div className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-300">
                {activeSample.steps.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="typing-placeholder"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              className="mt-3 flex min-h-[76px] items-center rounded-lg border border-white/[0.05] bg-white/[0.015] px-3 text-xs text-slate-500"
            >
              Preparing step-by-step NCERT derivation…
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Real interactive prompt input bar */}
      <form onSubmit={onSubmitPrompt} className="flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          value={promptInput}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Ask about Ohm’s law, quadratic roots, or photosynthesis…"
          aria-label="Ask CONAN AI a study question"
          className="conan-dark-input min-h-[48px] flex-1 rounded-xl border border-white/[0.12] bg-[#070709] px-4 text-sm text-white outline-none transition-colors placeholder:text-slate-500 focus:border-[#818cf8]/60"
        />
        <TactileShimmerButton type="submit" alwaysShimmer className="min-h-[48px] shrink-0 px-6">
          <span>Ask CONAN</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </TactileShimmerButton>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Demo 2: 3D Flip-Card Deck (spring physics stiffness: 300, damping: 25)     */
/* -------------------------------------------------------------------------- */

const FLASHCARD_DECK = [
  {
    id: 'optics',
    meta: 'Physics · Light',
    front: 'Mirror Formula & Magnification',
    hint: 'Click to reveal derivation note',
    backFormula: '1/f = 1/v + 1/u   ·   m = −v/u',
    backBody:
      'Use Cartesian sign convention: focal length (f) is negative for concave mirrors and positive for convex mirrors.',
  },
  {
    id: 'chem',
    meta: 'Chemistry · Acids & Bases',
    front: 'Why does dry HCl gas not change dry litmus?',
    hint: 'Click to flip card',
    backFormula: 'HCl + H₂O → H₃O⁺ + Cl⁻',
    backBody:
      'Acidic behaviour appears only when H⁺ (H₃O⁺) ions dissociate in aqueous solution; dry gas has no free ions.',
  },
  {
    id: 'maths',
    meta: 'Mathematics · Trigonometry',
    front: 'Fundamental Pythagorean Identity',
    hint: 'Click to flip card',
    backFormula: 'sin²θ + cos²θ = 1',
    backBody:
      'Divide by cos²θ for 1 + tan²θ = sec²θ, or by sin²θ for 1 + cot²θ = cosec²θ.',
  },
] as const;

export function FlashcardDeckDemo({ onOpenStudyZone }: { onOpenStudyZone: () => void }) {
  const prefersReduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const card = FLASHCARD_DECK[index];

  const handleStep = (delta: number) => {
    setFlipped(false);
    setIndex((prev) => (prev + delta + FLASHCARD_DECK.length) % FLASHCARD_DECK.length);
  };

  return (
    <div className="mt-5 flex flex-1 flex-col justify-between gap-4">
      <div className="perspective-1200 relative min-h-[196px]">
        {/* Subtle stacked card depth layer behind active card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 -bottom-2 h-full rounded-xl border border-white/[0.06] bg-white/[0.02]"
        />
        <motion.button
          type="button"
          onClick={() => setFlipped((prev) => !prev)}
          whileHover={prefersReduced ? undefined : { y: -4, scale: 1.015 }}
          whileTap={prefersReduced ? undefined : { scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          aria-label={`${card.front}. ${flipped ? 'Showing answer' : 'Tap to flip for answer'}`}
          className="relative h-full min-h-[196px] w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#818cf8]"
        >
          <motion.div
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="preserve-3d relative h-full min-h-[196px] w-full"
          >
            {/* Front face */}
            <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-xl border border-white/[0.12] bg-gradient-to-br from-[#121a30] via-[#101013] to-[#070b18] p-5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="text-[#a5b4fc]">{card.meta}</span>
                <span className="font-mono-tabular">
                  {index + 1} / {FLASHCARD_DECK.length}
                </span>
              </div>
              <p className="font-display text-lg font-semibold leading-snug tracking-tight text-white [text-wrap:balance]">
                {card.front}
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <RotateCw className="h-3.5 w-3.5 text-[#a5b4fc]" aria-hidden="true" />
                <span>{card.hint}</span>
              </span>
            </div>

            {/* Back face */}
            <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-xl border border-[#818cf8]/35 bg-gradient-to-br from-[#1c1a16] via-[#141310] to-[#0c0b09] p-5">
              <div className="flex items-center justify-between text-[11px] text-[#a5b4fc]">
                <span>Answer</span>
                <span className="font-mono-tabular">
                  {index + 1} / {FLASHCARD_DECK.length}
                </span>
              </div>
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-white">
                  {card.backFormula}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{card.backBody}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#a5b4fc]/85">
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tap to flip back</span>
              </span>
            </div>
          </motion.div>
        </motion.button>
      </div>

      {/* Deck controls */}
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            aria-label="Previous flashcard"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818cf8]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label="Next flashcard"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818cf8]"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenStudyZone}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[#a5b4fc] transition-colors hover:text-white"
        >
          <span>Full Study Zone</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Demo 3: Animated Exam Score Progress Ring (whileInView smooth fill)        */
/* -------------------------------------------------------------------------- */

interface ScoreRingDemoProps {
  xp: number;
  unlockedCount: number;
  totalBadges: number;
  isSignedIn: boolean;
  onAction: () => void;
}

export function ExamScoreRingDemo({
  xp,
  unlockedCount,
  totalBadges,
  isSignedIn,
  onAction,
}: ScoreRingDemoProps) {
  const prefersReduced = useReducedMotion();
  const ringRef = useRef<HTMLDivElement>(null);
  const inView = useInView(ringRef, { once: true, amount: 0.25 });

  // Use real signed-in XP progress when available; clearly label sample preview for guests
  const hasRealProgress = isSignedIn && xp > 0;
  const targetPercent = hasRealProgress
    ? Math.min(100, Math.max(8, Math.round(((xp % 500) / 500) * 100)))
    : 84;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - targetPercent / 100);

  const [displayNum, setDisplayNum] = useState(prefersReduced ? targetPercent : 0);

  useEffect(() => {
    if (prefersReduced) {
      setDisplayNum(targetPercent);
      return;
    }
    if (!inView) return;

    let rafId = 0;
    const duration = 950;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Cubic-bezier approximation of [0.22, 1, 0.36, 1]
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayNum(Math.round(targetPercent * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [inView, targetPercent, prefersReduced]);

  const breakdown = hasRealProgress
    ? [
        { label: 'Total XP', value: `${xp} XP`, pct: targetPercent },
        {
          label: 'Badges',
          value: `${unlockedCount}/${Math.max(1, totalBadges)}`,
          pct: Math.round((unlockedCount / Math.max(1, totalBadges)) * 100),
        },
      ]
    : [
        { label: 'Physics (Sample)', value: '91%', pct: 91 },
        { label: 'Maths (Sample)', value: '82%', pct: 82 },
        { label: 'Chemistry (Sample)', value: '79%', pct: 79 },
      ];

  return (
    <div ref={ringRef} className="mt-5 flex flex-1 flex-col justify-between gap-5">
      <div className="flex items-center gap-5">
        <div className="relative h-32 w-32 shrink-0">
          <svg
            viewBox="0 0 128 128"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={`${hasRealProgress ? 'XP progress' : 'Sample exam readiness'} ${targetPercent} percent`}
          >
            <defs>
              <linearGradient id="conan-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f5f7ff" />
                <stop offset="100%" stopColor="#a5b4fc" />
              </linearGradient>
            </defs>
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="10"
            />
            <motion.circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="url(#conan-ring-grad)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={prefersReduced ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
              whileInView={{ strokeDashoffset: targetOffset }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 1.05, ease: CONAN_EASE }}
            />
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display font-mono-tabular text-2xl font-semibold text-white">
              {displayNum}%
            </span>
            <span className="text-[11px] text-slate-400">
              {hasRealProgress ? 'Next tier' : 'Preview'}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          {breakdown.map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-slate-300">{row.label}</span>
                <span className="font-mono-tabular shrink-0 text-slate-100">{row.value}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  initial={prefersReduced ? { scaleX: row.pct / 100 } : { scaleX: 0 }}
                  whileInView={{ scaleX: row.pct / 100 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.85, ease: CONAN_EASE }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full w-full rounded-full bg-gradient-to-r from-[#f5f7ff] to-[#a5b4fc]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onAction}
        className="inline-flex cursor-pointer items-center gap-1.5 self-start whitespace-nowrap text-xs font-semibold text-[#a5b4fc] transition-colors hover:text-white"
      >
        <span>{hasRealProgress ? 'Boost your score today' : 'Start today’s Daily Drop'}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

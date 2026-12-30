import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowRight, RotateCw, Swords } from 'lucide-react';
import { CONAN_EASE, TactileShimmerButton } from './BentoSpotlightCard';

interface StickyStoryShowcaseProps {
  onOpenChat: (initialPrompt?: string) => void;
  onOpenStudyZone: () => void;
  onOpenDuel: () => void;
}

interface StoryChapter {
  id: string;
  number: string;
  kicker: string;
  title: string;
  description: string;
  highlights: readonly string[];
  ctaLabel: string;
  action: 'chat' | 'study' | 'duel';
  prompt?: string;
}

const STORY_CHAPTERS: readonly StoryChapter[] = [
  {
    id: 'revision',
    number: '01',
    kicker: 'Instant Chapter Revision',
    title: 'Turn dense NCERT chapters into clear steps.',
    description:
      'Ask in English, Hindi, or Hinglish. CONAN AI breaks every theorem, numerical, and chemical reaction into exam-ready derivations with verified formulas and SI units.',
    highlights: ['Step-by-step derivations', 'Common exam trap alerts', 'Hindi, Hinglish & English'],
    ctaLabel: 'Revise a chapter now',
    action: 'chat',
    prompt: 'Give me a crisp Class 10 Electricity chapter revision sheet with formulas.',
  },
  {
    id: 'flashcards',
    number: '02',
    kicker: 'Smart Flashcards',
    title: 'Lock in formulas through active recall.',
    description:
      'Flip between concept prompts and verified answers using crisp recall cards designed for rapid revision the night before unit tests and board exams.',
    highlights: ['Physics, Chemistry & Maths', 'Formula-first backs', 'Zero clutter review'],
    ctaLabel: 'Open Study Zone',
    action: 'study',
  },
  {
    id: 'readiness',
    number: '03',
    kicker: 'Exam Readiness Score',
    title: 'Spot weak topics before exam day.',
    description:
      'Track chapter-level accuracy, Daily Drop recall streaks, and XP earned from real practice so you always know which subject deserves your next 20 minutes.',
    highlights: ['Subject-level breakdown', 'Honest practice tracking', 'Daily recall reminders'],
    ctaLabel: 'Start a quick check',
    action: 'chat',
    prompt: 'Quiz me on Class 10 Light Reflection and Refraction with 3 board-style questions.',
  },
  {
    id: 'duels',
    number: '04',
    kicker: '60-Second Live Duels',
    title: 'Turn revision into a challenge with friends.',
    description:
      'Create a 5-question match, drop the link on WhatsApp, and compete on identical server-scored questions for up to 600 points per round.',
    highlights: ['Same 5 NCERT questions', 'Server-verified speed scoring', 'Shareable duel links'],
    ctaLabel: 'Create a Duel',
    action: 'duel',
  },
];

function RevisionPreviewMockup() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="text-blue-300">Physics · Electricity</span>
        <span>Chapter Summary</span>
      </div>
      <h4 className="font-display text-xl font-semibold tracking-tight text-white">
        Ohm’s Law &amp; Series Circuits
      </h4>
      <div className="space-y-2.5 text-sm text-slate-300">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
          <p className="font-mono-tabular text-xs font-semibold text-sky-200">
            V = I · R &nbsp;&nbsp;|&nbsp;&nbsp; R_eq = R₁ + R₂ + R₃
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            In a series loop, current stays identical through every resistor while voltage divides
            proportionally to resistance.
          </p>
        </div>
        <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5">
          <p className="text-xs font-semibold text-amber-200">Exam Trap</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Always convert mA to Amperes (÷ 1000) before substituting into V = I × R.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-white/[0.08] pt-3.5 text-center text-xs">
        <div>
          <p className="font-mono-tabular text-sm font-semibold text-white">P = VI</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Power</p>
        </div>
        <div>
          <p className="font-mono-tabular text-sm font-semibold text-white">H = I²Rt</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Heating</p>
        </div>
        <div>
          <p className="font-mono-tabular text-sm font-semibold text-white">1 kWh</p>
          <p className="mt-0.5 text-[11px] text-slate-400">3.6 × 10⁶ J</p>
        </div>
      </div>
    </div>
  );
}

function FlashcardPreviewMockup() {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="text-indigo-300">Active Recall · Sample Deck</span>
        <span>Tap card to flip</span>
      </div>
      <div className="perspective-1200">
        <motion.button
          type="button"
          onClick={() => setFlipped((p) => !p)}
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          className="relative min-h-[210px] w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-400"
        >
          <motion.div
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="preserve-3d relative min-h-[210px] w-full"
          >
            <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-xl border border-white/12 bg-white/[0.04] p-5">
              <span className="text-xs text-sky-300">Mathematics · Coordinate Geometry</span>
              <p className="font-display text-xl font-semibold tracking-tight text-white [text-wrap:balance]">
                What is the Distance Formula between A(x₁, y₁) and B(x₂, y₂)?
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <RotateCw className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                <span>Click to reveal answer</span>
              </span>
            </div>
            <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-xl border border-indigo-400/35 bg-indigo-500/[0.1] p-5">
              <span className="text-xs text-indigo-200">Verified Answer</span>
              <div>
                <p className="font-mono-tabular text-base font-semibold text-white">
                  d = √[(x₂ − x₁)² + (y₂ − y₁)²]
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-200">
                  Derived directly from the Pythagoras theorem on the right triangle formed by the
                  x and y differences.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-indigo-200">
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Click to flip back</span>
              </span>
            </div>
          </motion.div>
        </motion.button>
      </div>
    </div>
  );
}

function ReadinessPreviewMockup() {
  const rows = [
    { name: 'Physics · Optics & Electricity', score: 91 },
    { name: 'Mathematics · Quadratic & Trig', score: 84 },
    { name: 'Chemistry · Carbon Compounds', score: 78 },
  ];
  const radius = 44;
  const c = 2 * Math.PI * radius;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="text-blue-300">Illustrative Preview</span>
        <span>Class 10 Boards</span>
      </div>
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
            <circle cx="56" cy="56" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
            <motion.circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="#60a5fa"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={c}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: c * (1 - 0.84) }}
              transition={{ duration: 0.9, ease: CONAN_EASE }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display font-mono-tabular text-2xl font-semibold text-white">84%</span>
            <span className="text-[11px] text-slate-400">Sample</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          {rows.map((r) => (
            <div key={r.name}>
              <div className="flex justify-between gap-2 text-xs">
                <span className="truncate text-slate-300">{r.name}</span>
                <span className="font-mono-tabular text-white">{r.score}%</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: r.score / 100 }}
                  transition={{ duration: 0.75, ease: CONAN_EASE }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full w-full rounded-full bg-gradient-to-r from-blue-400 to-indigo-400"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="border-t border-white/[0.08] pt-3.5 text-xs text-slate-400">
        Next focus suggestion: practice 5 balanced redox reactions to push Chemistry past 85%.
      </p>
    </div>
  );
}

function DuelPreviewMockup({ onOpenDuel }: { onOpenDuel: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="text-sky-300">CONAN DUEL · 5 Questions</span>
        <span className="font-mono-tabular">60s round</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-blue-400/25 bg-blue-500/[0.08] p-4">
          <p className="text-xs text-blue-200">Player A</p>
          <p className="font-display font-mono-tabular mt-1 text-2xl font-semibold text-white">540</p>
          <p className="mt-1 text-[11px] text-slate-400">5/5 accurate · fast bonus</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs text-slate-300">Player B</p>
          <p className="font-display font-mono-tabular mt-1 text-2xl font-semibold text-slate-200">480</p>
          <p className="mt-1 text-[11px] text-slate-400">4/5 accurate · live link</p>
        </div>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs text-slate-300">
        <span>Illustrative match format</span>
        <button
          type="button"
          onClick={onOpenDuel}
          className="inline-flex cursor-pointer items-center gap-1 font-semibold text-blue-300 hover:text-blue-200"
        >
          <Swords className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Host live match</span>
        </button>
      </div>
    </div>
  );
}

export function StickyStoryShowcase({
  onOpenChat,
  onOpenStudyZone,
  onOpenDuel,
}: StickyStoryShowcaseProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const chapterRefs = useRef<Array<HTMLElement | null>>([]);
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  // Scroll-linked parallax depth for ambient glow orbs and subtle floating badges
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const orbOneY = useTransform(scrollYProgress, [0, 1], [-55, 65]);
  const orbTwoY = useTransform(scrollYProgress, [0, 1], [60, -70]);
  const badgeTopY = useTransform(scrollYProgress, [0, 1], [26, -34]);
  const badgeBottomY = useTransform(scrollYProgress, [0, 1], [-22, 30]);
  const mockupScrollTilt = useTransform(scrollYProgress, [0, 0.5, 1], [4, 0, -4]);

  // Subtle interactive 3D pointer tilt for the sticky preview card
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const smoothTiltX = useSpring(tiltX, { stiffness: 220, damping: 24 });
  const smoothTiltY = useSpring(tiltY, { stiffness: 220, damping: 24 });

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const rawIdx = entry.target.getAttribute('data-chapter-index');
            const idx = rawIdx ? Number(rawIdx) : 0;
            if (Number.isInteger(idx) && idx >= 0 && idx < STORY_CHAPTERS.length) {
              setActiveIndex(idx);
            }
          }
        });
      },
      { rootMargin: '-38% 0px -42% 0px', threshold: 0.05 },
    );

    chapterRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    tiltX.set(-py * 8);
    tiltY.set(px * 9);
  };

  const handleStageMouseLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  const triggerChapterAction = (chapter: StoryChapter) => {
    if (chapter.action === 'duel') onOpenDuel();
    else if (chapter.action === 'study') onOpenStudyZone();
    else onOpenChat(chapter.prompt);
  };

  const activeChapter = STORY_CHAPTERS[activeIndex];

  const renderMockupContent = (idx: number) => {
    if (idx === 1) return <FlashcardPreviewMockup />;
    if (idx === 2) return <ReadinessPreviewMockup />;
    if (idx === 3) return <DuelPreviewMockup onOpenDuel={onOpenDuel} />;
    return <RevisionPreviewMockup />;
  };

  return (
    <section
      ref={sectionRef}
      id="how-conan-helps"
      aria-label="How CONAN AI guides your study journey"
      className="relative overflow-x-clip bg-[#04060c] py-24 text-slate-100 sm:py-32"
    >
      {/* Parallax ambient studio glow orbs (compositor transform only) */}
      <motion.div
        aria-hidden="true"
        style={prefersReduced ? undefined : { y: orbOneY }}
        className="pointer-events-none absolute -left-28 top-16 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.16),transparent_70%)] blur-3xl will-change-transform"
      />
      <motion.div
        aria-hidden="true"
        style={prefersReduced ? undefined : { y: orbTwoY }}
        className="pointer-events-none absolute -right-28 bottom-24 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.16),transparent_70%)] blur-3xl will-change-transform"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: CONAN_EASE }}
          className="max-w-2xl"
        >
          <p className="text-xs font-medium tracking-[0.14em] text-blue-300/90">
            How CONAN AI works
          </p>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl">
            Every study session,{' '}
            <span className="bg-gradient-to-r from-blue-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent">
              calm and structured.
            </span>
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Scroll through the four stages students use most—from first doubt to final exam
            readiness.
          </p>
        </motion.div>

        {/* Mobile interactive chapter switcher + preview (zero horizontal overflow) */}
        <div className="mt-10 lg:hidden">
          <div className="flex flex-wrap gap-2">
            {STORY_CHAPTERS.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`min-h-[42px] cursor-pointer whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  activeIndex === idx
                    ? 'border-blue-400/45 bg-blue-500/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                }`}
              >
                {ch.number}. {ch.kicker.split(' ')[0]}
              </button>
            ))}
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeChapter.id}
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: CONAN_EASE }}
              >
                {renderMockupContent(activeIndex)}
              </motion.div>
            </AnimatePresence>
            <div className="mt-5 border-t border-white/[0.08] pt-4">
              <h3 className="font-display text-lg font-semibold tracking-tight text-white">
                {activeChapter.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                {activeChapter.description}
              </p>
              <TactileShimmerButton
                onClick={() => triggerChapterAction(activeChapter)}
                className="mt-4 w-full"
              >
                <span>{activeChapter.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </TactileShimmerButton>
            </div>
          </div>
        </div>

        {/* Desktop Sticky Scroll Storytelling Split */}
        <div className="mt-16 hidden lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start lg:gap-16">
          {/* Left scrolling chapters */}
          <div className="space-y-4">
            {STORY_CHAPTERS.map((chapter, idx) => {
              const isActive = idx === activeIndex;
              return (
                <article
                  key={chapter.id}
                  data-chapter-index={idx}
                  ref={(el) => {
                    chapterRefs.current[idx] = el;
                  }}
                  onClick={() => setActiveIndex(idx)}
                  className={`flex min-h-[340px] cursor-pointer flex-col justify-center border-b border-white/[0.07] py-12 transition-opacity duration-300 last:border-b-0 ${
                    isActive ? 'opacity-100' : 'opacity-45 hover:opacity-75'
                  }`}
                >
                  <p className="text-xs font-medium tracking-[0.12em] text-blue-300">
                    {chapter.number}. {chapter.kicker}
                  </p>
                  <h3 className="font-display mt-3 max-w-md text-3xl font-semibold leading-tight tracking-tight text-white [text-wrap:balance]">
                    {chapter.title}
                  </h3>
                  <p className="mt-4 max-w-md text-base leading-relaxed text-slate-300/90">
                    {chapter.description}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    {chapter.highlights.map((item, i) => (
                      <span key={item} className="inline-flex items-center gap-3">
                        {i > 0 && <span aria-hidden="true">·</span>}
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
                  <div className="mt-7">
                    <TactileShimmerButton
                      variant={isActive ? 'primary' : 'secondary'}
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerChapterAction(chapter);
                      }}
                    >
                      <span>{chapter.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </TactileShimmerButton>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Right pinned 3D-tilted interactive mockup */}
          <div className="sticky top-28 pb-8">
            <div
              onMouseMove={handleStageMouseMove}
              onMouseLeave={handleStageMouseLeave}
              className="perspective-1200 relative mx-auto max-w-xl"
            >
              {/* Floating parallax context badges (desktop decorative layers) */}
              <motion.div
                aria-hidden="true"
                style={prefersReduced ? undefined : { y: badgeTopY }}
                className="pointer-events-none absolute -right-5 -top-6 z-20 rounded-xl border border-white/10 bg-[#0b1020]/90 px-3.5 py-2 text-xs text-slate-200 shadow-xl backdrop-blur-xl will-change-transform"
              >
                <span className="text-blue-300">Classes 6–12</span> · NCERT
              </motion.div>
              <motion.div
                aria-hidden="true"
                style={prefersReduced ? undefined : { y: badgeBottomY }}
                className="pointer-events-none absolute -bottom-6 -left-5 z-20 rounded-xl border border-white/10 bg-[#0b1020]/90 px-3.5 py-2 text-xs text-slate-200 shadow-xl backdrop-blur-xl will-change-transform"
              >
                English · Hindi · Hinglish
              </motion.div>

              <motion.div
                style={
                  prefersReduced
                    ? undefined
                    : {
                        rotateX: smoothTiltX,
                        rotateY: smoothTiltY,
                        y: mockupScrollTilt,
                        transformStyle: 'preserve-3d',
                      }
                }
                className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-[#0b1122]/95 via-[#070b17]/95 to-[#05070e]/98 p-7 shadow-[0_32px_90px_rgba(0,0,0,0.68),0_0_60px_rgba(59,130,246,0.12)] backdrop-blur-2xl will-change-transform"
              >
                {/* Top specular hairline */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-blue-300/55 to-transparent"
                />

                {/* Chapter indicator bar */}
                <div className="mb-6 flex items-center justify-between border-b border-white/[0.08] pb-4 text-xs text-slate-400">
                  <span className="font-medium text-white">
                    {activeChapter.number}. {activeChapter.kicker}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {STORY_CHAPTERS.map((ch, idx) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`Preview chapter ${ch.number}: ${ch.kicker}`}
                        className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                          idx === activeIndex
                            ? 'w-7 bg-gradient-to-r from-blue-400 to-indigo-400'
                            : 'w-2 bg-white/15 hover:bg-white/30'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Morphing preview body */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeChapter.id}
                    initial={
                      prefersReduced
                        ? false
                        : { opacity: 0, y: 16, scale: 0.97, filter: 'blur(4px)' }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                    exit={
                      prefersReduced
                        ? undefined
                        : { opacity: 0, y: -14, scale: 0.97, filter: 'blur(4px)' }
                    }
                    transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                    className="min-h-[250px]"
                  >
                    {renderMockupContent(activeIndex)}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

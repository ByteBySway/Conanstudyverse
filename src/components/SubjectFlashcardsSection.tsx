import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { RotateCw } from 'lucide-react';
import type { SubjectId } from '../types/studyverse';

export interface SubjectFlashcardSpec {
  id: string;
  bookGroup: SubjectId;
  title: string;
  discipline: string;
  accentColor: string;
  borderGlow: string;
  frontFormula: string;
  frontSummary: string;
  backTitle: string;
  backInsight: string;
  backTakeaway: string;
}

const FLASHCARDS: SubjectFlashcardSpec[] = [
  {
    id: 'mathematics',
    bookGroup: 'maths',
    title: 'Mathematics',
    discipline: 'Calculus · Algebra · Proof',
    accentColor: 'text-blue-200',
    borderGlow: 'hover:border-blue-300/45 hover:shadow-[0_18px_50px_rgba(59,130,246,0.18)]',
    frontFormula: '∫ f′(x) dx = f(x) + C',
    frontSummary: 'Visual intuition behind functions, geometry, and symbolic structure.',
    backTitle: 'Pattern Recognition First',
    backInsight:
      'Break multi-step equations into invariant transformations before computing — spot symmetry, domain limits, and rate of change at a glance.',
    backTakeaway: 'Visual Curves · Stepwise Proofs',
  },
  {
    id: 'physics',
    bookGroup: 'science',
    title: 'Physics',
    discipline: 'Mechanics · Fields · Quantum',
    accentColor: 'text-indigo-200',
    borderGlow: 'hover:border-indigo-300/45 hover:shadow-[0_18px_50px_rgba(124,107,242,0.2)]',
    frontFormula: 'E² = (pc)² + (mc²)²',
    frontSummary: 'From orbital dynamics to electromagnetism and wave-particle duality.',
    backTitle: 'Conservation Laws Anchor Everything',
    backInsight:
      'Every complex system reduces to energy, momentum, and field geometry. Sketch free-body vectors first, then let equations follow naturally.',
    backTakeaway: 'Force Diagrams · First Principles',
  },
  {
    id: 'chemistry',
    bookGroup: 'science',
    title: 'Chemistry',
    discipline: 'Molecular · Organic · Kinetics',
    accentColor: 'text-violet-200',
    borderGlow: 'hover:border-violet-300/45 hover:shadow-[0_18px_50px_rgba(167,139,250,0.2)]',
    frontFormula: 'ΔG = ΔH − TΔS',
    frontSummary: 'Electron choreography, molecular orbitals, and equilibrium shifts.',
    backTitle: 'Follow the Electron Density',
    backInsight:
      'Reactions stop feeling like memorization when you track nucleophiles, electronegativity gradients, and thermodynamic stability.',
    backTakeaway: 'Reaction Pathways · Orbital Logic',
  },
  {
    id: 'biology',
    bookGroup: 'science',
    title: 'Biology',
    discipline: 'Genetics · Cellular · Systems',
    accentColor: 'text-sky-200',
    borderGlow: 'hover:border-sky-300/45 hover:shadow-[0_18px_50px_rgba(56,189,248,0.16)]',
    frontFormula: 'DNA → mRNA → Protein',
    frontSummary: 'Living architecture decoded from molecular helices to ecosystems.',
    backTitle: 'Structure Dictates Function',
    backInsight:
      'Trace biological mechanisms across scale: membrane gradients power ATP synthesis, and sequence folding drives enzyme precision.',
    backTakeaway: 'Pathway Maps · Cellular Flow',
  },
  {
    id: 'history',
    bookGroup: 'social-science',
    title: 'History',
    discipline: 'Civilizations · Geopolitics · Eras',
    accentColor: 'text-slate-200',
    borderGlow: 'hover:border-slate-300/40 hover:shadow-[0_18px_50px_rgba(148,163,184,0.16)]',
    frontFormula: 'Cause → Turning Point → Legacy',
    frontSummary: 'Connecting trade, ideas, and revolutions across human timelines.',
    backTitle: 'Read History as Connected Systems',
    backInsight:
      'Map economic pressures, technological shifts, and civic movements side-by-side so dates become logical chapters rather than isolated facts.',
    backTakeaway: 'Causal Timelines · Primary Context',
  },
  {
    id: 'english',
    bookGroup: 'social-science',
    title: 'English',
    discipline: 'Rhetoric · Literature · Precision',
    accentColor: 'text-indigo-100',
    borderGlow: 'hover:border-white/40 hover:shadow-[0_18px_50px_rgba(226,232,240,0.14)]',
    frontFormula: 'Thesis · Evidence · Resonance',
    frontSummary: 'Sharpening critical reading, narrative voice, and analytical clarity.',
    backTitle: 'Clarity Amplifies Persuasion',
    backInsight:
      'Deconstruct tone, imagery, and argument structure line by line — transforming dense passages into crisp, memorable expression.',
    backTakeaway: 'Close Reading · Structured Voice',
  },
];

function SubjectMotif({ id }: { id: string }) {
  switch (id) {
    case 'mathematics':
      return (
        <svg viewBox="0 0 64 48" className="h-11 w-14 text-blue-300/90" fill="none" aria-hidden="true">
          <path d="M8 38C18 38 22 10 34 10C46 10 48 34 56 34" stroke="currentColor" strokeWidth="1.5" />
          <line x1="8" y1="24" x2="56" y2="24" stroke="currentColor" strokeOpacity="0.28" strokeDasharray="3 3" />
          <circle cx="34" cy="10" r="2.5" fill="currentColor" />
        </svg>
      );
    case 'physics':
      return (
        <svg viewBox="0 0 64 48" className="h-11 w-14 text-indigo-300/90" fill="none" aria-hidden="true">
          <ellipse cx="32" cy="24" rx="22" ry="8" transform="rotate(24 32 24)" stroke="currentColor" strokeWidth="1.3" />
          <ellipse cx="32" cy="24" rx="22" ry="8" transform="rotate(-24 32 24)" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.3" />
          <circle cx="32" cy="24" r="3" fill="currentColor" />
        </svg>
      );
    case 'chemistry':
      return (
        <svg viewBox="0 0 64 48" className="h-11 w-14 text-violet-300/90" fill="none" aria-hidden="true">
          <polygon
            points="32,8 46,16 46,32 32,40 18,32 18,16"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <circle cx="32" cy="24" r="7" stroke="currentColor" strokeOpacity="0.55" strokeDasharray="3 2.5" strokeWidth="1.2" />
          <circle cx="46" cy="16" r="2" fill="currentColor" />
        </svg>
      );
    case 'biology':
      return (
        <svg viewBox="0 0 64 48" className="h-11 w-14 text-sky-300/90" fill="none" aria-hidden="true">
          <path d="M12 14C20 14 24 34 32 34C40 34 44 14 52 14" stroke="currentColor" strokeWidth="1.4" />
          <path d="M12 34C20 34 24 14 32 14C40 14 44 34 52 34" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.4" />
          <line x1="22" y1="20" x2="22" y2="28" stroke="currentColor" strokeOpacity="0.5" />
          <line x1="42" y1="20" x2="42" y2="28" stroke="currentColor" strokeOpacity="0.5" />
        </svg>
      );
    case 'history':
      return (
        <svg viewBox="0 0 64 48" className="h-11 w-14 text-slate-200/85" fill="none" aria-hidden="true">
          <circle cx="32" cy="24" r="14" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.3" />
          <line x1="10" y1="24" x2="54" y2="24" stroke="currentColor" strokeOpacity="0.4" />
          <circle cx="22" cy="24" r="2.2" fill="currentColor" />
          <circle cx="32" cy="24" r="2.8" fill="#a78bfa" />
          <circle cx="42" cy="24" r="2.2" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 48" className="h-11 w-14 text-indigo-100/90" fill="none" aria-hidden="true">
          <path d="M12 34C22 30 28 16 32 10C36 16 42 30 52 34" stroke="currentColor" strokeWidth="1.4" />
          <line x1="32" y1="10" x2="32" y2="38" stroke="currentColor" strokeOpacity="0.45" />
          <line x1="18" y1="38" x2="46" y2="38" stroke="currentColor" strokeOpacity="0.3" />
        </svg>
      );
  }
}

interface SubjectFlashcardsSectionProps {
  reducedMotion: boolean;
  highlightedBookSubject: SubjectId | null;
}

export function SubjectFlashcardsSection({
  reducedMotion,
  highlightedBookSubject,
}: SubjectFlashcardsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const parallaxSlow = useTransform(scrollYProgress, [0, 1], [28, -28]);
  const parallaxFast = useTransform(scrollYProgress, [0, 1], [48, -48]);

  // If user clicks a book inside the preserved 3D backpack, gently reveal the matching flashcard back
  useEffect(() => {
    if (!highlightedBookSubject) return;
    const match = FLASHCARDS.find((card) => card.bookGroup === highlightedBookSubject);
    if (!match) return;
    setFlippedIds((prev) => ({ ...prev, [match.id]: true }));
  }, [highlightedBookSubject]);

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      id="subjects"
      ref={sectionRef}
      aria-labelledby="subjects-heading"
      className="relative z-10 overflow-hidden bg-[#03050c] py-24 sm:py-32"
    >
      {/* Subtle deep-space ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_45%_at_50%_15%,rgba(59,130,246,0.1),rgba(111,98,245,0.06)_45%,transparent_78%)]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-2xl text-center"
        >
          <p className="font-mono-tabular text-[11px] font-medium tracking-[0.24em] text-indigo-300/90 uppercase">
            Core Disciplines
          </p>
          <h2
            id="subjects-heading"
            className="font-display mt-3 text-3xl font-semibold tracking-tight text-white sm:text-5xl"
          >
            Six Worlds of Mastery
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300/85 sm:text-base">
            Select any card to flip between its foundational principle and how CONAN AI illuminates the concept.
          </p>
        </motion.div>

        <div className="mt-14 grid grid-cols-1 gap-6 sm:mt-16 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
          {FLASHCARDS.map((card, index) => {
            const isFlipped = Boolean(flippedIds[card.id]);
            const isHighlightedFromBag = highlightedBookSubject === card.bookGroup;
            const yParallax = reducedMotion
              ? undefined
              : index % 3 === 1
                ? parallaxFast
                : parallaxSlow;

            return (
              <motion.div
                key={card.id}
                style={yParallax ? { y: yParallax } : undefined}
                initial={reducedMotion ? false : { opacity: 0, y: 32, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.65,
                  delay: reducedMotion ? 0 : index * 0.06,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="perspective-1200"
              >
                <button
                  type="button"
                  onClick={() => toggleFlip(card.id)}
                  aria-pressed={isFlipped}
                  aria-label={`${card.title} flashcard. ${isFlipped ? 'Showing back insight. Activate to view front.' : 'Showing front overview. Activate to flip.'}`}
                  className={`group relative block h-[276px] w-full text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-300 sm:h-[290px]`}
                >
                  <div
                    className={`preserve-3d relative h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isFlipped ? 'rotate-y-180' : 'group-hover:-translate-y-1.5'
                    }`}
                  >
                    {/* FRONT FACE */}
                    <div
                      className={`backface-hidden absolute inset-0 flex flex-col justify-between rounded-2xl border bg-[#070b18]/72 p-6 backdrop-blur-md transition-all duration-300 ${
                        isHighlightedFromBag
                          ? 'border-indigo-300/60 shadow-[0_0_36px_rgba(124,107,242,0.28)]'
                          : `border-white/12 ${card.borderGlow}`
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-mono-tabular text-[10px] font-medium tracking-[0.2em] text-slate-400 uppercase">
                            {card.discipline}
                          </p>
                          <h3 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white">
                            {card.title}
                          </h3>
                        </div>
                        <SubjectMotif id={card.id} />
                      </div>

                      <div className="my-2 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5">
                        <p className={`font-mono-tabular text-xs font-medium ${card.accentColor}`}>
                          {card.frontFormula}
                        </p>
                      </div>

                      <div className="flex items-end justify-between gap-4">
                        <p className="text-xs leading-relaxed text-slate-300/85">
                          {card.frontSummary}
                        </p>
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/5 text-slate-300 transition-colors group-hover:border-white/30 group-hover:text-white">
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>

                    {/* BACK FACE */}
                    <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-2xl border border-indigo-300/35 bg-[#0a1026]/88 p-6 shadow-[0_18px_48px_rgba(79,140,255,0.18)] backdrop-blur-md">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[10px] font-medium tracking-[0.2em] text-indigo-300 uppercase">
                          {card.title} · Insight
                        </span>
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-indigo-300/25 bg-indigo-400/10 text-indigo-200">
                          <RotateCw className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </div>

                      <div>
                        <h4 className="font-display text-lg font-semibold text-white">
                          {card.backTitle}
                        </h4>
                        <p className="mt-2.5 text-xs leading-relaxed text-slate-200/90 sm:text-[13px]">
                          {card.backInsight}
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/10 pt-3">
                        <span className="font-mono-tabular text-[10px] tracking-[0.16em] text-slate-300 uppercase">
                          {card.backTakeaway}
                        </span>
                        <span className="text-[11px] font-medium text-indigo-200">
                          Tap to return
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import { Suspense, lazy, memo, useCallback, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll } from 'motion/react';
import { ArrowDown, ArrowRight, Pause, Play, Sparkles } from 'lucide-react';
import { HomepageBlurLens } from './HomepageBlurLens';
import { SUBJECTS } from '../data/curriculum';
import { HERO_SANCTUARY_IMAGE } from '../data/subjectMedia';
import { getSubjectPath } from '../lib/seo';
import type { SubjectId } from '../types/studyverse';

const BackpackStage3D = lazy(() =>
  import('./BackpackStage3D').then((m) => ({ default: m.BackpackStage3D })),
);

interface HomeHeroStageProps {
  activeSubject: SubjectId | null;
  onSelectSubject: (subjectId: SubjectId) => void;
  onExploreStudyCircle: () => void;
  autoRotateEnabled: boolean;
  onToggleAutoRotate: () => void;
  blurLensActive: boolean;
}

export const HomeHeroStage = memo(function HomeHeroStage({
  activeSubject,
  onSelectSubject,
  onExploreStudyCircle,
  autoRotateEnabled,
  onToggleAutoRotate,
  blurLensActive,
}: HomeHeroStageProps) {
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const [scrollPct, setScrollPct] = useState(0);
  const [scrollDone, setScrollDone] = useState(false);
  const [heroBgFailed, setHeroBgFailed] = useState(false);

  const { scrollYProgress } = useScroll({
    target: stageContainerRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const clamped = Math.min(Math.max(latest, 0), 1);
    const quantized = Math.round(clamped * 20) * 5;
    const isDone = clamped >= 0.72;
    setScrollPct((prev) => (prev === quantized ? prev : quantized));
    setScrollDone((prev) => (prev === isDone ? prev : isDone));
  });

  const handleUnpackScroll = useCallback(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const targetY = el.offsetTop + el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: Math.max(targetY, 0), behavior: 'smooth' });
  }, []);

  return (
    <section
      ref={stageContainerRef}
      aria-label="Interactive 3D Study Backpack"
      className="relative min-h-[125vh] bg-[#05070d] lg:h-[135vh]"
    >
      <div className="sticky top-16 flex min-h-[calc(100dvh-4rem)] w-full items-center overflow-hidden bg-[#05070d] py-3 sm:py-0 lg:h-[calc(100vh-4rem)]">
        {/* Subtle Unified Obsidian Backdrop */}
        {!heroBgFailed && (
          <img
            src={HERO_SANCTUARY_IMAGE}
            alt=""
            width={1376}
            height={768}
            aria-hidden="true"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroBgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.07]"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 30% 48%, rgba(229, 193, 88, 0.08) 0%, rgba(5, 7, 13, 0.96) 66%)',
          }}
        />

        <div className="relative z-10 mx-auto grid h-full w-full max-w-7xl grid-cols-1 items-center gap-3 px-4 py-2 sm:gap-4 sm:px-8 sm:py-4 lg:grid-cols-12 lg:gap-8">
          {/* Left Side: Large 3D Study Backpack & Emerging Books */}
          <motion.div
            initial={{ opacity: 0, x: -24, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="relative h-[36vh] min-h-[240px] w-full sm:h-[46vh] sm:min-h-[340px] lg:col-span-7 lg:h-[calc(100vh-4.5rem)]"
          >
            <Suspense fallback={<div className="h-full w-full" aria-hidden="true" />}>
              <BackpackStage3D
                scrollMotionValue={scrollYProgress}
                activeSubject={activeSubject}
                onSelectSubject={onSelectSubject}
                autoRotateEnabled={autoRotateEnabled}
              />
            </Suspense>
          </motion.div>

          {/* Right Side: All Text, Subject Pills & Stage Controls */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.75, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-center text-left lg:col-span-5"
          >
            <p className="text-[10px] font-semibold tracking-[0.22em] text-[#e5c158] sm:text-[11px] sm:tracking-[0.26em]">
              CBSE CLASS 10 (2026–27) · CURATED STUDY SANCTUARY
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-balance text-[#f4f1ea] sm:mt-3 sm:text-5xl lg:text-6xl">
              Unpack Your Board Year
            </h1>
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-slate-400 sm:mt-4 sm:text-sm">
              Move your cursor to reveal and animate the emerging Mathematics, Science, and Social Science volumes—scroll to expand further or tap any book to open its CBSE 2027 chapters.
            </p>

            {/* Subject Quick-Open Links synced with the 3 Emerged Books */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              {SUBJECTS.map((subj) => (
                <a
                  key={subj.id}
                  href={getSubjectPath(subj.id)}
                  data-cursor="open-book"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectSubject(subj.id);
                  }}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#f8e7b0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: subj.colorHex }}
                    aria-hidden="true"
                  />
                  <span>{subj.shortName}</span>
                  <ArrowRight className="h-3 w-3 text-[#e5c158]" aria-hidden="true" />
                </a>
              ))}
            </div>

            {/* Stage Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {!scrollDone ? (
                <button
                  type="button"
                  onClick={handleUnpackScroll}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                >
                  <span>Unpack Books ({scrollPct}%)</span>
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <a
                  href="#subjects"
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                >
                  <span>Choose a Book Below</span>
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}

              <a
                href="/study-circle"
                onClick={(e) => {
                  e.preventDefault();
                  onExploreStudyCircle();
                }}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-violet-400/50 bg-violet-950/50 px-3.5 py-2 text-xs font-semibold text-violet-200 transition-colors hover:border-violet-300 hover:bg-violet-900/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Explore Study Circle</span>
                <ArrowRight className="h-3 w-3 text-violet-300" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={onToggleAutoRotate}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-[#e5c158]/45 hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
              >
                {autoRotateEnabled ? (
                  <Pause className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                )}
                <span>3D Rotation: {autoRotateEnabled ? 'On' : 'Paused'}</span>
              </button>
            </div>
          </motion.div>
        </div>

        {/* Blur + circular clear cursor lens scoped strictly to the first homepage hero */}
        <HomepageBlurLens active={blurLensActive} />
      </div>
    </section>
  );
});

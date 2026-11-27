import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowDown, ChevronRight } from 'lucide-react';
import type { SubjectId } from '../types/studyverse';
import { BackpackStage3D } from './BackpackStage3D';
import { GalaxyEarthStage3D } from './GalaxyEarthStage3D';

interface GalaxyHeroSectionProps {
  reducedMotion: boolean;
  activeBookSubject: SubjectId | null;
  onSelectBookSubject: (subjectId: SubjectId) => void;
  onGoWithConan: () => void;
}

export function GalaxyHeroSection({
  reducedMotion,
  activeBookSubject,
  onSelectBookSubject,
  onGoWithConan,
}: GalaxyHeroSectionProps) {
  const stageRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start start', 'end end'],
  });

  // Subtle parallax depth & fade as user finishes approaching Earth
  const heroCopyY = useTransform(scrollYProgress, [0, 0.75, 1], [0, -28, -56]);
  const heroCopyOpacity = useTransform(scrollYProgress, [0, 0.72, 1], [1, 0.92, 0.65]);
  const bagDriftY = useTransform(scrollYProgress, [0, 1], [0, -22]);
  const scrollPromptOpacity = useTransform(scrollYProgress, [0, 0.18], [1, 0]);

  return (
    <section
      id="top"
      ref={stageRef}
      aria-label="CONAN AI Cosmic Hero"
      className="relative h-[165vh] min-h-[1040px] w-full bg-[#03050c]"
    >
      <div className="sticky top-0 h-screen min-h-[640px] w-full overflow-hidden">
        {/* Centered Full-Screen 3D Galaxy + Realistic Illuminated Earth */}
        <div className="absolute inset-0 z-0">
          <GalaxyEarthStage3D
            scrollMotionValue={scrollYProgress}
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Subtle atmospheric radial vignette keeping monochrome contrast crisp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_50%_48%,transparent_24%,rgba(3,5,12,0.52)_72%,rgba(3,5,12,0.88)_100%)]"
        />

        {/* Preserved 3D School Bag + Scrolling 3-Books Animation on the Left */}
        <motion.div
          style={reducedMotion ? undefined : { y: bagDriftY }}
          className="backpack-galaxy-mask absolute bottom-4 left-0 z-20 h-[250px] w-[52vw] max-w-[260px] sm:bottom-8 sm:h-[340px] sm:w-[330px] sm:max-w-none lg:top-1/2 lg:bottom-auto lg:left-4 lg:h-[min(78vh,640px)] lg:w-[min(36vw,470px)] lg:-translate-y-1/2"
        >
          <BackpackStage3D
            scrollMotionValue={scrollYProgress}
            activeSubject={activeBookSubject}
            onSelectSubject={onSelectBookSubject}
            autoRotateEnabled={!reducedMotion}
          />
        </motion.div>

        {/* Minimal, High-Impact Hero Copy & Single Prominent CTA */}
        <div className="pointer-events-none relative z-30 mx-auto flex h-full max-w-7xl flex-col items-center justify-between px-4 pt-24 pb-10 text-center sm:px-6 lg:px-8 lg:pt-28 lg:pb-12">
          <motion.div
            style={reducedMotion ? undefined : { y: heroCopyY, opacity: heroCopyOpacity }}
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            className="flex max-w-2xl flex-col items-center"
          >
            <div className="mb-4 inline-flex items-center gap-2.5 rounded-full border border-white/14 bg-[#070c1b]/75 px-4 py-1.5 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-300 shadow-[0_0_10px_rgba(165,180,252,0.9)]" />
              <span className="font-mono-tabular text-[11px] font-medium tracking-[0.22em] text-slate-200 uppercase">
                Student Intelligence Universe
              </span>
            </div>

            <h1 className="font-display text-4xl font-semibold tracking-[0.16em] text-white drop-shadow-[0_6px_30px_rgba(3,5,12,0.9)] sm:text-6xl lg:text-7xl">
              CONAN AI
            </h1>

            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200/90 drop-shadow-[0_2px_16px_rgba(3,5,12,0.95)] sm:mt-4 sm:text-base">
              An intelligent frontier built for students — turning every textbook, theory, and frontier into clear mastery.
            </p>
          </motion.div>

          {/* Bottom-Center CTA + Scroll Prompt (positioned cleanly without blocking Earth's center) */}
          <motion.div
            style={reducedMotion ? undefined : { opacity: heroCopyOpacity }}
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex flex-col items-center gap-4 self-end sm:self-center"
          >
            <button
              type="button"
              onClick={onGoWithConan}
              className="group relative inline-flex min-h-[52px] items-center gap-3 overflow-hidden rounded-full border border-white/30 bg-white px-7 py-3.5 text-xs font-bold tracking-[0.18em] text-[#03050c] uppercase shadow-[0_0_40px_rgba(124,107,242,0.35)] transition-all duration-300 hover:scale-[1.02] hover:bg-[#eef2ff] hover:shadow-[0_0_52px_rgba(147,197,253,0.55)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-300 sm:px-9 sm:text-sm"
            >
              <span>GO WITH CONAN AI</span>
              <ChevronRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>

            <motion.div
              style={reducedMotion ? undefined : { opacity: scrollPromptOpacity }}
              className="hidden items-center gap-2 text-[11px] font-medium tracking-[0.2em] text-slate-300/80 uppercase sm:inline-flex"
            >
              <span>Scroll to approach Earth &amp; unpack</span>
              <ArrowDown className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

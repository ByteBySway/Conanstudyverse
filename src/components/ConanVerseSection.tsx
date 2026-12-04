import { useRef } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';

interface ConanVerseSectionProps {
  reducedMotion: boolean;
  onExploreConanVerse: () => void;
}

const ASTRA_EASE = [0.16, 1, 0.3, 1] as const;

export function ConanVerseSection({
  reducedMotion,
  onExploreConanVerse,
}: ConanVerseSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);

  // Scroll-linked Astra-style kinetic scale & depth rise (GPU transform/opacity only, zero re-renders)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 28,
    restDelta: 0.002,
  });
  const cardScale = useTransform(smoothProgress, [0, 1], [0.96, 1]);
  const cardY = useTransform(smoothProgress, [0, 1], [28, 0]);
  const cardOpacity = useTransform(smoothProgress, [0, 0.55, 1], [0.55, 0.96, 1]);
  const glowScale = useTransform(smoothProgress, [0, 1], [0.82, 1.08]);

  return (
    <section
      id="conan-verse"
      ref={sectionRef}
      aria-labelledby="conan-verse-heading"
      className="relative z-10 overflow-hidden bg-[#010205] py-20 sm:py-28 lg:py-32"
    >
      {/* Scroll-reactive deep-space studio glow */}
      <motion.div
        aria-hidden="true"
        style={reducedMotion ? undefined : { scale: glowScale }}
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_44%_at_50%_50%,rgba(99,102,241,0.11),rgba(56,189,248,0.035)_46%,transparent_76%)]"
      />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <motion.div
          style={
            reducedMotion
              ? undefined
              : { scale: cardScale, y: cardY, opacity: cardOpacity }
          }
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#060811]/95 via-[#03050b]/98 to-[#010205] px-6 py-14 text-center shadow-[0_24px_80px_rgba(0,0,0,0.9)] sm:px-12 sm:py-20"
        >
          {/* Sweeping top hairline highlight */}
          <motion.div
            aria-hidden="true"
            initial={reducedMotion ? false : { scaleX: 0, opacity: 0 }}
            whileInView={{ scaleX: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.34, ease: ASTRA_EASE }}
            className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-indigo-300/60 to-transparent"
          />

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.24, ease: ASTRA_EASE }}
            className="font-mono-tabular inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.24em] text-indigo-300 uppercase"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>Conan Verse</span>
          </motion.p>

          <div className="overflow-hidden">
            <motion.h2
              id="conan-verse-heading"
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.28, delay: 0.02, ease: ASTRA_EASE }}
              className="font-display mx-auto mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl"
            >
              A platform for creativity.
            </motion.h2>
          </div>

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.26, delay: 0.04, ease: ASTRA_EASE }}
            className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300/90 sm:text-base"
          >
            Explore ideas, create freely, and turn curiosity into original work.
          </motion.p>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.26, delay: 0.06, ease: ASTRA_EASE }}
            className="mt-8 flex flex-wrap justify-center gap-3.5"
          >
            <button
              type="button"
              onClick={onExploreConanVerse}
              className="group inline-flex min-h-[50px] w-full max-w-xs items-center justify-center gap-2.5 rounded-full border border-white/30 bg-white px-8 py-3 text-xs font-bold tracking-[0.16em] text-[#03050c] uppercase shadow-[0_0_40px_rgba(124,107,242,0.34)] transition-all duration-150 hover:scale-[1.03] hover:bg-indigo-50 hover:shadow-[0_0_54px_rgba(147,197,253,0.52)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-300 sm:w-auto sm:max-w-none sm:px-10 sm:text-sm"
            >
              <span>Explore Conan Verse</span>
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </button>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

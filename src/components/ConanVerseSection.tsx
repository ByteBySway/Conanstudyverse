import { useRef } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';

interface ConanVerseSectionProps {
  reducedMotion: boolean;
  onExploreConanVerse: () => void;
}

export function ConanVerseSection({
  reducedMotion,
  onExploreConanVerse,
}: ConanVerseSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);

  // Scroll-linked Astra-style kinetic scale & depth rise (GPU transform/opacity only, zero re-renders)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 95%', 'start 55%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 420,
    damping: 36,
    restDelta: 0.004,
  });
  const cardScale = useTransform(smoothProgress, [0, 1], [0.975, 1]);
  const cardY = useTransform(smoothProgress, [0, 1], [16, 0]);
  const cardOpacity = useTransform(smoothProgress, [0, 1], [0.85, 1]);
  const glowScale = useTransform(smoothProgress, [0, 1], [0.9, 1.04]);

  return (
    <section
      id="conan-verse"
      ref={sectionRef}
      aria-labelledby="conan-verse-heading"
      className="relative z-10 overflow-hidden bg-[#050506] py-24 sm:py-32"
    >
      {/* Scroll-reactive champagne-platinum ambient glow */}
      <motion.div
        aria-hidden="true"
        style={reducedMotion ? undefined : { scale: glowScale }}
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_44%_at_50%_50%,rgba(229,217,195,0.08),rgba(255,255,255,0.03)_46%,transparent_76%)] will-change-transform"
      />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <motion.div
          style={
            reducedMotion
              ? undefined
              : { scale: cardScale, y: cardY, opacity: cardOpacity }
          }
          className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#0c0c0f] px-6 py-16 text-center shadow-[0_24px_80px_rgba(0,0,0,0.82)] sm:px-12 sm:py-24"
        >
          {/* Sweeping top hairline highlight */}
          <motion.div
            aria-hidden="true"
            initial={reducedMotion ? false : { scaleX: 0, opacity: 0 }}
            whileInView={{ scaleX: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.05 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-[#e5d9c3]/50 to-transparent"
          />

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.05 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[#d6c7ae]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#e5d9c3]" aria-hidden="true" />
            <span>Conan Verse</span>
          </motion.p>

          <div className="overflow-hidden">
            <motion.h2
              id="conan-verse-heading"
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.05 }}
              transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
              className="font-display mx-auto mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl"
            >
              A platform for{' '}
              <span className="bg-gradient-to-r from-[#fafafa] via-[#e5d9c3] to-[#a1a1aa] bg-clip-text text-transparent">
                creativity.
              </span>
            </motion.h2>
          </div>

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.05 }}
            transition={{ duration: 0.52, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base"
          >
            Explore ideas, create freely, and turn curiosity into original work.
          </motion.p>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.05 }}
            transition={{ duration: 0.5, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="mt-9 flex flex-wrap justify-center gap-3.5"
          >
            <motion.button
              type="button"
              onClick={onExploreConanVerse}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="conan-shimmer-active group relative inline-flex min-h-[52px] w-full max-w-xs cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-white/80 bg-[#fafafa] px-8 py-3 text-sm font-semibold text-[#09090b] shadow-[0_12px_36px_rgba(0,0,0,0.55)] transition-colors hover:border-[#e5d9c3] hover:bg-[#e5d9c3] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5d9c3] sm:w-auto sm:max-w-none sm:px-10"
            >
              <span aria-hidden="true" className="conan-shimmer-beam" />
              <span className="relative z-10 inline-flex items-center gap-2.5">
                <span>Explore Conan Verse</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </span>
            </motion.button>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

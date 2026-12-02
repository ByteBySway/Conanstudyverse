import { ArrowUpRight, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

interface ConanVerseSectionProps {
  reducedMotion: boolean;
  onExploreConanVerse: () => void;
}

export function ConanVerseSection({
  reducedMotion,
  onExploreConanVerse,
}: ConanVerseSectionProps) {
  return (
    <section
      id="conan-verse"
      aria-labelledby="conan-verse-heading"
      className="relative z-10 overflow-hidden bg-[#010205] py-20 sm:py-28 lg:py-32"
    >
      {/* Subtle deep-space studio glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_44%_at_50%_50%,rgba(99,102,241,0.09),rgba(56,189,248,0.03)_46%,transparent_76%)]"
      />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#060811]/95 via-[#03050b]/98 to-[#010205] px-6 py-14 text-center shadow-[0_24px_80px_rgba(0,0,0,0.9)] sm:px-12 sm:py-20"
        >
          {/* Top hairline highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-indigo-300/45 to-transparent"
          />

          <p className="font-mono-tabular inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.24em] text-indigo-300 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>Conan Verse</span>
          </p>

          <h2
            id="conan-verse-heading"
            className="font-display mx-auto mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl"
          >
            A platform for creativity.
          </h2>

          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300/90 sm:text-base">
            Explore ideas, create freely, and turn curiosity into original work.
          </p>

          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={onExploreConanVerse}
              className="group inline-flex min-h-[50px] w-full max-w-xs items-center justify-center gap-2.5 rounded-full border border-white/30 bg-white px-8 py-3 text-xs font-bold tracking-[0.16em] text-[#03050c] uppercase shadow-[0_0_40px_rgba(124,107,242,0.34)] transition-all duration-300 hover:scale-[1.02] hover:bg-indigo-50 hover:shadow-[0_0_54px_rgba(147,197,253,0.52)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-300 sm:w-auto sm:max-w-none sm:px-10 sm:text-sm"
            >
              <span>Explore Conan Verse</span>
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

import { motion } from 'motion/react';
import { ArrowUp } from 'lucide-react';

interface ConanVisionFooterProps {
  reducedMotion: boolean;
}

export function ConanVisionFooter({ reducedMotion }: ConanVisionFooterProps) {
  return (
    <section
      id="vision"
      aria-labelledby="vision-heading"
      className="relative overflow-hidden border-t border-white/8 bg-[#03050c] py-28 sm:py-36"
    >
      {/* Distant cosmic halo glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_50%_at_50%_45%,rgba(124,107,242,0.14),rgba(59,130,246,0.08)_42%,transparent_75%)]"
      />

      <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mx-auto mb-8 h-px w-20 bg-gradient-to-r from-transparent via-indigo-300/60 to-transparent" />

          <h2
            id="vision-heading"
            className="font-display text-3xl font-semibold tracking-[0.12em] text-white uppercase sm:text-5xl lg:text-6xl"
          >
            LEARN WITHOUT LIMITS.
          </h2>

          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            One intelligent companion. Every subject. Endless possibilities.
          </p>

          <div className="mt-12 flex justify-center">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 text-xs font-medium tracking-[0.16em] text-slate-200 uppercase transition-all hover:border-white/35 hover:bg-white/10 hover:text-white"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return to Orbit</span>
            </button>
          </div>
        </motion.div>
      </div>

      <footer className="relative mx-auto mt-20 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-white/8 px-4 pt-8 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
        <span className="font-display tracking-[0.2em] text-slate-200">CONAN AI</span>
        <span>Crafted for focused curiosity across every discipline.</span>
      </footer>
    </section>
  );
}

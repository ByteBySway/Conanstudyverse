import { memo } from 'react';
import { motion } from 'motion/react';
import { Archive, ArrowRight, BookOpenCheck, FileCheck2 } from 'lucide-react';
import { OFFICIAL_CBSE_PYQ_CATALOG } from '../data/pyqCatalog';

interface PyqBankFlashcardProps {
  onExplorePyqBank: () => void;
}

export const PyqBankFlashcard = memo(function PyqBankFlashcard({
  onExplorePyqBank,
}: PyqBankFlashcardProps) {
  return (
    <section
      aria-labelledby="pyq-bank-flashcard-heading"
      className="cv-auto relative mx-auto max-w-7xl px-4 pb-8 sm:px-8 sm:pb-12"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-60px' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="group relative overflow-hidden rounded-3xl border border-[#e5c158]/35 bg-[#080b13] p-6 sm:p-10"
      >
        {/* Subtle radial spotlight highlight (CSS-only, lightweight on mobile) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#e5c158]/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#e5c158]/30 bg-[#e5c158]/10 px-3 py-1 text-[11px] font-semibold tracking-[0.18em] text-[#e5c158]">
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>2017–2026 CBSE BOARD ARCHIVE</span>
            </div>

            <h2
              id="pyq-bank-flashcard-heading"
              className="font-display mt-3 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl"
            >
              10 YEARS PYQ BANK
            </h2>

            <p className="mt-2 text-base font-medium text-[#e5c158] sm:text-lg">
              &ldquo;10 Years of Previous Year Questions Are Here!&rdquo;
            </p>

            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Explore and download previous year question papers for every subject. Prepare
              smarter with StudyVerse.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <FileCheck2 className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span className="font-mono-tabular">
                  {OFFICIAL_CBSE_PYQ_CATALOG.length}+ Verified CBSE Sets &amp; SQPs
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpenCheck className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Science · Mathematics (Standard &amp; Basic) · Social Science</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:shrink-0">
            <a
              href="/pyq-bank"
              onClick={(e) => {
                e.preventDefault();
                onExplorePyqBank();
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-[#e5c158] px-6 py-3 text-sm font-semibold text-[#05070d] transition-transform duration-150 hover:bg-[#ecd078] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
            >
              <span>Explore PYQ Bank</span>
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </motion.div>
    </section>
  );
});

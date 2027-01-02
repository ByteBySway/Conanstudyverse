import { ArrowRight } from 'lucide-react';
import { getJourneyChapter, getNextJourneyChapter, type JourneyChapterId } from '../../lib/journey';

interface NextChapterButtonProps {
  currentChapterId: JourneyChapterId;
  onNavigateNext: (nextChapterId: JourneyChapterId, path: string) => void;
  labelOverride?: string;
  captionOverride?: string;
  className?: string;
}

/**
 * Single closing rounded button at the bottom of each feature page leading the
 * student to the next chapter in the CONAN AI story order.
 */
export function NextChapterButton({
  currentChapterId,
  onNavigateNext,
  labelOverride,
  captionOverride,
  className = '',
}: NextChapterButtonProps) {
  const next = getNextJourneyChapter(currentChapterId);
  const current = getJourneyChapter(currentChapterId);

  return (
    <div
      className={`relative z-10 mx-auto w-full max-w-6xl px-4 pt-6 pb-12 sm:px-6 sm:pt-8 sm:pb-16 ${className}`}
    >
      <div className="flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#d6c7ae]">
            {next.id === 'home' ? 'Journey Complete' : `Continue from ${current.label}`}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {captionOverride ?? next.storyLine}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateNext(next.id, next.path)}
          className="group inline-flex min-h-[48px] shrink-0 items-center gap-2.5 rounded-full border border-white/25 bg-[#fafafa] px-6 py-3 text-sm font-semibold text-[#09090b] shadow-[0_8px_28px_rgba(255,255,255,0.12)] transition-all duration-150 hover:scale-[1.02] hover:bg-[#e5d9c3] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5d9c3] whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-[#09090b] transition-transform duration-150 group-hover:scale-125"
          />
          <span>{labelOverride ?? next.ctaLabel}</span>
          <ArrowRight
            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );
}

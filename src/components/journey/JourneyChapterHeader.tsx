import type { ReactNode } from 'react';
import { getJourneyChapter, type JourneyChapterId } from '../../lib/journey';

interface JourneyChapterHeaderProps {
  chapterId: JourneyChapterId;
  title?: string;
  storyLine?: string;
  rightSlot?: ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Consistent one-line story header rendered immediately above each working tool
 * so every page feels connected to the same cosmic thread leaving Earth.
 */
export function JourneyChapterHeader({
  chapterId,
  title,
  storyLine,
  rightSlot,
  compact = false,
  className = '',
}: JourneyChapterHeaderProps) {
  const chapter = getJourneyChapter(chapterId);
  const heading = title ?? chapter.label;
  const line = storyLine ?? chapter.storyLine;

  return (
    <section
      aria-label={`${heading} chapter intro`}
      className={`relative z-10 w-full ${compact ? 'pt-3 pb-3 sm:pt-4 sm:pb-4' : 'pt-6 pb-5 sm:pt-8 sm:pb-6'} ${className}`}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-indigo-300">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400 shadow-[0_0_8px_2px_rgba(129,140,248,0.65)]"
            />
            <span className="font-mono">{chapter.chapterTag}</span>
          </div>

          <h1
            className={`font-display mt-1.5 font-semibold tracking-[0.08em] text-white ${
              compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'
            }`}
          >
            {heading}
          </h1>

          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-400">
            {line}
          </p>
        </div>

        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </section>
  );
}

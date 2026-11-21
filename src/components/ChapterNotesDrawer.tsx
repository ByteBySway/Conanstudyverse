import { memo, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, BookOpen, Play, X } from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import type { SubjectId } from '../types/studyverse';
import { ChapterNotesPanel } from './ChapterNotesPanel';

interface ChapterNotesDrawerProps {
  isOpen: boolean;
  subjectId: SubjectId;
  chapterId: string | null;
  onClose: () => void;
  onSelectChapter: (chapterId: string) => void;
  onOpenChapterVideos: (chapterId: string) => void;
}

export const ChapterNotesDrawer = memo(function ChapterNotesDrawer({
  isOpen,
  subjectId,
  chapterId,
  onClose,
  onSelectChapter,
  onOpenChapterVideos,
}: ChapterNotesDrawerProps) {
  const subject = SUBJECTS.find((s) => s.id === subjectId) ?? SUBJECTS[0];
  const chapterIndex = chapterId
    ? subject.chapters.findIndex((c) => c.id === chapterId)
    : -1;
  const chapter = chapterIndex >= 0 ? subject.chapters[chapterIndex] : null;
  const prevChapter = chapterIndex > 0 ? subject.chapters[chapterIndex - 1] : null;
  const nextChapter =
    chapterIndex >= 0 && chapterIndex < subject.chapters.length - 1
      ? subject.chapters[chapterIndex + 1]
      : null;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && chapter && (
        <motion.div
          key="notes-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070d]/92 p-3 sm:p-6"
          onClick={onClose}
        >
          <motion.div
            key={`notes-sheet-${chapter.id}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Typed Notes and Diagrams for ${chapter.title}`}
            initial={{ opacity: 0, y: 28, scale: 0.96, rotateX: 6 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#e5c158]/35 bg-[#080b13] shadow-2xl"
          >
            {/* Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#05070d] px-5 py-4 sm:px-7">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-[#e5c158]">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{subject.name.toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span>CH {String(chapter.number).padStart(2, '0')} NOTES</span>
                </div>
                <h3 className="font-display mt-1 truncate text-xl font-semibold text-[#f4f1ea] sm:text-2xl">
                  {chapter.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChapterVideos(chapter.id);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e5c158] px-3.5 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Open 3 Videos</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Notes Drawer"
                  className="rounded-lg border border-white/15 bg-[#0a0d16] p-2 text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#f4f1ea]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-7">
              <ChapterNotesPanel subjectId={subjectId} chapter={chapter} />
            </div>

            {/* Bottom Prev / Next Chapter Notes Bar */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-[#05070d] px-5 py-3.5 sm:px-7">
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => onSelectChapter(prevChapter.id)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#e5c158]/40 hover:text-[#e5c158]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ch {String(prevChapter.number).padStart(2, '0')}: {prevChapter.title}</span>
                </button>
              ) : (
                <span />
              )}

              {nextChapter && (
                <button
                  type="button"
                  onClick={() => onSelectChapter(nextChapter.id)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e5c158]/40 bg-[#e5c158]/10 px-3 py-1.5 text-xs font-medium text-[#e5c158] hover:bg-[#e5c158]/20"
                >
                  <span>Next: Ch {String(nextChapter.number).padStart(2, '0')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

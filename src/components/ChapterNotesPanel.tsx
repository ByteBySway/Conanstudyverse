import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ExternalLink,
  FileText,
  FunctionSquare,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import type { Chapter, SubjectId } from '../types/studyverse';
import { getChapterNotes } from '../data/chapterNotes';
import { getVerifiedChapterNotesLinks } from '../data/verifiedNotesLinks';
import { ChapterDiagramViewer } from './ChapterDiagramViewer';

export type NotesTabId = 'notes' | 'diagram' | 'solutions';

interface ChapterNotesPanelProps {
  subjectId: SubjectId;
  chapter: Chapter;
  defaultTab?: NotesTabId;
}

export function ChapterNotesPanel({
  subjectId,
  chapter,
  defaultTab = 'notes',
}: ChapterNotesPanelProps) {
  const [activeTab, setActiveTab] = useState<NotesTabId>(defaultTab);
  const notes = getChapterNotes(chapter.id);
  const verifiedLinks = getVerifiedChapterNotesLinks(subjectId, chapter.id, chapter.title);

  if (!notes) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#05070d] p-6 text-xs text-slate-400">
        Notes for Chapter {chapter.number}: {chapter.title} are loading.
      </div>
    );
  }

  const qaTabLabel =
    subjectId === 'maths'
      ? 'NCERT Maths Solutions'
      : subjectId === 'science'
        ? 'NCERT Intext Q&A'
        : 'NCERT & 5-Mark Q&A';

  return (
    <div className="space-y-6">
      {/* Metadata Header Line (Unboxed, clean typographic separators) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-[#e5c158]">{notes.rectifiedBadge}</span>
          <span aria-hidden="true">·</span>
          <span>Chapter {String(chapter.number).padStart(2, '0')}</span>
          <span aria-hidden="true">·</span>
          <span>{chapter.unit}</span>
        </div>

        {/* Interactive 3-Tab Segmented Control */}
        <div
          role="tablist"
          aria-label="Chapter study notes sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#05070d] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            onClick={() => setActiveTab('notes')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'notes'
                ? 'bg-[#e5c158] text-[#05070d]'
                : 'text-slate-300 hover:text-[#f4f1ea]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Typed Notes</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'diagram'}
            onClick={() => setActiveTab('diagram')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'diagram'
                ? 'bg-[#e5c158] text-[#05070d]'
                : 'text-slate-300 hover:text-[#f4f1ea]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Labeled Diagram</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'solutions'}
            onClick={() => setActiveTab('solutions')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'solutions'
                ? 'bg-[#e5c158] text-[#05070d]'
                : 'text-slate-300 hover:text-[#f4f1ea]'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{qaTabLabel}</span>
          </button>
        </div>
      </div>

      {/* Animated Tab Body */}
      <AnimatePresence mode="wait">
        {activeTab === 'notes' && (
          <motion.div
            key={`notes-${chapter.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {/* Chapter Rectified Overview */}
            <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#e5c158]">
                HIGH-YIELD CHAPTER BRIEF
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">{notes.overview}</p>
            </div>

            {/* Top 3 Verified Free Notes Websites for This Chapter */}
            <div className="rounded-2xl border border-[#e5c158]/30 bg-[#05070d] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#e5c158]">
                  TOP 3 VERIFIED FREE NOTES WEBSITES · CH {String(chapter.number).padStart(2, '0')}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Direct External NCERT Access</span>
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-3">
                {verifiedLinks.map((res) => (
                  <a
                    key={res.url}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0a0d16] p-4 transition-colors hover:border-[#e5c158]/60 hover:bg-[#e5c158]/10"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f4f1ea]">
                          {res.sourceName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          <span>{res.verifiedLabel}</span>
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-slate-200">{res.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {res.subtitle}
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#e5c158]">
                      <span>Open Free Notes</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </a>
                ))}
              </div>
            </div>

            {/* Two-Column Typed Notes & Formula/Equation Bank */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Typed Revision Points */}
              <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5 lg:col-span-7">
                <h4 className="font-display text-lg font-semibold text-[#f4f1ea]">
                  Core NCERT Concepts (Board Ready)
                </h4>
                <ul className="mt-3.5 space-y-3">
                  {notes.keyPoints.map((pt, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-xs leading-relaxed text-slate-300"
                    >
                      <span className="font-mono-tabular mt-0.5 text-[11px] font-bold text-[#e5c158]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Formulas, Chemical Equations & Board Facts */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-2xl border border-[#e5c158]/30 bg-[#05070d] p-5">
                  <h4 className="flex items-center gap-2 font-display text-lg font-semibold text-[#f4f1ea]">
                    <FunctionSquare className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                    <span>
                      {subjectId === 'maths'
                        ? 'Formulae & Theorems'
                        : subjectId === 'science'
                          ? 'Key Equations & Laws'
                          : 'Dates, Articles & Map Keys'}
                    </span>
                  </h4>
                  <div className="mt-3.5 space-y-3">
                    {notes.formulasAndFacts.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/10 bg-[#0a0d16] p-3"
                      >
                        <p className="text-[11px] font-semibold text-[#e5c158]">{item.title}</p>
                        <p className="font-mono-tabular mt-1 text-xs font-medium leading-relaxed text-[#f4f1ea]">
                          {item.expression}
                        </p>
                        {item.note && (
                          <p className="mt-1 text-[11px] text-slate-400">{item.note}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Common Mistakes / PW & BYJU'S Rectifications */}
                <div className="rounded-2xl border border-amber-500/30 bg-[#05070d] p-5">
                  <h4 className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>RECTIFIED BOARD EXAM TRAPS</span>
                  </h4>
                  <ul className="mt-2.5 space-y-2">
                    {notes.commonTrapsRectified.map((trap, idx) => (
                      <li
                        key={idx}
                        className="text-xs leading-relaxed text-slate-300"
                      >
                        • {trap}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'diagram' && (
          <motion.div
            key={`diagram-${chapter.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <ChapterDiagramViewer subjectId={subjectId} notes={notes} />
          </motion.div>
        )}

        {activeTab === 'solutions' && (
          <motion.div
            key={`solutions-${chapter.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            {notes.ncertSolutionsAndIntext.map((qa, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-white/10 bg-[#05070d] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono-tabular font-semibold text-[#e5c158]">
                    {qa.sourceLabel}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Step-by-Step CBSE Marking Format
                  </span>
                </div>

                <h4 className="mt-2 text-sm font-semibold leading-snug text-[#f4f1ea]">
                  {qa.question}
                </h4>

                <ol className="mt-3.5 space-y-2 border-t border-white/10 pt-3">
                  {qa.solutionSteps.map((step, sIdx) => (
                    <li
                      key={sIdx}
                      className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300"
                    >
                      <span className="font-mono-tabular mt-0.5 text-[11px] font-semibold text-slate-400">
                        {sIdx + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <div>
                    <span className="font-semibold">Final Answer: </span>
                    <span>{qa.finalAnswer}</span>
                  </div>
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

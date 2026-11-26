import { memo, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Target,
} from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import { SUBJECT_THUMBNAILS } from '../data/subjectMedia';
import {
  getChapterPath,
  getPyqSubjectPath,
  getSubjectPath,
  getTestSkillPath,
} from '../lib/seo';
import type {
  Chapter,
  PyqSubjectSlug,
  SubjectId,
  TestSkillLocalState,
} from '../types/studyverse';
import { AdSlot } from './AdSlot';
import { TestSkillQuizPlayer } from './TestSkillQuizPlayer';

interface ChapterPageFlipViewProps {
  subjectId: SubjectId;
  chapterId: string;
  quizState: TestSkillLocalState;
  isSignedIn: boolean;
  onBackHome: () => void;
  onBackToChapters: () => void;
  onSwitchSubject: (subjectId: SubjectId) => void;
  onOpenChapter: (chapterId: string) => void;
  onAnswerQuestion: (args: {
    subjectId: SubjectId;
    chapterId: string;
    questionId: string;
    isCorrect: boolean;
  }) => { awardedXp: number; alreadyBanked: boolean };
  onCompleteChapterQuiz: (args: {
    subjectId: SubjectId;
    chapter: Chapter;
    sessionScore: number;
    sessionQuestions: number;
  }) => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onOpenDashboard: () => void;
  onOpenTestSkill: (subjectId: SubjectId, chapterId?: string) => void;
  onOpenPyqSubject: (pyqSubject: PyqSubjectSlug) => void;
}

export const ChapterPageFlipView = memo(function ChapterPageFlipView({
  subjectId,
  chapterId,
  quizState,
  isSignedIn,
  onBackHome,
  onBackToChapters,
  onSwitchSubject,
  onOpenChapter,
  onAnswerQuestion,
  onCompleteChapterQuiz,
  onOpenAuth,
  onOpenDashboard,
  onOpenTestSkill,
  onOpenPyqSubject,
}: ChapterPageFlipViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleScrollToTestSkill = () => {
    document.getElementById('test-skill')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const subject = useMemo(
    () => SUBJECTS.find((s) => s.id === subjectId) ?? SUBJECTS[0],
    [subjectId],
  );

  const chapterIndex = useMemo(
    () => Math.max(0, subject.chapters.findIndex((c) => c.id === chapterId)),
    [subject, chapterId],
  );

  const chapter = subject.chapters[chapterIndex] ?? subject.chapters[0];
  const prevChapter = chapterIndex > 0 ? subject.chapters[chapterIndex - 1] : null;
  const nextChapter =
    chapterIndex < subject.chapters.length - 1 ? subject.chapters[chapterIndex + 1] : null;

  const masteredInChapter =
    quizState.chapters[chapter.id]?.masteredQuestionIds.length ?? 0;

  const pyqSlug: PyqSubjectSlug = subject.id === 'maths' ? 'mathematics' : subject.id;

  return (
    <div className="perspective-book mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8">
      {/* 3D Book Page-Flip Spread */}
      <motion.article
        key={chapter.id}
        initial={{
          opacity: 0,
          rotateY: -68,
          scale: 0.96,
          x: -24,
        }}
        animate={{
          opacity: 1,
          rotateY: 0,
          scale: 1,
          x: 0,
        }}
        exit={{
          opacity: 0,
          rotateY: 48,
          scale: 0.97,
        }}
        transition={{
          type: 'spring',
          stiffness: 175,
          damping: 22,
          mass: 0.9,
        }}
        style={{ transformOrigin: 'left center' }}
        className="relative rounded-3xl border border-[#e5c158]/30 bg-[#080b13] p-5 shadow-2xl sm:p-8 lg:p-10"
      >
        {/* Subtle Gold Spine Edge Highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-6 left-0 w-1 rounded-r bg-gradient-to-b from-transparent via-[#e5c158]/60 to-transparent"
        />

        {/* Semantic Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-400"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBackHome();
            }}
            className="transition-colors hover:text-[#e5c158]"
          >
            Home
          </a>
          <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          <a
            href={getSubjectPath(subject.id)}
            onClick={(e) => {
              e.preventDefault();
              onBackToChapters();
            }}
            className="transition-colors hover:text-[#e5c158]"
          >
            Class 10 {subject.shortName}
          </a>
          <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          <span aria-current="page" className="font-medium text-[#f4f1ea]">
            Ch {String(chapter.number).padStart(2, '0')}: {chapter.title}
          </span>
        </nav>

        {/* Top Page-Turn Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
          <a
            href={getSubjectPath(subject.id)}
            onClick={(e) => {
              e.preventDefault();
              onBackToChapters();
            }}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#05070d] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to {subject.shortName} Chapters</span>
          </a>

          <div className="flex items-center gap-2">
            {prevChapter && (
              <a
                href={getChapterPath(subject.id, prevChapter.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenChapter(prevChapter.id);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-[#05070d] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ch {String(prevChapter.number).padStart(2, '0')}</span>
              </a>
            )}
            {nextChapter && (
              <a
                href={getChapterPath(subject.id, nextChapter.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenChapter(nextChapter.id);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e5c158]/40 bg-[#e5c158]/10 px-3 py-1.5 text-xs font-medium text-[#e5c158] transition-colors hover:bg-[#e5c158]/20"
              >
                <span>Next: Ch {String(nextChapter.number).padStart(2, '0')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {/* Chapter Hero Section */}
        <div className="relative mt-6 overflow-hidden rounded-2xl border border-white/10 bg-[#05070d]">
          {!heroImgFailed ? (
            <img
              src={SUBJECT_THUMBNAILS[subject.id]}
              alt={`CBSE Class 10 ${subject.name} Chapter ${chapter.number}: ${chapter.title} visual banner`}
              width={1376}
              height={768}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-56 w-full object-cover opacity-40 sm:h-64"
            />
          ) : (
            <div className="h-56 w-full bg-gradient-to-br from-[#0f172a] via-[#05070d] to-[#1a1508] sm:h-64" />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#05070d] via-[#05070d]/70 to-[#05070d]/30"
          />

          <div className="relative z-10 -mt-40 flex flex-col justify-end gap-4 p-6 sm:-mt-44 sm:p-8 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
                <span>{subject.name.toUpperCase()}</span>
                <span aria-hidden="true">·</span>
                <span>CHAPTER {String(chapter.number).padStart(2, '0')}</span>
                <span aria-hidden="true">·</span>
                <span>{chapter.unit.toUpperCase()}</span>
              </div>

              <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl text-balance">
                {chapter.title}
              </h1>

              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300">
                {chapter.keyTopics.map((topic, idx) => (
                  <span key={topic} className="inline-flex items-center gap-2">
                    {idx > 0 && <span aria-hidden="true" className="text-[#e5c158]">·</span>}
                    <span>{topic}</span>
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="w-fit whitespace-nowrap shrink-0 rounded-xl border border-[#e5c158]/40 bg-[#0a0d16]/95 px-4 py-2.5 text-left transition-colors hover:border-[#e5c158]"
            >
              <p className="text-[11px] text-slate-400">Chapter PYQ Mastery</p>
              <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#e5c158]">
                {masteredInChapter} / 20 PYQs Mastered
              </p>
            </button>
          </div>
        </div>

        {/* NCERT Chapter Syllabus Overview & Quiz Launch */}
        <section
          aria-label="Chapter introduction and syllabus focus"
          className="mt-6 rounded-2xl border border-white/10 bg-[#05070d]/85 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-3xl">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#e5c158]">
                NCERT SYLLABUS GUIDE · {chapter.unit.toUpperCase()}
              </p>
              <h2 className="font-display mt-1 text-xl font-semibold text-[#f4f1ea] sm:text-2xl">
                What you will master in {chapter.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Chapter {chapter.number} of the rationalised CBSE Class 10 {subject.name} (2026–27)
                syllabus focuses on <span className="text-[#f4f1ea]">{chapter.keyTopics.join(', ')}</span>.{' '}
                {chapter.summary || ''} Practice the Top 20 Previous Year Board Questions below or
                download complete 10-year CBSE papers for free.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleScrollToTestSkill}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
              >
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start 20-PYQ Quiz (+5 XP)</span>
              </button>
              <a
                href={getPyqSubjectPath(pyqSlug)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPyqSubject(pyqSlug);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <Archive className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>10 Years PYQ Papers</span>
              </a>
            </div>
          </div>
        </section>

        {/* Embedded Chapter Test Skill Top 20 PYQ Quiz (+5 XP/Answer + Incorrect Reasons) */}
        <div id="test-skill" className="mt-8 border-t border-white/10 pt-8">
          <TestSkillQuizPlayer
            subjectId={subject.id}
            subjectName={subject.name}
            chapter={chapter}
            quizState={quizState}
            isSignedIn={isSignedIn}
            onAnswerQuestion={onAnswerQuestion}
            onCompleteChapterQuiz={onCompleteChapterQuiz}
            onOpenAuth={onOpenAuth}
            onNextChapter={nextChapter ? () => onOpenChapter(nextChapter.id) : undefined}
            nextChapterTitle={nextChapter ? `Ch ${nextChapter.number}` : undefined}
          />
        </div>

        {/* Reserved Student-Safe Ad Slot Separated From Interactive Tools */}
        <AdSlot placement="chapter-mid" />

        {/* Internal Linking Strip: Related Chapters, Subjects & Chapter Quiz */}
        <section
          aria-label="Related chapters and subjects"
          className="cv-auto mt-8 border-t border-white/10 pt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
              CONTINUE IN CLASS 10 {subject.shortName.toUpperCase()}
            </h3>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {prevChapter && (
              <a
                href={getChapterPath(subject.id, prevChapter.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenChapter(prevChapter.id);
                }}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#f8e7b0]"
              >
                <span>
                  ← Ch {String(prevChapter.number).padStart(2, '0')}: {prevChapter.title}
                </span>
              </a>
            )}
            {nextChapter && (
              <a
                href={getChapterPath(subject.id, nextChapter.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenChapter(nextChapter.id);
                }}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#f8e7b0]"
              >
                <span>
                  Ch {String(nextChapter.number).padStart(2, '0')}: {nextChapter.title} →
                </span>
              </a>
            )}
            <a
              href={getTestSkillPath(subject.id, chapter.id)}
              onClick={(e) => {
                e.preventDefault();
                onOpenTestSkill(subject.id, chapter.id);
              }}
              className="flex items-center justify-between rounded-xl border border-[#e5c158]/35 bg-[#e5c158]/10 px-4 py-3 text-xs font-semibold text-[#f8e7b0] transition-colors hover:border-[#e5c158]"
            >
              <span className="inline-flex items-center gap-2">
                <Target className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Ch {String(chapter.number).padStart(2, '0')} Top 20 PYQ Quiz</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            </a>
            <a
              href={getPyqSubjectPath(pyqSlug)}
              onClick={(e) => {
                e.preventDefault();
                onOpenPyqSubject(pyqSlug);
              }}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#f8e7b0]"
            >
              <span className="inline-flex items-center gap-2">
                <Archive className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Class 10 {subject.shortName} 10 Years PYQ Papers</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            </a>
            {SUBJECTS.filter((s) => s.id !== subject.id).map((otherSubj) => (
              <a
                key={otherSubj.id}
                href={getSubjectPath(otherSubj.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onSwitchSubject(otherSubj.id);
                }}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#f8e7b0]"
              >
                <span>Explore Class 10 {otherSubj.name}</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      </motion.article>
    </div>
  );
});

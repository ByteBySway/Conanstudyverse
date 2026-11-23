import { memo, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Play,
  Target,
} from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import { SUBJECT_THUMBNAILS } from '../data/subjectMedia';
import { trackVideoClick } from '../lib/analytics';
import {
  getChapterPath,
  getPyqSubjectPath,
  getSubjectPath,
  getTestSkillPath,
} from '../lib/seo';
import type {
  Chapter,
  CuratedChannel,
  PyqSubjectSlug,
  SubjectId,
  TestSkillLocalState,
  WatchedVideoMap,
} from '../types/studyverse';
import { AdSlot } from './AdSlot';
import { ChapterNotesPanel } from './ChapterNotesPanel';
import { SpotlightCard } from './SpotlightCard';
import { TestSkillQuizPlayer } from './TestSkillQuizPlayer';

interface ChapterPageFlipViewProps {
  subjectId: SubjectId;
  chapterId: string;
  watchedVideos: WatchedVideoMap;
  quizState: TestSkillLocalState;
  isSignedIn: boolean;
  onBackHome: () => void;
  onBackToChapters: () => void;
  onSwitchSubject: (subjectId: SubjectId) => void;
  onOpenChapter: (chapterId: string) => void;
  onToggleWatched: (videoId: string) => void;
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

const CHANNEL_ACCENTS: Record<CuratedChannel, string> = {
  'Physics Wallah (PW)': 'from-indigo-950/75 via-[#05070d]/45 to-[#05070d]/95',
  'Sunlike Study': 'from-amber-950/75 via-[#05070d]/45 to-[#05070d]/95',
  'Shobhit Nirwan': 'from-emerald-950/75 via-[#05070d]/45 to-[#05070d]/95',
  'Next Toppers': 'from-sky-950/75 via-[#05070d]/45 to-[#05070d]/95',
  Exphub: 'from-rose-950/75 via-[#05070d]/45 to-[#05070d]/95',
};

export const ChapterPageFlipView = memo(function ChapterPageFlipView({
  subjectId,
  chapterId,
  watchedVideos,
  quizState,
  isSignedIn,
  onBackHome,
  onBackToChapters,
  onSwitchSubject,
  onOpenChapter,
  onToggleWatched,
  onAnswerQuestion,
  onCompleteChapterQuiz,
  onOpenAuth,
  onOpenDashboard,
  onOpenTestSkill,
  onOpenPyqSubject,
}: ChapterPageFlipViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [thumbFailedMap, setThumbFailedMap] = useState<Record<string, boolean>>({});
  const [notesExpanded, setNotesExpanded] = useState(true);
  const notesSectionRef = useRef<HTMLDivElement>(null);

  const handleOpenAndScrollToNotes = () => {
    setNotesExpanded(true);
    window.setTimeout(() => {
      notesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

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

  const watchedInChapter = chapter.videos.filter((v) => Boolean(watchedVideos[v.id])).length;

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
              alt={`CBSE Class 10 ${subject.name} Chapter ${chapter.number}: ${chapter.title} study guide backdrop`}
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
              <p className="text-[11px] text-slate-400">Chapter Progress</p>
              <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#e5c158]">
                {watchedInChapter} / 3 Lectures Watched
              </p>
            </button>
          </div>
        </div>

        {/* Genuine NCERT Chapter Introduction & Syllabus Focus (Immediately Indexable) */}
        <section
          aria-label="Chapter introduction and syllabus focus"
          className="mt-6 rounded-2xl border border-white/10 bg-[#05070d]/85 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-3xl">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#e5c158]">
                NCERT CHAPTER GUIDE · {chapter.unit.toUpperCase()}
              </p>
              <h2 className="font-display mt-1 text-xl font-semibold text-[#f4f1ea] sm:text-2xl">
                What you will master in {chapter.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Chapter {chapter.number} of the rationalised CBSE Class 10 {subject.name} (2026–27)
                syllabus focuses on <span className="text-[#f4f1ea]">{chapter.keyTopics.join(', ')}</span>.{' '}
                {chapter.videos[0]?.summary} Every lecture, typed revision note, labelled blueprint
                diagram, and NCERT question set below is completely free to access without signing in.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleScrollToTestSkill}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
              >
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Test Skill · 20 PYQs (+5 XP)</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAndScrollToNotes}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Verified Free Notes &amp; Diagrams</span>
              </button>
            </div>
          </div>
        </section>

        {/* 3 Curated YouTube Videos with 16:9 Thumbnails & Direct Links */}
        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-[#f4f1ea] sm:text-3xl">
              3 Curated Chapter Lectures
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleOpenAndScrollToNotes}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e5c158]/40 bg-[#e5c158]/10 px-3 py-1.5 text-xs font-semibold text-[#e5c158] transition-colors hover:bg-[#e5c158]/20"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jump to Typed Notes & Diagrams</span>
              </button>
              <span className="font-mono-tabular hidden text-xs text-slate-400 sm:inline">
                CBSE Class 10 · Curated Channels
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {chapter.videos.map((video, vIdx) => {
              const isWatched = Boolean(watchedVideos[video.id]);
              const youtubeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
                video.searchQuery,
              )}`;
              const thumbFailed = Boolean(thumbFailedMap[video.id]);

              return (
                <SpotlightCard
                  key={video.id}
                  spotlightColor={subject.glowRgba}
                  cursorIntent="watch"
                  tiltStrength={5}
                  className={`flex flex-col justify-between ${
                    isWatched ? 'border-emerald-500/55' : 'border-white/10'
                  }`}
                >
                  <div className="flex h-full flex-col justify-between">
                    {/* 16:9 YouTube Video Thumbnail Hero */}
                    <div>
                      <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackVideoClick(subject.id, chapter.id, video.channel)}
                        className="group/thumb relative block aspect-video w-full overflow-hidden border-b border-white/10 bg-[#05070d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                      >
                        {!thumbFailed ? (
                          <img
                            src={SUBJECT_THUMBNAILS[subject.id]}
                            alt={`${video.title} — Class 10 ${subject.shortName} lecture by ${video.channel}`}
                            width={1376}
                            height={768}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setThumbFailedMap((prev) => ({ ...prev, [video.id]: true }))
                            }
                            className="h-full w-full object-cover transition-transform duration-500 group-hover/thumb:scale-105"
                          />
                        ) : (
                          <div className="h-full w-full bg-gradient-to-br from-[#0f172a] to-[#05070d]" />
                        )}

                        {/* Channel-tinted contrast scrim */}
                        <div
                          aria-hidden="true"
                          className={`absolute inset-0 bg-gradient-to-t ${CHANNEL_ACCENTS[video.channel]}`}
                        />

                        {/* Top Bar inside Thumbnail */}
                        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2 text-[11px]">
                          <span className="rounded bg-[#05070d]/90 px-2 py-0.5 font-semibold text-[#e5c158] border border-[#e5c158]/35">
                            {video.channel}
                          </span>
                          <span className="font-mono-tabular rounded bg-[#05070d]/90 px-2 py-0.5 text-slate-200 border border-white/15">
                            0{vIdx + 1}
                          </span>
                        </div>

                        {/* Center Play Trigger */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e5c158]/80 bg-[#05070d]/90 text-[#e5c158] shadow-lg transition-transform duration-200 group-hover/thumb:scale-110 group-hover/thumb:bg-[#e5c158] group-hover/thumb:text-[#05070d]">
                            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
                          </span>
                        </div>

                        {/* Bottom Bar inside Thumbnail */}
                        <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                          <span className="line-clamp-1 text-xs font-medium text-[#f4f1ea]">
                            {video.focusTag}
                          </span>
                          <span className="font-mono-tabular shrink-0 rounded bg-[#05070d]/95 px-2 py-0.5 text-[11px] font-medium text-[#f4f1ea] border border-white/15">
                            {video.durationLabel}
                          </span>
                        </div>
                      </a>

                      {/* Video Details */}
                      <div className="p-5 pb-3">
                        <h3 className="text-base font-semibold leading-snug text-[#f4f1ea]">
                          {video.title}
                        </h3>
                        <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                          {video.summary}
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2.5 px-5 pb-5 pt-3">
                      <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackVideoClick(subject.id, chapter.id, video.channel)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e5c158] px-3.5 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Watch on YouTube</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>

                      <button
                        type="button"
                        onClick={() => onToggleWatched(video.id)}
                        className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158] ${
                          isWatched
                            ? 'border-emerald-500/55 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : 'border-white/15 bg-[#05070d] text-slate-200 hover:border-[#e5c158]/50 hover:text-[#e5c158]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isWatched ? 'Watched' : 'Mark Watched'}</span>
                      </button>
                    </div>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </div>

        {/* Animated Notes, Labeled Diagrams & NCERT Solutions Drawer Directly Beneath Chapter Videos */}
        <div ref={notesSectionRef} className="mt-10 border-t border-white/10 pt-8">
          <button
            type="button"
            aria-expanded={notesExpanded}
            onClick={() => setNotesExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[#e5c158]/40 bg-[#05070d] p-5 text-left transition-colors hover:border-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
          >
            <div className="flex items-center gap-3.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e5c158]/40 bg-[#e5c158]/10 text-[#e5c158]">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#e5c158]">
                  RECTIFIED CBSE 2026–27 STUDY NOTES
                </p>
                <h3 className="font-display mt-0.5 text-xl font-semibold text-[#f4f1ea] sm:text-2xl">
                  Typed Notes, Labeled NCERT Diagrams & Solutions
                </h3>
              </div>
            </div>

            <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d]">
              <span>{notesExpanded ? 'Hide Notes' : 'Open Notes'}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-300 ${
                  notesExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </span>
          </button>

          <AnimatePresence initial={false}>
            {notesExpanded && (
              <motion.div
                key={`inline-notes-${chapter.id}`}
                initial={{ opacity: 0, y: -12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 rounded-2xl border border-white/10 bg-[#05070d]/60 p-5 sm:p-7"
              >
                <ChapterNotesPanel subjectId={subject.id} chapter={chapter} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Embedded Chapter Test Skill Top 20 PYQ Quiz (+5 XP/Answer + Incorrect Reasons) */}
        <div className="mt-10 border-t border-white/10 pt-8">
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
            <button
              type="button"
              onClick={handleOpenAndScrollToNotes}
              className="text-xs font-semibold text-[#e5c158] underline-offset-4 hover:underline"
            >
              View Ch {chapter.number} Verified Free Notes ↑
            </button>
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
            {(() => {
              const pyqSlug: PyqSubjectSlug =
                subject.id === 'maths' ? 'mathematics' : subject.id;
              return (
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
              );
            })()}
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

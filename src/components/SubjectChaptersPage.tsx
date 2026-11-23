import { memo, useCallback, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  ArrowLeft,
  Atom,
  BookOpen,
  ChevronRight,
  Compass,
  ExternalLink,
  FileText,
  Globe2,
  Search,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import { SUBJECT_THUMBNAILS } from '../data/subjectMedia';
import {
  CHAPTER_PYQ_ANALYSES,
  TEST_SKILL_MAX_CHAPTER_XP,
  TEST_SKILL_XP_PER_CORRECT,
} from '../data/testSkill';
import { SUBJECT_VERIFIED_NOTES_HUBS } from '../data/verifiedNotesLinks';
import {
  getChapterPath,
  getPyqSubjectPath,
  getSubjectPath,
  getTestSkillPath,
} from '../lib/seo';
import type {
  PyqSubjectSlug,
  SubjectConfig,
  SubjectId,
  TestSkillLocalState,
  WatchedVideoMap,
} from '../types/studyverse';
import { AdSlot } from './AdSlot';
import { ChapterNotesDrawer } from './ChapterNotesDrawer';
import { SpotlightCard } from './SpotlightCard';

interface SubjectChaptersPageProps {
  subjectId: SubjectId;
  watchedVideos: WatchedVideoMap;
  quizState: TestSkillLocalState;
  onBackHome: () => void;
  onSwitchSubject: (subjectId: SubjectId) => void;
  onOpenChapter: (chapterId: string) => void;
  onOpenTestSkill: (subjectId: SubjectId, chapterId?: string) => void;
  onOpenPyqSubject: (pyqSubject: PyqSubjectSlug) => void;
}

function SubjectIcon({ id, className }: { id: SubjectId; className?: string }) {
  if (id === 'maths') return <Compass className={className} aria-hidden="true" />;
  if (id === 'science') return <Atom className={className} aria-hidden="true" />;
  return <Globe2 className={className} aria-hidden="true" />;
}

export const SubjectChaptersPage = memo(function SubjectChaptersPage({
  subjectId,
  watchedVideos,
  quizState,
  onBackHome,
  onSwitchSubject,
  onOpenChapter,
  onOpenTestSkill,
  onOpenPyqSubject,
}: SubjectChaptersPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<string>('All');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [notesChapterId, setNotesChapterId] = useState<string | null>(null);
  const handleCloseNotes = useCallback(() => setNotesChapterId(null), []);

  const subject: SubjectConfig = useMemo(
    () => SUBJECTS.find((s) => s.id === subjectId) ?? SUBJECTS[0],
    [subjectId],
  );

  const units = useMemo(() => {
    const unique = Array.from(new Set(subject.chapters.map((c) => c.unit)));
    return ['All', ...unique];
  }, [subject]);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subject.chapters.filter((ch) => {
      const unitOk = selectedUnit === 'All' || ch.unit === selectedUnit;
      if (!unitOk) return false;
      if (!q) return true;
      return (
        ch.title.toLowerCase().includes(q) ||
        ch.unit.toLowerCase().includes(q) ||
        ch.keyTopics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [subject, selectedUnit, searchQuery]);

  const totalVideos = subject.chapters.length * 3;
  const totalWatched = subject.chapters.reduce(
    (sum, ch) => sum + ch.videos.filter((v) => Boolean(watchedVideos[v.id])).length,
    0,
  );
  const progressPct = Math.round((totalWatched / totalVideos) * 100);

  return (
    <motion.section
      key={subject.id}
      initial={{ opacity: 0, y: 26 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -18 }}
      transition={{ type: 'spring', stiffness: 240, damping: 26 }}
      className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8"
    >
      {/* Semantic Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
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
        <span>Class 10</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <span aria-current="page" className="font-medium text-[#f4f1ea]">
          {subject.name}
        </span>
      </nav>

      {/* Top Back Action & Subject Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onBackHome();
          }}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to 3D Study Bag</span>
        </a>

        <div className="flex flex-wrap items-center gap-2">
          {SUBJECTS.map((s) => {
            const active = s.id === subject.id;
            return (
              <a
                key={s.id}
                href={getSubjectPath(s.id)}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setSelectedUnit('All');
                  setSearchQuery('');
                  onSwitchSubject(s.id);
                }}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158] ${
                  active
                    ? 'border-[#e5c158]/70 bg-[#e5c158]/15 text-[#f8e7b0]'
                    : 'border-white/10 bg-[#0a0d16] text-slate-400 hover:border-[#e5c158]/40 hover:text-slate-200'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.colorHex }}
                  aria-hidden="true"
                />
                <span>{s.shortName}</span>
              </a>
            );
          })}
        </div>
      </div>

      {/* Subject Hero Banner */}
      <div className="relative mt-6 overflow-hidden rounded-3xl border border-[#e5c158]/30 bg-[#0a0d16]">
        {!heroImgFailed ? (
          <img
            src={SUBJECT_THUMBNAILS[subject.id]}
            alt={`${subject.name} CBSE Class 10 visual backdrop`}
            width={1376}
            height={768}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="h-64 w-full object-cover opacity-45 sm:h-72"
          />
        ) : (
          <div className="h-64 w-full bg-gradient-to-br from-[#0f172a] via-[#0a0d16] to-[#1a1508] sm:h-72" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#05070d] via-[#05070d]/70 to-[#05070d]/35"
        />

        <div className="relative z-10 -mt-44 flex flex-col justify-end gap-6 p-6 sm:-mt-48 sm:p-10 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${subject.borderClass} ${subject.softBgClass} ${subject.accentClass}`}
              >
                <SubjectIcon id={subject.id} className="h-5 w-5" />
              </span>
              <span className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
                CBSE CLASS 10 · {subject.chapters.length} NCERT CHAPTERS
              </span>
            </div>

            <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl">
              {subject.name}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">{subject.tagline}</p>
          </div>

          {/* Personal Subject Progress Card */}
          <div className="w-full rounded-xl border border-white/15 bg-[#05070d]/95 p-4 md:w-72">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Your {subject.shortName} Progress</span>
              <span className="font-mono-tabular font-semibold text-[#e5c158]">
                {progressPct}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: subject.colorHex }}
              />
            </div>
            <p className="font-mono-tabular mt-2 text-[11px] text-slate-400">
              {totalWatched} of {totalVideos} curated lectures watched
            </p>
          </div>
        </div>
      </div>

      {/* CBSE 2026-27 Subject Syllabus Overview (Original Publisher Context for Students & Crawlers) */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-[#080b13] p-5 sm:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="max-w-3xl">
            <h2 className="text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
              CBSE CLASS 10 {subject.shortName.toUpperCase()} · 2026–27 SYLLABUS ROADMAP
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Browse all {subject.chapters.length} rationalised NCERT chapters across{' '}
              <span className="text-[#f4f1ea]">{units.slice(1).join(', ')}</span>. Tap any chapter
              title to open full lectures, or click{' '}
              <span className="font-medium text-[#e5c158]">Notes · Diagrams · NCERT</span> directly
              below each chapter card for typed revision summaries, labelled schematics, and solved
              board exercises without sign-in.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="font-mono-tabular text-xs text-slate-400">
              {subject.chapters.length} Chapters · {totalVideos} Lectures
            </span>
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#05070d] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
                >
                  <Archive className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                  <span>10 Years PYQ Papers</span>
                </a>
              );
            })()}
            <a
              href={getTestSkillPath(subject.id)}
              onClick={(e) => {
                e.preventDefault();
                onOpenTestSkill(subject.id);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
            >
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Test Skill · {subject.chapters.length * 20} PYQs (+5 XP)</span>
            </a>
          </div>
        </div>

        {/* Top 3 Verified Free Notes Websites for this Subject */}
        <div className="mt-5 border-t border-white/10 pt-5">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#e5c158]">
            TOP 3 VERIFIED FREE {subject.shortName.toUpperCase()} NOTES WEBSITES
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            {SUBJECT_VERIFIED_NOTES_HUBS[subject.id].map((res) => (
              <a
                key={res.url}
                href={res.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs transition-colors hover:border-[#e5c158]/60 hover:bg-[#e5c158]/10"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#f4f1ea]">{res.sourceName}</span>
                    <span className="inline-flex items-center gap-0.5 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{res.verifiedLabel}</span>
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">{res.title}</p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#e5c158]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Unit Filter Tabs & Chapter Search */}
      <div className="mt-8 flex flex-col gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {units.map((unit) => {
            const active = selectedUnit === unit;
            return (
              <button
                key={unit}
                type="button"
                onClick={() => setSelectedUnit(unit)}
                className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158] ${
                  active
                    ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                    : 'border-white/10 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/40'
                }`}
              >
                {unit}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${subject.shortName} chapters...`}
            className="w-full rounded-lg border border-white/10 bg-[#0a0d16] py-2 pl-9 pr-3 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158]/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Interactive Chapter Flashcards Grid */}
      {filteredChapters.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-white/10 bg-[#0a0d16] p-12 text-center">
          <p className="text-sm text-slate-400">
            No chapters match "{searchQuery}". Reset filters to browse all {subject.chapters.length} chapters.
          </p>
        </div>
      ) : (
        <div className="cv-auto mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredChapters.map((chapter, idx) => {
            const watchedInChapter = chapter.videos.filter(
              (v) => Boolean(watchedVideos[v.id]),
            ).length;

            return (
              <motion.div
                key={chapter.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: Math.min(idx * 0.03, 0.35) }}
              >
                <SpotlightCard
                  spotlightColor={subject.glowRgba}
                  cursorIntent="flip-page"
                  tiltStrength={6}
                  className="h-full"
                >
                  <div className="flex h-full flex-col justify-between p-6">
                    <a
                      href={getChapterPath(subject.id, chapter.id)}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenChapter(chapter.id);
                      }}
                      className="flex flex-1 flex-col justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono-tabular font-semibold text-[#e5c158]">
                            CHAPTER {String(chapter.number).padStart(2, '0')}
                          </span>
                          <span className="text-slate-400">{chapter.unit}</span>
                        </div>

                        <h2 className="font-display mt-3 text-2xl font-semibold leading-snug text-[#f4f1ea] group-hover:text-[#f8e7b0]">
                          {chapter.title}
                        </h2>

                        <p className="mt-3 text-xs leading-relaxed text-slate-400">
                          {chapter.keyTopics.join(' · ')}
                        </p>
                      </div>

                      <div className="mt-6 flex w-full items-center justify-between border-t border-white/10 pt-4 text-xs">
                        <span className="font-mono-tabular text-slate-400">
                          {watchedInChapter}/3 Watched
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#e5c158]">
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Flip Page · 3 Videos</span>
                          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                      </div>
                    </a>

                    {/* Dedicated Animated Notes & Labeled Diagrams Button Right Below Chapter Link */}
                    <button
                      type="button"
                      onClick={() => setNotesChapterId(chapter.id)}
                      className="mt-3 flex w-full items-center justify-between rounded-xl border border-[#e5c158]/30 bg-[#05070d] px-3.5 py-2.5 text-xs font-semibold text-[#f4f1ea] transition-colors hover:border-[#e5c158] hover:bg-[#e5c158]/10 hover:text-[#f8e7b0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                        <span>Notes · Diagrams · NCERT</span>
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    </button>

                    {/* Test Skill Top 20 PYQ Quiz Trigger */}
                    {(() => {
                      const masteredCount =
                        quizState.chapters[chapter.id]?.masteredQuestionIds.length ?? 0;
                      const earnedXp = masteredCount * TEST_SKILL_XP_PER_CORRECT;
                      const pyqMeta = CHAPTER_PYQ_ANALYSES[chapter.id];
                      return (
                        <a
                          href={getTestSkillPath(subject.id, chapter.id)}
                          onClick={(e) => {
                            e.preventDefault();
                            onOpenTestSkill(subject.id, chapter.id);
                          }}
                          className="mt-2 flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#05070d] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:bg-[#e5c158]/10 hover:text-[#f8e7b0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Target className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                            <span>
                              Test Skill · 20 PYQs{pyqMeta ? ` (${pyqMeta.weightageLabel})` : ''}
                            </span>
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#e5c158]">
                            {earnedXp}/{TEST_SKILL_MAX_CHAPTER_XP} XP
                          </span>
                        </a>
                      );
                    })()}
                  </div>
                </SpotlightCard>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Reserved Ad Placement Below Educational Content (Disabled by default) */}
      <AdSlot placement="subject-bottom" />

      {/* Animated Chapter Notes, Labeled Diagrams & NCERT Solutions Drawer */}
      <ChapterNotesDrawer
        isOpen={Boolean(notesChapterId)}
        subjectId={subject.id}
        chapterId={notesChapterId}
        onClose={handleCloseNotes}
        onSelectChapter={setNotesChapterId}
        onOpenChapterVideos={onOpenChapter}
      />
    </motion.section>
  );
});

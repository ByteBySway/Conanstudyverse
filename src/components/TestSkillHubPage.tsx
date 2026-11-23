import { memo, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Compass,
  Globe2,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import {
  CHAPTER_PYQ_ANALYSES,
  SUBJECT_PYQ_OVERVIEWS,
  TEST_SKILL_MAX_CHAPTER_XP,
  TEST_SKILL_TOTAL_CHAPTERS,
  TEST_SKILL_TOTAL_MAX_XP,
  TEST_SKILL_TOTAL_QUESTIONS,
  TEST_SKILL_XP_PER_CORRECT,
} from '../data/testSkill';
import { getChapterPath, getSubjectPath, getTestSkillPath } from '../lib/seo';
import type { Chapter, SubjectId, TestSkillLocalState } from '../types/studyverse';
import { TestSkillQuizPlayer } from './TestSkillQuizPlayer';

interface TestSkillHubPageProps {
  activeSubjectId?: SubjectId;
  activeChapterId?: string;
  quizState: TestSkillLocalState;
  isSignedIn: boolean;
  onNavigateHome: () => void;
  onSelectRoute: (subjectId?: SubjectId, chapterId?: string) => void;
  onOpenSubjectPage?: (subjectId: SubjectId) => void;
  onOpenChapterStudyPage: (subjectId: SubjectId, chapterId: string) => void;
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
}

function SubjectGlyph({ id, className }: { id: SubjectId; className?: string }) {
  if (id === 'maths') return <Compass className={className} aria-hidden="true" />;
  if (id === 'science') return <Atom className={className} aria-hidden="true" />;
  return <Globe2 className={className} aria-hidden="true" />;
}

export const TestSkillHubPage = memo(function TestSkillHubPage({
  activeSubjectId = 'maths',
  activeChapterId,
  quizState,
  isSignedIn,
  onNavigateHome,
  onSelectRoute,
  onOpenSubjectPage,
  onOpenChapterStudyPage,
  onAnswerQuestion,
  onCompleteChapterQuiz,
  onOpenAuth,
}: TestSkillHubPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'Very High Frequency' | 'unmastered'>('all');

  const activeSubject = useMemo(
    () => SUBJECTS.find((s) => s.id === activeSubjectId) ?? SUBJECTS[0],
    [activeSubjectId],
  );

  const subjectOverview = useMemo(
    () => SUBJECT_PYQ_OVERVIEWS[activeSubject.id],
    [activeSubject.id],
  );

  const activeChapter = useMemo(() => {
    if (!activeChapterId) return null;
    return activeSubject.chapters.find((c) => c.id === activeChapterId) ?? null;
  }, [activeSubject, activeChapterId]);

  const activeChapterIdx = activeChapter
    ? activeSubject.chapters.findIndex((c) => c.id === activeChapter.id)
    : -1;
  const nextChapter =
    activeChapterIdx !== -1 && activeChapterIdx < activeSubject.chapters.length - 1
      ? activeSubject.chapters[activeChapterIdx + 1]
      : null;

  const overallStats = useMemo(() => {
    const masteredTotal = quizState.bankedQuestionIds.length;
    const totalXp = masteredTotal * TEST_SKILL_XP_PER_CORRECT;
    let completedChaptersCount = 0;
    SUBJECTS.forEach((subj) => {
      subj.chapters.forEach((ch) => {
        if ((quizState.chapters[ch.id]?.masteredQuestionIds.length ?? 0) >= 20) {
          completedChaptersCount += 1;
        }
      });
    });
    return {
      masteredTotal,
      totalXp,
      completedChaptersCount,
    };
  }, [quizState]);

  const subjectStatsMap = useMemo(() => {
    const map: Record<SubjectId, { mastered: number; total: number; xp: number }> = {
      maths: { mastered: 0, total: 280, xp: 0 },
      science: { mastered: 0, total: 260, xp: 0 },
      'social-science': { mastered: 0, total: 440, xp: 0 },
    };

    SUBJECTS.forEach((subj) => {
      let mastered = 0;
      subj.chapters.forEach((ch) => {
        mastered += quizState.chapters[ch.id]?.masteredQuestionIds.length ?? 0;
      });
      map[subj.id] = {
        mastered,
        total: subj.chapters.length * 20,
        xp: mastered * TEST_SKILL_XP_PER_CORRECT,
      };
    });
    return map;
  }, [quizState]);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSubject.chapters.filter((ch) => {
      const analysis = CHAPTER_PYQ_ANALYSES[ch.id];
      if (tierFilter === 'Very High Frequency' && analysis?.frequencyTier !== 'Very High Frequency') {
        return false;
      }
      if (
        tierFilter === 'unmastered' &&
        (quizState.chapters[ch.id]?.masteredQuestionIds.length ?? 0) >= 20
      ) {
        return false;
      }
      if (!q) return true;
      return (
        ch.title.toLowerCase().includes(q) ||
        ch.unit.toLowerCase().includes(q) ||
        ch.keyTopics.some((t) => t.toLowerCase().includes(q)) ||
        (analysis?.hotTopics.some((t) => t.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [activeSubject, searchQuery, tierFilter, quizState.chapters]);

  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
          className="hover:text-[#e5c158]"
        >
          Home
        </a>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <a
          href="/test-skill"
          onClick={(e) => {
            e.preventDefault();
            onSelectRoute(activeSubject.id, undefined);
          }}
          className="hover:text-[#e5c158]"
        >
          Test Skill
        </a>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <span
          aria-current={activeChapter ? undefined : 'page'}
          className={activeChapter ? '' : 'font-medium text-[#f4f1ea]'}
        >
          {activeSubject.shortName}
        </span>
        {activeChapter && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span aria-current="page" className="font-medium text-[#f4f1ea]">
              Ch {String(activeChapter.number).padStart(2, '0')}: {activeChapter.title}
            </span>
          </>
        )}
      </nav>

      {/* Top Hub Hero */}
      <div className="flex flex-col gap-5 border-b border-white/10 pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
            CBSE 2017–2026 PYQ ANALYSIS · ALL 49 CHAPTERS
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
            Test Skill — PYQ Quiz Lab
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-400 sm:text-sm">
            Built by analysing 10 years of CBSE Class 10 board &amp; sample papers across Mathematics,
            Science, and Social Science. Every chapter packs the <strong className="text-[#f4f1ea]">Top 20 PYQs</strong> with{' '}
            <strong className="text-[#e5c158]">+5 XP per correct answer</strong> and clear explanations whenever you pick a wrong option.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 shrink-0">
          <div className="rounded-xl border border-[#e5c158]/35 bg-[#080b13] px-4 py-3">
            <p className="text-[10px] tracking-wider text-slate-400">TEST SKILL XP</p>
            <p className="font-mono-tabular mt-1 text-lg font-semibold text-[#e5c158]">
              {overallStats.totalXp}
              <span className="text-xs font-normal text-slate-500">
                /{TEST_SKILL_TOTAL_MAX_XP}
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080b13] px-4 py-3">
            <p className="text-[10px] tracking-wider text-slate-400">PYQs SOLVED</p>
            <p className="font-mono-tabular mt-1 text-lg font-semibold text-[#f4f1ea]">
              {overallStats.masteredTotal}
              <span className="text-xs font-normal text-slate-500">
                /{TEST_SKILL_TOTAL_QUESTIONS}
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080b13] px-4 py-3">
            <p className="text-[10px] tracking-wider text-slate-400">CHAPTERS 20/20</p>
            <p className="font-mono-tabular mt-1 text-lg font-semibold text-emerald-300">
              {overallStats.completedChaptersCount}
              <span className="text-xs font-normal text-slate-500">
                /{TEST_SKILL_TOTAL_CHAPTERS}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Subject Switcher Tabs */}
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
        {SUBJECTS.map((subj) => {
          const selected = subj.id === activeSubject.id;
          const st = subjectStatsMap[subj.id];
          return (
            <a
              key={subj.id}
              href={getTestSkillPath(subj.id)}
              onClick={(e) => {
                e.preventDefault();
                onSelectRoute(subj.id, undefined);
              }}
              aria-current={selected ? 'page' : undefined}
              className={`flex items-center justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                selected
                  ? 'border-[#e5c158] bg-[#e5c158]/10'
                  : 'border-white/10 bg-[#080b13] hover:border-[#e5c158]/45'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${subj.borderClass} bg-[#05070d] ${subj.accentClass}`}
                >
                  <SubjectGlyph id={subj.id} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-xl font-semibold text-[#f4f1ea]">
                    {subj.shortName}
                  </h2>
                  <p className="font-mono-tabular text-[11px] text-slate-400">
                    {subj.chapters.length} Chapters · {st.total} PYQs
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono-tabular text-xs font-semibold text-[#e5c158]">
                  {st.xp} XP
                </p>
                <p className="font-mono-tabular text-[11px] text-slate-400">
                  {st.mastered}/{st.total}
                </p>
              </div>
            </a>
          );
        })}
      </div>

      {/* Active Chapter Quiz View */}
      {activeChapter && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a
              href={getTestSkillPath(activeSubject.id)}
              onClick={(e) => {
                e.preventDefault();
                onSelectRoute(activeSubject.id, undefined);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#080b13] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All {activeSubject.shortName} Chapters</span>
            </a>

            <a
              href={getChapterPath(activeSubject.id, activeChapter.id)}
              onClick={(e) => {
                e.preventDefault();
                onOpenChapterStudyPage(activeSubject.id, activeChapter.id);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#080b13] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
              <span>Open Notes &amp; Videos for Ch {activeChapter.number}</span>
            </a>
          </div>

          <TestSkillQuizPlayer
            subjectId={activeSubject.id}
            subjectName={activeSubject.name}
            chapter={activeChapter}
            quizState={quizState}
            isSignedIn={isSignedIn}
            onAnswerQuestion={onAnswerQuestion}
            onCompleteChapterQuiz={onCompleteChapterQuiz}
            onOpenAuth={onOpenAuth}
            onNextChapter={
              nextChapter
                ? () => onSelectRoute(activeSubject.id, nextChapter.id)
                : undefined
            }
            nextChapterTitle={nextChapter ? `Ch ${nextChapter.number}` : undefined}
          />
        </div>
      )}

      {/* 10-Year CBSE Subject PYQ Pattern Analysis */}
      <div className="mt-7 rounded-2xl border border-white/10 bg-[#080b13] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-[#e5c158]">
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>10-YEAR CBSE PYQ ANALYSIS · {subjectOverview.boardCode.toUpperCase()}</span>
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea]">
              {activeSubject.name} Chapter Weightage &amp; Exam Pattern
            </h2>
            <p className="mt-1.5 max-w-4xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              {subjectOverview.blueprintSummary}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="font-mono-tabular text-xs text-[#e5c158]">
              {subjectOverview.totalQuestions} Top PYQs · Max {subjectOverview.maxXp} XP
            </span>
            {onOpenSubjectPage && (
              <a
                href={getSubjectPath(activeSubject.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenSubjectPage(activeSubject.id);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#05070d] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>{activeSubject.shortName} NCERT Notes</span>
              </a>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {subjectOverview.mostRepeatedUnits.map((item) => (
            <div
              key={item.unit}
              className="rounded-xl border border-white/10 bg-[#05070d] p-4"
            >
              <p className="font-mono-tabular text-xs font-semibold text-[#e5c158]">
                {item.weightage}
              </p>
              <h3 className="mt-1 text-sm font-semibold text-[#f4f1ea]">{item.unit}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.trend}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Chapter Filters */}
      <div className="mt-7 flex flex-col gap-3 border-b border-white/10 pb-5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTierFilter('all')}
            className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tierFilter === 'all'
                ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                : 'border-white/10 bg-[#080b13] text-slate-300 hover:border-[#e5c158]/40'
            }`}
          >
            All {activeSubject.chapters.length} Chapters
          </button>
          <button
            type="button"
            onClick={() => setTierFilter('Very High Frequency')}
            className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tierFilter === 'Very High Frequency'
                ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                : 'border-white/10 bg-[#080b13] text-slate-300 hover:border-[#e5c158]/40'
            }`}
          >
            High Weightage PYQ Chapters
          </button>
          <button
            type="button"
            onClick={() => setTierFilter('unmastered')}
            className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tierFilter === 'unmastered'
                ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                : 'border-white/10 bg-[#080b13] text-slate-300 hover:border-[#e5c158]/40'
            }`}
          >
            Pending Mastery
          </button>
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeSubject.shortName} chapters or topics...`}
            className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#080b13] pl-9 pr-3 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none sm:text-sm"
          />
        </div>
      </div>

      {/* All Chapters Top-20 PYQ Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredChapters.map((ch) => {
          const analysis = CHAPTER_PYQ_ANALYSES[ch.id];
          const masteredCount = quizState.chapters[ch.id]?.masteredQuestionIds.length ?? 0;
          const earnedXp = masteredCount * TEST_SKILL_XP_PER_CORRECT;
          const pct = Math.round((masteredCount / 20) * 100);
          const isSelected = activeChapter?.id === ch.id;

          return (
            <div
              key={ch.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                isSelected
                  ? 'border-[#e5c158] bg-[#e5c158]/10'
                  : 'border-white/10 bg-[#080b13] hover:border-[#e5c158]/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-tabular font-semibold text-[#e5c158]">
                    CHAPTER {String(ch.number).padStart(2, '0')}
                  </span>
                  {analysis && (
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {analysis.weightageLabel} · {analysis.frequencyTier}
                    </span>
                  )}
                </div>

                <h3 className="font-display mt-2.5 text-2xl font-semibold leading-snug text-[#f4f1ea]">
                  {ch.title}
                </h3>

                {analysis && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {analysis.hotTopics.slice(0, 3).join(' · ')}
                  </p>
                )}
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-tabular text-slate-300">
                    {masteredCount}/20 Mastered
                  </span>
                  <span className="font-mono-tabular inline-flex items-center gap-1 font-semibold text-[#e5c158]">
                    {masteredCount >= 20 ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>
                      {earnedXp}/{TEST_SKILL_MAX_CHAPTER_XP} XP
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#e5c158] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <a
                    href={getTestSkillPath(activeSubject.id, ch.id)}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectRoute(activeSubject.id, ch.id);
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#e5c158] px-3.5 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
                  >
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSelected ? 'Practicing Top 20' : 'Start Top 20 PYQ Quiz'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href={getChapterPath(activeSubject.id, ch.id)}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenChapterStudyPage(activeSubject.id, ch.id);
                    }}
                    title={`Open ${ch.title} NCERT Notes & Lectures`}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-[#05070d] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    <span>Notes</span>
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});

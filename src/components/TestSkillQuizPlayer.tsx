import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Lightbulb,
  LogIn,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  TEST_SKILL_MAX_CHAPTER_XP,
  TEST_SKILL_XP_PER_CORRECT,
  getChapterPyqAnalysis,
  loadChapterTestSkill,
  type TestSkillQuestion,
} from '../data/testSkill';
import type { Chapter, SubjectId, TestSkillLocalState } from '../types/studyverse';

interface TestSkillQuizPlayerProps {
  subjectId: SubjectId;
  subjectName: string;
  chapter: Chapter;
  quizState: TestSkillLocalState;
  isSignedIn: boolean;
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
  onNextChapter?: () => void;
  nextChapterTitle?: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const TestSkillQuizPlayer = memo(function TestSkillQuizPlayer({
  subjectId,
  subjectName,
  chapter,
  quizState,
  isSignedIn,
  onAnswerQuestion,
  onCompleteChapterQuiz,
  onOpenAuth,
  onNextChapter,
  nextChapterTitle,
}: TestSkillQuizPlayerProps) {
  const [questions, setQuestions] = useState<TestSkillQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [sessionAnswers, setSessionAnswers] = useState<Record<string, number>>({});
  const [sessionAwards, setSessionAwards] = useState<
    Record<string, { awardedXp: number; alreadyBanked: boolean }>
  >({});
  const [filterMode, setFilterMode] = useState<'all' | 'incorrect'>('all');
  const [showTrapTip, setShowTrapTip] = useState<boolean>(false);
  const [attemptRecorded, setAttemptRecorded] = useState<boolean>(false);
  const [showSummaryCard, setShowSummaryCard] = useState<boolean>(false);

  const questionCardRef = useRef<HTMLDivElement>(null);

  const analysis = useMemo(() => getChapterPyqAnalysis(chapter.id), [chapter.id]);
  const chapterProgress = quizState.chapters[chapter.id];
  const masteredIds = useMemo(
    () => new Set(chapterProgress?.masteredQuestionIds ?? []),
    [chapterProgress],
  );
  const bankedIds = useMemo(
    () => new Set(quizState.bankedQuestionIds),
    [quizState.bankedQuestionIds],
  );

  // Load 20 questions whenever subjectId / chapter.id changes and reset active session state cleanly
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    setCurrentIndex(0);
    setSessionAnswers({});
    setSessionAwards({});
    setFilterMode('all');
    setAttemptRecorded(false);
    setShowSummaryCard(false);

    void loadChapterTestSkill(subjectId, chapter.id)
      .then((list) => {
        if (!active) return;
        setQuestions(list);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load chapter PYQ quiz.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [subjectId, chapter.id]);

  const sessionStats = useMemo(() => {
    let answeredCount = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let earnedSessionXp = 0;

    questions.forEach((q) => {
      const selected = sessionAnswers[q.id];
      if (typeof selected === 'number') {
        answeredCount += 1;
        if (selected === q.correctIndex) {
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }
      }
      const award = sessionAwards[q.id];
      if (award) {
        earnedSessionXp += award.awardedXp;
      }
    });

    return {
      answeredCount,
      correctCount,
      incorrectCount,
      earnedSessionXp,
      accuracy:
        answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0,
    };
  }, [questions, sessionAnswers, sessionAwards]);

  const visibleIndices = useMemo(() => {
    if (filterMode === 'all') {
      return questions.map((_, i) => i);
    }
    return questions.reduce<number[]>((acc, q, i) => {
      const sel = sessionAnswers[q.id];
      if (typeof sel === 'number' && sel !== q.correctIndex) {
        acc.push(i);
      }
      return acc;
    }, []);
  }, [filterMode, questions, sessionAnswers]);

  const activeQuestion = questions[currentIndex] ?? null;
  const selectedOption = activeQuestion ? sessionAnswers[activeQuestion.id] : undefined;
  const isEvaluated = typeof selectedOption === 'number';
  const isCurrentCorrect =
    activeQuestion !== null &&
    isEvaluated &&
    selectedOption === activeQuestion.correctIndex;

  // Automatically record chapter attempt when all 20 PYQs in this session are answered
  useEffect(() => {
    if (
      !attemptRecorded &&
      questions.length > 0 &&
      sessionStats.answeredCount === questions.length
    ) {
      setAttemptRecorded(true);
      setShowSummaryCard(true);
      onCompleteChapterQuiz({
        subjectId,
        chapter,
        sessionScore: sessionStats.correctCount,
        sessionQuestions: questions.length,
      });
    }
  }, [
    attemptRecorded,
    questions.length,
    sessionStats.answeredCount,
    sessionStats.correctCount,
    onCompleteChapterQuiz,
    subjectId,
    chapter,
  ]);

  const handleSelectOption = useCallback(
    (optionIdx: 0 | 1 | 2 | 3) => {
      if (!activeQuestion) return;
      if (typeof sessionAnswers[activeQuestion.id] === 'number') return;

      const isCorrect = optionIdx === activeQuestion.correctIndex;
      setSessionAnswers((prev) => ({
        ...prev,
        [activeQuestion.id]: optionIdx,
      }));

      const awardResult = onAnswerQuestion({
        subjectId,
        chapterId: chapter.id,
        questionId: activeQuestion.id,
        isCorrect,
      });

      setSessionAwards((prev) => ({
        ...prev,
        [activeQuestion.id]: awardResult,
      }));
    },
    [activeQuestion, sessionAnswers, onAnswerQuestion, subjectId, chapter.id],
  );

  const handleRetrySession = useCallback(() => {
    setSessionAnswers({});
    setSessionAwards({});
    setCurrentIndex(0);
    setFilterMode('all');
    setAttemptRecorded(false);
    setShowSummaryCard(false);
    questionCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);

  const handleSavePartialAttempt = useCallback(() => {
    if (attemptRecorded || sessionStats.answeredCount === 0) return;
    setAttemptRecorded(true);
    setShowSummaryCard(true);
    onCompleteChapterQuiz({
      subjectId,
      chapter,
      sessionScore: sessionStats.correctCount,
      sessionQuestions: sessionStats.answeredCount,
    });
  }, [
    attemptRecorded,
    sessionStats.answeredCount,
    sessionStats.correctCount,
    onCompleteChapterQuiz,
    subjectId,
    chapter,
  ]);

  const goToRelativeQuestion = useCallback(
    (delta: number) => {
      if (visibleIndices.length === 0) return;
      const pos = visibleIndices.indexOf(currentIndex);
      if (pos === -1) {
        setCurrentIndex(visibleIndices[0]);
        return;
      }
      const nextPos = Math.max(0, Math.min(visibleIndices.length - 1, pos + delta));
      setCurrentIndex(visibleIndices[nextPos]);
    },
    [visibleIndices, currentIndex],
  );

  const chapterMasteredCount = masteredIds.size;
  const chapterEarnedXp = chapterMasteredCount * TEST_SKILL_XP_PER_CORRECT;

  return (
    <section
      id="test-skill"
      aria-label={`Test Skill Top 20 PYQ Quiz for ${chapter.title}`}
      className="rounded-2xl border border-[#e5c158]/35 bg-[#080b13] p-5 sm:p-7"
    >
      {/* Top Section Header + Chapter PYQ Telemetry */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
            TEST SKILL · CBSE 10-YEAR PYQ ANALYSIS &amp; TOP 20 QUIZ
          </p>
          <h3 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea] sm:text-3xl">
            Ch {String(chapter.number).padStart(2, '0')}: {chapter.title}
          </h3>
          {analysis && (
            <p className="mt-1.5 text-xs text-slate-300">
              <span className="font-semibold text-[#e5c158]">{analysis.weightageLabel}</span>
              {' · '}
              <span>{analysis.frequencyTier}</span>
              {' · '}
              <span>{analysis.yearsCovered}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:w-auto">
          <div className="rounded-xl border border-white/10 bg-[#05070d] px-3.5 py-2.5">
            <p className="text-[10px] tracking-wider text-slate-400">CHAPTER XP</p>
            <p className="font-mono-tabular mt-0.5 text-base font-semibold text-[#e5c158]">
              {chapterEarnedXp}
              <span className="text-xs font-normal text-slate-500">
                /{TEST_SKILL_MAX_CHAPTER_XP}
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#05070d] px-3.5 py-2.5">
            <p className="text-[10px] tracking-wider text-slate-400">MASTERED</p>
            <p className="font-mono-tabular mt-0.5 text-base font-semibold text-[#f4f1ea]">
              {chapterMasteredCount}
              <span className="text-xs font-normal text-slate-500">/20 PYQs</span>
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#05070d] px-3.5 py-2.5">
            <p className="text-[10px] tracking-wider text-slate-400">REWARD</p>
            <p className="font-mono-tabular mt-0.5 text-base font-semibold text-emerald-300">
              +5 XP
              <span className="text-xs font-normal text-slate-400">/Q</span>
            </p>
          </div>
        </div>
      </div>

      {/* PYQ Hot Topics + Examiner Trap Analysis */}
      {analysis && (
        <div className="mt-4 rounded-xl border border-white/10 bg-[#05070d] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#e5c158]">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>HIGH-PROBABILITY CBSE PYQ TOPICS ({subjectName.toUpperCase()})</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {analysis.hotTopics.join(' · ')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowTrapTip((v) => !v)}
              aria-expanded={showTrapTip}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
              <span>Examiner Trap Tip</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showTrapTip ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {showTrapTip && (
            <div className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-300">
              <strong className="text-[#e5c158]">CBSE Marking Trap:</strong>{' '}
              {analysis.examinerTrapTip}
            </div>
          )}
        </div>
      )}

      {/* Guest Sync Reminder */}
      {!isSignedIn && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5c158]/25 bg-[#05070d] px-4 py-3 text-xs">
          <span className="text-slate-300">
            Practice freely now (+5 XP saved on this device). Log in anytime to sync Test Skill XP to the live Leaderboard.
          </span>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#e5c158] px-3 py-1.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log In to Sync XP</span>
          </button>
        </div>
      )}

      {/* Loading / Error States */}
      {loading && (
        <div className="mt-6 space-y-3" aria-busy="true">
          <div className="h-12 animate-pulse rounded-xl bg-white/5" />
          <div className="h-56 animate-pulse rounded-2xl bg-white/5" />
        </div>
      )}

      {!loading && loadError && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Active Quiz Engine */}
      {!loading && !loadError && activeQuestion && (
        <div ref={questionCardRef} className="mt-5 space-y-5">
          {/* Session Score & Mode Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-mono-tabular text-slate-300">
                Attempted:{' '}
                <strong className="text-[#f4f1ea]">
                  {sessionStats.answeredCount}/{questions.length}
                </strong>
              </span>
              <span className="font-mono-tabular text-emerald-300">
                Correct: <strong>{sessionStats.correctCount}</strong>
              </span>
              <span className="font-mono-tabular text-rose-300">
                Incorrect: <strong>{sessionStats.incorrectCount}</strong>
              </span>
              <span className="font-mono-tabular text-[#e5c158]">
                Session Gain: <strong>+{sessionStats.earnedSessionXp} XP</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {sessionStats.incorrectCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextMode = filterMode === 'all' ? 'incorrect' : 'all';
                    setFilterMode(nextMode);
                    if (nextMode === 'incorrect') {
                      const firstWrong = questions.findIndex((q) => {
                        const sel = sessionAnswers[q.id];
                        return typeof sel === 'number' && sel !== q.correctIndex;
                      });
                      if (firstWrong !== -1) setCurrentIndex(firstWrong);
                    }
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filterMode === 'incorrect'
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-white/15 bg-[#0a0d16] text-slate-300 hover:border-rose-400/50'
                  }`}
                >
                  {filterMode === 'incorrect'
                    ? 'Show All 20'
                    : `Review Wrong (${sessionStats.incorrectCount})`}
                </button>
              )}

              {sessionStats.answeredCount > 0 && (
                <button
                  type="button"
                  onClick={handleRetrySession}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* 20-Question Number Strip */}
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
            {questions.map((q, idx) => {
              const sel = sessionAnswers[q.id];
              const isAnswered = typeof sel === 'number';
              const isRight = isAnswered && sel === q.correctIndex;
              const isCurrent = idx === currentIndex;
              const wasBankedPreviously = !isAnswered && bankedIds.has(q.id);

              let btnStyle =
                'border-white/10 bg-[#05070d] text-slate-300 hover:border-[#e5c158]/50';
              if (isCurrent) {
                btnStyle =
                  'border-[#e5c158] bg-[#e5c158]/20 text-[#f8e7b0] ring-1 ring-[#e5c158]';
              } else if (isAnswered && isRight) {
                btnStyle = 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
              } else if (isAnswered && !isRight) {
                btnStyle = 'border-rose-500/45 bg-rose-500/15 text-rose-300';
              } else if (wasBankedPreviously) {
                btnStyle = 'border-emerald-500/25 bg-[#05070d] text-emerald-300/80';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    if (filterMode === 'incorrect' && (!isAnswered || isRight)) {
                      setFilterMode('all');
                    }
                    setCurrentIndex(idx);
                  }}
                  aria-label={`Question ${idx + 1}${
                    isAnswered
                      ? isRight
                        ? ' — Answered correctly'
                        : ' — Answered incorrectly'
                      : wasBankedPreviously
                        ? ' — Previously mastered'
                        : ''
                  }`}
                  className={`font-mono-tabular flex min-h-[40px] items-center justify-center gap-1 rounded-lg border text-xs font-semibold transition-colors ${btnStyle}`}
                >
                  <span>{String(idx + 1).padStart(2, '0')}</span>
                  {isAnswered &&
                    (isRight ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ))}
                </button>
              );
            })}
          </div>

          {/* Completion Scorecard Banner */}
          {showSummaryCard && (
            <div className="rounded-2xl border border-[#e5c158]/45 bg-[#05070d] p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Award className="mt-0.5 h-6 w-6 shrink-0 text-[#e5c158]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
                      CHAPTER QUIZ COMPLETE · SAVED TO PROFILE
                    </p>
                    <h4 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea]">
                      {sessionStats.correctCount} / {sessionStats.answeredCount} Correct (
                      {sessionStats.accuracy}% Accuracy)
                    </h4>
                    <p className="mt-1 text-xs text-slate-300">
                      Session XP Earned: <strong className="text-[#e5c158]">+{sessionStats.earnedSessionXp} XP</strong>
                      {' · '}
                      Chapter Mastery: <strong className="text-[#f4f1ea]">{chapterMasteredCount}/20 PYQs ({chapterEarnedXp} XP)</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRetrySession}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-[#e5c158]/60 hover:text-[#e5c158]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry Chapter</span>
                  </button>
                  {onNextChapter && nextChapterTitle && (
                    <button
                      type="button"
                      onClick={onNextChapter}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
                    >
                      <span>Next: {nextChapterTitle}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Question Surface */}
          <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="font-mono-tabular font-semibold text-[#e5c158]">
                QUESTION {String(currentIndex + 1).padStart(2, '0')} OF{' '}
                {String(questions.length).padStart(2, '0')}
                <span className="text-slate-500"> · </span>
                <span className="text-slate-300">{activeQuestion.pyqTag}</span>
                <span className="text-slate-500"> · </span>
                <span className="text-slate-400">{activeQuestion.questionType}</span>
              </p>

              <span className="font-mono-tabular text-[11px] font-semibold text-slate-400">
                {bankedIds.has(activeQuestion.id)
                  ? '+5 XP Banked'
                  : '+5 XP on Correct Answer'}
              </span>
            </div>

            <h4 className="mt-3 whitespace-pre-line text-base font-semibold leading-relaxed text-[#f4f1ea] sm:text-lg">
              {activeQuestion.question}
            </h4>

            {/* Options Grid */}
            <div className="mt-5 grid grid-cols-1 gap-3">
              {activeQuestion.options.map((optText, optIdx) => {
                const idx = optIdx as 0 | 1 | 2 | 3;
                const isSelected = selectedOption === idx;
                const isRightOption = activeQuestion.correctIndex === idx;

                let optionClasses =
                  'border-white/15 bg-[#080b13] text-slate-200 hover:border-[#e5c158]/60 hover:bg-[#e5c158]/5';
                let letterBadgeClasses = 'border-white/15 bg-[#05070d] text-slate-300';

                if (isEvaluated) {
                  if (isRightOption) {
                    optionClasses =
                      'border-emerald-500/60 bg-emerald-500/10 text-emerald-100';
                    letterBadgeClasses =
                      'border-emerald-400/60 bg-emerald-500/20 text-emerald-200';
                  } else if (isSelected) {
                    optionClasses = 'border-rose-500/65 bg-rose-500/15 text-rose-100';
                    letterBadgeClasses =
                      'border-rose-400/60 bg-rose-500/25 text-rose-200';
                  } else {
                    optionClasses =
                      'border-white/10 bg-[#080b13]/60 text-slate-400 opacity-75';
                  }
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={isEvaluated}
                    onClick={() => handleSelectOption(idx)}
                    className={`flex min-h-[52px] w-full items-start gap-3.5 rounded-xl border p-3.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158] disabled:cursor-default ${optionClasses}`}
                  >
                    <span
                      className={`font-mono-tabular mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold ${letterBadgeClasses}`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="flex-1 leading-relaxed">{optText}</span>
                    {isEvaluated && isRightOption && (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                        aria-hidden="true"
                      />
                    )}
                    {isEvaluated && isSelected && !isRightOption && (
                      <XCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Instant Feedback & Explicit Incorrect Reason Panel */}
            {isEvaluated && (
              <div
                role="status"
                aria-live="polite"
                className={`mt-5 rounded-xl border p-4 sm:p-5 ${
                  isCurrentCorrect
                    ? 'border-emerald-500/45 bg-emerald-950/20'
                    : 'border-rose-500/45 bg-rose-950/20'
                }`}
              >
                {isCurrentCorrect ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {sessionAwards[activeQuestion.id]?.awardedXp
                            ? 'Correct Answer! +5 XP Added'
                            : 'Correct Answer! (+5 XP Already Banked for this PYQ)'}
                        </span>
                      </p>
                      <span className="font-mono-tabular inline-flex items-center gap-1 text-xs font-semibold text-[#e5c158]">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {sessionAwards[activeQuestion.id]?.awardedXp ? '+5 XP' : 'Mastered'}
                        </span>
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                      <strong className="text-emerald-300">CBSE Concept &amp; Solution:</strong>{' '}
                      {activeQuestion.solutionReason}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-2 text-sm font-semibold text-rose-300">
                        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          Incorrect (0 XP) — Why Option {OPTION_LETTERS[selectedOption]} Is Wrong
                        </span>
                      </p>
                    </div>

                    <p className="rounded-lg border border-rose-500/30 bg-[#05070d]/80 px-3.5 py-2.5 text-xs leading-relaxed text-rose-100 sm:text-sm">
                      <strong className="text-rose-300">Reason for Error:</strong>{' '}
                      {activeQuestion.incorrectReasons[selectedOption]}
                    </p>

                    <div className="rounded-lg border border-emerald-500/35 bg-[#05070d]/90 px-3.5 py-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                        <BookOpenCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Correct Answer: Option {OPTION_LETTERS[activeQuestion.correctIndex]} —{' '}
                          {activeQuestion.options[activeQuestion.correctIndex]}
                        </span>
                      </p>
                      <p className="mt-1.5 text-slate-300">
                        <strong className="text-[#e5c158]">CBSE PYQ Explanation:</strong>{' '}
                        {activeQuestion.solutionReason}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Question Navigation Footer */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={visibleIndices.indexOf(currentIndex) <= 0}
                onClick={() => goToRelativeQuestion(-1)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#080b13] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {sessionStats.answeredCount > 0 &&
                  !attemptRecorded &&
                  sessionStats.answeredCount < questions.length && (
                    <button
                      type="button"
                      onClick={handleSavePartialAttempt}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#e5c158]/40 bg-[#e5c158]/10 px-4 py-2 text-xs font-semibold text-[#e5c158] hover:bg-[#e5c158]/20"
                    >
                      <Target className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Finish &amp; Record Score ({sessionStats.answeredCount}/20)</span>
                    </button>
                  )}

                <button
                  type="button"
                  disabled={
                    visibleIndices.indexOf(currentIndex) === -1 ||
                    visibleIndices.indexOf(currentIndex) >= visibleIndices.length - 1
                  }
                  onClick={() => goToRelativeQuestion(1)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-40"
                >
                  <span>Next PYQ</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});

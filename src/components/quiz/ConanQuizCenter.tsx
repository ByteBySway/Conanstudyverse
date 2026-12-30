import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Filter,
  Flame,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Wand2,
} from 'lucide-react';
import { trackEvent } from '../../lib/analytics';
import {
  computeStudentQuizDashboard,
  deleteStudentAiQuiz,
  generateAndSaveStudentAiQuiz,
  isQuizAdminUser,
  loadMergedQuizCatalog,
  loadStudentQuizState,
  submitQuizAttemptAtomic,
} from '../../lib/quizClient';
import {
  GOLD_BADGE_STAR_THRESHOLD,
  isLeaderboardClassLevel,
  PLATINUM_BADGE_STAR_THRESHOLD,
} from '../../lib/studentHubClient';
import type {
  ConanProfile,
  ConanStudentHubAccount,
  IstWeekInfo,
  SubscriptionBadgeTier,
} from '../../types/conan';
import {
  QUIZ_CATEGORIES,
  QUIZ_CLASS_LEVELS,
  QUIZ_DIFFICULTIES,
  type QuizAttemptRecord,
  type QuizClassLevel,
  type QuizDefinition,
  type QuizProgressRecord,
  type QuizSubmissionResult,
  type StarLedgerEntry,
} from '../../types/quiz';
import { SubscriptionBadge } from '../SubscriptionBadge';
import { AiNcertQuizStudio } from './AiNcertQuizStudio';
import { QuizAdminPanel } from './QuizAdminPanel';
import { QuizPlayerModal } from './QuizPlayerModal';

interface ConanQuizCenterProps {
  user: User;
  profile: ConanProfile;
  studentHub: ConanStudentHubAccount | null;
  entitlementToken?: string;
  badgeTier: SubscriptionBadgeTier;
  badgeSignature: string;
  weekInfo: IstWeekInfo;
  initialView?: QuizCenterView;
  onBadgeUpdated?: (tier: SubscriptionBadgeTier, signature: string) => void;
}

export type QuizCenterView = 'library' | 'ai-generator' | 'dashboard' | 'admin';

export function ConanQuizCenter({
  user,
  profile,
  studentHub,
  entitlementToken = '',
  badgeTier,
  badgeSignature,
  weekInfo,
  initialView = 'library',
  onBadgeUpdated,
}: ConanQuizCenterProps) {
  const defaultClass: QuizClassLevel = isLeaderboardClassLevel(profile.selectedClass)
    ? profile.selectedClass
    : 'Class 10';
  const isAdmin = isQuizAdminUser(user);

  const [view, setView] = useState<QuizCenterView>(initialView);
  const [selectedClass, setSelectedClass] = useState<QuizClassLevel>(defaultClass);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedChapter, setSelectedChapter] = useState<string>('ALL');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Data state
  const [quizzes, setQuizzes] = useState<QuizDefinition[]>([]);
  const [progressByQuizId, setProgressByQuizId] = useState<Record<string, QuizProgressRecord>>({});
  const [attempts, setAttempts] = useState<QuizAttemptRecord[]>([]);
  const [ledger, setLedger] = useState<StarLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Active Quiz Player state
  const [activeQuiz, setActiveQuiz] = useState<QuizDefinition | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [latestResult, setLatestResult] = useState<QuizSubmissionResult | null>(null);
  const [generatingFreshQuiz, setGeneratingFreshQuiz] = useState(false);
  const [freshQuizError, setFreshQuizError] = useState('');

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [catalogData, studentState] = await Promise.all([
        loadMergedQuizCatalog(user),
        loadStudentQuizState(user.uid),
      ]);
      setQuizzes(catalogData);
      setProgressByQuizId(studentState.progressByQuizId);
      setAttempts(studentState.attempts);
      setLedger(studentState.ledger);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load your quiz library right now. Please retry.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Reset sub-filters when switching class
  useEffect(() => {
    setSelectedSubject('ALL');
    setSelectedChapter('ALL');
  }, [selectedClass]);

  const publishedQuizzesForClass = useMemo(
    () => quizzes.filter((q) => q.status === 'published' && q.classLevel === selectedClass),
    [quizzes, selectedClass],
  );

  // Exactly 5 Free Starter quizzes for the active class
  const freeStarterQuizzes = useMemo(
    () =>
      publishedQuizzesForClass
        .filter((q) => q.isFreeStarter)
        .sort((a, b) => (a.starterOrder ?? 99) - (b.starterOrder ?? 99))
        .slice(0, 5),
    [publishedQuizzesForClass],
  );

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const q of publishedQuizzesForClass) {
      if (q.subject) set.add(q.subject);
    }
    return Array.from(set).sort();
  }, [publishedQuizzesForClass]);

  const availableChapters = useMemo(() => {
    const set = new Set<string>();
    for (const q of publishedQuizzesForClass) {
      if (selectedSubject !== 'ALL' && q.subject !== selectedSubject) continue;
      if (q.chapter) set.add(q.chapter);
    }
    return Array.from(set).sort();
  }, [publishedQuizzesForClass, selectedSubject]);

  const filteredLibraryQuizzes = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    return publishedQuizzesForClass.filter((q) => {
      if (selectedSubject !== 'ALL' && q.subject !== selectedSubject) return false;
      if (selectedChapter !== 'ALL' && q.chapter !== selectedChapter) return false;
      if (selectedDifficulty !== 'ALL' && q.difficulty !== selectedDifficulty) return false;
      if (selectedCategory !== 'ALL' && q.category !== selectedCategory) return false;
      if (queryLower) {
        const hay = `${q.title} ${q.subject} ${q.chapter} ${q.topic} ${q.category}`.toLowerCase();
        if (!hay.includes(queryLower)) return false;
      }
      return true;
    });
  }, [
    publishedQuizzesForClass,
    searchQuery,
    selectedCategory,
    selectedChapter,
    selectedDifficulty,
    selectedSubject,
  ]);

  const dashboardStats = useMemo(
    () =>
      computeStudentQuizDashboard({
        allQuizzes: quizzes,
        activeClassLevel: selectedClass,
        progressByQuizId,
        attempts,
        ledger,
        totalAccountStars: studentHub?.lifetimeStars ?? 0,
      }),
    [attempts, ledger, progressByQuizId, quizzes, selectedClass, studentHub?.lifetimeStars],
  );

  const handleOpenQuiz = (quiz: QuizDefinition) => {
    const prog = progressByQuizId[quiz.id];
    const maxAttempts = quiz.maxAttempts || 3;
    if (prog && prog.attemptsUsed >= maxAttempts) {
      return;
    }
    setSubmitError('');
    setLatestResult(null);
    setActiveQuiz(quiz);
    trackEvent('quiz_started', {
      quiz_id: quiz.id,
      subject: quiz.subject,
      class_level: quiz.classLevel,
    });
  };

  const handleSubmitActiveQuiz = async (answers: number[], durationSec: number) => {
    if (!activeQuiz) return;
    setSubmittingQuiz(true);
    setSubmitError('');
    try {
      const submission = await submitQuizAttemptAtomic({
        user,
        profile,
        quiz: activeQuiz,
        answers,
        durationSec,
        existingProgress: progressByQuizId[activeQuiz.id] || null,
        studentHub,
        entitlementToken,
        badgeTier,
        badgeSignature,
        weekInfo,
      });

      setLatestResult(submission);
      trackEvent('quiz_completed', {
        quiz_id: activeQuiz.id,
        score_pct: Math.round(
          (submission.attempt.score / Math.max(1, submission.attempt.totalQuestions)) * 100,
        ),
        total_questions: submission.attempt.totalQuestions,
      });
      if (submission.upgradedBadge?.tier) {
        onBadgeUpdated?.(
          submission.upgradedBadge.tier,
          submission.upgradedBadge.signature,
        );
      }
      setProgressByQuizId((prev) => ({
        ...prev,
        [activeQuiz.id]: submission.progress,
      }));
      setAttempts((prev) => [submission.attempt, ...prev]);
      if (submission.ledgerEntriesCreated.length > 0) {
        setLedger((prev) => [...submission.ledgerEntriesCreated, ...prev]);
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to grade quiz right now. Please try again.',
      );
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const resetFilters = () => {
    setSelectedSubject('ALL');
    setSelectedChapter('ALL');
    setSelectedDifficulty('ALL');
    setSelectedCategory('ALL');
    setSearchQuery('');
  };

  const handleAiQuizCreated = (newQuiz: QuizDefinition, launchImmediately: boolean) => {
    setQuizzes((prev) => {
      const withoutDup = prev.filter((item) => item.id !== newQuiz.id);
      return [newQuiz, ...withoutDup];
    });
    if (newQuiz.classLevel !== selectedClass) {
      setSelectedClass(newQuiz.classLevel);
    }
    if (launchImmediately) {
      handleOpenQuiz(newQuiz);
    }
  };

  const handleRemoveAiQuiz = async (quiz: QuizDefinition) => {
    if (quiz.source !== 'ai') return;
    try {
      await deleteStudentAiQuiz(quiz.id);
      setQuizzes((prev) => prev.filter((item) => item.id !== quiz.id));
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to remove your AI quiz right now.',
      );
    }
  };

  const recentLibraryQuestionPrompts = useMemo(() => {
    const prompts: string[] = [];
    for (const qz of publishedQuizzesForClass) {
      if (selectedSubject !== 'ALL' && qz.subject !== selectedSubject) continue;
      for (const question of qz.questions || []) {
        if (question.prompt) prompts.push(question.prompt.slice(0, 110));
        if (prompts.length >= 20) return prompts;
      }
    }
    return prompts;
  }, [publishedQuizzesForClass, selectedSubject]);

  const handleGenerateFreshSameTopic = async () => {
    if (!activeQuiz || generatingFreshQuiz) return;
    setGeneratingFreshQuiz(true);
    setFreshQuizError('');
    try {
      const sameTopicQuizzes = quizzes.filter(
        (qz) => qz.classLevel === activeQuiz.classLevel && qz.subject === activeQuiz.subject,
      );
      const avoidQuestions: string[] = [];
      for (const qz of [activeQuiz, ...sameTopicQuizzes]) {
        for (const qItem of qz.questions || []) {
          if (qItem.prompt) avoidQuestions.push(qItem.prompt.slice(0, 110));
          if (avoidQuestions.length >= 20) break;
        }
        if (avoidQuestions.length >= 20) break;
      }
      const isBoardClass =
        activeQuiz.classLevel === 'Class 10' || activeQuiz.classLevel === 'Class 12';
      const freshSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const result = await generateAndSaveStudentAiQuiz(user, {
        classLevel: activeQuiz.classLevel,
        subject: activeQuiz.subject,
        chapter: activeQuiz.chapter,
        difficulty: activeQuiz.difficulty,
        category: activeQuiz.category,
        questionStyle:
          activeQuiz.category === 'PYQ Challenge' || isBoardClass ? 'board_pyq' : 'conceptual',
        questionCount: Math.max(5, Math.min(10, activeQuiz.questionCount || 5)),
        includePyq: isBoardClass,
        avoidTitles: sameTopicQuizzes.map((qz) => qz.title).slice(0, 12),
        avoidQuestions,
        freshSeed,
      });
      setQuizzes((prev) => [result.quiz, ...prev.filter((item) => item.id !== result.quiz.id)]);
      setSubmitError('');
      setLatestResult(null);
      setActiveQuiz(result.quiz);
      trackEvent('quiz_started', {
        quiz_id: result.quiz.id,
        subject: result.quiz.subject,
        class_level: result.quiz.classLevel,
      });
    } catch (err) {
      setFreshQuizError(
        err instanceof Error
          ? err.message
          : 'Could not generate a fresh set right now. Please try again.',
      );
    } finally {
      setGeneratingFreshQuiz(false);
    }
  };

  const renderQuizCard = (quiz: QuizDefinition, featuredStarter = false) => {
    const prog = progressByQuizId[quiz.id];
    const maxAttempts = quiz.maxAttempts || 3;
    const attemptsUsed = prog?.attemptsUsed ?? 0;
    const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);
    const exhausted = remainingAttempts === 0;

    return (
      <article
        key={quiz.id}
        className={`group flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 ${
          featuredStarter
            ? 'border-amber-300/25 bg-gradient-to-br from-[#0e1527] via-[#0b101e] to-emerald-950/20 hover:border-amber-300/45'
            : 'border-white/10 bg-[#0b101e] hover:border-emerald-400/35'
        } ${exhausted ? 'opacity-80' : ''}`}
      >
        <div>
          {/* Badges Row */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
              {quiz.isFreeStarter && (
                <span className="rounded-md border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-amber-200">
                  FREE STARTER #{quiz.starterOrder ?? 1}
                </span>
              )}
              {quiz.source === 'ai' && (
                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-cyan-200">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                  AI NCERT
                </span>
              )}
              <span className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
                {quiz.subject}
              </span>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-slate-300">
                {quiz.category}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  quiz.difficulty === 'Easy'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : quiz.difficulty === 'Medium'
                      ? 'bg-amber-400/15 text-amber-200'
                      : 'bg-rose-500/15 text-rose-200'
                }`}
              >
                {quiz.difficulty}
              </span>
              {quiz.source === 'ai' && (
                <button
                  type="button"
                  onClick={() => void handleRemoveAiQuiz(quiz)}
                  title="Remove this AI quiz from my library"
                  aria-label={`Remove ${quiz.title}`}
                  className="rounded-md border border-white/10 bg-white/[0.03] p-1 text-slate-400 hover:border-rose-400/40 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <h4 className="mt-2.5 font-display text-sm font-semibold text-white sm:text-[15px]">
            {quiz.title}
          </h4>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
            {quiz.description}
          </p>

          <p className="mt-2 truncate text-[11px] text-slate-400">
            <span className="text-slate-500">Chapter:</span> {quiz.chapter}
          </p>

          {/* Meta & Rewards Strip */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-lg border border-white/8 bg-black/25 px-2 py-1 text-slate-300">
              <BookOpen className="h-3 w-3 text-emerald-300" aria-hidden="true" />
              {quiz.questionCount} Qs
            </span>
            {quiz.timeLimitSec && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-white/8 bg-black/25 px-2 py-1 text-slate-300">
                <Clock className="h-3 w-3 text-amber-300" aria-hidden="true" />
                {Math.round(quiz.timeLimitSec / 60)} min
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono-tabular ${
                prog?.completionRewardClaimed
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-300/30 bg-amber-400/10 text-amber-200'
              }`}
            >
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              {prog?.completionRewardClaimed ? '15 ★ Claimed' : '+15 ★'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono-tabular ${
                prog?.perfectBonusClaimed
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-white/10 bg-white/[0.03] text-slate-300'
              }`}
            >
              {prog?.perfectBonusClaimed ? 'Perfect +5 ★ ✓' : '+5 ★ Perfect'}
            </span>
          </div>
        </div>

        {/* Bottom Progress & CTA */}
        <div className="mt-4 border-t border-white/8 pt-3">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              className={`font-mono-tabular font-semibold ${
                exhausted ? 'text-rose-300' : 'text-slate-300'
              }`}
            >
              Attempts left: {remainingAttempts} / {maxAttempts}
            </span>
            {prog ? (
              <span className="font-mono-tabular text-emerald-300">
                Best: {prog.bestScore}/{prog.totalQuestions} ({prog.bestAccuracy}%)
              </span>
            ) : (
              <span className="text-slate-500">Not attempted</span>
            )}
          </div>

          <button
            type="button"
            disabled={exhausted}
            onClick={() => handleOpenQuiz(quiz)}
            className={`mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
              exhausted
                ? 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-slate-500'
                : prog?.completed
                  ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                  : 'bg-gradient-to-r from-emerald-400 to-amber-300 text-[#050811] hover:opacity-95'
            }`}
          >
            {exhausted ? (
              <>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Attempts Exhausted (0/{maxAttempts})</span>
              </>
            ) : prog?.completed ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Improve Score ({remainingAttempts} left)</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Quiz · Earn +15 ★</span>
              </>
            )}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* Compact Gamified KPI Strip + Sub-View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-gradient-to-r from-[#0b1222] via-[#0c1120] to-[#12131f] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setView('library')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              view === 'library'
                ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/45'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quiz Library</span>
          </button>

          <button
            type="button"
            onClick={() => setView('ai-generator')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              view === 'ai-generator'
                ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-300/50'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>AI Quiz Generator</span>
          </button>

          <button
            type="button"
            onClick={() => setView('dashboard')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              view === 'dashboard'
                ? 'bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/45'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>My Dashboard &amp; Ledger</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setView('admin')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                view === 'admin'
                  ? 'bg-indigo-500/25 text-indigo-100 ring-1 ring-indigo-400/45'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Quiz CMS</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-amber-300">
            <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
            {dashboardStats.totalStars} Stars
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {dashboardStats.freeStarterCompleted}/{dashboardStats.freeStarterTotal} Starters
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-amber-200">
            <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            {dashboardStats.dailyStreakDays}d Streak
          </span>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loading}
            aria-label="Refresh quiz data"
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Loading & Error States */}
      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="rounded-lg border border-rose-300/40 bg-rose-500/20 px-3 py-1.5 font-semibold text-white hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {loading && quizzes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0b0f1c] py-16 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-white">Loading NCERT Class-Wise Quizzes...</p>
          <p className="mt-1 text-xs text-slate-400">
            Syncing your attempts, best scores, and verified star ledger.
          </p>
        </div>
      ) : view === 'admin' && isAdmin ? (
        <QuizAdminPanel user={user} quizzes={quizzes} onRefreshCatalog={refreshAll} />
      ) : view === 'ai-generator' ? (
        /* ================= DEDICATED AI NCERT QUIZ GENERATOR STUDIO ================= */
        <div className="space-y-6">
          <AiNcertQuizStudio
            user={user}
            preferredClass={selectedClass}
            preferredSubject={selectedSubject}
            existingTitles={quizzes.map((q) => q.title)}
            existingQuestions={recentLibraryQuestionPrompts}
            expanded
            onQuizCreated={handleAiQuizCreated}
          />

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                  My Saved AI NCERT Quizzes ({quizzes.filter((q) => q.source === 'ai').length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setView('library')}
                className="text-xs font-medium text-emerald-300 hover:underline"
              >
                Browse All Built-in NCERT Quizzes →
              </button>
            </div>

            {quizzes.filter((q) => q.source === 'ai').length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0b101e] px-5 py-8 text-center">
                <p className="text-sm font-medium text-white">
                  No AI-generated quizzes saved yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Pick your preferred Class 10 subject and chapter above, then click &ldquo;Generate &amp; Start Quiz&rdquo; to craft your first tailored NCERT MCQ set.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {quizzes
                  .filter((q) => q.source === 'ai')
                  .map((quiz) => renderQuizCard(quiz, false))}
              </div>
            )}
          </section>
        </div>
      ) : view === 'dashboard' ? (
        /* ================= STUDENT QUIZ DASHBOARD VIEW ================= */
        <div className="space-y-5">
          {/* Primary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-amber-300/25 bg-[#0c1222] p-4">
              <p className="text-[11px] text-slate-400">Total Stars</p>
              <p className="mt-1.5 flex items-center gap-1.5 font-display text-2xl font-bold text-amber-300">
                <Star className="h-5 w-5 fill-amber-300 text-amber-300" aria-hidden="true" />
                {dashboardStats.totalStars}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {dashboardStats.quizStarsEarned} ★ from verified quizzes
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-400/25 bg-[#0c1222] p-4">
              <p className="text-[11px] text-slate-400">Quizzes Completed</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-white">
                {dashboardStats.quizzesCompleted}
              </p>
              <p className="mt-1 text-[11px] text-emerald-300">
                {dashboardStats.freeStarterCompleted}/{dashboardStats.freeStarterTotal} Free Starters ({selectedClass})
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0c1222] p-4">
              <p className="text-[11px] text-slate-400">Remaining Starter Attempts</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-white">
                {dashboardStats.remainingStarterAttempts}
                <span className="text-sm font-normal text-slate-400">
                  /{dashboardStats.maxStarterAttemptsTotal}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Max 3 attempts per quiz</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0c1222] p-4">
              <p className="text-[11px] text-slate-400">Avg Best Score &amp; Streak</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-emerald-300">
                {dashboardStats.averageBestAccuracy}%
              </p>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-200">
                <Flame className="h-3 w-3 text-amber-400" aria-hidden="true" />
                {dashboardStats.dailyStreakDays} day streak · {dashboardStats.perfectScoresCount} perfect
              </p>
            </div>
          </div>

          {/* Star Prestige Badge Milestones: 500★ Gold & 1,000★ Platinum */}
          <div className="rounded-2xl border border-amber-300/25 bg-gradient-to-br from-[#10162b] via-[#0b101e] to-[#0d1924] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Automatic Star Prestige Badges
                </span>
                <h3 className="mt-1 font-display text-sm font-semibold text-white sm:text-base">
                  500 ★ unlocks Gold Badge · 1,000 ★ unlocks Platinum Elite
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Your Badge:</span>
                <SubscriptionBadge tier={badgeTier} size="sm" />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(() => {
                const stars = dashboardStats.totalStars;
                const goldPct = Math.min(100, Math.round((stars / GOLD_BADGE_STAR_THRESHOLD) * 100));
                const platPct = Math.min(100, Math.round((stars / PLATINUM_BADGE_STAR_THRESHOLD) * 100));
                const goldUnlocked = stars >= GOLD_BADGE_STAR_THRESHOLD || badgeTier === 'gold' || badgeTier === 'platinum';
                const platUnlocked = stars >= PLATINUM_BADGE_STAR_THRESHOLD || badgeTier === 'platinum';

                return (
                  <>
                    <div className="rounded-xl border border-amber-300/25 bg-black/30 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <SubscriptionBadge tier="gold" size="sm" />
                        <span className="font-mono-tabular text-xs font-semibold text-amber-200">
                          {goldUnlocked
                            ? 'Unlocked ✓'
                            : `${Math.min(stars, GOLD_BADGE_STAR_THRESHOLD)} / ${GOLD_BADGE_STAR_THRESHOLD} ★`}
                        </span>
                      </div>
                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-200 transition-all duration-500"
                          style={{ width: `${goldUnlocked ? 100 : goldPct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        {goldUnlocked
                          ? '24K Gold metallic badge shines permanently on your profile & leaderboard.'
                          : `${Math.max(0, GOLD_BADGE_STAR_THRESHOLD - stars)} more ★ needed to unlock Gold Badge.`}
                      </p>
                    </div>

                    <div className="rounded-xl border border-cyan-200/25 bg-black/30 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <SubscriptionBadge tier="platinum" size="sm" />
                        <span className="font-mono-tabular text-xs font-semibold text-cyan-100">
                          {platUnlocked
                            ? 'Unlocked ✓'
                            : `${Math.min(stars, PLATINUM_BADGE_STAR_THRESHOLD)} / ${PLATINUM_BADGE_STAR_THRESHOLD} ★`}
                        </span>
                      </div>
                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-white to-indigo-300 transition-all duration-500"
                          style={{ width: `${platUnlocked ? 100 : platPct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        {platUnlocked
                          ? 'Diamond-finish Platinum Elite badge shines permanently across CONAN AI.'
                          : `${Math.max(0, PLATINUM_BADGE_STAR_THRESHOLD - stars)} more ★ needed to unlock Platinum Elite.`}
                      </p>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Achievement Badges */}
          <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Achievement Badges
                </h3>
              </div>
              <span className="font-mono-tabular text-xs text-slate-400">
                {dashboardStats.badges.filter((b) => b.unlocked).length}/{dashboardStats.badges.length} unlocked
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {dashboardStats.badges.map((badge) => (
                <div
                  key={badge.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    badge.unlocked
                      ? 'border-amber-300/35 bg-gradient-to-br from-amber-400/[0.1] to-emerald-500/[0.06]'
                      : 'border-white/8 bg-black/25 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Award
                        className={`h-4 w-4 ${
                          badge.unlocked ? 'text-amber-300' : 'text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                      {badge.title}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                        badge.unlocked
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-white/[0.05] text-slate-400'
                      }`}
                    >
                      {badge.unlocked ? 'Unlocked' : badge.progressLabel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    {badge.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Subject Performance & Recent Activity */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Subject-wise Performance */}
            <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Subject-Wise Performance
                </h3>
              </div>

              {dashboardStats.subjectPerformance.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  Complete your first quiz to see subject-wise accuracy and star progress.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {dashboardStats.subjectPerformance.map((subj) => (
                    <div key={subj.subject} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{subj.subject}</span>
                        <span className="font-mono-tabular text-[11px] text-slate-300">
                          Avg {subj.averageAccuracy}% · Best {subj.bestAccuracy}% ·{' '}
                          <span className="text-amber-300">+{subj.starsEarned} ★</span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300"
                          style={{ width: `${subj.averageAccuracy}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Quiz Activity */}
            <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4 sm:p-5">
              <h3 className="font-display text-sm font-semibold text-white">
                Recent Quiz Activity
              </h3>
              {attempts.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  No quiz attempts recorded yet. Start any of your 5 Free Starter quizzes to earn +15 ★!
                </p>
              ) : (
                <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto text-xs">
                  {attempts.slice(0, 10).map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/25 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{att.quizTitle}</p>
                        <p className="text-[11px] text-slate-400">
                          {att.classLevel} · {att.subject} · Attempt {att.attemptNumber}/3 ·{' '}
                          {att.score}/{att.totalQuestions} ({att.accuracyPercent}%)
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-mono-tabular text-[11px] font-semibold ${
                          att.starsAwarded > 0
                            ? 'bg-amber-400/15 text-amber-300'
                            : 'bg-white/[0.05] text-slate-400'
                        }`}
                      >
                        {att.starsAwarded > 0 ? `+${att.starsAwarded} ★` : '0 ★'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Verified Star Reward Transaction Ledger */}
          <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Verified Star Reward Transaction Ledger
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Immutable backend-validated star credits — 15 ★ once per quiz completion and 5 ★ once per perfect score.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                {ledger.length} verified entries
              </span>
            </div>

            {ledger.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                Your star ledger will record every verified quiz reward here automatically.
              </p>
            ) : (
              <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto text-xs">
                {ledger.slice(0, 20).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/25 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">
                        {entry.rewardType === 'quiz_perfect_bonus'
                          ? 'Perfect Score Bonus'
                          : 'First Quiz Completion'}{' '}
                        · <span className="text-slate-300">{entry.quizTitle}</span>
                      </p>
                      <p className="font-mono-tabular text-[10px] text-slate-400">
                        {entry.classLevel} · {entry.subject} ·{' '}
                        {new Date(entry.createdAtIso).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono-tabular text-xs font-bold text-emerald-300">
                      +{entry.starsDelta} ★
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* ================= QUIZ LIBRARY & 5 FREE STARTERS VIEW ================= */
        <div className="space-y-6">
          {/* Class Selector Pill Strip (Classes 6–12) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {QUIZ_CLASS_LEVELS.map((cls) => {
                const active = selectedClass === cls;
                const isStudentClass = profile.selectedClass === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setSelectedClass(cls)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 bg-[#0b101e] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {cls}
                    {isStudentClass && (
                      <span className="ml-1 text-[10px] text-amber-300">★</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 FREE STARTER QUIZZES SPOTLIGHT */}
          <section className="rounded-2xl border border-amber-300/25 bg-gradient-to-br from-[#0e1528] via-[#0a0f1d] to-[#0d191c] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  5 Free Starter Quizzes · {selectedClass}
                </span>
                <h3 className="mt-1 font-display text-base font-bold text-white sm:text-lg">
                  Earn +15 ★ per First Completion &amp; +5 ★ Perfect Bonus
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  Every eligible account gets 5 free NCERT starter quizzes with up to 3 attempts each. Completion stars are awarded once per quiz.
                </p>
              </div>
              <div className="rounded-xl border border-emerald-400/25 bg-black/30 px-3.5 py-2 text-right">
                <p className="text-[10px] text-slate-400 uppercase">Starter Progress</p>
                <p className="font-mono-tabular text-sm font-bold text-emerald-300">
                  {dashboardStats.freeStarterCompleted} / {freeStarterQuizzes.length} Completed
                </p>
                <p className="font-mono-tabular text-[10px] text-amber-200">
                  {dashboardStats.remainingStarterAttempts} attempts remaining
                </p>
              </div>
            </div>

            {freeStarterQuizzes.length === 0 ? (
              <p className="mt-4 text-xs text-slate-400">
                No starter quizzes published for {selectedClass} yet.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {freeStarterQuizzes.map((quiz) => renderQuizCard(quiz, true))}
              </div>
            )}
          </section>

          {/* AI NCERT NEW SYLLABUS QUIZ GENERATOR STUDIO */}
          <AiNcertQuizStudio
            user={user}
            preferredClass={selectedClass}
            preferredSubject={selectedSubject}
            existingTitles={publishedQuizzesForClass.map((q) => q.title)}
            existingQuestions={recentLibraryQuestionPrompts}
            onQuizCreated={handleAiQuizCreated}
          />

          {/* CLASS-WISE DYNAMIC QUIZ LIBRARY WITH FULL FILTERS */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                  {selectedClass} Full Quiz Library ({filteredLibraryQuizzes.length})
                </h3>
              </div>
              {(selectedSubject !== 'ALL' ||
                selectedChapter !== 'ALL' ||
                selectedDifficulty !== 'ALL' ||
                selectedCategory !== 'ALL' ||
                searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-amber-300 hover:underline"
                >
                  Reset Filters
                </button>
              )}
            </div>

            {/* Category Quick Filter Strip (All 7 Categories) */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedCategory === 'ALL'
                    ? 'border-amber-300/50 bg-amber-400/15 text-amber-100'
                    : 'border-white/10 bg-[#0b101e] text-slate-400 hover:text-white'
                }`}
              >
                All Categories
              </button>
              {QUIZ_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    selectedCategory === cat
                      ? 'border-amber-300/50 bg-amber-400/15 text-amber-100'
                      : 'border-white/10 bg-[#0b101e] text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Multi-Facet Filter Bar: Subject, Chapter, Difficulty, Search */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <select
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setSelectedChapter('ALL');
                }}
                aria-label="Filter by subject"
                className="rounded-xl border border-white/12 bg-[#0b101e] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="ALL">All Subjects ({availableSubjects.length})</option>
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>

              <select
                value={selectedChapter}
                onChange={(e) => setSelectedChapter(e.target.value)}
                aria-label="Filter by chapter"
                className="rounded-xl border border-white/12 bg-[#0b101e] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="ALL">All Chapters ({availableChapters.length})</option>
                {availableChapters.map((chap) => (
                  <option key={chap} value={chap}>
                    {chap}
                  </option>
                ))}
              </select>

              <select
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
                aria-label="Filter by difficulty"
                className="rounded-xl border border-white/12 bg-[#0b101e] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="ALL">All Difficulties</option>
                {QUIZ_DIFFICULTIES.map((diff) => (
                  <option key={diff} value={diff}>
                    {diff}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Search topic or chapter..."
                  className="conan-dark-input w-full rounded-xl border border-white/12 bg-[#0b101e] py-2 pr-3 pl-8 text-xs text-white caret-[#10b981] placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Filtered Grid or Empty State */}
            {filteredLibraryQuizzes.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0b101e] py-10 text-center">
                <p className="text-sm font-medium text-white">
                  No quizzes match your current filters.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Try selecting another category, subject, or resetting your filters.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25"
                >
                  Show All {selectedClass} Quizzes
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {filteredLibraryQuizzes.map((quiz) => renderQuizCard(quiz, false))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Interactive Quiz Player Modal */}
      {activeQuiz && (
        <QuizPlayerModal
          quiz={activeQuiz}
          progress={progressByQuizId[activeQuiz.id] || null}
          submitting={submittingQuiz}
          submitError={submitError}
          result={latestResult}
          onSubmit={handleSubmitActiveQuiz}
          onGenerateFreshSameTopic={() => void handleGenerateFreshSameTopic()}
          generatingFresh={generatingFreshQuiz}
          freshError={freshQuizError}
          onRetry={() => {
            setSubmitError('');
            setFreshQuizError('');
            setLatestResult(null);
          }}
          onClose={() => {
            setActiveQuiz(null);
            setLatestResult(null);
            setSubmitError('');
            setFreshQuizError('');
          }}
        />
      )}
    </div>
  );
}

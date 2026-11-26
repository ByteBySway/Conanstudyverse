import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Hash,
  Loader2,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { CIRCLE_SUBJECTS } from '../../data/studyCircleCatalog';
import {
  fetchMyChallengeSubmissions,
  formatCircleDate,
} from '../../lib/studyCircleApi';
import {
  createCustomQuizApi,
  fetchQuizzesCatalogApi,
  lookupQuizByCodeApi,
  startQuizSessionApi,
  submitQuizSessionApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleChallengeSubmission,
  type CircleClassLevel,
  type CircleGroup,
  type CircleProfile,
  type CircleSubject,
  type CustomQuizQuestionInput,
  type GuildRecord,
  type QuizCatalogSummary,
  type QuizChallengerEntry,
  type QuizSessionPayload,
  type QuizSubmissionResult,
} from '../../types/studyCircle';

interface ChallengesSectionProps {
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  activeGroupContext?: CircleGroup | null;
  activeGuildContext?: GuildRecord | null;
  initialQuizCode?: string | null;
  myGuilds: GuildRecord[];
  onRequireAuth: () => void;
  onProfileMutated: () => void;
  onGroupsChanged: () => void;
  onGuildsChanged: () => void;
  onShareQuizToFeed?: (quiz: QuizCatalogSummary) => void;
  onClearInitialQuizCode?: () => void;
}

const EMPTY_QUESTION = (): CustomQuizQuestionInput => ({
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
});

export const ChallengesSection: React.FC<ChallengesSectionProps> = ({
  activeWorld,
  currentProfile,
  activeGroupContext,
  activeGuildContext,
  initialQuizCode,
  myGuilds,
  onRequireAuth,
  onProfileMutated,
  onGuildsChanged,
  onShareQuizToFeed,
  onClearInitialQuizCode,
}) => {
  const [arenaTab, setArenaTab] = useState<'browse' | 'challenge_id' | 'create'>('browse');
  const [classFilter, setClassFilter] = useState<'ALL' | CircleClassLevel>(activeWorld);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CircleSubject>('ALL');
  const [searchText, setSearchText] = useState('');
  const [selectedGuildId, setSelectedGuildId] = useState<string>(activeGuildContext?.id || '');

  const [catalog, setCatalog] = useState<QuizCatalogSummary[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Challenge by Shareable Quiz ID state
  const [lookupCode, setLookupCode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    quiz: QuizCatalogSummary;
    challengers: QuizChallengerEntry[];
  } | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Create Custom Quiz state
  const [customTitle, setCustomTitle] = useState('');
  const [customSubject, setCustomSubject] = useState<CircleSubject>('Mathematics');
  const [customChapter, setCustomChapter] = useState('');
  const [customDuration, setCustomDuration] = useState(5);
  const [customDescription, setCustomDescription] = useState('');
  const [customQuestions, setCustomQuestions] = useState<CustomQuizQuestionInput[]>([
    EMPTY_QUESTION(),
    EMPTY_QUESTION(),
    EMPTY_QUESTION(),
  ]);
  const [creatingQuiz, setCreatingQuiz] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdQuiz, setCreatedQuiz] = useState<QuizCatalogSummary | null>(null);

  // Active Session Runner state
  const [activeSession, setActiveSession] = useState<QuizSessionPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [startingQuizId, setStartingQuizId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizSubmissionResult | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [history, setHistory] = useState<CircleChallengeSubmission[]>([]);

  useEffect(() => {
    setClassFilter(activeWorld);
  }, [activeWorld]);

  useEffect(() => {
    if (activeGuildContext?.id) {
      setSelectedGuildId(activeGuildContext.id);
    }
  }, [activeGuildContext?.id]);

  const loadCatalog = () => {
    setLoadingCatalog(true);
    void fetchQuizzesCatalogApi(
      classFilter === 'ALL' ? undefined : classFilter,
      subjectFilter === 'ALL' ? undefined : subjectFilter,
      searchText,
    )
      .then(setCatalog)
      .catch(() => setCatalog([]))
      .finally(() => setLoadingCatalog(false));
  };

  useEffect(() => {
    loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classFilter, subjectFilter]);

  useEffect(() => {
    if (!initialQuizCode) return;
    setArenaTab('challenge_id');
    setLookupCode(initialQuizCode);
    setLookingUp(true);
    setLookupError(null);
    void lookupQuizByCodeApi(initialQuizCode)
      .then((res) => {
        setLookupResult(res);
      })
      .catch((err) => {
        setLookupError(err instanceof Error ? err.message : 'Quiz not found.');
      })
      .finally(() => {
        setLookingUp(false);
        onClearInitialQuizCode?.();
      });
  }, [initialQuizCode, onClearInitialQuizCode]);

  useEffect(() => {
    if (!currentProfile) {
      setHistory([]);
      return;
    }
    void fetchMyChallengeSubmissions(currentProfile.uid).then(setHistory).catch(() => {});
  }, [currentProfile?.uid]);

  useEffect(() => {
    if (!activeSession || result) return;
    const updateRemaining = () => {
      const rem = Math.max(0, Math.floor((Date.parse(activeSession.expiresAtIso) - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession?.sessionId, activeSession?.expiresAtIso, result]);

  const handleCopyQuizCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleLookupById = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await lookupQuizByCodeApi(lookupCode.trim());
      setLookupResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'No quiz found for this Quiz ID.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleCreateCustomQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setCreateError(null);
    setCreatingQuiz(true);
    try {
      const created = await createCustomQuizApi({
        title: customTitle,
        classLevel: currentProfile.classLevel,
        subject: customSubject,
        chapter: customChapter || 'Custom Practice',
        durationMinutes: customDuration,
        description: customDescription,
        questions: customQuestions,
      });
      setCreatedQuiz(created);
      setCustomTitle('');
      setCustomChapter('');
      setCustomDescription('');
      setCustomQuestions([EMPTY_QUESTION(), EMPTY_QUESTION(), EMPTY_QUESTION()]);
      loadCatalog();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create custom quiz.');
    } finally {
      setCreatingQuiz(false);
    }
  };

  const handleStartQuiz = async (quiz: QuizCatalogSummary) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setQuizError(null);
    setResult(null);
    setAnswers({});
    setStartingQuizId(quiz.id);
    try {
      const session = await startQuizSessionApi({
        quizId: quiz.id,
        guildId: selectedGuildId || undefined,
      });
      setActiveSession(session);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to start server-graded quiz.');
    } finally {
      setStartingQuizId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    setSubmitting(true);
    setQuizError(null);
    try {
      const graded = await submitQuizSessionApi({
        sessionId: activeSession.sessionId,
        answers,
      });
      setResult(graded);
      onProfileMutated();
      onGuildsChanged();
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to submit quiz answers.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCatalog = catalog.filter((q) => {
    const s = searchText.trim().toLowerCase();
    if (!s) return true;
    return (
      q.title.toLowerCase().includes(s) ||
      q.chapter.toLowerCase().includes(s) ||
      q.subject.toLowerCase().includes(s) ||
      (q.shareCode || '').toLowerCase().includes(s)
    );
  });

  // Active Timed Quiz Runner UI
  if (activeSession) {
    const mins = Math.floor(secondsLeft / 60);
    const secs = String(secondsLeft % 60).padStart(2, '0');
    const feedbackMap = new Map(result?.feedback.map((f) => [f.questionId, f]));

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <button
                type="button"
                onClick={() => {
                  setActiveSession(null);
                  setResult(null);
                  setQuizError(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Quiz Arena
              </button>
              <h1 className="mt-1 text-lg font-bold text-zinc-900">{activeSession.title}</h1>
              <p className="text-xs text-zinc-500">
                {activeSession.classLevel} · {activeSession.subject} · {activeSession.chapter}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeSession.guildId && (
                <span className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">
                  Guild Battle Mode
                </span>
              )}
              {!result && (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums ${
                    secondsLeft <= 45
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {mins}:{secs}
                </span>
              )}
            </div>
          </div>
        </div>

        {quizError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
            {quizError}
          </p>
        )}

        {result && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-emerald-950">
                  Score: {result.score} / {result.totalQuestions} ({result.percent}%)
                </p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  Server-verified merit reward: +{result.reputationEarned} Circle EXP
                  {result.guildPointsAwarded > 0
                    ? ` · +${result.guildPointsAwarded} Guild Points`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSession(null);
                  setResult(null);
                }}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Finish &amp; Return
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {activeSession.questions.map((q, idx) => {
            const fb = feedbackMap.get(q.id);
            const selected = answers[q.id];
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
              >
                <p className="text-sm font-semibold text-zinc-900">
                  {idx + 1}. {q.prompt}
                </p>
                <div className="mt-3 space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const isPicked = selected === optIdx;
                    const isCorrectOpt = fb && optIdx === fb.correctIndex;
                    const isWrongPicked = fb && isPicked && !fb.isCorrect;

                    return (
                      <label
                        key={optIdx}
                        className={`flex min-h-[42px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                          isCorrectOpt
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                            : isWrongPicked
                              ? 'border-rose-400 bg-rose-50 text-rose-950'
                              : isPicked
                                ? 'border-violet-700 bg-violet-50 text-violet-950'
                                : 'border-zinc-200 bg-zinc-50/70 text-zinc-800 hover:bg-zinc-100'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name={q.id}
                            disabled={Boolean(result)}
                            checked={isPicked}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className="text-violet-700 focus:ring-violet-600"
                          />
                          <span>{opt}</span>
                        </div>
                        {isCorrectOpt && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                        {isWrongPicked && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                      </label>
                    );
                  })}
                </div>
                {fb && (
                  <p className="mt-2.5 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                    <span className="font-semibold text-zinc-900">Explanation: </span>
                    {fb.explanation}
                  </p>
                )}
              </div>
            );
          })}

          {!result && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  submitting || Object.keys(answers).length < activeSession.questions.length
                }
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Grading...
                  </>
                ) : (
                  'Submit Answers'
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Mode Switcher */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              {activeWorld} Quiz Arena
            </h1>
            <p className="text-xs text-zinc-500">
              Solo timed quizzes, custom peer quizzes, Shareable Quiz IDs, and Guild competitions.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-zinc-200 bg-zinc-50 p-1">
            {(
              [
                ['browse', 'Solo & Battles', Flame],
                ['challenge_id', 'Quiz ID Challenge', Hash],
                ['create', 'Create Quiz', Plus],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setArenaTab(key)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition whitespace-nowrap ${
                  arenaTab === key
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-xs text-zinc-600">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            Merit-graded server timer · Answer keys stay hidden until submission
          </span>
          {(activeGuildContext || activeGroupContext) && (
            <span className="font-semibold text-violet-700">
              Battle Mode: {activeGuildContext?.name || activeGroupContext?.name}
            </span>
          )}
        </div>
      </div>

      {quizError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {quizError}
        </p>
      )}

      {/* TAB 1: SOLO & GUILD QUIZ CATALOG */}
      {arenaTab === 'browse' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-3 shadow-xs">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filter quizzes by title, chapter, or Share ID..."
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {myGuilds.length > 0 && (
                <select
                  aria-label="Play for guild"
                  value={selectedGuildId}
                  onChange={(e) => setSelectedGuildId(e.target.value)}
                  className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-900"
                >
                  <option value="">Solo Attempt</option>
                  {myGuilds.map((g) => (
                    <option key={g.id} value={g.id}>
                      Guild: {g.name} ({g.classLevel})
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Filter quizzes by class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value as 'ALL' | CircleClassLevel)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700"
              >
                <option value="ALL">All Worlds</option>
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter quizzes by subject"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value as 'ALL' | CircleSubject)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700"
              >
                <option value="ALL">All Subjects</option>
                {CIRCLE_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingCatalog ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-44 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredCatalog.map((quiz) => {
                const lockedOtherClass = Boolean(
                  currentProfile && quiz.classLevel !== currentProfile.classLevel,
                );
                const code = quiz.shareCode || quiz.id;
                return (
                  <article
                    key={quiz.id}
                    className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                        <span className="font-semibold text-violet-700">
                          {quiz.classLevel} · {quiz.subject}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-amber-800">
                          {code}
                        </span>
                      </div>

                      <h2 className="mt-1.5 text-base font-bold text-zinc-900">{quiz.title}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                        {quiz.description}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-500">
                        {quiz.questionCount} MCQs · {quiz.durationMinutes} min
                        {quiz.isCustom && quiz.creatorUsername
                          ? ` · Created by @${quiz.creatorUsername}`
                          : ''}
                        {typeof quiz.playsCount === 'number' && quiz.playsCount > 0
                          ? ` · ${quiz.playsCount} plays`
                          : ''}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyQuizCode(code)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                        >
                          {copiedCode === code ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              ID
                            </>
                          )}
                        </button>
                        {onShareQuizToFeed && (
                          <button
                            type="button"
                            onClick={() => onShareQuizToFeed(quiz)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                          >
                            <Share2 className="h-3 w-3" />
                            Post
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={lockedOtherClass || startingQuizId === quiz.id}
                        onClick={() => void handleStartQuiz(quiz)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {startingQuizId === quiz.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Flame className="h-3.5 w-3.5" />
                        )}
                        {lockedOtherClass ? `${quiz.classLevel} Only` : 'Start Quiz'}
                      </button>
                    </div>
                  </article>
                );
              })}
              {filteredCatalog.length === 0 && (
                <div className="col-span-2 rounded-2xl border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
                  No quizzes match your filters. Try creating a custom quiz!
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB 2: CHALLENGE BY SHAREABLE QUIZ ID */}
      {arenaTab === 'challenge_id' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-zinc-900">
              Join or Challenge via Shareable Quiz ID
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Enter a Shareable Quiz ID shared by a classmate (for example{' '}
              <span className="font-mono font-semibold text-zinc-700">SVQ-10MTH1</span> or a custom{' '}
              <span className="font-mono font-semibold text-zinc-700">SVQ-XXXXXX</span> code).
            </p>

            <form onSubmit={handleLookupById} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                placeholder="Enter Quiz ID (e.g. SVQ-10MTH1)"
                className="min-h-[42px] flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 font-mono text-sm uppercase text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={lookingUp || !lookupCode.trim()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {lookingUp ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Find Quiz
              </button>
            </form>

            {lookupError && (
              <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {lookupError}
              </p>
            )}
          </div>

          {lookupResult && (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-amber-800">
                    Quiz ID: {lookupResult.quiz.shareCode || lookupResult.quiz.id}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-zinc-900">
                    {lookupResult.quiz.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {lookupResult.quiz.classLevel} · {lookupResult.quiz.subject} ·{' '}
                    {lookupResult.quiz.questionCount} MCQs · {lookupResult.quiz.durationMinutes} min
                    {lookupResult.quiz.creatorName
                      ? ` · By ${lookupResult.quiz.creatorName}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyQuizCode(
                        lookupResult.quiz.shareCode || lookupResult.quiz.id,
                      )
                    }
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedCode === (lookupResult.quiz.shareCode || lookupResult.quiz.id)
                      ? 'Copied'
                      : 'Copy ID'}
                  </button>
                  {onShareQuizToFeed && (
                    <button
                      type="button"
                      onClick={() => onShareQuizToFeed(lookupResult.quiz)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-700"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share to Feed
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleStartQuiz(lookupResult.quiz)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Accept Challenge
                  </button>
                </div>
              </div>

              <div className="border-t border-zinc-100 pt-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Challengers Scoreboard ({lookupResult.challengers.length})
                </h4>
                {lookupResult.challengers.length === 0 ? (
                  <p className="mt-1.5 text-xs text-zinc-500">
                    No student has completed this challenge yet. Claim #1!
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                    {lookupResult.challengers.map((entry, idx) => (
                      <div
                        key={`${entry.uid}_${entry.submittedAtIso}`}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-zinc-500 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="font-semibold text-zinc-900">
                            {entry.displayName}
                          </span>
                          <span className="text-zinc-500">@{entry.username}</span>
                        </div>
                        <span className="font-bold text-violet-700 tabular-nums">
                          {entry.score}/{entry.totalQuestions} ({entry.percent}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CREATE CUSTOM QUIZ */}
      {arenaTab === 'create' && (
        <div className="space-y-4">
          {createdQuiz && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-emerald-950">
                    Custom Quiz Published: {createdQuiz.title}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    Shareable Quiz ID:{' '}
                    <strong className="font-mono text-sm">{createdQuiz.shareCode}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyQuizCode(createdQuiz.shareCode || createdQuiz.id)
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedCode === (createdQuiz.shareCode || createdQuiz.id)
                      ? 'Copied'
                      : 'Copy Quiz ID'}
                  </button>
                  {onShareQuizToFeed && (
                    <button
                      type="button"
                      onClick={() => onShareQuizToFeed(createdQuiz)}
                      className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share to Feed
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <form
            onSubmit={handleCreateCustomQuiz}
            className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-zinc-900">
                Create Custom Student Quiz ({currentProfile?.classLevel || activeWorld})
              </h2>
              <p className="text-xs text-zinc-500">
                Add 3–10 MCQs. Your quiz gets a unique Shareable Quiz ID (SVQ-XXXXXX) and server-side timer grading.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-700">
                {currentProfile?.classLevel || activeWorld} World
              </div>
              <select
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value as CircleSubject)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800"
              >
                {CIRCLE_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
                <span className="text-xs text-zinc-500">Minutes:</span>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={customDuration}
                  onChange={(e) => setCustomDuration(Number(e.target.value) || 5)}
                  className="w-full bg-transparent text-xs font-bold text-zinc-900 focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                minLength={4}
                maxLength={120}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Quiz title (e.g., Triangles Rapid Revision Sprint)"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm font-medium text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                maxLength={100}
                value={customChapter}
                onChange={(e) => setCustomChapter(e.target.value)}
                placeholder="Chapter name"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
            </div>

            <textarea
              required
              minLength={8}
              maxLength={320}
              rows={2}
              value={customDescription}
              onChange={(e) => setCustomDescription(e.target.value)}
              placeholder="Brief instructions or syllabus scope for challengers..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
            />

            <div className="space-y-3">
              {customQuestions.map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-800">
                      Question {qIdx + 1}
                    </span>
                    {customQuestions.length > 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    required
                    minLength={5}
                    maxLength={320}
                    value={q.prompt}
                    onChange={(e) =>
                      setCustomQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, prompt: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Enter question statement..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-violet-600 focus:outline-none"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => (
                      <div
                        key={optIdx}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                          q.correctIndex === optIdx
                            ? 'border-emerald-400 bg-emerald-50/60'
                            : 'border-zinc-200 bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`custom_correct_${qIdx}`}
                          checked={q.correctIndex === optIdx}
                          onChange={() =>
                            setCustomQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, correctIndex: optIdx } : item,
                              ),
                            )
                          }
                          title="Mark as correct option"
                        />
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={opt}
                          onChange={(e) =>
                            setCustomQuestions((prev) =>
                              prev.map((item, i) => {
                                if (i !== qIdx) return item;
                                const nextOpts = [...item.options] as [string, string, string, string];
                                nextOpts[optIdx] = e.target.value;
                                return { ...item, options: nextOpts };
                              }),
                            )
                          }
                          placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                          className="w-full bg-transparent text-xs text-zinc-900 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <input
                    type="text"
                    maxLength={320}
                    value={q.explanation || ''}
                    onChange={(e) =>
                      setCustomQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, explanation: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Optional short explanation shown after grading..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 focus:border-violet-600 focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {createError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {createError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {customQuestions.length < 10 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCustomQuestions((prev) => [...prev, EMPTY_QUESTION()])
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Question ({customQuestions.length}/10)
                </button>
              ) : (
                <span className="text-xs text-zinc-500">Maximum 10 questions reached</span>
              )}

              <button
                type="submit"
                disabled={creatingQuiz}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-700 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {creatingQuiz ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Quiz...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Publish &amp; Get Share ID
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recent Battle History */}
      {history.length > 0 && arenaTab === 'browse' && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-600" />
            <h3 className="text-sm font-bold text-zinc-900">Your Recent Quiz Scores</h3>
          </div>
          <div className="mt-3 divide-y divide-zinc-100">
            {history.slice(0, 5).map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between py-2 text-xs"
              >
                <span className="font-medium text-zinc-800">{h.challengeId}</span>
                <span className="font-bold text-violet-700 tabular-nums">
                  {h.score}/{h.totalQuestions} · +{h.pointsEarned} EXP
                </span>
                <span className="text-zinc-400">{formatCircleDate(h.completedAtIso)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

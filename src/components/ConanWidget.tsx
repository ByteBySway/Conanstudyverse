import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Loader2,
  Lock,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trophy,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import {
  fetchLeaderboard,
  incrementAiQueryCount,
  recordQuizResultToCloud,
} from '../lib/firebase';
import { computeConanRank } from '../lib/ranking';
import type {
  BillingConfig,
  GeneratedQuiz,
  LeaderboardEntry,
  SubjectId,
  UserCloudProgress,
  WatchedVideoMap,
} from '../types/studyverse';
import { UpiPaywallCard } from './UpiPaywallCard';

export type ConanTab = 'chat' | 'quiz' | 'leaderboard';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface ConanWidgetProps {
  isOpen: boolean;
  activeTab: ConanTab;
  onToggleOpen: () => void;
  onChangeTab: (tab: ConanTab) => void;
  uid: string | null;
  userEmail: string | null;
  studentName: string;
  targetStream: string;
  watchedVideos: WatchedVideoMap;
  watchMinutes: number;
  focusMinutes: number;
  focusActive: boolean;
  onToggleFocus: () => void;
  cloudProgress: UserCloudProgress | null;
  billingConfig: BillingConfig | null;
  onBillingUpdated: (cfg: BillingConfig) => void;
  onCloudProgressPatch: (patch: Partial<UserCloudProgress>) => void;
  onSignInWithGoogle: () => Promise<void>;
}

export function ConanWidget({
  isOpen,
  activeTab,
  onToggleOpen,
  onChangeTab,
  uid,
  userEmail,
  studentName,
  targetStream,
  watchedVideos,
  watchMinutes,
  focusMinutes,
  focusActive,
  onToggleFocus,
  cloudProgress,
  billingConfig,
  onBillingUpdated,
  onCloudProgressPatch,
  onSignInWithGoogle,
}: ConanWidgetProps) {
  const scrollBottomRef = useRef<HTMLDivElement>(null);

  const aiQueriesUsed = cloudProgress?.aiQueriesUsed ?? 0;
  const freeQueryLimit = cloudProgress?.freeQueryLimit ?? billingConfig?.freeQueryLimit ?? 5;
  const isProUnlocked = cloudProgress?.isProUnlocked ?? false;
  const quizzesCompleted = cloudProgress?.quizzesCompleted ?? 0;
  const quizTotalCorrect = cloudProgress?.quizTotalCorrect ?? 0;
  const quizTotalQuestions = cloudProgress?.quizTotalQuestions ?? 0;

  const isLimitReached = !isProUnlocked && aiQueriesUsed >= freeQueryLimit;
  const queriesRemaining = Math.max(0, freeQueryLimit - aiQueriesUsed);

  const rankStats = useMemo(
    () =>
      computeConanRank({
        watchMinutes,
        focusMinutes,
        quizzesCompleted,
        quizTotalCorrect,
        quizTotalQuestions,
      }),
    [watchMinutes, focusMinutes, quizzesCompleted, quizTotalCorrect, quizTotalQuestions],
  );

  // Determine watched chapters from watchedVideos
  const watchedChapterList = useMemo(() => {
    const items: Array<{
      subjectId: SubjectId;
      subjectName: string;
      chapterId: string;
      chapterTitle: string;
      keyTopics: string[];
      watchedVideosCount: number;
    }> = [];

    SUBJECTS.forEach((subj) => {
      subj.chapters.forEach((ch) => {
        const count = ch.videos.filter((v) => Boolean(watchedVideos[v.id])).length;
        if (count > 0) {
          items.push({
            subjectId: subj.id,
            subjectName: subj.shortName,
            chapterId: ch.id,
            chapterTitle: ch.title,
            keyTopics: ch.keyTopics,
            watchedVideosCount: count,
          });
        }
      });
    });
    return items;
  }, [watchedVideos]);

  // --- CHAT STATE ---
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'conan-welcome',
      role: 'model',
      text: "Hey, I'm Conan — your CBSE Class 10 Board Mentor! Ask me syllabus doubts, CBSE 2027 exam tips, or switch to Watched Quiz to test yourself on chapters you've watched and boost your Leaderboard rank.",
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // --- QUIZ STATE ---
  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId>('maths');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(SUBJECTS[0].chapters[0].id);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<GeneratedQuiz | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizSaveBanner, setQuizSaveBanner] = useState<string | null>(null);

  // --- LEADERBOARD STATE ---
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  // Default selected quiz chapter to most recently watched chapter if available
  useEffect(() => {
    if (watchedChapterList.length > 0) {
      setSelectedSubjectId(watchedChapterList[0].subjectId);
      setSelectedChapterId(watchedChapterList[0].chapterId);
    }
  }, [watchedChapterList.length]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isOpen, activeTab]);

  const loadLeaderboard = useCallback(async () => {
    if (!uid) return;
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const entries = await fetchLeaderboard();
      setLeaderboard(entries);
    } catch (err) {
      setLeaderboardError(
        err instanceof Error ? err.message : 'Unable to load live leaderboard.',
      );
    } finally {
      setLeaderboardLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    if (isOpen && activeTab === 'leaderboard' && uid) {
      void loadLeaderboard();
    }
  }, [isOpen, activeTab, uid, loadLeaderboard]);

  const handleSendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? chatInput).trim();
    if (!prompt || chatLoading) return;

    if (!uid) {
      await onSignInWithGoogle();
      return;
    }

    if (isLimitReached) {
      return;
    }

    setChatError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    const nextThread = [...messages, userMsg];
    setMessages(nextThread);
    if (!textOverride) setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/conan/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextThread.slice(-12).map((m) => ({ role: m.role, text: m.text })),
          studentContext: {
            name: studentName,
            watchMinutes,
            focusMinutes,
            quizzesCompleted,
            quizAccuracy: rankStats.quizAccuracy,
            rankScore: rankStats.rankScore,
            rankTier: rankStats.rankTier,
            watchedChapters: watchedChapterList.map(
              (c) => `${c.subjectName}: ${c.chapterTitle}`,
            ),
          },
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Conan could not respond right now.');
      }

      const nextCount = aiQueriesUsed + 1;
      await incrementAiQueryCount(uid, nextCount);
      onCloudProgressPatch({ aiQueriesUsed: nextCount });

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply!,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach Conan.');
    } finally {
      setChatLoading(false);
    }
  };

  const currentSubject = useMemo(
    () => SUBJECTS.find((s) => s.id === selectedSubjectId) || SUBJECTS[0],
    [selectedSubjectId],
  );
  const currentChapter = useMemo(
    () =>
      currentSubject.chapters.find((c) => c.id === selectedChapterId) ||
      currentSubject.chapters[0],
    [currentSubject, selectedChapterId],
  );

  const isSelectedChapterWatched = watchedChapterList.some(
    (c) => c.chapterId === currentChapter.id,
  );

  const handleStartQuiz = async (chapterOverride?: {
    subjectId: SubjectId;
    chapterId: string;
  }) => {
    if (!uid) {
      await onSignInWithGoogle();
      return;
    }
    if (isLimitReached) return;

    const targetSubj = chapterOverride
      ? SUBJECTS.find((s) => s.id === chapterOverride.subjectId) || currentSubject
      : currentSubject;
    const targetCh = chapterOverride
      ? targetSubj.chapters.find((c) => c.id === chapterOverride.chapterId) || currentChapter
      : currentChapter;

    if (chapterOverride) {
      setSelectedSubjectId(targetSubj.id);
      setSelectedChapterId(targetCh.id);
    }

    setQuizError(null);
    setQuizSaveBanner(null);
    setActiveQuiz(null);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setQuizLoading(true);

    try {
      const fromWatchedTopic = watchedChapterList.some((c) => c.chapterId === targetCh.id);
      const res = await fetch('/api/conan/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: targetSubj.name,
          chapterTitle: targetCh.title,
          keyTopics: targetCh.keyTopics,
          fromWatchedTopic,
          difficulty: 'CBSE Class 10 2027 Board Exam',
        }),
      });

      const data = (await res.json()) as GeneratedQuiz & { error?: string };
      if (!res.ok || !data.questions || data.questions.length === 0) {
        throw new Error(data.error || 'Could not generate quiz.');
      }

      const nextCount = aiQueriesUsed + 1;
      await incrementAiQueryCount(uid, nextCount);
      onCloudProgressPatch({ aiQueriesUsed: nextCount });
      setActiveQuiz(data);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || !uid || quizSubmitted) return;

    const totalQ = activeQuiz.questions.length;
    let score = 0;
    activeQuiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctIndex) {
        score += 1;
      }
    });

    setQuizSubmitted(true);

    try {
      const updated = await recordQuizResultToCloud({
        uid,
        displayName: studentName,
        targetStream,
        watchMinutes,
        focusMinutes,
        prevQuizzesCompleted: quizzesCompleted,
        prevTotalCorrect: quizTotalCorrect,
        prevTotalQuestions: quizTotalQuestions,
        subjectId: currentSubject.id,
        chapterId: currentChapter.id,
        chapterTitle: currentChapter.title,
        score,
        totalQuestions: totalQ,
        fromWatchedTopic: isSelectedChapterWatched,
      });

      onCloudProgressPatch(updated);
      const newRank = computeConanRank({
        watchMinutes,
        focusMinutes,
        quizzesCompleted: updated.quizzesCompleted,
        quizTotalCorrect: updated.quizTotalCorrect,
        quizTotalQuestions: updated.quizTotalQuestions,
      });
      setQuizSaveBanner(
        `Recorded ${score}/${totalQ}! Conan Rank Score is now ${newRank.rankScore} (${newRank.rankTier}).`,
      );
      void loadLeaderboard();
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to record quiz score.');
    }
  };

  const myLeaderboardIndex = leaderboard.findIndex((entry) => entry.uid === uid);

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {/* Expandable Conan Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            aria-label="Quizzes and Queries with Conan"
            className="flex max-h-[80vh] w-[min(94vw,430px)] flex-col overflow-hidden rounded-2xl border border-[#e5c158]/40 bg-[#0a0d16] shadow-2xl"
          >
            {/* Header */}
            <div className="border-b border-white/10 bg-[#05070d] px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e5c158]/60 bg-[#e5c158]/15 font-display text-lg font-bold text-[#e5c158]">
                    C
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-semibold leading-none text-[#f4f1ea]">
                        Conan AI
                      </h3>
                      {isProUnlocked ? (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-emerald-300">
                          <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                          PRO
                        </span>
                      ) : (
                        <span className="font-mono-tabular rounded border border-[#e5c158]/40 bg-[#e5c158]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#e5c158]">
                          {queriesRemaining}/{freeQueryLimit} FREE
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Quizzes & Queries · {rankStats.rankTier} ({rankStats.rankScore} pts)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Live Focus Session Toggle */}
                  <button
                    type="button"
                    onClick={onToggleFocus}
                    title="Track active focused study minutes toward your Conan Rank"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition-colors ${
                      focusActive
                        ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/10 bg-[#0a0d16] text-slate-400 hover:border-[#e5c158]/40 hover:text-[#e5c158]'
                    }`}
                  >
                    {focusActive ? (
                      <Pause className="h-2.5 w-2.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    <span className="font-mono-tabular">Focus {focusMinutes}m</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleOpen}
                    aria-label="Close Conan AI panel"
                    className="rounded-lg border border-white/10 bg-[#0a0d16] p-1.5 text-slate-400 hover:border-[#e5c158]/40 hover:text-[#e5c158]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-lg border border-white/10 bg-[#0a0d16] p-1">
                <button
                  type="button"
                  onClick={() => onChangeTab('chat')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'chat'
                      ? 'bg-[#e5c158] text-[#05070d]'
                      : 'text-slate-400 hover:text-[#f4f1ea]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask Conan</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('quiz')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'quiz'
                      ? 'bg-[#e5c158] text-[#05070d]'
                      : 'text-slate-400 hover:text-[#f4f1ea]'
                  }`}
                >
                  <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('leaderboard')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'leaderboard'
                      ? 'bg-[#e5c158] text-[#05070d]'
                      : 'text-slate-400 hover:text-[#f4f1ea]'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Leaderboard</span>
                </button>
              </div>
            </div>

            {/* Panel Body */}
            <div className="flex-1 overflow-y-auto p-4">
              {/* Sign-in Prompt if not authenticated with Google */}
              {!uid && (
                <div className="mb-4 rounded-xl border border-[#e5c158]/35 bg-[#05070d] p-4 text-center">
                  <Sparkles className="mx-auto h-5 w-5 text-[#e5c158]" aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold text-[#f4f1ea]">
                    Sign in with Google to Chat, Save Quizzes & Rank
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Your watched chapters, focus time, and Conan quiz scores sync to the live Class 10 Leaderboard.
                  </p>
                  <button
                    type="button"
                    onClick={() => void onSignInWithGoogle()}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign in with Google</span>
                  </button>
                </div>
              )}

              {/* TAB 1: ASK CONAN CHAT */}
              {activeTab === 'chat' && (
                <div className="flex flex-col gap-3">
                  <div className="space-y-3">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${
                          msg.role === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <div
                          className={`max-w-[86%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                            msg.role === 'user'
                              ? 'bg-[#e5c158] font-medium text-[#05070d]'
                              : 'border border-white/10 bg-[#05070d] text-slate-200'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="flex items-center gap-2 text-xs text-[#e5c158]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Conan is thinking...</span>
                      </div>
                    )}
                    <div ref={scrollBottomRef} />
                  </div>

                  {chatError && (
                    <p className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-300">
                      {chatError}
                    </p>
                  )}

                  {/* Quick Syllabus / Watched Chips */}
                  {!isLimitReached && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          void handleSendMessage(
                            watchedChapterList.length > 0
                              ? `Ask me 2 quick conceptual questions from ${watchedChapterList[0].chapterTitle} and explain my weak spots.`
                              : 'Give me the high-weightage chapters for CBSE Class 10 Science & Maths 2027 Boards.',
                          )
                        }
                        className="rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1 text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                      >
                        {watchedChapterList.length > 0
                          ? `Drill: ${watchedChapterList[0].chapterTitle}`
                          : 'CBSE 2027 High-Yield Chapters'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleSendMessage(
                            'How is my Conan Rank calculated and what should I do next to climb the Leaderboard?',
                          )
                        }
                        className="rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1 text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                      >
                        Explain My Rank
                      </button>
                    </div>
                  )}

                  {/* Free Limit Reached -> UPI Paywall */}
                  {uid && isLimitReached && (
                    <UpiPaywallCard
                      uid={uid}
                      userEmail={userEmail}
                      aiQueriesUsed={aiQueriesUsed}
                      freeQueryLimit={freeQueryLimit}
                      billingConfig={billingConfig}
                      onBillingUpdated={onBillingUpdated}
                      onUnlocked={(submissionId) =>
                        onCloudProgressPatch({
                          isProUnlocked: true,
                          upiReferenceId: submissionId,
                        })
                      }
                      onRequireSignIn={() => void onSignInWithGoogle()}
                    />
                  )}
                </div>
              )}

              {/* TAB 2: WATCHED TOPIC QUIZ */}
              {activeTab === 'quiz' && (
                <div className="space-y-4">
                  {uid && isLimitReached && !activeQuiz ? (
                    <UpiPaywallCard
                      uid={uid}
                      userEmail={userEmail}
                      aiQueriesUsed={aiQueriesUsed}
                      freeQueryLimit={freeQueryLimit}
                      billingConfig={billingConfig}
                      onBillingUpdated={onBillingUpdated}
                      onUnlocked={(submissionId) =>
                        onCloudProgressPatch({
                          isProUnlocked: true,
                          upiReferenceId: submissionId,
                        })
                      }
                      onRequireSignIn={() => void onSignInWithGoogle()}
                    />
                  ) : (
                    <>
                      {/* Watched Topics Shortcut */}
                      {watchedChapterList.length > 0 && (
                        <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-3">
                          <p className="text-[10px] font-semibold tracking-[0.16em] text-[#e5c158]">
                            QUIZ FROM YOUR WATCHED CHAPTERS
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {watchedChapterList.slice(0, 4).map((wc) => (
                              <button
                                key={wc.chapterId}
                                type="button"
                                disabled={quizLoading}
                                onClick={() =>
                                  void handleStartQuiz({
                                    subjectId: wc.subjectId,
                                    chapterId: wc.chapterId,
                                  })
                                }
                                className="rounded-md border border-[#e5c158]/40 bg-[#e5c158]/10 px-2.5 py-1 text-[11px] font-medium text-[#f8e7b0] hover:bg-[#e5c158]/20 disabled:opacity-50"
                              >
                                {wc.subjectName}: {wc.chapterTitle}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Subject & Chapter Selector */}
                      <div className="rounded-xl border border-white/10 bg-[#05070d] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold tracking-[0.16em] text-slate-400">
                            CUSTOM CHAPTER QUIZ (4 MCQs)
                          </span>
                          {isSelectedChapterWatched && (
                            <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
                              Watched Topic
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            aria-label="Quiz Subject"
                            value={selectedSubjectId}
                            onChange={(e) => {
                              const nextSubj = e.target.value as SubjectId;
                              setSelectedSubjectId(nextSubj);
                              const firstCh =
                                SUBJECTS.find((s) => s.id === nextSubj)?.chapters[0].id || '';
                              setSelectedChapterId(firstCh);
                            }}
                            className="rounded-lg border border-white/15 bg-[#0a0d16] px-2.5 py-1.5 text-xs text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                          >
                            {SUBJECTS.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.shortName}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Quiz Chapter"
                            value={selectedChapterId}
                            onChange={(e) => setSelectedChapterId(e.target.value)}
                            className="rounded-lg border border-white/15 bg-[#0a0d16] px-2.5 py-1.5 text-xs text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                          >
                            {currentSubject.chapters.map((ch) => (
                              <option key={ch.id} value={ch.id}>
                                Ch {ch.number}: {ch.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          disabled={quizLoading || (Boolean(uid) && isLimitReached)}
                          onClick={() => void handleStartQuiz()}
                          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e5c158] py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-50"
                        >
                          {quizLoading ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              <span>Generating Board Quiz...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Start Quiz with Conan</span>
                            </>
                          )}
                        </button>
                      </div>

                      {quizError && (
                        <p className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-300">
                          {quizError}
                        </p>
                      )}

                      {quizSaveBanner && (
                        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                          <div className="flex items-center gap-2 font-semibold">
                            <Award className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                            <span>{quizSaveBanner}</span>
                          </div>
                        </div>
                      )}

                      {/* Active Quiz Questions */}
                      {activeQuiz && (
                        <div className="space-y-3">
                          <div className="border-b border-white/10 pb-2">
                            <p className="text-xs font-semibold text-[#e5c158]">
                              {activeQuiz.quizTitle}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Focus: {activeQuiz.topicFocus}
                            </p>
                          </div>

                          {activeQuiz.questions.map((q, qIdx) => {
                            const picked = selectedAnswers[qIdx];
                            return (
                              <div
                                key={qIdx}
                                className="rounded-xl border border-white/10 bg-[#05070d] p-3"
                              >
                                <p className="text-xs font-medium leading-relaxed text-[#f4f1ea]">
                                  {qIdx + 1}. {q.question}
                                </p>
                                <div className="mt-2.5 space-y-1.5">
                                  {q.options.map((opt, optIdx) => {
                                    const isChosen = picked === optIdx;
                                    const isCorrect = q.correctIndex === optIdx;
                                    let btnStyle =
                                      'border-white/10 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/40';
                                    if (quizSubmitted) {
                                      if (isCorrect) {
                                        btnStyle =
                                          'border-emerald-400/60 bg-emerald-500/15 text-emerald-200';
                                      } else if (isChosen && !isCorrect) {
                                        btnStyle =
                                          'border-rose-400/60 bg-rose-500/15 text-rose-200';
                                      }
                                    } else if (isChosen) {
                                      btnStyle =
                                        'border-[#e5c158] bg-[#e5c158]/15 text-[#f8e7b0]';
                                    }

                                    return (
                                      <button
                                        key={optIdx}
                                        type="button"
                                        disabled={quizSubmitted}
                                        onClick={() =>
                                          setSelectedAnswers((prev) => ({
                                            ...prev,
                                            [qIdx]: optIdx,
                                          }))
                                        }
                                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors ${btnStyle}`}
                                      >
                                        <span>{opt}</span>
                                        {quizSubmitted && isCorrect && (
                                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                        )}
                                        {quizSubmitted && isChosen && !isCorrect && (
                                          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                                {quizSubmitted && (
                                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                                    <span className="font-semibold text-[#e5c158]">Conan Note: </span>
                                    {q.explanation}
                                  </p>
                                )}
                              </div>
                            );
                          })}

                          {!quizSubmitted && (
                            <button
                              type="button"
                              disabled={
                                Object.keys(selectedAnswers).length <
                                activeQuiz.questions.length
                              }
                              onClick={() => void handleSubmitQuiz()}
                              className="w-full rounded-lg bg-[#e5c158] py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-45"
                            >
                              Submit & Record Score to Leaderboard
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: LIVE CONAN LEADERBOARD */}
              {activeTab === 'leaderboard' && (
                <div className="space-y-3">
                  {/* Transparent Formula Card */}
                  <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold tracking-[0.16em] text-[#e5c158]">
                        CONAN LIVE RANKING FORMULA
                      </span>
                      <button
                        type="button"
                        onClick={() => void loadLeaderboard()}
                        disabled={leaderboardLoading || !uid}
                        aria-label="Refresh Leaderboard"
                        className="rounded border border-white/10 p-1 text-slate-400 hover:text-[#e5c158] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${leaderboardLoading ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Watch Time (2/min) + Focus Time (3/min) + Correct Quiz Answers (25) + Quizzes Completed (15)
                    </p>
                    {uid && (
                      <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-white/10 pt-2 text-[11px]">
                        <span className="text-slate-300">
                          Your Tier:{' '}
                          <strong className="text-[#e5c158]">{rankStats.rankTier}</strong>
                        </span>
                        <span className="font-mono-tabular text-slate-300">
                          Score: <strong>{rankStats.rankScore}</strong>
                        </span>
                        {myLeaderboardIndex >= 0 && (
                          <span className="font-mono-tabular text-emerald-300">
                            Rank #{myLeaderboardIndex + 1}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {leaderboardError && (
                    <p className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-300">
                      {leaderboardError}
                    </p>
                  )}

                  {uid && !leaderboardLoading && leaderboard.length === 0 && !leaderboardError && (
                    <p className="rounded-xl border border-white/10 bg-[#05070d] p-4 text-center text-xs text-slate-400">
                      No ranked sessions recorded yet. Mark a lecture watched, start Focus mode, or complete a Conan quiz to appear here!
                    </p>
                  )}

                  {uid && leaderboard.length > 0 && (
                    <ul className="space-y-2">
                      {leaderboard.map((entry, idx) => {
                        const isMe = entry.uid === uid;
                        return (
                          <li
                            key={entry.uid}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                              isMe
                                ? 'border-[#e5c158]/60 bg-[#e5c158]/10'
                                : 'border-white/10 bg-[#05070d]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`font-mono-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                  idx === 0
                                    ? 'bg-[#e5c158] text-[#05070d]'
                                    : idx === 1
                                      ? 'border border-slate-300/50 bg-slate-300/15 text-slate-200'
                                      : idx === 2
                                        ? 'border border-amber-500/50 bg-amber-500/15 text-amber-300'
                                        : 'border border-white/10 text-slate-400'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#f4f1ea]">
                                  {entry.displayName} {isMe ? '(You)' : ''}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                                  <span className="text-[#e5c158]">{entry.rankTier}</span>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                    {entry.watchMinutes}m watch / {entry.focusMinutes}m focus
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {entry.quizzesCompleted} quizzes ({entry.quizAccuracy}%)
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <span className="font-mono-tabular block text-sm font-bold text-[#e5c158]">
                                {entry.rankScore}
                              </span>
                              <span className="text-[9px] uppercase tracking-wider text-slate-500">
                                pts
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Chat Input Footer (only on chat tab when not locked) */}
            {activeTab === 'chat' && !isLimitReached && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="flex items-center gap-2 border-t border-white/10 bg-[#05070d] p-3"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    uid
                      ? 'Ask Conan about Class 10 syllabus, chapters, or quizzes...'
                      : 'Sign in with Google above to chat with Conan...'
                  }
                  disabled={chatLoading}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-2 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={chatLoading || (!chatInput.trim() && Boolean(uid))}
                  aria-label="Send message to Conan"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e5c158] text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-50"
                >
                  {isLimitReached ? (
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </form>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Corner Circle Trigger Button: "Quizzes & Queries with Conan" */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Open Quizzes and Queries with Conan AI Chatbot"
        className="group flex items-center gap-2.5 rounded-full border border-[#e5c158]/60 bg-[#0a0d16] p-1.5 pr-4 shadow-2xl transition-transform duration-150 hover:scale-[1.03] hover:border-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e5c158] text-[#05070d]">
          {isOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Flame className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <div className="text-left">
          <span className="block text-[10px] font-semibold tracking-[0.16em] text-[#e5c158]">
            AI CHATBOT
          </span>
          <span className="block text-xs font-semibold text-[#f4f1ea]">
            Quizzes & Queries with Conan
          </span>
        </div>
      </button>
    </div>
  );
}

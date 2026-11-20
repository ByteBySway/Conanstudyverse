import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BookCheck,
  Clock,
  Crown,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { SUBJECTS, TOTAL_CURATED_VIDEOS } from '../data/curriculum';
import { fetchQuizAttemptsForUser } from '../lib/firebase';
import { computeConanRank } from '../lib/ranking';
import type {
  QuizAttemptRecord,
  StudentProfile,
  SubjectId,
  UserCloudProgress,
  WatchedVideoMap,
} from '../types/studyverse';

interface GrowthDashboardModalProps {
  isOpen: boolean;
  student: StudentProfile | null;
  cloudProgress: UserCloudProgress | null;
  watchedVideos: WatchedVideoMap;
  focusMinutes: number;
  focusActive: boolean;
  onToggleFocus: () => void;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToggleWatched: (videoId: string) => void;
  onResetProgress: () => void;
  onJumpToChapter: (subjectId: SubjectId, chapterId: string) => void;
  onOpenConanTab: (tab: 'quiz' | 'leaderboard') => void;
}

export function GrowthDashboardModal({
  isOpen,
  student,
  cloudProgress,
  watchedVideos,
  focusMinutes,
  focusActive,
  onToggleFocus,
  onClose,
  onGoogleSignIn,
  onSignOut,
  onToggleWatched,
  onResetProgress,
  onJumpToChapter,
  onOpenConanTab,
}: GrowthDashboardModalProps) {
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [quizHistory, setQuizHistory] = useState<QuizAttemptRecord[]>([]);

  useEffect(() => {
    if (!isOpen || !student?.uid) {
      setQuizHistory([]);
      return;
    }
    let cancelled = false;
    void fetchQuizAttemptsForUser(student.uid)
      .then((rows) => {
        if (!cancelled) setQuizHistory(rows);
      })
      .catch(() => {
        // Error already logged cleanly in handleFirestoreError if critical
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, student?.uid, cloudProgress?.quizzesCompleted]);

  const stats = useMemo(() => {
    let totalWatched = 0;
    let totalMinutes = 0;
    const recentItems: Array<{
      videoId: string;
      videoTitle: string;
      channel: string;
      durationLabel: string;
      watchedAt: string;
      subjectId: SubjectId;
      subjectName: string;
      chapterId: string;
      chapterTitle: string;
    }> = [];

    const bySubject = SUBJECTS.map((subj) => {
      let subjWatched = 0;
      const subjTotal = subj.chapters.length * 3;
      let chaptersTouched = 0;

      subj.chapters.forEach((ch) => {
        let chWatched = 0;
        ch.videos.forEach((vid) => {
          const ts = watchedVideos[vid.id];
          if (ts) {
            subjWatched += 1;
            chWatched += 1;
            totalWatched += 1;
            totalMinutes += vid.durationMinutes;
            recentItems.push({
              videoId: vid.id,
              videoTitle: vid.title,
              channel: vid.channel,
              durationLabel: vid.durationLabel,
              watchedAt: ts,
              subjectId: subj.id,
              subjectName: subj.shortName,
              chapterId: ch.id,
              chapterTitle: ch.title,
            });
          }
        });
        if (chWatched > 0) chaptersTouched += 1;
      });

      return {
        id: subj.id,
        name: subj.name,
        colorHex: subj.colorHex,
        watched: subjWatched,
        total: subjTotal,
        chaptersTouched,
        totalChapters: subj.chapters.length,
        percent: Math.round((subjWatched / subjTotal) * 100),
      };
    });

    recentItems.sort((a, b) => b.watchedAt.localeCompare(a.watchedAt));

    return {
      totalWatched,
      totalMinutes,
      overallPercent: Math.round((totalWatched / TOTAL_CURATED_VIDEOS) * 100),
      bySubject,
      recentItems: recentItems.slice(0, 6),
    };
  }, [watchedVideos]);

  const rank = useMemo(
    () =>
      computeConanRank({
        watchMinutes: stats.totalMinutes,
        focusMinutes,
        quizzesCompleted: cloudProgress?.quizzesCompleted ?? 0,
        quizTotalCorrect: cloudProgress?.quizTotalCorrect ?? 0,
        quizTotalQuestions: cloudProgress?.quizTotalQuestions ?? 0,
      }),
    [
      stats.totalMinutes,
      focusMinutes,
      cloudProgress?.quizzesCompleted,
      cloudProgress?.quizTotalCorrect,
      cloudProgress?.quizTotalQuestions,
    ],
  );

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const hoursLabel =
    stats.totalMinutes >= 60
      ? `${(stats.totalMinutes / 60).toFixed(1)} hrs`
      : `${stats.totalMinutes} mins`;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Student Growth Dashboard and Conan Rank"
        >
          {/* Solid obsidian backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#05070d]/90"
          />

          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="relative z-10 max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#e5c158]/35 bg-[#0a0d16] p-6 shadow-2xl sm:p-8"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#e5c158]">
                    STUDENT GROWTH & CONAN RANK
                  </p>
                  {cloudProgress?.isProUnlocked && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <Crown className="h-3 w-3" aria-hidden="true" />
                      CONAN PRO
                    </span>
                  )}
                </div>
                <h2 className="font-display mt-1 text-3xl font-semibold text-[#f4f1ea]">
                  {student ? `${student.name}’s Class 10 Profile` : 'Your Class 10 Study Hub'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {student
                    ? `${rank.rankTier} · ${rank.rankScore} Conan Score · Synced via Google & Firestore`
                    : 'Sign in with Google to save watched lectures, focus sessions, and Conan quiz scores to the live Leaderboard.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Growth Dashboard"
                className="rounded-lg border border-white/10 bg-[#05070d] p-2 text-slate-400 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Google Sign-In Panel when signed out */}
            {!student && (
              <div className="mt-6 rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#f4f1ea]">
                      Sign in with Google (Firebase Auth)
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      Persist your CBSE Class 10 progress, unlock Conan quizzes & compete on the live Leaderboard.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void handleGoogleLogin()}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#e5c158] px-4 py-2.5 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-60"
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{authLoading ? 'Signing in...' : 'Continue with Google'}</span>
                  </button>
                </div>
                {authError && (
                  <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
                    {authError}
                  </p>
                )}
              </div>
            )}

            {/* KPI Strip */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#05070d] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Watched</span>
                  <BookCheck className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                </div>
                <p className="font-mono-tabular mt-2 text-xl font-semibold text-[#f4f1ea]">
                  {stats.totalWatched}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {TOTAL_CURATED_VIDEOS}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{hoursLabel} watch</p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#05070d] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Focus Time</span>
                  <Clock className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                </div>
                <p className="font-mono-tabular mt-2 text-xl font-semibold text-[#f4f1ea]">
                  {focusMinutes} mins
                </p>
                <button
                  type="button"
                  onClick={onToggleFocus}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#e5c158] hover:underline"
                >
                  {focusActive ? (
                    <>
                      <Pause className="h-2.5 w-2.5" />
                      <span>Pause Focus</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-2.5 w-2.5" />
                      <span>Start Focus</span>
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#05070d] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Quizzes</span>
                  <Sparkles className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                </div>
                <p className="font-mono-tabular mt-2 text-xl font-semibold text-[#f4f1ea]">
                  {cloudProgress?.quizzesCompleted ?? 0}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {rank.quizAccuracy}% accuracy
                </p>
              </div>

              <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-4">
                <div className="flex items-center justify-between text-xs text-[#e5c158]">
                  <span>Conan Rank</span>
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="font-mono-tabular mt-2 text-xl font-semibold text-[#e5c158]">
                  {rank.rankScore}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-300">{rank.rankTier}</p>
              </div>
            </div>

            {/* Quick Conan Actions */}
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConanTab('quiz');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Take Quiz on Watched Topics</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConanTab('leaderboard');
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#05070d] px-4 py-2 text-xs font-medium text-[#f4f1ea] hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <Trophy className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Open Live Leaderboard</span>
              </button>
            </div>

            {/* Subject-wise Personal Progress */}
            <div className="mt-6 space-y-4 rounded-xl border border-white/10 bg-[#05070d] p-5">
              <h3 className="text-xs font-semibold tracking-[0.18em] text-slate-400">
                SUBJECT BREAKDOWN
              </h3>
              {stats.bySubject.map((subj) => (
                <div key={subj.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#f4f1ea]">{subj.name}</span>
                    <span className="font-mono-tabular text-slate-400">
                      {subj.watched}/{subj.total} videos · {subj.chaptersTouched}/{subj.totalChapters} chapters
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${subj.percent}%`,
                        backgroundColor: subj.colorHex,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Recorded Conan Quizzes */}
            {student && (
              <div className="mt-6 rounded-xl border border-white/10 bg-[#05070d] p-5">
                <h3 className="text-xs font-semibold tracking-[0.18em] text-slate-400">
                  RECORDED CONAN QUIZZES
                </h3>
                {quizHistory.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">
                    No quizzes recorded yet. Open <strong className="text-[#e5c158]">Quizzes & Queries with Conan</strong> in the bottom-right corner to generate a quiz from your watched chapters!
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-white/10">
                    {quizHistory.slice(0, 5).map((q) => (
                      <li
                        key={q.attemptId}
                        className="flex items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#f4f1ea]">{q.chapterTitle}</p>
                          <p className="text-[11px] text-slate-400">
                            {q.subjectId.toUpperCase()} ·{' '}
                            {q.fromWatchedTopic ? 'Watched Topic Quiz' : 'Syllabus Practice'}
                          </p>
                        </div>
                        <span className="font-mono-tabular rounded border border-[#e5c158]/35 bg-[#e5c158]/10 px-2.5 py-1 font-semibold text-[#e5c158]">
                          {q.score}/{q.totalQuestions} ({q.accuracyPercent}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Recent Watched Activity */}
            <div className="mt-6 rounded-xl border border-white/10 bg-[#05070d] p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-[0.18em] text-slate-400">
                  RECENTLY WATCHED LECTURES
                </h3>
                {stats.totalWatched > 0 && (
                  <button
                    type="button"
                    onClick={onResetProgress}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset Watched</span>
                  </button>
                )}
              </div>

              {stats.recentItems.length === 0 ? (
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  You haven’t marked any chapter lectures watched yet. Click any subject book, open a chapter, and toggle <strong className="text-[#e5c158]">Mark Watched</strong> to record your progress here.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-white/10">
                  {stats.recentItems.map((item) => (
                    <li
                      key={item.videoId}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToChapter(item.subjectId, item.chapterId);
                          onClose();
                        }}
                        className="text-left hover:text-[#e5c158]"
                      >
                        <p className="text-sm font-medium text-[#f4f1ea]">{item.videoTitle}</p>
                        <p className="text-xs text-slate-400">
                          {item.subjectName} · {item.channel} · {item.durationLabel}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWatched(item.videoId)}
                        className="inline-flex w-fit items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 text-xs text-slate-400 hover:border-rose-400/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>Unmark</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Footer Profile Actions */}
            {student && (
              <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                <span className="text-xs text-slate-500">
                  Signed in as {student.email || student.name}
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#e5c158]/40 hover:text-[#e5c158]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, LogIn, RefreshCw, Trophy, UserPlus, X, Zap } from 'lucide-react';
import {
  LEADERBOARD_UPDATED_EVENT,
  fetchLeaderboard,
  formatFirestoreUiError,
} from '../lib/firebase';
import { computeAvgFocusHours, computeFocusXp, computeStudyRank } from '../lib/ranking';
import type { LeaderboardEntry } from '../types/studyverse';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string | null;
  studentName: string;
  targetStream: string;
  watchMinutes?: number;
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
  quizXp: number;
  quizzesCompleted: number;
  quizTotalCorrect: number;
  quizTotalQuestions: number;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onOpenFocusStudio: () => void;
}

type LeaderboardMode = 'focus-avg' | 'focus-xp' | 'study-rank';

export const LeaderboardModal = memo(function LeaderboardModal({
  isOpen,
  onClose,
  uid,
  studentName,
  targetStream,
  watchMinutes = 0,
  focusMinutes,
  focusSessions,
  focusXp,
  quizXp,
  quizzesCompleted,
  quizTotalCorrect,
  quizTotalQuestions,
  onOpenAuth,
  onOpenFocusStudio,
}: LeaderboardModalProps) {
  const [mode, setMode] = useState<LeaderboardMode>('focus-avg');
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchLeaderboard(force);
      setRows(list);
    } catch (err) {
      setError(formatFirestoreUiError(err, 'Unable to load live leaderboard right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadLeaderboard(false);

    const onUpdated = () => {
      void loadLeaderboard(true);
    };
    window.addEventListener(LEADERBOARD_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(LEADERBOARD_UPDATED_EVENT, onUpdated);
  }, [isOpen, loadLeaderboard]);

  const myRank = useMemo(
    () =>
      computeStudyRank({
        watchMinutes,
        focusMinutes,
        focusXp,
        quizXp,
        quizzesCompleted,
        quizTotalCorrect,
        quizTotalQuestions,
      }),
    [
      watchMinutes,
      focusMinutes,
      focusXp,
      quizXp,
      quizzesCompleted,
      quizTotalCorrect,
      quizTotalQuestions,
    ],
  );

  const mergedRows = useMemo(() => {
    const byId = new Map<string, LeaderboardEntry>();
    for (const row of rows) {
      if (!row.uid || !row.displayName) continue;
      const mins = Math.max(0, Number(row.focusMinutes || 0));
      const sessions = Math.max(mins > 0 ? 1 : 0, Number(row.focusSessions || 0));
      const avgHrs =
        typeof row.avgFocusHours === 'number'
          ? row.avgFocusHours
          : computeAvgFocusHours(mins, sessions);
      const xp = typeof row.focusXp === 'number' ? row.focusXp : computeFocusXp(mins);
      byId.set(row.uid, {
        ...row,
        focusSessions: sessions,
        focusXp: xp,
        avgFocusHours: avgHrs,
      });
    }

    if (uid) {
      const myAvgHours = computeAvgFocusHours(focusMinutes, focusSessions);
      byId.set(uid, {
        uid,
        displayName: studentName || 'Class 10 Scholar',
        targetStream: targetStream || 'Board Exam Mastery',
        watchMinutes,
        focusMinutes,
        focusSessions: Math.max(focusMinutes > 0 ? 1 : 0, focusSessions),
        focusXp,
        avgFocusHours: myAvgHours,
        quizzesCompleted,
        quizAccuracy: myRank.quizAccuracy,
        rankScore: myRank.rankScore,
        rankTier: myRank.rankTier,
      });
    }

    const list = Array.from(byId.values());
    if (mode === 'focus-avg') {
      return list.sort((a, b) => {
        const diff = (b.avgFocusHours ?? 0) - (a.avgFocusHours ?? 0);
        if (Math.abs(diff) > 0.001) return diff;
        const xpDiff = (b.focusXp ?? 0) - (a.focusXp ?? 0);
        if (xpDiff !== 0) return xpDiff;
        return (b.focusMinutes ?? 0) - (a.focusMinutes ?? 0);
      });
    }
    if (mode === 'focus-xp') {
      return list.sort((a, b) => {
        const xpDiff = (b.focusXp ?? 0) - (a.focusXp ?? 0);
        if (xpDiff !== 0) return xpDiff;
        return (b.avgFocusHours ?? 0) - (a.avgFocusHours ?? 0);
      });
    }
    return list.sort((a, b) => b.rankScore - a.rankScore);
  }, [
    rows,
    uid,
    studentName,
    targetStream,
    watchMinutes,
    focusMinutes,
    focusSessions,
    focusXp,
    quizzesCompleted,
    myRank,
    mode,
  ]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Class 10 Student Leaderboard"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#05070d]/90"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#e5c158]/35 bg-[#0a0d16] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#05070d] px-6 py-5">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                  VERIFIED LOGGED-IN STUDENTS ONLY
                </p>
                <h2 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea] sm:text-3xl">
                  Class 10 Focus &amp; Study Leaderboard
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Leaderboard"
                className="rounded-lg border border-white/10 bg-[#0a0d16] p-2 text-slate-400 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {/* Guest Banner: Guests CAN browse leaderboard while seeing clear Login CTA */}
              {!uid && (
                <div className="rounded-xl border border-[#e5c158]/35 bg-[#05070d] p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-[#e5c158]" aria-hidden="true" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#f4f1ea]">
                          Login to save progress &amp; appear on Leaderboard
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          Only verified signed-in student accounts can save Focus XP, average focus
                          hours, and rank on the live board.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuth('login');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#e5c158] px-3.5 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
                      >
                        <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Log In</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuth('signup');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3.5 py-2 text-xs font-semibold text-[#f4f1ea] hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                        <span>Sign Up</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* View Switcher & Refresh */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Leaderboard sort view"
                  className="inline-flex flex-wrap rounded-xl border border-white/10 bg-[#05070d] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'focus-avg'}
                    onClick={() => setMode('focus-avg')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === 'focus-avg'
                        ? 'bg-[#e5c158] text-[#05070d]'
                        : 'text-slate-300 hover:text-[#f4f1ea]'
                    }`}
                  >
                    Avg Focus Hours
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'focus-xp'}
                    onClick={() => setMode('focus-xp')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === 'focus-xp'
                        ? 'bg-[#e5c158] text-[#05070d]'
                        : 'text-slate-300 hover:text-[#f4f1ea]'
                    }`}
                  >
                    Focus XP
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'study-rank'}
                    onClick={() => setMode('study-rank')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === 'study-rank'
                        ? 'bg-[#e5c158] text-[#05070d]'
                        : 'text-slate-300 hover:text-[#f4f1ea]'
                    }`}
                  >
                    Study Score
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFocusStudio();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#05070d] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    <span>Focus Timer</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void loadLeaderboard(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#05070d] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
                  {error}
                </p>
              )}

              {/* Ranked List */}
              <div className="overflow-hidden rounded-xl border border-white/10 bg-[#05070d]">
                <div className="grid grid-cols-12 border-b border-white/10 px-4 py-2.5 text-[11px] font-semibold tracking-wider text-slate-400">
                  <div className="col-span-2 sm:col-span-1">Rank</div>
                  <div className="col-span-6 sm:col-span-6">Registered Student &amp; User ID</div>
                  <div className="col-span-4 text-right sm:col-span-5">
                    {mode === 'study-rank' ? 'Study Score' : 'Avg Focus / XP'}
                  </div>
                </div>

                {mergedRows.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    {loading
                      ? 'Loading verified student leaderboard...'
                      : 'No registered students have logged focus sessions yet.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-white/10">
                    {mergedRows.map((entry, idx) => {
                      const isMe = Boolean(uid && entry.uid === uid);
                      return (
                        <li
                          key={entry.uid}
                          className={`grid grid-cols-12 items-center gap-2 px-4 py-3 text-xs ${
                            isMe ? 'bg-[#e5c158]/10' : ''
                          }`}
                        >
                          <div className="font-mono-tabular col-span-2 font-semibold text-[#e5c158] sm:col-span-1">
                            #{idx + 1}
                          </div>
                          <div className="col-span-6 min-w-0 sm:col-span-6">
                            <p className="truncate font-semibold text-[#f4f1ea]">
                              {entry.displayName}{' '}
                              {isMe && (
                                <span className="ml-1 text-[10px] font-semibold text-[#e5c158]">
                                  (You)
                                </span>
                              )}
                            </p>
                            <p className="font-mono-tabular mt-0.5 truncate text-[11px] text-slate-400">
                              ID: {entry.uid}
                            </p>
                          </div>
                          <div className="col-span-4 text-right sm:col-span-5">
                            {mode === 'study-rank' ? (
                              <div>
                                <p className="font-mono-tabular font-semibold text-[#e5c158]">
                                  {entry.rankScore} pts
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {entry.rankTier} · {entry.focusMinutes}m focus
                                  {entry.quizzesCompleted > 0
                                    ? ` · ${entry.quizzesCompleted} quizzes (${entry.quizAccuracy}%)`
                                    : ''}
                                </p>
                              </div>
                            ) : (
                              <div>
                                <p className="font-mono-tabular font-semibold text-[#f4f1ea]">
                                  {(entry.avgFocusHours ?? 0).toFixed(2)} hrs/sess
                                </p>
                                <p className="font-mono-tabular mt-0.5 inline-flex items-center justify-end gap-1 text-[11px] text-[#e5c158]">
                                  <Zap className="h-3 w-3" aria-hidden="true" />
                                  <span>
                                    {entry.focusXp ?? 0} XP · {entry.focusMinutes}m total
                                  </span>
                                </p>
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
});

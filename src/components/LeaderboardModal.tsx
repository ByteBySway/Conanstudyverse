import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, RefreshCw, Trophy, UserCheck, X, Zap } from 'lucide-react';
import { fetchLeaderboard } from '../lib/firebase';
import { computeAvgFocusHours, computeStudyRank } from '../lib/ranking';
import type { LeaderboardEntry } from '../types/studyverse';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string | null;
  studentName: string;
  targetStream: string;
  watchMinutes: number;
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
  onSignInWithGoogle: () => Promise<void>;
  onOpenFocusStudio: () => void;
}

type LeaderboardMode = 'focus-avg' | 'study-rank';

export const LeaderboardModal = memo(function LeaderboardModal({
  isOpen,
  onClose,
  uid,
  studentName,
  targetStream,
  watchMinutes,
  focusMinutes,
  focusSessions,
  focusXp,
  onSignInWithGoogle,
  onOpenFocusStudio,
}: LeaderboardModalProps) {
  const [mode, setMode] = useState<LeaderboardMode>('focus-avg');
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const loadLeaderboard = useCallback(
    async (force = false) => {
      if (!uid) return;
      setLoading(true);
      setError(null);
      try {
        const list = await fetchLeaderboard(force);
        setRows(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load live leaderboard.');
      } finally {
        setLoading(false);
      }
    },
    [uid],
  );

  useEffect(() => {
    if (!isOpen || !uid) return;
    void loadLeaderboard(false);
  }, [isOpen, uid, loadLeaderboard]);

  const myRank = useMemo(
    () =>
      computeStudyRank({
        watchMinutes,
        focusMinutes,
        focusXp,
      }),
    [watchMinutes, focusMinutes, focusXp],
  );

  const mergedRows = useMemo(() => {
    if (!uid) return [];
    const byId = new Map<string, LeaderboardEntry>();
    for (const row of rows) {
      if (!row.uid || !row.displayName) continue;
      const mins = Math.max(0, Number(row.focusMinutes || 0));
      const sessions = Math.max(mins > 0 ? 1 : 0, Number(row.focusSessions || 0));
      const avgHrs =
        typeof row.avgFocusHours === 'number'
          ? row.avgFocusHours
          : computeAvgFocusHours(mins, sessions);
      const xp =
        typeof row.focusXp === 'number' ? row.focusXp : Math.floor(mins / 30) * 10;
      byId.set(row.uid, {
        ...row,
        focusSessions: sessions,
        focusXp: xp,
        avgFocusHours: avgHrs,
      });
    }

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
      quizzesCompleted: 0,
      quizAccuracy: 0,
      rankScore: myRank.rankScore,
      rankTier: myRank.rankTier,
    });

    const list = Array.from(byId.values());
    if (mode === 'focus-avg') {
      return list.sort((a, b) => {
        const diff = (b.avgFocusHours ?? 0) - (a.avgFocusHours ?? 0);
        if (Math.abs(diff) > 0.001) return diff;
        return (b.focusMinutes ?? 0) - (a.focusMinutes ?? 0);
      });
    }
    return list.sort((a, b) => b.rankScore - a.rankScore);
  }, [rows, uid, studentName, targetStream, watchMinutes, focusMinutes, focusSessions, focusXp, myRank, mode]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await onSignInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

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
                  VERIFIED LOGGED-IN STUDENTS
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
            <div className="flex-1 overflow-y-auto p-6">
              {!uid ? (
                <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-6 text-center">
                  <Trophy className="mx-auto h-8 w-8 text-[#e5c158]" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-semibold text-[#f4f1ea]">
                    Sign In to View Logged-In Student Rankings
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                    Only signed-in students with verified accounts appear in the Focus &amp; Study
                    Leaderboard with their User ID, Name, and Average Focus Hours.
                  </p>
                  {error && (
                    <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
                      {error}
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void handleSignIn()}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#e5c158] px-4 py-2.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-60"
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFocusStudio();
                      }}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0a0d16] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                    >
                      <Clock className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                      <span>Open Focus Timer</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* View Switcher & Refresh */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label="Leaderboard sort view"
                      className="inline-flex rounded-xl border border-white/10 bg-[#05070d] p-1"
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
                        Top Avg Focus Hours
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
                        Overall Study Score
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void loadLeaderboard(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#05070d] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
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
                      <div className="col-span-6 sm:col-span-6">Logged-In Student &amp; ID</div>
                      <div className="col-span-4 text-right sm:col-span-5">
                        {mode === 'focus-avg' ? 'Avg Focus / XP' : 'Study Score'}
                      </div>
                    </div>

                    <ul className="divide-y divide-white/10">
                      {mergedRows.map((entry, idx) => {
                        const isMe = entry.uid === uid;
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
                              {mode === 'focus-avg' ? (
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
                              ) : (
                                <div>
                                  <p className="font-mono-tabular font-semibold text-[#e5c158]">
                                    {entry.rankScore} pts
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-400">
                                    {entry.rankTier} · {entry.focusMinutes}m focus
                                  </p>
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
});

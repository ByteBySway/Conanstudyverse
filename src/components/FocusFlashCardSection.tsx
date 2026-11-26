import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Clock,
  LogIn,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trophy,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  LEADERBOARD_UPDATED_EVENT,
  fetchLeaderboard,
  formatFirestoreUiError,
} from '../lib/firebase';
import { computeAvgFocusHours, computeFocusXp } from '../lib/ranking';
import type { LeaderboardEntry } from '../types/studyverse';

interface FocusFlashCardSectionProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
  onFocusProgress: (deltaMinutes: number, deltaSessions: number) => void;
  onFocusRunningChange: (running: boolean) => void;
  uid: string | null;
  studentName: string;
  targetStream: string;
  watchMinutes?: number;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
}

const PRESET_MINUTES = [25, 30, 45, 60] as const;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FocusFlashCardSection = memo(function FocusFlashCardSection({
  isOpen,
  onToggleOpen,
  focusMinutes,
  focusSessions,
  focusXp,
  onFocusProgress,
  onFocusRunningChange,
  uid,
  studentName,
  targetStream,
  watchMinutes = 0,
  onOpenAuth,
}: FocusFlashCardSectionProps) {
  const [durationMins, setDurationMins] = useState<number>(25);
  const [customMinsInput, setCustomMinsInput] = useState<string>('');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [accumulatedMs, setAccumulatedMs] = useState<number>(0);
  const [runStartMs, setRunStartMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);

  const [leaderboardRows, setLeaderboardRows] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);

  // Refs to ensure exact Date.now() delta crediting without duplicate minutes/sessions
  const creditedMinsInSessionRef = useRef<number>(0);
  const sessionRegisteredRef = useRef<boolean>(false);

  const totalTargetMs = durationMins * 60 * 1000;
  const currentRunMs = isRunning && runStartMs !== null ? Math.max(0, nowMs - runStartMs) : 0;
  const totalElapsedMs = Math.min(totalTargetMs, accumulatedMs + currentRunMs);
  const remainingSeconds = Math.ceil(Math.max(0, totalTargetMs - totalElapsedMs) / 1000);
  const progressPct = totalTargetMs > 0 ? Math.min(100, (totalElapsedMs / totalTargetMs) * 100) : 0;

  useEffect(() => {
    onFocusRunningChange(isRunning);
  }, [isRunning, onFocusRunningChange]);

  const commitElapsedFromNow = useCallback(
    (elapsedMsSnapshot: number, forceComplete = false) => {
      const wholeMins = Math.floor(elapsedMsSnapshot / 60000);
      const deltaMins = Math.max(0, wholeMins - creditedMinsInSessionRef.current);
      let deltaSessions = 0;

      if ((wholeMins >= 1 || forceComplete) && !sessionRegisteredRef.current && elapsedMsSnapshot >= 30000) {
        sessionRegisteredRef.current = true;
        deltaSessions = 1;
      }

      if (deltaMins > 0 || deltaSessions > 0) {
        creditedMinsInSessionRef.current += deltaMins;
        onFocusProgress(deltaMins, deltaSessions);
      }
      return deltaMins;
    },
    [onFocusProgress],
  );

  // Accurate Date.now() ticker ONLY when timer is running
  useEffect(() => {
    if (!isRunning || runStartMs === null) return;

    const syncTick = () => {
      const ts = Date.now();
      setNowMs(ts);
      const elapsed = accumulatedMs + Math.max(0, ts - runStartMs);
      commitElapsedFromNow(elapsed, false);

      if (elapsed >= totalTargetMs) {
        commitElapsedFromNow(totalTargetMs, true);
        setIsRunning(false);
        setRunStartMs(null);
        setAccumulatedMs(totalTargetMs);
        const totalAfter = focusMinutes + Math.max(0, Math.floor(totalTargetMs / 60000) - creditedMinsInSessionRef.current);
        const totalXpNow = computeFocusXp(totalAfter);
        setCompletionBanner(
          `Completed ${durationMins} min focus block! Total Focus XP: ${totalXpNow} XP (+10 XP per 30 mins).`,
        );
      }
    };

    const id = window.setInterval(syncTick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncTick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    isRunning,
    runStartMs,
    accumulatedMs,
    totalTargetMs,
    commitElapsedFromNow,
    durationMins,
    focusMinutes,
  ]);

  const handleSelectPreset = (mins: number) => {
    if (isRunning) return;
    setDurationMins(mins);
    setHasStarted(false);
    setAccumulatedMs(0);
    setRunStartMs(null);
    creditedMinsInSessionRef.current = 0;
    sessionRegisteredRef.current = false;
    setCompletionBanner(null);
  };

  const handleApplyCustom = () => {
    if (isRunning) return;
    const parsed = Number.parseInt(customMinsInput, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 180) return;
    setDurationMins(parsed);
    setCustomMinsInput('');
    setHasStarted(false);
    setAccumulatedMs(0);
    setRunStartMs(null);
    creditedMinsInSessionRef.current = 0;
    sessionRegisteredRef.current = false;
    setCompletionBanner(null);
  };

  const handleStartOrResume = () => {
    const ts = Date.now();
    if (accumulatedMs >= totalTargetMs) {
      setAccumulatedMs(0);
      creditedMinsInSessionRef.current = 0;
      sessionRegisteredRef.current = false;
    }
    setCompletionBanner(null);
    setHasStarted(true);
    setRunStartMs(ts);
    setNowMs(ts);
    setIsRunning(true);
  };

  const handlePause = () => {
    if (!isRunning || runStartMs === null) return;
    const ts = Date.now();
    const elapsed = Math.min(totalTargetMs, accumulatedMs + Math.max(0, ts - runStartMs));
    commitElapsedFromNow(elapsed, false);
    setAccumulatedMs(elapsed);
    setRunStartMs(null);
    setIsRunning(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setHasStarted(false);
    setRunStartMs(null);
    setAccumulatedMs(0);
    creditedMinsInSessionRef.current = 0;
    sessionRegisteredRef.current = false;
    setCompletionBanner(null);
  };

  const handleEndSession = () => {
    const ts = Date.now();
    const elapsed =
      isRunning && runStartMs !== null
        ? Math.min(totalTargetMs, accumulatedMs + Math.max(0, ts - runStartMs))
        : accumulatedMs;
    commitElapsedFromNow(elapsed, true);
    const loggedMins = Math.floor(elapsed / 60000);
    setIsRunning(false);
    setHasStarted(false);
    setRunStartMs(null);
    setAccumulatedMs(0);
    creditedMinsInSessionRef.current = 0;
    sessionRegisteredRef.current = false;
    if (loggedMins >= 1) {
      setCompletionBanner(`Session ended: +${loggedMins} min recorded toward your Focus Hours & XP.`);
    } else {
      setCompletionBanner('Focus session reset. Reach at least 1 minute to log a completed session.');
    }
  };

  const loadLeaderboard = useCallback(async (force = false) => {
    setLbLoading(true);
    setLbError(null);
    try {
      const list = await fetchLeaderboard(force);
      setLeaderboardRows(list);
    } catch (err) {
      setLbError(formatFirestoreUiError(err, 'Unable to load logged-in focus rankings right now.'));
    } finally {
      setLbLoading(false);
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

  const myAvgHours = computeAvgFocusHours(focusMinutes, focusSessions);
  const minsIntoCurrentBlock = focusMinutes % 30;
  const xpProgressPct = Math.round((minsIntoCurrentBlock / 30) * 100);

  // Registered/Logged-In Users ranked by Average Focus Hours & Focus XP (viewable by guests too)
  const topAvgFocusUsers = useMemo(() => {
    const byId = new Map<string, LeaderboardEntry>();
    for (const row of leaderboardRows) {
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
        focusMinutes: mins,
        focusSessions: sessions,
        focusXp: xp,
        avgFocusHours: avgHrs,
      });
    }

    if (uid) {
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
        rankScore: 0,
        rankTier: '',
      });
    }

    return Array.from(byId.values())
      .sort((a, b) => {
        const avgDiff = (b.avgFocusHours ?? 0) - (a.avgFocusHours ?? 0);
        if (Math.abs(avgDiff) > 0.001) return avgDiff;
        const xpDiff = (b.focusXp ?? 0) - (a.focusXp ?? 0);
        if (xpDiff !== 0) return xpDiff;
        return (b.focusMinutes ?? 0) - (a.focusMinutes ?? 0);
      })
      .slice(0, 10);
  }, [
    uid,
    leaderboardRows,
    studentName,
    targetStream,
    watchMinutes,
    focusMinutes,
    focusSessions,
    focusXp,
    myAvgHours,
  ]);

  return (
    <section
      id="focus-studio"
      aria-label="Dedicated Focus Studio Flash Card"
      className="cv-auto relative mx-auto max-w-7xl border-t border-white/10 px-4 py-10 sm:px-8 sm:py-14"
    >
      {/* Collapsed / Toggleable Focus Flash Card Trigger (OFF by default on page load) */}
      <div className="rounded-3xl border border-[#e5c158]/35 bg-[#080b13] p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#e5c158]/40 bg-[#e5c158]/10 text-[#e5c158]">
              <Clock className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                  DEDICATED FOCUS FLASH CARD
                </p>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold tracking-wider ${
                    isRunning
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : isOpen
                        ? 'bg-[#e5c158]/20 text-[#f8e7b0]'
                        : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {isRunning ? 'ACTIVE TIMER' : isOpen ? 'OPEN' : 'OFF (DEFAULT)'}
                </span>
              </div>
              <h2 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea] sm:text-3xl">
                Focus Timer &amp; Top Average Focus Hours
              </h2>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                Accurate focus blocks (25 / 30 / 45 / 60m + custom) ·{' '}
                <strong className="text-[#e5c158]">+10 XP every 30 minutes</strong> · Live
                registered student rankings.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-white/10 bg-[#05070d] px-3.5 py-2 text-xs">
              <span className="text-slate-400">Your Focus: </span>
              <span className="font-mono-tabular font-semibold text-[#f4f1ea]">
                {focusMinutes}m
              </span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="font-mono-tabular font-semibold text-[#e5c158]">
                {focusXp} XP
              </span>
            </div>

            <button
              type="button"
              aria-expanded={isOpen}
              onClick={onToggleOpen}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#e5c158] px-4 py-2.5 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
            >
              <span>{isOpen ? 'Close Focus Card' : 'Open Focus Flash Card'}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Expanded Focus Studio Body */}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              key="focus-flash-card-body"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="mt-6 grid grid-cols-1 gap-6 border-t border-white/10 pt-6 lg:grid-cols-12"
            >
              {/* Left 7 Cols: Regain-style Accurate Focus Timer */}
              <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5 sm:p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-[0.16em] text-[#e5c158]">
                    DEEP FOCUS SESSION
                  </span>
                  <span className="font-mono-tabular text-xs text-slate-400">
                    {durationMins} min target · +10 XP / 30m
                  </span>
                </div>

                {/* Preset Pills + Custom Duration */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {PRESET_MINUTES.map((mins) => {
                    const active = durationMins === mins && !hasStarted;
                    return (
                      <button
                        key={mins}
                        type="button"
                        disabled={isRunning}
                        onClick={() => handleSelectPreset(mins)}
                        className={`font-mono-tabular min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                            : 'border-white/15 bg-[#0a0d16] text-slate-200 hover:border-[#e5c158]/50'
                        }`}
                      >
                        {mins} min
                      </button>
                    );
                  })}

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={180}
                      disabled={isRunning}
                      value={customMinsInput}
                      onChange={(e) => setCustomMinsInput(e.target.value)}
                      placeholder="Custom (m)"
                      aria-label="Custom focus duration in minutes"
                      className="font-mono-tabular w-24 rounded-lg border border-white/15 bg-[#0a0d16] px-2.5 py-1.5 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158]/60 focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={isRunning || !customMinsInput}
                      onClick={handleApplyCustom}
                      className="rounded-lg border border-white/15 bg-[#0a0d16] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-45"
                    >
                      Set
                    </button>
                  </div>
                </div>

                {/* Countdown Clock Display */}
                <div className="mt-6 rounded-2xl border border-white/10 bg-[#080b13] p-6 text-center">
                  <p className="font-mono-tabular text-5xl font-semibold tracking-tight text-[#f4f1ea] sm:text-6xl">
                    {formatClock(remainingSeconds)}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {isRunning
                      ? 'Timer running accurately in real time (synced via Date.now())'
                      : hasStarted
                        ? 'Paused — tap Resume to continue or End Session to log minutes'
                        : 'Select duration and tap Start Focus to begin'}
                  </p>

                  {/* Linear Session Progress */}
                  <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#e5c158] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Timer Controls */}
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    {!isRunning ? (
                      <button
                        type="button"
                        onClick={handleStartOrResume}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e5c158] px-5 py-2.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>{hasStarted && accumulatedMs > 0 ? 'Resume' : 'Start Focus'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePause}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e5c158]/60 bg-[#e5c158]/15 px-5 py-2.5 text-xs font-semibold text-[#f8e7b0] hover:bg-[#e5c158]/25"
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pause</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a0d16] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>

                    {(hasStarted || accumulatedMs > 0) && (
                      <button
                        type="button"
                        onClick={handleEndSession}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>End Session</span>
                      </button>
                    )}
                  </div>
                </div>

                {completionBanner && (
                  <p className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
                    {completionBanner}
                  </p>
                )}

                {/* Personal XP & Milestone Progress Strip */}
                <div className="mt-5 grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#080b13] p-3">
                    <p className="text-[11px] text-slate-400">Total Focus</p>
                    <p className="font-mono-tabular mt-1 text-base font-semibold text-[#f4f1ea]">
                      {(focusMinutes / 60).toFixed(1)} hrs
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#080b13] p-3">
                    <p className="text-[11px] text-slate-400">Avg / Session</p>
                    <p className="font-mono-tabular mt-1 text-base font-semibold text-[#f4f1ea]">
                      {myAvgHours.toFixed(2)} hrs
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e5c158]/30 bg-[#080b13] p-3">
                    <p className="flex items-center gap-1 text-[11px] text-[#e5c158]">
                      <Zap className="h-3 w-3" aria-hidden="true" />
                      <span>Focus XP</span>
                    </p>
                    <p className="font-mono-tabular mt-1 text-base font-semibold text-[#e5c158]">
                      {focusXp} XP
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Next +10 XP Milestone</span>
                    <span className="font-mono-tabular text-[#e5c158]">
                      {minsIntoCurrentBlock} / 30 mins
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${xpProgressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Top Average Focus Hours (Viewable by Guests, Synced Only for Signed-In Users) */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#05070d] p-5 sm:p-6 lg:col-span-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#e5c158]">
                        <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>TOP AVERAGE FOCUS HOURS</span>
                      </p>
                      <h3 className="font-display mt-1 text-xl font-semibold text-[#f4f1ea]">
                        Registered Student Rankings
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={lbLoading}
                      onClick={() => void loadLeaderboard(true)}
                      aria-label="Refresh Top Average Focus Hours"
                      className="rounded-lg border border-white/15 bg-[#0a0d16] p-2 text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${lbLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Guest Prompt Card (shows ABOVE live registered list so guests can browse too) */}
                  {!uid && (
                    <div className="mt-4 rounded-xl border border-[#e5c158]/35 bg-[#080b13] p-4">
                      <p className="text-xs font-semibold text-[#f4f1ea]">
                        Login to save progress &amp; appear on Leaderboard
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        Only signed-in accounts appear on this verified leaderboard with their User
                        ID, Name, XP &amp; Average Focus Hours.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenAuth('login')}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#e5c158] px-3 py-1.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
                        >
                          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Log In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-semibold text-[#f4f1ea] hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                          <span>Sign Up</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    {lbError && (
                      <p className="mb-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
                        {lbError}
                      </p>
                    )}

                    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#080b13]">
                      <div className="grid grid-cols-12 border-b border-white/10 px-3.5 py-2 text-[10px] font-semibold tracking-wider text-slate-400">
                        <div className="col-span-2">#</div>
                        <div className="col-span-6">NAME &amp; USER ID</div>
                        <div className="col-span-4 text-right">AVG HRS</div>
                      </div>
                      {topAvgFocusUsers.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-slate-400">
                          {lbLoading
                            ? 'Loading verified student leaderboard...'
                            : 'No registered student entries yet. Sign up to claim #1!'}
                        </p>
                      ) : (
                        <ul className="max-h-72 divide-y divide-white/10 overflow-y-auto">
                          {topAvgFocusUsers.map((entry, idx) => {
                            const isMe = Boolean(uid && entry.uid === uid);
                            return (
                              <li
                                key={entry.uid}
                                className={`grid grid-cols-12 items-center gap-2 px-3.5 py-2.5 text-xs ${
                                  isMe ? 'bg-[#e5c158]/10' : ''
                                }`}
                              >
                                <span className="font-mono-tabular col-span-2 font-semibold text-[#e5c158]">
                                  #{idx + 1}
                                </span>
                                <div className="col-span-6 min-w-0">
                                  <p className="truncate font-semibold text-[#f4f1ea]">
                                    {entry.displayName}
                                    {isMe && (
                                      <span className="ml-1 text-[10px] text-[#e5c158]">
                                        (You)
                                      </span>
                                    )}
                                  </p>
                                  <p className="font-mono-tabular truncate text-[10px] text-slate-400">
                                    ID: {entry.uid}
                                  </p>
                                </div>
                                <div className="col-span-4 text-right">
                                  <p className="font-mono-tabular font-semibold text-[#f4f1ea]">
                                    {(entry.avgFocusHours ?? 0).toFixed(2)}h
                                  </p>
                                  <p className="font-mono-tabular text-[10px] text-[#e5c158]">
                                    {entry.focusXp ?? 0} XP · {entry.focusSessions ?? 0}s
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
                  Average Focus Hours = (Total Focus Hours ÷ Completed Sessions). Your local timer
                  progress updates your live rank automatically when signed in.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
});

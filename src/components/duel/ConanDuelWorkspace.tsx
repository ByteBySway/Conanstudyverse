import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { trackEvent } from '../../lib/analytics';
import {
  buildDuelShareUrl,
  buildWhatsAppShareUrl,
  captureReferralFromUrl,
  createDuelChallenge,
  fetchDuelCatalog,
  fetchDuelPreview,
  fetchDuelState,
  fetchMyDuels,
  fetchMyDuelProfile,
  getStoredGuestName,
  joinDuelChallenge,
  recordGrowthEvent,
  submitDuelAnswer,
  submitSafetyReport,
  subscribeToDuelUpdates,
} from '../../lib/duelClient';
import type {
  DuelCatalogMeta,
  DuelDifficulty,
  DuelPreview,
  DuelView,
  MyDuelSummary,
  StudentDuelProfile,
} from '../../types/duel';
import type { PublicPageView } from '../../lib/seo';
import { ConanNavbar } from '../ConanNavbar';
import { CosmicBackdrop } from '../journey/CosmicBackdrop';
import { JourneyChapterHeader } from '../journey/JourneyChapterHeader';
import { NextChapterButton } from '../journey/NextChapterButton';
import { DuelShareCardModal } from './DuelShareCardModal';

interface ConanDuelWorkspaceProps {
  user: User | null;
  initialDuelId?: string;
  defaultDisplayName?: string;
  defaultClassLevel?: string;
  onBackHome: () => void;
  onNavigatePage: (view: PublicPageView) => void;
  onOpenChat: () => void;
  onOpenDailyDrop: () => void;
  onOpenMotion: () => void;
}

const DEFAULT_CLASSES = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

export function ConanDuelWorkspace({
  user,
  initialDuelId,
  defaultDisplayName = '',
  defaultClassLevel = 'Class 10',
  onNavigatePage,
  onOpenChat,
  onOpenMotion,
}: ConanDuelWorkspaceProps) {
  const safeInitialName =
    (user?.displayName || defaultDisplayName || getStoredGuestName() || '')
      .replace(/@.*/, '')
      .trim()
      .slice(0, 24) || (user ? 'Student' : 'Guest Player');

  const [displayName, setDisplayName] = useState(safeInitialName);
  const [classLevel, setClassLevel] = useState(
    DEFAULT_CLASSES.includes(defaultClassLevel) ? defaultClassLevel : 'Class 10',
  );
  const [catalog, setCatalog] = useState<DuelCatalogMeta | null>(null);
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [difficulty, setDifficulty] = useState<DuelDifficulty>('Medium');
  const [allowAiFallback, setAllowAiFallback] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [activeDuelId, setActiveDuelId] = useState<string | null>(initialDuelId || null);
  const [preview, setPreview] = useState<DuelPreview | null>(null);
  const [duel, setDuel] = useState<DuelView | null>(null);
  const [myDuels, setMyDuels] = useState<MyDuelSummary[]>([]);
  const [profile, setProfile] = useState<StudentDuelProfile | null>(null);

  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [shareCardMode, setShareCardMode] = useState<'invite' | 'result'>('invite');
  const [newlyUnlocked, setNewlyUnlocked] = useState<string[]>([]);

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Question accuracy issue');
  const [reportDetails, setReportDetails] = useState('');

  // Gameplay timer state
  const [playingMode, setPlayingMode] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(25_000);
  const questionStartRef = useRef<number>(Date.now());
  const autoTimeoutLockRef = useRef<number | null>(null);

  useEffect(() => {
    captureReferralFromUrl();
  }, []);

  useEffect(() => {
    setActiveDuelId(initialDuelId || null);
    if (!initialDuelId) {
      setPlayingMode(false);
    }
  }, [initialDuelId]);

  useEffect(() => {
    let active = true;
    fetchDuelCatalog(classLevel)
      .then((meta) => {
        if (!active) return;
        setCatalog(meta);
        setSubject((prev) => (meta.subjects.includes(prev) ? prev : meta.subjects[0] || ''));
        setChapter('');
      })
      .catch(() => {
        if (!active) return;
        setCatalog(null);
      });
    return () => {
      active = false;
    };
  }, [classLevel]);

  const loadLobbyData = useCallback(async () => {
    try {
      const [mine, prof] = await Promise.all([
        fetchMyDuels(user).catch(() => []),
        fetchMyDuelProfile(user),
      ]);
      setMyDuels(mine);
      setProfile(prof);
    } catch {
      // non-fatal
    }
  }, [user]);

  useEffect(() => {
    void loadLobbyData();
  }, [loadLobbyData]);

  const refreshActiveDuel = useCallback(
    async (duelId: string, showSpinner = false) => {
      if (showSpinner) setLoading(true);
      setError('');
      try {
        const state = await fetchDuelState(duelId, user);
        setDuel(state);
        if (!state.myRole) {
          const pv = await fetchDuelPreview(duelId).catch(() => null);
          setPreview(pv);
        } else {
          setPreview(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load this duel.');
        setDuel(null);
        setPreview(null);
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    if (!activeDuelId) {
      setDuel(null);
      setPreview(null);
      setPlayingMode(false);
      return;
    }
    void refreshActiveDuel(activeDuelId, true);
    const unsub = subscribeToDuelUpdates(activeDuelId, () => {
      void refreshActiveDuel(activeDuelId, false);
    });
    return unsub;
  }, [activeDuelId, refreshActiveDuel]);

  // Push URL when opening or leaving a duel so browser Back steps cleanly to the lobby
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const target = activeDuelId ? `/duel/${activeDuelId}` : '/duel';
    if (window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
  }, [activeDuelId]);

  const currentQuestion =
    duel &&
    duel.myRole &&
    duel.myStatus === 'playing' &&
    duel.myCurrentQuestionIndex < duel.questions.length
      ? duel.questions[duel.myCurrentQuestionIndex]
      : null;

  const submitAnswerInternal = useCallback(
    async (choiceIndex: number) => {
      if (!duel || !currentQuestion || busyAction === 'answer') return;
      setBusyAction('answer');
      setError('');
      const elapsed = Math.max(250, Date.now() - questionStartRef.current);
      try {
        const res = await submitDuelAnswer({
          duelId: duel.id,
          user,
          questionIndex: currentQuestion.index,
          selectedIndex: choiceIndex,
          clientElapsedMs: elapsed,
        });
        setDuel(res.duel);
        setSelectedOption(null);
        autoTimeoutLockRef.current = null;
        if (res.newlyUnlockedAchievements?.length) {
          setNewlyUnlocked(res.newlyUnlockedAchievements.map((a) => a.title));
        }
        if (res.duelCompleted) {
          trackEvent('duel_completed', {
            class_level: res.duel.classLevel,
            subject: res.duel.subject,
            did_win: Boolean(res.duel.result?.didIWin),
          });
          setPlayingMode(false);
          void loadLobbyData();
        } else if (res.participantCompleted) {
          setPlayingMode(false);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not submit answer.');
      } finally {
        setBusyAction('');
      }
    },
    [duel, currentQuestion, busyAction, user, loadLobbyData],
  );

  // Per-question countdown timer when actively playing
  useEffect(() => {
    if (!playingMode || !currentQuestion || !duel) return;
    const limitMs = duel.timePerQuestionSec * 1000;
    questionStartRef.current = Date.now();
    setRemainingMs(limitMs);
    setSelectedOption(null);

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - questionStartRef.current;
      const left = Math.max(0, limitMs - elapsed);
      setRemainingMs(left);
      if (left <= 0 && autoTimeoutLockRef.current !== currentQuestion.index) {
        autoTimeoutLockRef.current = currentQuestion.index;
        void submitAnswerInternal(-1);
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [playingMode, currentQuestion?.index, duel?.id, duel?.timePerQuestionSec, submitAnswerInternal]);

  const handleCreateDuel = async () => {
    if (!subject) {
      setError('Please pick a subject first.');
      return;
    }
    setBusyAction('create');
    setError('');
    setInfoNotice('');
    try {
      const created = await createDuelChallenge({
        user,
        displayName: displayName.trim() || (user ? 'Student' : 'Guest Player'),
        classLevel,
        subject,
        chapter: chapter.trim(),
        difficulty,
        allowAiFallback: Boolean(user && allowAiFallback),
      });
      trackEvent('duel_created', { class_level: created.classLevel, subject: created.subject });
      setActiveDuelId(created.id);
      setDuel(created);
      setPlayingMode(false);
      void loadLobbyData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create duel challenge.');
    } finally {
      setBusyAction('');
    }
  };

  const handleJoinFromCode = () => {
    const cleaned = joinCodeInput.trim();
    const match = cleaned.match(/(duel_[A-Za-z0-9_-]{6,20})/i);
    if (!match) {
      setError('Enter a valid duel link or challenge code (starts with duel_).');
      return;
    }
    setError('');
    setActiveDuelId(match[1]);
  };

  const handleJoinActiveDuel = async () => {
    if (!activeDuelId) return;
    setBusyAction('join');
    setError('');
    try {
      const joined = await joinDuelChallenge({
        duelId: activeDuelId,
        user,
        displayName: displayName.trim() || (user ? 'Student' : 'Guest Player'),
      });
      trackEvent('duel_joined', { class_level: joined.classLevel, subject: joined.subject });
      setDuel(joined);
      setPreview(null);
      setPlayingMode(true);
      void loadLobbyData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join this duel.');
    } finally {
      setBusyAction('');
    }
  };

  const shareUrl = duel
    ? buildDuelShareUrl(duel.id, profile?.referralCode || '')
    : 'https://conanstudy.co.in/duel';

  const shareInviteMessage = duel
    ? `${duel.createdByName} challenged you to a ${duel.classLevel} ${duel.subject} CONAN DUEL (5 questions, ${duel.difficulty})!\nAccept here: ${shareUrl}`
    : '';

  const handleCopyInvite = async () => {
    if (!duel) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      trackEvent('duel_invited', { channel: 'copy_link', subject: duel.subject });
      void recordGrowthEvent({
        user,
        event: 'duel_invited',
        classLevel: duel.classLevel,
        subject: duel.subject,
        channel: 'copy_link',
        duelId: duel.id,
      });
    } catch {
      setInfoNotice(`Copy this link: ${shareUrl}`);
    }
  };

  const handleNativeShare = async () => {
    if (!duel) return;
    trackEvent('duel_invited', { channel: 'native_share', subject: duel.subject });
    void recordGrowthEvent({
      user,
      event: 'duel_invited',
      classLevel: duel.classLevel,
      subject: duel.subject,
      channel: 'native_share',
      duelId: duel.id,
    });
    if (navigator.share) {
      try {
        await navigator.share({
          title: `CONAN DUEL: ${duel.subject}`,
          text: shareInviteMessage,
          url: shareUrl,
        });
        return;
      } catch {
        // user dismissed or unsupported
      }
    }
    await handleCopyInvite();
  };

  const handleSendReport = async () => {
    if (!duel) return;
    setBusyAction('report');
    try {
      const out = await submitSafetyReport({
        user,
        targetType: 'duel',
        targetId: duel.id,
        reason: reportReason,
        details: reportDetails,
      });
      setInfoNotice(out.message);
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send report.');
    } finally {
      setBusyAction('');
    }
  };

  const chapters = (subject && catalog?.chaptersBySubject?.[subject]) || [];
  const formatSeconds = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
  const timerPercent = duel
    ? Math.max(0, Math.min(100, (remainingMs / (duel.timePerQuestionSec * 1000)) * 100))
    : 0;

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#03050c] text-slate-100">
      <CosmicBackdrop />

      <ConanNavbar
        activeView="duel"
        isSignedIn={Boolean(user)}
        onNavigatePage={onNavigatePage}
        onOpenWorkspace={onOpenChat}
        onOpenMotion={onOpenMotion}
      />

      <main className="relative z-10 pt-16">
        <JourneyChapterHeader
          chapterId="duel"
          title="Duel"
          rightSlot={
            activeDuelId ? (
              <button
                type="button"
                onClick={() => {
                  setActiveDuelId(null);
                  setPlayingMode(false);
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.04] px-4 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Duel Lobby</span>
              </button>
            ) : undefined
          }
        />

        <div className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
        {error && (
          <div className="mb-6 rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
            {error}
          </div>
        )}
        {infoNotice && (
          <div className="mb-6 rounded-xl border border-[#818cf8]/35 bg-[#6366f1]/10 px-4 py-3 text-sm text-[#f5f7ff]">
            {infoNotice}
          </div>
        )}

        {/* VIEW 1: DUEL LOBBY */}
        {!activeDuelId && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6 sm:p-7">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#a5b4fc]">
                1v1 Head-to-Head · 5 Questions · Max 600 Pts
              </p>
              <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                Create a Duel Challenge
              </h1>
              <p className="mt-2 text-sm text-slate-400">
                Both players receive the exact same 5 questions. Server calculates points fairly:
                100 per correct answer plus up to 20 speed bonus.
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Display Name (public-safe, no email shown)
                  </span>
                  <input
                    type="text"
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Aarav_10"
                    className="conan-dark-input min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#08080a] px-3.5 text-sm text-white outline-none focus:border-[#818cf8]/60"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Class</span>
                  <select
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#08080a] px-3 text-sm text-white outline-none focus:border-[#818cf8]/60"
                  >
                    {(catalog?.classes || DEFAULT_CLASSES).map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Subject ({classLevel})
                  </span>
                  <select
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      setChapter('');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#08080a] px-3 text-sm text-white outline-none focus:border-[#818cf8]/60"
                  >
                    {(catalog?.subjects || []).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Chapter / Topic (optional)
                  </span>
                  <select
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#08080a] px-3 text-sm text-white outline-none focus:border-[#818cf8]/60"
                  >
                    <option value="">Mixed Chapters</option>
                    {chapters.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Difficulty
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Easy', 'Medium', 'Hard'] as DuelDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDifficulty(diff)}
                        className={`min-h-[44px] cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${
                          difficulty === diff
                            ? 'border-[#818cf8]/65 bg-[#6366f1]/15 text-[#f5f7ff]'
                            : 'border-white/10 bg-[#08080a] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {user && (
                <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={allowAiFallback}
                    onChange={(e) => setAllowAiFallback(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#08080a] accent-[#818cf8]"
                  />
                  <span>Allow AI-assisted concept questions if fewer than 5 match this chapter</span>
                </label>
              )}

              <button
                type="button"
                disabled={busyAction === 'create' || !subject}
                onClick={() => void handleCreateDuel()}
                className="mt-6 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f5f7ff] px-6 text-sm font-semibold text-[#050814] transition-colors hover:bg-[#c7d2fe] disabled:opacity-50"
              >
                {busyAction === 'create' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Swords className="h-4 w-4" />
                )}
                <span>Create Duel &amp; Get Invite Link</span>
              </button>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-[#a5b4fc]" />
                <span>No open chat or DMs. Safe display handles only. Zero emails exposed.</span>
              </p>
            </section>

            <aside className="space-y-6">
              {/* Join by link or code */}
              <div className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6">
                <h2 className="font-display text-lg font-semibold text-white">
                  Join a Friend’s Duel
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Paste the challenge link or code starting with <span className="font-mono text-slate-300">duel_</span>.
                </p>
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="duel_AbCd1234"
                    className="conan-dark-input min-h-[44px] flex-1 rounded-xl border border-white/[0.12] bg-[#08080a] px-3 text-sm text-white outline-none focus:border-[#818cf8]/60"
                  />
                  <button
                    type="button"
                    onClick={handleJoinFromCode}
                    className="min-h-[44px] shrink-0 cursor-pointer rounded-xl bg-[#f5f7ff] px-4 text-sm font-semibold text-[#050814] hover:bg-[#c7d2fe]"
                  >
                    Open
                  </button>
                </div>
              </div>

              {/* Player Summary */}
              {profile && (
                <div className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-white">
                      Your Duel Record
                    </h2>
                    <span className="font-mono text-xs tabular-nums text-[#a5b4fc]">
                      {profile.xp} XP
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-white/[0.07] bg-[#08080a] p-3">
                      <p className="font-mono text-xl font-semibold tabular-nums text-white">
                        {profile.duelsPlayed}
                      </p>
                      <p className="text-[11px] text-slate-400">Played</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#08080a] p-3">
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#a5b4fc]">
                        {profile.duelsWon}
                      </p>
                      <p className="text-[11px] text-slate-400">Won</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#08080a] p-3">
                      <p className="font-mono text-xl font-semibold tabular-nums text-white">
                        {profile.achievements.length}
                      </p>
                      <p className="text-[11px] text-slate-400">Badges</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Duels */}
              {myDuels.length > 0 && (
                <div className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6">
                  <h2 className="mb-3 font-display text-base font-semibold text-white">
                    Recent Challenges
                  </h2>
                  <div className="space-y-2">
                    {myDuels.slice(0, 5).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveDuelId(item.id)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-[#08080a] px-3.5 py-2.5 text-left transition-colors hover:border-[#818cf8]/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-white">
                            {item.classLevel} · {item.subject}
                          </p>
                          <p className="text-[11px] capitalize text-slate-400">
                            {item.status} · {item.participantCount}/2 players
                          </p>
                        </div>
                        <span className="ml-2 font-mono text-xs tabular-nums text-[#a5b4fc]">
                          {item.myScore !== null ? `${item.myScore}` : 'Open'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* Loading state for duel */}
        {activeDuelId && loading && (
          <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-white/[0.09] bg-[#0d1326]/95">
            <Loader2 className="h-6 w-6 animate-spin text-[#a5b4fc]" />
          </div>
        )}

        {/* VIEW 2: INVITATION PREVIEW (not yet joined) */}
        {activeDuelId && !loading && duel && !duel.myRole && (
          <div className="mx-auto max-w-xl rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6 sm:p-8">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#a5b4fc]">
              CONAN DUEL Invite
            </p>
            <h1 className="mt-2 font-display text-2xl font-semibold text-white sm:text-3xl">
              {(preview?.createdByName || duel.createdByName)} challenged you!
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {duel.classLevel} · {duel.subject} · {duel.difficulty}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Topic: {duel.chapter} · {duel.questionCount} questions · {duel.timePerQuestionSec}s each
            </p>

            {duel.status === 'expired' ? (
              <div className="mt-6 rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-sm text-amber-100">
                This duel link has expired. Create a fresh challenge to play!
              </div>
            ) : duel.status === 'completed' || !duel.canJoin ? (
              <div className="mt-6 rounded-xl border border-white/10 bg-[#08080a] p-4 text-sm text-slate-300">
                This duel already has both players or is finished.
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Your Display Name {user ? '' : '(Quick Guest Session)'}
                  </span>
                  <input
                    type="text"
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter a nickname"
                    className="conan-dark-input min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#08080a] px-3.5 text-sm text-white outline-none focus:border-[#818cf8]/60"
                  />
                </label>
                <button
                  type="button"
                  disabled={busyAction === 'join'}
                  onClick={() => void handleJoinActiveDuel()}
                  className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f5f7ff] px-6 text-sm font-semibold text-[#050814] hover:bg-[#c7d2fe] disabled:opacity-50"
                >
                  {busyAction === 'join' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>Accept Challenge &amp; Play</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveDuelId(null)}
              className="mt-4 w-full min-h-[40px] cursor-pointer text-xs font-medium text-slate-400 hover:text-white"
            >
              Create your own duel instead
            </button>
          </div>
        )}

        {/* VIEW 3: WAITING / PRE-PLAY HUB (joined, not currently inside timer question) */}
        {activeDuelId &&
          !loading &&
          duel &&
          duel.myRole &&
          duel.status !== 'completed' &&
          !playingMode && (
            <div className="mx-auto max-w-2xl space-y-6">
              <section className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#a5b4fc]">
                      {duel.id}
                    </p>
                    <h1 className="mt-1 font-display text-2xl font-semibold text-white">
                      {duel.classLevel} · {duel.subject}
                    </h1>
                    <p className="mt-1 text-xs text-slate-400">
                      {duel.chapter} · {duel.difficulty} · {duel.questionCount} questions ·{' '}
                      {duel.timePerQuestionSec}s each
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshActiveDuel(duel.id, false)}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs text-slate-300 hover:bg-white/[0.06]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>

                {/* Players status */}
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {[0, 1].map((slot) => {
                    const p = duel.participants[slot];
                    return (
                      <div
                        key={slot}
                        className="rounded-xl border border-white/[0.08] bg-[#08080a] p-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-sm font-medium text-white">
                            <Users className="h-4 w-4 text-[#a5b4fc]" />
                            {p ? p.displayName : 'Waiting for opponent…'}
                          </span>
                          {p?.status === 'completed' && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          )}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">
                          {p
                            ? p.status === 'completed'
                              ? `Finished (${p.answeredCount}/${duel.questionCount} answered)`
                              : `In progress (${p.answeredCount}/${duel.questionCount} answered)`
                            : 'Share your invite link below'}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Actions */}
                {duel.myStatus === 'playing' && duel.status !== 'expired' && (
                  <button
                    type="button"
                    onClick={() => setPlayingMode(true)}
                    className="mt-6 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f5f7ff] px-6 text-sm font-semibold text-[#050814] hover:bg-[#c7d2fe]"
                  >
                    <Play className="h-4 w-4" />
                    <span>
                      {duel.myAnsweredCount > 0
                        ? `Resume Question ${duel.myAnsweredCount + 1}/${duel.questionCount}`
                        : 'Play Your 5 Questions Now'}
                    </span>
                  </button>
                )}

                {duel.myStatus === 'completed' && (
                  <div className="mt-6 rounded-xl border border-[#818cf8]/30 bg-[#6366f1]/[0.07] p-4 text-sm text-[#f5f7ff]">
                    <p className="font-medium">
                      Your turn is locked in: <span className="font-mono tabular-nums">{duel.myScore ?? 0}/{duel.maxScore}</span> ({duel.myCorrectCount ?? 0}/{duel.questionCount} correct).
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Waiting for your opponent to accept and finish. This screen updates automatically.
                    </p>
                  </div>
                )}

                {duel.participants.length < 2 && duel.status !== 'expired' && (
                  <div className="mt-6 border-t border-white/[0.08] pt-5">
                    <p className="mb-3 text-xs font-medium uppercase tracking-[0.12em] text-slate-400">
                      Invite a Friend
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite()}
                        className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-white hover:bg-white/[0.08]"
                      >
                        {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleNativeShare()}
                        className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-white hover:bg-white/[0.08]"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </button>
                      <a
                        href={buildWhatsAppShareUrl(shareInviteMessage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          void recordGrowthEvent({
                            user,
                            event: 'duel_invited',
                            classLevel: duel.classLevel,
                            subject: duel.subject,
                            channel: 'whatsapp',
                            duelId: duel.id,
                          })
                        }
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                      >
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setShareCardMode('invite');
                          setShareCardOpen(true);
                        }}
                        className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#818cf8]/35 bg-[#6366f1]/10 px-3 text-xs font-medium text-[#a5b4fc] hover:bg-[#6366f1]/20"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Card</span>
                      </button>
                    </div>
                  </div>
                )}

                <p className="mt-4 text-xs text-slate-500">{duel.sourceNotice}</p>
              </section>
            </div>
          )}

        {/* VIEW 4: ACTIVE GAMEPLAY */}
        {activeDuelId && !loading && duel && playingMode && currentQuestion && (
          <div className="mx-auto max-w-2xl">
            <div className="mb-4 flex items-center justify-between text-xs text-slate-300">
              <span className="font-mono uppercase tracking-[0.14em] text-[#a5b4fc]">
                Question {currentQuestion.index + 1} / {duel.questionCount}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums ${
                  remainingMs < 6000 ? 'text-rose-400' : 'text-white'
                }`}
              >
                <Clock className="h-4 w-4" />
                {formatSeconds(remainingMs)}
              </span>
            </div>

            {/* Timer bar */}
            <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full transition-[width] duration-100 ${
                  remainingMs < 6000 ? 'bg-rose-500' : 'bg-gradient-to-r from-[#f5f7ff] to-[#a5b4fc]'
                }`}
                style={{ width: `${timerPercent}%` }}
              />
            </div>

            <section className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-6 sm:p-7">
              <p className="text-xs text-slate-400">
                {duel.classLevel} · {duel.subject} · {duel.difficulty}
              </p>
              <h2 className="mt-3 text-lg font-medium leading-relaxed text-white sm:text-xl">
                {currentQuestion.prompt}
              </h2>

              <div className="mt-6 grid gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const chosen = selectedOption === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={busyAction === 'answer'}
                      onClick={() => setSelectedOption(idx)}
                      className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all ${
                        chosen
                          ? 'border-[#818cf8]/70 bg-[#6366f1]/12 text-white'
                          : 'border-white/[0.09] bg-[#08080a] text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs ${
                          chosen
                            ? 'border-[#818cf8] bg-[#a5b4fc] text-[#050814] font-semibold'
                            : 'border-white/15 text-slate-400'
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPlayingMode(false)}
                  className="min-h-[44px] cursor-pointer text-xs font-medium text-slate-400 hover:text-white"
                >
                  Back to room
                </button>
                <button
                  type="button"
                  disabled={selectedOption === null || busyAction === 'answer'}
                  onClick={() => {
                    if (selectedOption !== null) void submitAnswerInternal(selectedOption);
                  }}
                  className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl bg-[#f5f7ff] px-6 text-sm font-semibold text-[#050814] transition-colors hover:bg-[#c7d2fe] disabled:opacity-45"
                >
                  {busyAction === 'answer' && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {currentQuestion.index + 1 === duel.questionCount
                      ? 'Finish Duel'
                      : 'Lock Answer'}
                  </span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* VIEW 5: RESULTS SCREEN */}
        {activeDuelId && !loading && duel && duel.status === 'completed' && (
          <div className="mx-auto max-w-3xl space-y-6">
            <section className="rounded-2xl border border-[#818cf8]/35 bg-[#0d1326]/95 p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.16em] text-[#a5b4fc]">
                    <Trophy className="h-4 w-4" />
                    {duel.result?.isDraw
                      ? 'Exact Draw'
                      : duel.result?.didIWin
                        ? 'Victory'
                        : 'Duel Completed'}
                  </p>
                  <h1 className="mt-2 font-display text-3xl font-semibold text-white">
                    {duel.result?.isDraw
                      ? 'It’s a Tie!'
                      : `${duel.result?.winnerName} Wins!`}
                  </h1>
                  <p className="mt-1 text-xs text-slate-400">
                    {duel.classLevel} · {duel.subject} · Decided by{' '}
                    {(duel.result?.tieBreaker || 'score').replace(/_/g, ' ')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShareCardMode('result');
                      setShareCardOpen(true);
                    }}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#f5f7ff] px-4 text-xs font-semibold text-[#050814] hover:bg-[#c7d2fe]"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Share Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDuelId(null)}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-white hover:bg-white/[0.08]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>New Duel</span>
                  </button>
                </div>
              </div>

              {newlyUnlocked.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#818cf8]/35 bg-[#6366f1]/10 px-4 py-2.5 text-xs text-[#f5f7ff]">
                  Unlocked achievement: <strong>{newlyUnlocked.join(', ')}</strong>
                </div>
              )}

              {/* Score comparison */}
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {duel.participants.map((p) => {
                  const isWinner =
                    !duel.result?.isDraw && duel.result?.winnerRole === p.role;
                  return (
                    <div
                      key={p.role}
                      className={`rounded-xl border p-4 ${
                        isWinner
                          ? 'border-[#818cf8]/50 bg-[#6366f1]/[0.08]'
                          : 'border-white/[0.08] bg-[#08080a]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-base font-semibold text-white">
                          {p.displayName}
                        </span>
                        <span className="font-mono text-2xl font-bold tabular-nums text-white">
                          {p.score ?? 0}
                        </span>
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-slate-400">
                        {p.correctCount ?? 0}/{duel.questionCount} correct ·{' '}
                        {((p.totalTimeMs ?? 0) / 1000).toFixed(1)}s total
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Question-wise review & explanations */}
            <section className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-white">
                Question Breakdown &amp; Explanations
              </h2>
              {duel.questions.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-white">
                      Q{q.index + 1}. {q.prompt}
                    </p>
                    {q.myIsCorrect ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                    )}
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    Correct:{' '}
                    <span className="text-emerald-300">
                      {q.correctIndex !== undefined ? q.options[q.correctIndex] : ''}
                    </span>
                    {q.myPoints ? ` · +${q.myPoints} pts (speed +${q.mySpeedBonus || 0})` : ''}
                  </p>
                  {q.explanation && (
                    <p className="mt-2.5 rounded-lg border border-white/[0.07] bg-[#08080a] p-3 text-xs leading-relaxed text-slate-300">
                      {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={onOpenChat}
                className="cursor-pointer font-medium text-[#a5b4fc] hover:text-white"
              >
                Ask CONAN AI to revise any mistake →
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-300"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Report issue</span>
              </button>
            </div>
          </div>
        )}
        </div>

        <NextChapterButton
          currentChapterId="duel"
          onNavigateNext={() => onOpenMotion()}
        />
      </main>

      {/* Share Card PNG Modal */}
      {duel && (
        <DuelShareCardModal
          open={shareCardOpen}
          onClose={() => setShareCardOpen(false)}
          mode={shareCardMode}
          duel={duel}
          shareUrl={shareUrl}
        />
      )}

      {/* Content Report Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#03050c]/92 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Report Duel Issue"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#0d1326] p-5 text-slate-100">
            <h3 className="font-display text-base font-semibold text-white">Report an Issue</h3>
            <p className="mt-1 text-xs text-slate-400">
              Flag an inaccurate question, inappropriate display name, or technical issue.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="mt-4 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-[#08080a] px-3 text-sm text-white"
            >
              <option>Question accuracy issue</option>
              <option>Inappropriate display name</option>
              <option>Technical glitch</option>
              <option>Other safety concern</option>
            </select>
            <textarea
              rows={3}
              maxLength={320}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional short note…"
              className="conan-dark-input mt-3 w-full rounded-xl border border-white/[0.12] bg-[#08080a] p-3 text-sm text-white outline-none focus:border-[#818cf8]/60"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="min-h-[40px] cursor-pointer rounded-xl border border-white/[0.12] px-4 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'report'}
                onClick={() => void handleSendReport()}
                className="min-h-[40px] cursor-pointer rounded-xl bg-[#f5f7ff] px-4 text-xs font-semibold text-[#050814] hover:bg-[#c7d2fe]"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

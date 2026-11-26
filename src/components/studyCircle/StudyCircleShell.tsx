import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Coins,
  Compass,
  Flame,
  HelpCircle,
  Home,
  LayoutDashboard,
  MailCheck,
  MoreHorizontal,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { computeContributorTier, STARTER_STUDY_GROUPS } from '../../data/studyCircleCatalog';
import { popPendingEconomyBootstrap, resendCurrentUserVerificationEmail } from '../../lib/firebase';
import {
  STUDY_CIRCLE_MODERATION_EVENT,
  type ModerationWarningPayload,
} from '../../lib/profanityModeration';
import {
  ensureCircleProfile,
  fetchCircleLeaderboard,
  fetchFollowingUids,
  fetchStudyGroups,
  fetchUserBookmarks,
  resolveStudentClassLevel,
} from '../../lib/studyCircleApi';
import {
  bootstrapEconomyAccount,
  fetchGuildsApi,
  fetchQuizzesCatalogApi,
  fetchSafetySocialStateApi,
  toggleBlockUserApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleBoard,
  type CircleBookmark,
  type CircleClassLevel,
  type CircleGroup,
  type CirclePost,
  type CircleProfile,
  type GuildRecord,
  type QuizCatalogSummary,
  type SocialSafetyState,
  type StudentEconomyAccount,
  type StudyCircleSection,
  type WalletSummary,
} from '../../types/studyCircle';
import type { StudentProfile } from '../../types/studyverse';
import { ChallengesSection } from './ChallengesSection';
import { CircleAvatar, ContributorTierBadge } from './CircleBadge';
import { CreateComposerModal, type CreateModeTab } from './CreateComposerModal';
import { CreatorDashboardSection } from './CreatorDashboardSection';
import { DiscoverSection } from './DiscoverSection';
import { DoubtArenaSection } from './DoubtArenaSection';
import { FeedSection } from './FeedSection';
import { KnowledgeLibrarySection } from './KnowledgeLibrarySection';
import { LeaderboardSection } from './LeaderboardSection';
import { ProfileSection } from './ProfileSection';
import { StudyGroupsSection } from './StudyGroupsSection';
import { WalletSection } from './WalletSection';

interface StudyCircleShellProps {
  student: StudentProfile | null;
  emailVerified: boolean;
  isAdmin: boolean;
  activeSection: StudyCircleSection;
  onNavigateSection: (section: StudyCircleSection) => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onBackToStudyVerse: () => void;
  onOpenAdminStudyCircle: () => void;
  onRefreshEmailVerification: () => Promise<boolean>;
  onSignOut: () => Promise<void> | void;
}

const NAV_ITEMS: {
  id: StudyCircleSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home Feed', shortLabel: 'Home', icon: Home },
  { id: 'discover', label: 'Explore', shortLabel: 'Explore', icon: Compass },
  { id: 'quizzes', label: 'Quiz Arena', shortLabel: 'Quizzes', icon: Flame },
  { id: 'groups', label: 'Study Circle', shortLabel: 'Groups', icon: Users },
  { id: 'library', label: 'Notes Library', shortLabel: 'Notes', icon: BookOpen },
  { id: 'doubts', label: 'Doubt Arena', shortLabel: 'Doubts', icon: HelpCircle },
  { id: 'leaderboard', label: 'Leaderboards', shortLabel: 'Ranks', icon: Award },
  { id: 'wallet', label: 'Stars Wallet', shortLabel: 'Wallet', icon: Wallet },
  { id: 'creator-dashboard', label: 'Creator Hub', shortLabel: 'Creator', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', shortLabel: 'Profile', icon: User },
];

const SECONDARY_MOBILE_ITEMS = NAV_ITEMS.filter((item) =>
  ['groups', 'library', 'doubts', 'leaderboard', 'wallet', 'creator-dashboard'].includes(item.id),
);

export const StudyCircleShell: React.FC<StudyCircleShellProps> = ({
  student,
  emailVerified,
  isAdmin,
  activeSection,
  onNavigateSection,
  onOpenAuth,
  onBackToStudyVerse,
  onOpenAdminStudyCircle,
  onRefreshEmailVerification,
  onSignOut,
}) => {
  const [circleProfile, setCircleProfile] = useState<CircleProfile | null>(null);
  const [economyAccount, setEconomyAccount] = useState<StudentEconomyAccount | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [activeWorld, setActiveWorld] = useState<CircleClassLevel>('Class 10');

  const [groups, setGroups] = useState<CircleGroup[]>(STARTER_STUDY_GROUPS);
  const [guilds, setGuilds] = useState<GuildRecord[]>([]);
  const [liveQuizzes, setLiveQuizzes] = useState<QuizCatalogSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<CircleProfile[]>([]);
  const [bookmarks, setBookmarks] = useState<CircleBookmark[]>([]);
  const [followingUids, setFollowingUids] = useState<Set<string>>(new Set());
  const [socialState, setSocialState] = useState<SocialSafetyState | null>(null);

  const [inspectProfileUid, setInspectProfileUid] = useState<string | null>(null);
  const [challengeGroupContext, setChallengeGroupContext] = useState<CircleGroup | null>(null);
  const [challengeGuildContext, setChallengeGuildContext] = useState<GuildRecord | null>(null);
  const [initialQuizCode, setInitialQuizCode] = useState<string | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [moderationWarning, setModerationWarning] = useState<ModerationWarningPayload | null>(null);
  const [safetyNotice, setSafetyNotice] = useState<string | null>(null);

  // Unified + Create Composer Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalMode, setCreateModalMode] = useState<CreateModeTab>('text');
  const [quizToShareInModal, setQuizToShareInModal] = useState<QuizCatalogSummary | null>(null);
  const [newlyCreatedPost, setNewlyCreatedPost] = useState<CirclePost | null>(null);

  const [resendingVerification, setResendingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);

  const hydrateUserCircle = useCallback(async () => {
    if (!student?.uid) {
      setCircleProfile(null);
      setEconomyAccount(null);
      setWallet(null);
      setBookmarks([]);
      setFollowingUids(new Set());
      setSocialState(null);
      return;
    }

    const pending = popPendingEconomyBootstrap(student.uid);
    const pendingClass = pending?.classLevel
      ? resolveStudentClassLevel(pending.classLevel)
      : undefined;
    const pendingBoard = pending?.board as CircleBoard | undefined;

    try {
      const [prof, econRes, bms, fol, social] = await Promise.all([
        ensureCircleProfile(
          student,
          pending
            ? {
                username: pending.username,
                classLevel: pendingClass,
                board: pendingBoard,
              }
            : undefined,
        ),
        bootstrapEconomyAccount({
          fullName: pending?.fullName || student.name,
          username: pending?.username,
          classLevel: pendingClass,
          board: pendingBoard,
          ageCategory: pending?.ageCategory || student.ageCategory,
          avatarUrl: student.photoURL,
        }).catch(() => null),
        fetchUserBookmarks(student.uid),
        fetchFollowingUids(student.uid),
        fetchSafetySocialStateApi().catch(() => null),
      ]);

      setCircleProfile(prof);
      if (econRes) {
        setEconomyAccount(econRes.student);
        setWallet(econRes.wallet);
        setActiveWorld(econRes.student.classLevel);
      } else if (prof?.classLevel) {
        setActiveWorld(prof.classLevel);
      }
      setBookmarks(bms);
      setFollowingUids(fol);
      setSocialState(social);
    } catch {
      // Non-fatal fallback
    }
  }, [student]);

  const refreshSharedLists = useCallback(async (force = false) => {
    const [grpRows, lbRows, guildRows, quizRows] = await Promise.all([
      fetchStudyGroups(force),
      fetchCircleLeaderboard(force),
      fetchGuildsApi().catch(() => []),
      fetchQuizzesCatalogApi().catch(() => []),
    ]);
    setGroups(grpRows);
    setLeaderboard(lbRows);
    setGuilds(guildRows);
    setLiveQuizzes(quizRows);
  }, []);

  useEffect(() => {
    void hydrateUserCircle();
  }, [hydrateUserCircle]);

  useEffect(() => {
    void refreshSharedLists(false);
  }, [refreshSharedLists]);

  useEffect(() => {
    const onModerationWarning = (event: Event) => {
      const detail = (event as CustomEvent<ModerationWarningPayload>).detail;
      if (!detail) return;
      setModerationWarning(detail);
      setCircleProfile((prev) =>
        prev
          ? {
              ...prev,
              reputationPoints: detail.newCircleExp,
              warningCount: detail.warningCount,
              contributorTier: computeContributorTier(detail.newCircleExp),
              goldenVerified: detail.newCircleExp >= 700 && prev.goldenVerified,
            }
          : prev,
      );
      void refreshSharedLists(true);
    };
    window.addEventListener(STUDY_CIRCLE_MODERATION_EVENT, onModerationWarning);
    return () => window.removeEventListener(STUDY_CIRCLE_MODERATION_EVENT, onModerationWarning);
  }, [refreshSharedLists]);

  const blockedUids = useMemo(
    () => new Set(socialState?.blockedUids || []),
    [socialState?.blockedUids],
  );

  const visibleLeaderboard = useMemo(
    () => leaderboard.filter((p) => !blockedUids.has(p.uid)),
    [leaderboard, blockedUids],
  );

  const bookmarkedPostIds = useMemo(
    () => new Set(bookmarks.filter((b) => b.targetType === 'post').map((b) => b.targetId)),
    [bookmarks],
  );

  const bookmarkedLibraryIds = useMemo(
    () => new Set(bookmarks.filter((b) => b.targetType === 'library').map((b) => b.targetId)),
    [bookmarks],
  );

  const myGuilds = useMemo(() => {
    if (!student?.uid) return [];
    return guilds.filter((g) => g.members.some((m) => m.uid === student.uid));
  }, [guilds, student?.uid]);

  const worldSpotlightQuiz = useMemo(
    () => liveQuizzes.find((q) => q.classLevel === activeWorld) || liveQuizzes[0] || null,
    [liveQuizzes, activeWorld],
  );

  const worldContributors = useMemo(
    () => visibleLeaderboard.filter((p) => p.classLevel === activeWorld),
    [visibleLeaderboard, activeWorld],
  );

  const worldGuilds = useMemo(
    () => guilds.filter((g) => g.classLevel === activeWorld),
    [guilds, activeWorld],
  );

  const handleOpenUserProfile = (uid: string) => {
    setInspectProfileUid(uid);
    onNavigateSection('profile');
    setMobileMoreOpen(false);
  };

  const handleSectionSelect = (section: StudyCircleSection) => {
    if (section === 'profile') {
      setInspectProfileUid(null);
    }
    if (section !== 'challenges' && section !== 'quizzes') {
      setChallengeGroupContext(null);
      setChallengeGuildContext(null);
    }
    onNavigateSection(section);
    setMobileMoreOpen(false);
  };

  const handleOpenCreateModal = (
    mode: CreateModeTab = 'text',
    quiz?: QuizCatalogSummary | null,
  ) => {
    if (!student?.uid) {
      onOpenAuth('login');
      return;
    }
    setCreateModalMode(mode);
    setQuizToShareInModal(quiz || null);
    setCreateModalOpen(true);
    setMobileMoreOpen(false);
  };

  const handleLaunchQuiz = (quizIdOrCode: string) => {
    setInitialQuizCode(quizIdOrCode);
    onNavigateSection('quizzes');
    setMobileMoreOpen(false);
  };

  const handleToggleBlockUser = async (targetUid: string, targetLabel: string) => {
    if (!student?.uid) {
      onOpenAuth('login');
      return;
    }
    const updatedSocial = await toggleBlockUserApi(targetUid);
    const nowBlocked = updatedSocial.blockedUids.includes(targetUid);
    setSocialState(updatedSocial);
    if (nowBlocked) {
      setFollowingUids((prev) => {
        const next = new Set(prev);
        next.delete(targetUid);
        return next;
      });
    }
    setSafetyNotice(
      nowBlocked
        ? `Blocked ${targetLabel}. Their posts and doubts are now hidden from your Study Circle.`
        : `Unblocked ${targetLabel}.`,
    );
    setTimeout(() => setSafetyNotice(null), 4500);
  };

  const refreshBookmarks = () => {
    if (!student?.uid) return;
    void fetchUserBookmarks(student.uid).then(setBookmarks);
  };

  const refreshFollowing = () => {
    if (!student?.uid) return;
    void fetchFollowingUids(student.uid).then(setFollowingUids);
    void fetchSafetySocialStateApi()
      .then(setSocialState)
      .catch(() => {});
  };

  const handleProfileMutated = () => {
    void hydrateUserCircle();
    void refreshSharedLists(true);
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    setVerificationMsg(null);
    try {
      await resendCurrentUserVerificationEmail();
      setVerificationMsg('Verification link sent! Open your inbox, verify, then click Refresh Status.');
    } catch (err) {
      setVerificationMsg(
        err instanceof Error ? err.message : 'Unable to send verification email right now.',
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const handleRefreshVerification = async () => {
    setCheckingVerification(true);
    setVerificationMsg(null);
    try {
      const ok = await onRefreshEmailVerification();
      if (ok) {
        setVerificationMsg('Email verified! All Study Circle features are unlocked.');
        void hydrateUserCircle();
      } else {
        setVerificationMsg('Email is not verified yet. Please click the verification link in your inbox.');
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const isQuizSection = activeSection === 'quizzes' || activeSection === 'challenges';

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full overflow-x-hidden bg-[#FAFAFA] text-zinc-900 pb-20 md:pb-10">
      {/* Compact Study Circle Header */}
      <div className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-700 text-white shadow-xs">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-zinc-900">
                  Study Circle
                </span>
                <span className="hidden rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 sm:inline-block">
                  Class 8–11 Academic Worlds
                </span>
              </div>
              <p className="truncate text-xs text-zinc-500">
                Connect. Collaborate. Grow Together.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdminStudyCircle}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Panel
              </button>
            )}

            <button
              type="button"
              onClick={onBackToStudyVerse}
              className="hidden rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 sm:inline-flex"
            >
              Class 10 Lectures
            </button>

            {student?.uid ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSectionSelect('wallet')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 tabular-nums"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-600" />
                  <span>{wallet?.totalStars ?? 0} ★</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSectionSelect('profile')}
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-100"
                >
                  <CircleAvatar
                    name={circleProfile?.displayName || student.name}
                    avatarUrl={circleProfile?.avatarUrl || student.photoURL}
                    size="sm"
                    goldenVerified={circleProfile?.goldenVerified}
                  />
                  <span className="hidden sm:inline tabular-nums">
                    {circleProfile?.reputationPoints ?? 0} EXP
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800 whitespace-nowrap"
              >
                Sign In to Join
              </button>
            )}
          </div>
        </div>

        {/* 4 Independent Class Worlds Bar */}
        <div className="border-t border-zinc-100 bg-zinc-50/70">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 overflow-x-auto px-4 py-2 sm:px-6">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Class World:
              </span>
              {CIRCLE_CLASS_WORLDS.map((world) => {
                const isActive = activeWorld === world;
                const isHomeClass =
                  (economyAccount?.classLevel || circleProfile?.classLevel) === world;
                return (
                  <button
                    key={world}
                    type="button"
                    onClick={() => setActiveWorld(world)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition whitespace-nowrap ${
                      isActive
                        ? 'bg-zinc-900 text-white shadow-xs'
                        : 'border border-zinc-200 bg-white text-zinc-700 hover:border-violet-300'
                    }`}
                  >
                    <span>{world} World</span>
                    {isHomeClass && (
                      <span
                        className={`rounded px-1 py-0.2 text-[9px] font-bold uppercase ${
                          isActive
                            ? 'bg-violet-500 text-white'
                            : 'bg-violet-100 text-violet-800'
                        }`}
                      >
                        Home
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {economyAccount && (
              <span className="hidden whitespace-nowrap text-[11px] text-zinc-500 lg:inline">
                Registered: <strong className="text-zinc-800">{economyAccount.classLevel}</strong> ·{' '}
                {economyAccount.board}
              </span>
            )}
          </div>
        </div>

        {/* Compact Mobile Secondary Sections Strip */}
        <div className="border-t border-zinc-100 bg-white md:hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2">
            {SECONDARY_MOBILE_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSectionSelect(id)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                    active
                      ? 'border-violet-700 bg-violet-50 text-violet-800'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{shortLabel}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMoreOpen(true)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 whitespace-nowrap"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
              <span>All</span>
            </button>
          </div>
        </div>
      </div>

      {/* Safety Notice Banner */}
      {safetyNotice && (
        <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-900">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span>{safetyNotice}</span>
            <button
              type="button"
              onClick={() => setSafetyNotice(null)}
              className="text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Email Verification Prompt Banner */}
      {student?.uid && !emailVerified && (
        <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MailCheck className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Please verify your email ({student.email || 'registered address'}) to unlock UPI Stars checkout, Guild creation, Notes upload, and Creator payouts.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={resendingVerification}
                onClick={() => void handleResendVerification()}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                {resendingVerification ? 'Sending...' : 'Resend Link'}
              </button>
              <button
                type="button"
                disabled={checkingVerification}
                onClick={() => void handleRefreshVerification()}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                <RefreshCw className={`h-3 w-3 ${checkingVerification ? 'animate-spin' : ''}`} />
                Refresh Status
              </button>
            </div>
          </div>
          {verificationMsg && (
            <p className="mx-auto mt-1 max-w-7xl text-[11px] font-semibold text-amber-900">
              {verificationMsg}
            </p>
          )}
        </div>
      )}

      {/* Main 3-Zone Instagram-Inspired Academic Workspace */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-3 pt-5 sm:px-6 md:grid-cols-[224px_minmax(0,1fr)] xl:grid-cols-[224px_minmax(0,1fr)_288px]">
        {/* Left Navigation Sidebar (Tablet + Desktop) */}
        <aside className="hidden md:block">
          <nav
            aria-label="Study Circle sections"
            className="sticky top-20 space-y-1.5 rounded-2xl border border-zinc-200 bg-white p-2.5 shadow-xs"
          >
            <button
              type="button"
              onClick={() => handleOpenCreateModal('text')}
              className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-3 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-violet-800"
            >
              <Plus className="h-4 w-4" />
              <span>Create Post / Note</span>
            </button>

            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = id === 'quizzes' ? isQuizSection : activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSectionSelect(id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-zinc-900 text-white shadow-xs'
                      : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Center Main Content Area */}
        <main className="min-w-0">
          {activeSection === 'home' && (
            <FeedSection
              activeWorld={activeWorld}
              currentProfile={circleProfile}
              followingUids={followingUids}
              blockedUids={blockedUids}
              bookmarkedPostIds={bookmarkedPostIds}
              newlyCreatedPost={newlyCreatedPost}
              onRequireAuth={() => onOpenAuth('login')}
              onProfileMutated={handleProfileMutated}
              onBookmarksChanged={refreshBookmarks}
              onFollowingChanged={refreshFollowing}
              onBlockUser={handleToggleBlockUser}
              onOpenUserProfile={handleOpenUserProfile}
              onOpenCreateModal={(mode) => handleOpenCreateModal(mode)}
              onLaunchQuiz={handleLaunchQuiz}
              onNavigateSection={handleSectionSelect}
            />
          )}

          {activeSection === 'discover' && (
            <DiscoverSection
              activeWorld={activeWorld}
              currentProfile={circleProfile}
              groups={groups}
              contributors={visibleLeaderboard}
              followingUids={followingUids}
              blockedUids={blockedUids}
              onNavigateSection={handleSectionSelect}
              onOpenUserProfile={handleOpenUserProfile}
              onFollowingChanged={refreshFollowing}
              onRequireAuth={() => onOpenAuth('login')}
              onLaunchQuiz={handleLaunchQuiz}
            />
          )}

          {activeSection === 'doubts' && (
            <DoubtArenaSection
              activeWorld={activeWorld}
              currentProfile={circleProfile}
              blockedUids={blockedUids}
              onRequireAuth={() => onOpenAuth('login')}
              onProfileMutated={handleProfileMutated}
              onOpenUserProfile={handleOpenUserProfile}
            />
          )}

          {activeSection === 'groups' && (
            <StudyGroupsSection
              activeWorld={activeWorld}
              currentProfile={circleProfile}
              emailVerified={emailVerified}
              groups={groups}
              guilds={guilds}
              wallet={wallet}
              blockedUids={blockedUids}
              onGroupsChanged={() => void refreshSharedLists(true)}
              onGuildsChanged={() => void refreshSharedLists(true)}
              onWalletUpdated={(w) => setWallet(w)}
              onProfileMutated={handleProfileMutated}
              onRequireAuth={() => onOpenAuth('login')}
              onOpenChallenges={(grp, guild) => {
                setChallengeGroupContext(grp);
                setChallengeGuildContext(guild || null);
                onNavigateSection('quizzes');
              }}
              onOpenUserProfile={handleOpenUserProfile}
            />
          )}

          {activeSection === 'library' && (
            <KnowledgeLibrarySection
              activeWorld={activeWorld}
              currentProfile={circleProfile}
              emailVerified={emailVerified}
              wallet={wallet}
              bookmarkedLibraryIds={bookmarkedLibraryIds}
              onRequireAuth={() => onOpenAuth('login')}
              onProfileMutated={handleProfileMutated}
              onWalletUpdated={(w) => setWallet(w)}
              onBookmarksChanged={refreshBookmarks}
              onOpenUserProfile={handleOpenUserProfile}
              onOpenWallet={() => handleSectionSelect('wallet')}
            />
          )}

          {isQuizSection && (
            <ChallengesSection
              activeWorld={activeWorld}
              currentProfile={circleProfile}
              activeGroupContext={challengeGroupContext}
              activeGuildContext={challengeGuildContext}
              initialQuizCode={initialQuizCode}
              myGuilds={myGuilds}
              onRequireAuth={() => onOpenAuth('login')}
              onProfileMutated={handleProfileMutated}
              onGroupsChanged={() => void refreshSharedLists(true)}
              onGuildsChanged={() => void refreshSharedLists(true)}
              onShareQuizToFeed={(quiz) => handleOpenCreateModal('quiz_share', quiz)}
              onClearInitialQuizCode={() => setInitialQuizCode(null)}
            />
          )}

          {activeSection === 'leaderboard' && (
            <LeaderboardSection
              activeWorld={activeWorld}
              contributors={visibleLeaderboard}
              groups={groups}
              guilds={guilds}
              currentUid={circleProfile?.uid}
              onOpenUserProfile={handleOpenUserProfile}
              onNavigateSection={handleSectionSelect}
            />
          )}

          {activeSection === 'wallet' && (
            <WalletSection
              isSignedIn={Boolean(student?.uid)}
              emailVerified={emailVerified}
              economyAccount={economyAccount}
              wallet={wallet}
              onWalletUpdated={(w) => setWallet(w)}
              onRequireAuth={() => onOpenAuth('login')}
              onNavigateCreatorDashboard={() => handleSectionSelect('creator-dashboard')}
            />
          )}

          {activeSection === 'creator-dashboard' && (
            <CreatorDashboardSection
              isSignedIn={Boolean(student?.uid)}
              emailVerified={emailVerified}
              economyAccount={economyAccount}
              onWalletUpdated={(w) => setWallet(w)}
              onRequireAuth={() => onOpenAuth('login')}
              onOpenMarketplace={() => handleSectionSelect('library')}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileSection
              viewerProfile={circleProfile}
              economyAccount={economyAccount}
              wallet={wallet}
              emailVerified={emailVerified}
              targetUid={inspectProfileUid}
              bookmarks={bookmarks}
              followingUids={followingUids}
              blockedUids={blockedUids}
              blockedUsers={socialState?.blockedUsers || []}
              newlyCreatedPost={newlyCreatedPost}
              onBackToOwnProfile={() => setInspectProfileUid(null)}
              onProfileUpdated={(updated) => {
                setCircleProfile(updated);
                void refreshSharedLists(true);
              }}
              onEconomyUpdated={(nextAcct, nextWallet) => {
                setEconomyAccount(nextAcct);
                setWallet(nextWallet);
              }}
              onWalletUpdated={(w) => setWallet(w)}
              onFollowingChanged={refreshFollowing}
              onBlockUser={handleToggleBlockUser}
              onOpenUserProfile={handleOpenUserProfile}
              onLaunchQuiz={handleLaunchQuiz}
              onOpenCreateModal={(mode) => handleOpenCreateModal(mode)}
              onNavigateSection={handleSectionSelect}
              onRequireAuth={() => onOpenAuth('login')}
              onSignOut={onSignOut}
            />
          )}
        </main>

        {/* Right Discovery & Safety Rail (Desktop xl+) */}
        <aside className="hidden xl:block">
          <div className="sticky top-20 space-y-4">
            {/* Reputation & Wallet Card */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
              {circleProfile ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-500">
                      {circleProfile.classLevel} Standing
                    </span>
                    <ContributorTierBadge
                      tier={circleProfile.contributorTier}
                      goldenVerified={circleProfile.goldenVerified}
                    />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <p className="text-2xl font-bold text-zinc-900 tabular-nums">
                      {circleProfile.reputationPoints}{' '}
                      <span className="text-xs font-medium text-zinc-500">EXP</span>
                    </p>
                    <p className="text-sm font-bold text-amber-700 tabular-nums">
                      {wallet?.totalStars ?? 0} ★
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    ₹{wallet?.rewardBalanceInr ?? 0} Creator INR · {myGuilds.length} guild(s)
                  </p>
                  {(circleProfile.warningCount ?? 0) > 0 && (
                    <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                      <AlertTriangle className="h-3 w-3" />
                      {circleProfile.warningCount} language warning{circleProfile.warningCount === 1 ? '' : 's'}
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSectionSelect('wallet')}
                      className="rounded-xl border border-amber-200 bg-amber-50 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Stars Wallet
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSectionSelect('creator-dashboard')}
                      className="rounded-xl border border-zinc-200 bg-zinc-50 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
                    >
                      Creator Hub
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                    <ShieldCheck className="h-4 w-4 text-violet-700" />
                    Study Circle Worlds
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                    Sign in for Class 8–11 academic worlds, free Guilds, Stars Wallet, and Quiz Arena challenges.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="mt-3 w-full rounded-xl bg-violet-700 py-2 text-xs font-semibold text-white hover:bg-violet-800"
                  >
                    Create Student Account
                  </button>
                </>
              )}
            </div>

            {/* Minor Safeguards Summary */}
            {economyAccount?.ageCategory === 'under_18' && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3.5 text-xs text-violet-950">
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="h-4 w-4 text-violet-700" />
                  Student Minor Safeguards
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-violet-900">
                  Private 1:1 DMs are disabled. Comments and posts are moderated.{' '}
                  <a href="/parental-consent" className="font-semibold underline">
                    Parental Consent Portal
                  </a>
                </p>
              </div>
            )}

            {/* Active Guilds in World */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  {activeWorld} Guilds
                </h2>
                <button
                  type="button"
                  onClick={() => handleSectionSelect('groups')}
                  className="text-xs font-semibold text-violet-700 hover:underline"
                >
                  See all
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {worldGuilds.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No guilds in {activeWorld} yet. Launch one free!
                  </p>
                ) : (
                  worldGuilds.slice(0, 3).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleSectionSelect('groups')}
                      className="block w-full rounded-xl border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-left hover:border-violet-200 hover:bg-violet-50/40"
                    >
                      <p className="truncate text-xs font-bold text-zinc-900">{g.name}</p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {g.members.length}/{g.maxMembers} members · {g.weeklyQuizPoints} weekly pts
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Server-Graded Quiz Spotlight */}
            {worldSpotlightQuiz && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Flame className="h-4 w-4 text-amber-600" />
                    {worldSpotlightQuiz.classLevel} Quiz Arena
                  </span>
                  <span className="font-mono text-[10px]">{worldSpotlightQuiz.shareCode}</span>
                </div>
                <p className="mt-1 text-sm font-bold text-zinc-900">
                  {worldSpotlightQuiz.title}
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  {worldSpotlightQuiz.subject} · {worldSpotlightQuiz.durationMinutes} min ·{' '}
                  {worldSpotlightQuiz.questionCount} Qs
                </p>
                <button
                  type="button"
                  onClick={() => handleLaunchQuiz(worldSpotlightQuiz.shareCode || worldSpotlightQuiz.id)}
                  className="mt-3 w-full rounded-xl bg-zinc-900 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  Open Quiz Arena
                </button>
              </div>
            )}

            {/* Top Peer Contributors */}
            {worldContributors.length > 0 && (
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Top in {activeWorld}
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleSectionSelect('leaderboard')}
                    className="text-xs font-semibold text-violet-700 hover:underline"
                  >
                    Ranks
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {worldContributors.slice(0, 4).map((peer) => (
                    <button
                      key={peer.uid}
                      type="button"
                      onClick={() => handleOpenUserProfile(peer.uid)}
                      className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left hover:bg-zinc-50"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <CircleAvatar
                          name={peer.displayName}
                          avatarUrl={peer.avatarUrl}
                          size="sm"
                          goldenVerified={peer.goldenVerified}
                        />
                        <span className="truncate text-xs font-semibold text-zinc-800">
                          {peer.displayName}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-zinc-900 tabular-nums">
                        {peer.reputationPoints}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile All-Sections Drawer */}
      {mobileMoreOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-zinc-950/40 md:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-zinc-200 bg-white p-4 pb-20 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-zinc-900">Study Circle Sections</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="rounded-lg p-1 text-zinc-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSectionSelect(id)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    (id === 'quizzes' ? isQuizSection : activeSection === id)
                      ? 'border-violet-700 bg-violet-50 text-violet-800'
                      : 'border-zinc-200 bg-white text-zinc-700'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Instagram-style 5-Slot Mobile Bottom Navigation: Home · Explore · + Create · Quizzes · Profile */}
      <nav
        aria-label="Mobile Study Circle navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-5 border-t border-zinc-200 bg-white/95 backdrop-blur-sm md:hidden"
      >
        <button
          type="button"
          onClick={() => handleSectionSelect('home')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeSection === 'home' ? 'text-violet-700' : 'text-zinc-500'
          }`}
        >
          <Home className="h-4 w-4" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => handleSectionSelect('discover')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeSection === 'discover' ? 'text-violet-700' : 'text-zinc-500'
          }`}
        >
          <Compass className="h-4 w-4" />
          <span>Explore</span>
        </button>

        <button
          type="button"
          aria-label="Create post, note, or quiz share"
          onClick={() => handleOpenCreateModal('text')}
          className="flex min-h-[44px] items-center justify-center"
        >
          <span className="flex h-9 w-11 items-center justify-center rounded-xl bg-violet-700 text-white shadow-xs">
            <Plus className="h-5 w-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSectionSelect('quizzes')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            isQuizSection ? 'text-violet-700' : 'text-zinc-500'
          }`}
        >
          <Flame className="h-4 w-4" />
          <span>Quizzes</span>
        </button>

        <button
          type="button"
          onClick={() => handleSectionSelect('profile')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeSection === 'profile' ? 'text-violet-700' : 'text-zinc-500'
          }`}
        >
          <User className="h-4 w-4" />
          <span>Profile</span>
        </button>
      </nav>

      {/* Unified + Create Modal */}
      <CreateComposerModal
        isOpen={createModalOpen}
        initialMode={createModalMode}
        initialQuizToShare={quizToShareInModal}
        activeWorld={activeWorld}
        currentProfile={circleProfile}
        emailVerified={emailVerified}
        onClose={() => {
          setCreateModalOpen(false);
          setQuizToShareInModal(null);
        }}
        onRequireAuth={() => onOpenAuth('login')}
        onPostCreated={(createdPost) => {
          setNewlyCreatedPost(createdPost);
          setActiveWorld(createdPost.classLevel);
          onNavigateSection('home');
          handleProfileMutated();
        }}
        onNoteUploaded={() => {
          handleProfileMutated();
        }}
      />

      {/* Community Code of Conduct Reminder & Moderation Warning Dialog */}
      {moderationWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="sc-moderation-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                  Warning · -{moderationWarning.deductedExp} EXP Deducted
                </span>
                <h2
                  id="sc-moderation-title"
                  className="mt-2 text-lg font-bold tracking-tight text-zinc-900"
                >
                  Inappropriate Language Not Allowed
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                  Study Circle strictly prohibits Hindi and English slang, abuses, or offensive words. Your submission was blocked and{' '}
                  <strong className="text-rose-700">-{moderationWarning.deductedExp} EXP</strong> has been deducted from your account.
                </p>

                <div className="mt-3 space-y-1 rounded-xl border border-rose-100 bg-rose-50/70 p-3 text-xs text-rose-900">
                  <p>
                    <span className="font-semibold">Detected ({moderationWarning.category}):</span>{' '}
                    <span className="font-mono">{moderationWarning.maskedTerms.join(', ')}</span>
                  </p>
                  <p>
                    <span className="font-semibold">Updated Circle EXP:</span>{' '}
                    <span className="font-bold tabular-nums">{moderationWarning.newCircleExp} EXP</span>
                    {' · '}
                    <span>Total Warnings: {moderationWarning.warningCount}</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setModerationWarning(null)}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                I Understand &amp; Will Keep It Respectful
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyCircleShell;

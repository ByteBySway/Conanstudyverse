import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Ban,
  Bookmark,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Edit3,
  FileText,
  Flame,
  Grid,
  Heart,
  Loader2,
  LogOut,
  MessageSquare,
  PenSquare,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  CIRCLE_SUBJECTS,
  GOLDEN_VERIFICATION_THRESHOLDS,
  getAccountAgeDays,
  isGoldenVerificationEligible,
} from '../../data/studyCircleCatalog';
import {
  claimGoldenVerification,
  fetchCirclePostsPage,
  fetchCircleProfile,
  formatCircleDate,
  toggleFollowPeer,
  updateCircleProfileDetails,
} from '../../lib/studyCircleApi';
import {
  customiseEconomyProfile,
  exportAndDeleteEconomyDataApi,
  fetchPublicSocialGraphApi,
  logoutFromAllDevicesApi,
  submitReportOrAppealApi,
  syncFollowSocialApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_BOARDS,
  CIRCLE_CLASS_WORLDS,
  ECONOMY_PRICING,
  formatStudyVerseId,
  type CircleBoard,
  type CircleBookmark,
  type CircleClassLevel,
  type CirclePost,
  type CircleProfile,
  type PublicMiniUser,
  type PublicProfileSocialSummary,
  type StudentEconomyAccount,
  type StudyCircleSection,
  type WalletSummary,
} from '../../types/studyCircle';
import { CircleAvatar, ContributorTierBadge } from './CircleBadge';
import type { CreateModeTab } from './CreateComposerModal';

const YOUTUBE_URL_RE = /(?:youtube\.com|youtu\.be)/i;

interface ProfileSectionProps {
  viewerProfile: CircleProfile | null;
  economyAccount: StudentEconomyAccount | null;
  wallet: WalletSummary | null;
  emailVerified: boolean;
  targetUid: string | null;
  bookmarks: CircleBookmark[];
  followingUids: Set<string>;
  blockedUids?: Set<string>;
  blockedUsers?: PublicMiniUser[];
  newlyCreatedPost?: CirclePost | null;
  onBackToOwnProfile: () => void;
  onProfileUpdated: (updated: CircleProfile) => void;
  onEconomyUpdated: (student: StudentEconomyAccount, wallet: WalletSummary) => void;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onFollowingChanged: () => void;
  onBlockUser?: (targetUid: string, targetLabel: string) => Promise<void>;
  onOpenUserProfile?: (uid: string) => void;
  onLaunchQuiz?: (quizIdOrCode: string) => void;
  onOpenCreateModal?: (mode?: CreateModeTab) => void;
  onNavigateSection: (sec: StudyCircleSection) => void;
  onRequireAuth: () => void;
  onSignOut: () => Promise<void> | void;
}

export const ProfileSection: React.FC<ProfileSectionProps> = ({
  viewerProfile,
  economyAccount,
  wallet,
  targetUid,
  bookmarks,
  followingUids,
  blockedUids,
  blockedUsers = [],
  newlyCreatedPost = null,
  onBackToOwnProfile,
  onProfileUpdated,
  onEconomyUpdated,
  onFollowingChanged,
  onBlockUser,
  onOpenUserProfile,
  onLaunchQuiz,
  onOpenCreateModal,
  onNavigateSection,
  onRequireAuth,
  onSignOut,
}) => {
  const viewingOwn = !targetUid || targetUid === viewerProfile?.uid;
  const [profile, setProfile] = useState<CircleProfile | null>(
    viewingOwn ? viewerProfile : null,
  );
  const [loading, setLoading] = useState(!viewingOwn);

  // Profile Tabs: Posts / Saved / Achievements & Badges
  const [activeTab, setActiveTab] = useState<'posts' | 'saved' | 'badges'>('posts');

  // Authored Posts with cursor pagination
  const [userPosts, setUserPosts] = useState<CirclePost[]>([]);
  const [postsCursor, setPostsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [postsHasMore, setPostsHasMore] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);

  // Social Graph (Followers / Following / StudyVerse ID)
  const [socialGraph, setSocialGraph] = useState<PublicProfileSocialSummary | null>(null);
  const [socialModalTab, setSocialModalTab] = useState<'followers' | 'following' | null>(null);
  const [copiedSvId, setCopiedSvId] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  // Edit & Live Preview state
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [classLevel, setClassLevel] = useState<CircleClassLevel>('Class 10');
  const [board, setBoard] = useState<CircleBoard>('CBSE');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [verifyingGolden, setVerifyingGolden] = useState(false);

  // Security & DPDP & Appeals
  const [appealText, setAppealText] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [processingSecurity, setProcessingSecurity] = useState(false);

  useEffect(() => {
    setSocialModalTab(null);
    setActiveTab('posts');
    setEditing(false);
    setStatusMsg(null);
    setSaveError(null);
    if (viewingOwn) {
      setProfile(viewerProfile);
      setLoading(false);
      return;
    }
    if (!targetUid) return;
    let cancelled = false;
    setLoading(true);
    void fetchCircleProfile(targetUid)
      .then((res) => {
        if (!cancelled) setProfile(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewingOwn, targetUid, viewerProfile]);

  const loadSocialGraph = useCallback(async (uid: string) => {
    try {
      const summary = await fetchPublicSocialGraphApi(uid);
      setSocialGraph(summary);
    } catch {
      setSocialGraph(null);
    }
  }, []);

  const loadUserPosts = useCallback(async (uid: string) => {
    setLoadingPosts(true);
    try {
      const page = await fetchCirclePostsPage({
        authorUid: uid,
        sort: 'latest',
        pageSize: 12,
      });
      const withNewest =
        newlyCreatedPost &&
        newlyCreatedPost.authorUid === uid &&
        !page.items.some((p) => p.id === newlyCreatedPost.id)
          ? [newlyCreatedPost, ...page.items]
          : page.items;
      setUserPosts(withNewest);
      setPostsCursor(page.lastDoc);
      setPostsHasMore(page.hasMore);
    } finally {
      setLoadingPosts(false);
    }
  }, [newlyCreatedPost]);

  useEffect(() => {
    if (!profile?.uid) return;
    void loadSocialGraph(profile.uid);
    void loadUserPosts(profile.uid);
  }, [profile?.uid, loadSocialGraph, loadUserPosts]);

  useEffect(() => {
    if (!newlyCreatedPost || !profile?.uid) return;
    if (newlyCreatedPost.authorUid !== profile.uid) return;
    setUserPosts((prev) => {
      if (prev.some((p) => p.id === newlyCreatedPost.id)) return prev;
      return [newlyCreatedPost, ...prev];
    });
  }, [newlyCreatedPost, profile?.uid]);

  const handleLoadMorePosts = async () => {
    if (!profile?.uid || !postsCursor || !postsHasMore || loadingMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const page = await fetchCirclePostsPage({
        authorUid: profile.uid,
        sort: 'latest',
        pageSize: 12,
        cursor: postsCursor,
      });
      setUserPosts((prev) => [...prev, ...page.items]);
      setPostsCursor(page.lastDoc);
      setPostsHasMore(page.hasMore);
    } finally {
      setLoadingMorePosts(false);
    }
  };

  const startEdit = () => {
    if (!profile) return;
    setUsername(profile.username);
    setDisplayName(economyAccount?.displayName || profile.displayName);
    setAvatarUrl(economyAccount?.avatarUrl || profile.avatarUrl || '');
    setClassLevel(economyAccount?.classLevel || profile.classLevel);
    setBoard(economyAccount?.board || profile.board || 'CBSE');
    setBio(profile.bio);
    setInterests(profile.interests);
    setSaveError(null);
    setStatusMsg(null);
    setEditing(true);
  };

  const nameCost =
    economyAccount && displayName.trim() !== economyAccount.displayName
      ? economyAccount.nameChangeCount === 0
        ? 0
        : ECONOMY_PRICING.profileNameChangeStars
      : 0;
  const avatarCost =
    economyAccount && avatarUrl.trim() !== (economyAccount.avatarUrl || '')
      ? economyAccount.avatarChangeCount === 0
        ? 0
        : ECONOMY_PRICING.profileAvatarChangeStars
      : 0;
  const totalCustomiseCost = nameCost + avatarCost;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (YOUTUBE_URL_RE.test(bio) || YOUTUBE_URL_RE.test(displayName)) {
      setSaveError('YouTube links are not allowed in Study Circle profiles.');
      return;
    }
    setSaveError(null);
    setSaving(true);
    try {
      let starsCharged = 0;
      if (economyAccount) {
        const econRes = await customiseEconomyProfile({
          displayName:
            displayName.trim() !== economyAccount.displayName ? displayName.trim() : undefined,
          avatarUrl:
            avatarUrl.trim() !== (economyAccount.avatarUrl || '') ? avatarUrl.trim() : undefined,
          classLevel,
          board,
        });
        starsCharged = econRes.starsCharged;
        onEconomyUpdated(econRes.student, econRes.wallet);
      }

      const updated = await updateCircleProfileDetails({
        uid: profile.uid,
        username,
        displayName,
        avatarUrl,
        classLevel,
        board,
        bio,
        interests,
      });
      setProfile(updated);
      onProfileUpdated(updated);
      setEditing(false);
      setStatusMsg(
        starsCharged > 0
          ? `Profile updated! ${starsCharged} Stars charged for customisation.`
          : 'Profile updated successfully.',
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleActivateGolden = async () => {
    if (!profile) return;
    setVerifyingGolden(true);
    try {
      const updated = await claimGoldenVerification(profile);
      setProfile(updated);
      onProfileUpdated(updated);
    } finally {
      setVerifyingGolden(false);
    }
  };

  const handleFollowToggle = async () => {
    if (!viewerProfile || !profile) {
      onRequireAuth();
      return;
    }
    if (followBusy) return;
    setFollowBusy(true);
    const currentlyFollowing = followingUids.has(profile.uid);
    try {
      await toggleFollowPeer({
        myUid: viewerProfile.uid,
        targetProfile: profile,
        currentlyFollowing,
      });
      await syncFollowSocialApi(profile.uid, !currentlyFollowing).catch(() => {});
      onFollowingChanged();
      await loadSocialGraph(profile.uid);
    } finally {
      setFollowBusy(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!viewerProfile || !profile || !onBlockUser) {
      onRequireAuth();
      return;
    }
    setBlockBusy(true);
    try {
      await onBlockUser(profile.uid, profile.displayName || profile.username);
      await loadSocialGraph(profile.uid);
    } finally {
      setBlockBusy(false);
    }
  };

  const handleCopySvId = async (svId: string) => {
    try {
      await navigator.clipboard.writeText(svId);
      setCopiedSvId(true);
      setTimeout(() => setCopiedSvId(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || appealText.trim().length < 5) return;
    setSubmittingAppeal(true);
    try {
      await submitReportOrAppealApi({
        type: 'suspension_appeal',
        targetType: 'student',
        targetId: profile.uid,
        reason: appealText.trim(),
      });
      setAppealText('');
      setStatusMsg('Appeal submitted for Admin review.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to submit appeal.');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setProcessingSecurity(true);
    try {
      await logoutFromAllDevicesApi();
      await onSignOut();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not revoke sessions.');
    } finally {
      setProcessingSecurity(false);
    }
  };

  const handleExportAndDeleteEconomy = async () => {
    setProcessingSecurity(true);
    try {
      const res = await exportAndDeleteEconomyDataApi();
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `studyverse-circle-export-${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setConfirmDeleteOpen(false);
      await onSignOut();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to export & delete account.');
    } finally {
      setProcessingSecurity(false);
    }
  };

  if (loading) {
    return <div className="h-56 animate-pulse rounded-2xl border border-zinc-200 bg-white" />;
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
        <h1 className="text-lg font-bold text-zinc-900">Your Study Circle Profile</h1>
        <p className="mt-1 text-xs text-zinc-500">
          Sign in to track your StudyVerse ID, Posts, Followers, Saved Posts, Class World badges, and Stars Wallet.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-4 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
        >
          Sign In to Study Circle
        </button>
      </div>
    );
  }

  const accountDays = getAccountAgeDays(profile.accountCreatedIso);
  const eligibleGolden = isGoldenVerificationEligible(profile);
  const isFollowing = followingUids.has(profile.uid);
  const isBlocked = Boolean(blockedUids?.has(profile.uid));
  const studyVerseId = socialGraph?.studyVerseId || formatStudyVerseId(profile.uid);
  const postsDisplayCount = Math.max(profile.postsCount || 0, userPosts.length);
  const followersCount = socialGraph?.followersCount ?? 0;
  const followingCount = socialGraph?.followingCount ?? (viewingOwn ? followingUids.size : 0);

  const showAppealPanel =
    viewingOwn && economyAccount && economyAccount.moderationStatus !== 'active';

  const milestoneBadges = [
    {
      id: 'first-post',
      title: 'Academic Voice',
      desc: 'Published at least 1 study post, summary, or quiz share',
      earned: postsDisplayCount >= 1,
      progress: `${Math.min(postsDisplayCount, 1)}/1`,
    },
    {
      id: 'doubt-helper',
      title: 'Doubt Solver',
      desc: 'Helped peers solve 5+ chapter doubts',
      earned: profile.questionsSolved >= 5,
      progress: `${profile.questionsSolved}/5`,
    },
    {
      id: 'note-creator',
      title: 'Notes Publisher',
      desc: 'Uploaded 3+ study notes or revision PDFs',
      earned: profile.notesUploaded >= 3,
      progress: `${profile.notesUploaded}/3`,
    },
    {
      id: 'golden-scholar',
      title: 'Golden Scholar',
      desc: '700+ Circle EXP and Golden Verification active',
      earned: profile.goldenVerified,
      progress: `${profile.reputationPoints}/700 EXP`,
    },
  ];

  return (
    <div className="space-y-4">
      {!viewingOwn && (
        <button
          type="button"
          onClick={onBackToOwnProfile}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Profile
        </button>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          {statusMsg}
        </div>
      )}

      {!viewingOwn && isBlocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Ban className="h-4 w-4 text-rose-600" />
            You blocked @{profile.username}. Their posts and doubts are hidden from your feed.
          </span>
          {onBlockUser && (
            <button
              type="button"
              disabled={blockBusy}
              onClick={() => void handleBlockToggle()}
              className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-800 hover:bg-rose-100"
            >
              {blockBusy ? 'Updating...' : 'Unblock'}
            </button>
          )}
        </div>
      )}

      {/* Instagram-inspired Profile Header */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <CircleAvatar
              name={profile.displayName}
              avatarUrl={profile.avatarUrl}
              size="lg"
              goldenVerified={profile.goldenVerified}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-zinc-900">
                  {profile.displayName}
                </h1>
                <ContributorTierBadge
                  tier={profile.contributorTier}
                  goldenVerified={profile.goldenVerified}
                />
                {(economyAccount?.creatorOfTheWeekCount ?? 0) > 0 && viewingOwn && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                    <Sparkles className="h-3 w-3 text-amber-600" />
                    Creator of the Week ×{economyAccount?.creatorOfTheWeekCount}
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                <span className="font-medium text-zinc-700">@{profile.username}</span>
                <span>·</span>
                <span>{profile.classLevel}</span>
                <span>·</span>
                <span>{profile.board || economyAccount?.board || 'CBSE'}</span>
                <span>·</span>
                <span>{accountDays}d member</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => void handleCopySvId(studyVerseId)}
                  title="Copy StudyVerse ID"
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  <span>ID: {studyVerseId}</span>
                  {copiedSvId ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3 text-zinc-400" />
                  )}
                </button>
              </div>

              {profile.bio && (
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-700">{profile.bio}</p>
              )}

              {profile.interests.length > 0 && (
                <p className="mt-2 text-xs font-medium text-zinc-500">
                  Interests:{' '}
                  <span className="text-zinc-700">{profile.interests.join(' · ')}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2">
            {viewingOwn ? (
              <>
                {onOpenCreateModal && (
                  <button
                    type="button"
                    onClick={() => onOpenCreateModal('text')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800 whitespace-nowrap"
                  >
                    <PenSquare className="h-3.5 w-3.5" />
                    New Post
                  </button>
                )}
                <button
                  type="button"
                  onClick={startEdit}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 whitespace-nowrap"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Profile
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={followBusy || isBlocked}
                  onClick={() => void handleFollowToggle()}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap ${
                    isFollowing
                      ? 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                      : 'bg-violet-700 text-white hover:bg-violet-800'
                  } disabled:opacity-50`}
                >
                  {isFollowing ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      Follow
                    </>
                  )}
                </button>
                {onBlockUser && (
                  <button
                    type="button"
                    disabled={blockBusy}
                    onClick={() => void handleBlockToggle()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {isBlocked ? 'Unblock' : 'Block'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Social + Academic Stats Bar */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-left transition hover:border-violet-200"
          >
            <p className="text-[11px] font-medium text-zinc-500">Posts</p>
            <p className="mt-0.5 text-xl font-bold text-zinc-900 tabular-nums">
              {postsDisplayCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSocialModalTab('followers')}
            className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-left transition hover:border-violet-200"
          >
            <p className="text-[11px] font-medium text-zinc-500">Followers</p>
            <p className="mt-0.5 text-xl font-bold text-zinc-900 tabular-nums">
              {followersCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSocialModalTab('following')}
            className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-left transition hover:border-violet-200"
          >
            <p className="text-[11px] font-medium text-zinc-500">Following</p>
            <p className="mt-0.5 text-xl font-bold text-zinc-900 tabular-nums">
              {followingCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('badges')}
            className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-left transition hover:border-violet-200"
          >
            <p className="text-[11px] font-medium text-zinc-500">Circle EXP</p>
            <p className="mt-0.5 text-xl font-bold text-zinc-900 tabular-nums">
              {profile.reputationPoints}
            </p>
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
          <span>
            Doubts Solved: <strong className="text-zinc-800 tabular-nums">{profile.questionsSolved}</strong>
          </span>
          <span>·</span>
          <span>
            Notes Uploaded: <strong className="text-zinc-800 tabular-nums">{profile.notesUploaded}</strong>
          </span>
          <span>·</span>
          <span>
            Helpful Answers: <strong className="text-zinc-800 tabular-nums">{profile.helpfulAnswersCount}</strong>
          </span>
        </div>
      </div>

      {/* Minor Safeguards Banner (Owner under_18) */}
      {viewingOwn && economyAccount?.ageCategory === 'under_18' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-xs text-violet-950">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-violet-700" />
            <span>
              <strong>Minor Safety Active:</strong> No unrestricted 1:1 private DMs. Parent/guardian consent is available for creator payouts.
            </span>
          </div>
          <a
            href="/parental-consent"
            className="font-semibold text-violet-700 underline hover:text-violet-900 whitespace-nowrap"
          >
            Parental Consent Portal
          </a>
        </div>
      )}

      {/* Live Preview Customise Profile Form */}
      {editing && viewingOwn && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-violet-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">
                Profile Customisation &amp; Live Preview
              </h2>
              <p className="text-[11px] text-zinc-500">
                1st Display Name &amp; 1st Avatar change are FREE. Subsequent edits: Name {ECONOMY_PRICING.profileNameChangeStars} ★, Avatar {ECONOMY_PRICING.profileAvatarChangeStars} ★.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Live Card Preview
            </p>
            <div className="flex items-center gap-3">
              <CircleAvatar
                name={displayName || profile.displayName}
                avatarUrl={avatarUrl}
                size="md"
                goldenVerified={profile.goldenVerified}
              />
              <div>
                <p className="text-sm font-bold text-zinc-900">
                  {displayName || profile.displayName}
                </p>
                <p className="text-xs text-zinc-500">
                  @{username || profile.username} · {classLevel} · {board}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Display Name (
                {economyAccount?.nameChangeCount === 0
                  ? '1st Change FREE'
                  : `${ECONOMY_PRICING.profileNameChangeStars} ★`}
                )
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Avatar Image URL (
                {economyAccount?.avatarChangeCount === 0
                  ? '1st Change FREE'
                  : `${ECONOMY_PRICING.profileAvatarChangeStars} ★`}
                )
              </label>
              <input
                type="url"
                maxLength={350}
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">Username</label>
              <input
                type="text"
                required
                maxLength={40}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Class World (Free)
              </label>
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value as CircleClassLevel)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              >
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Board (Free)
              </label>
              <select
                value={board}
                onChange={(e) => setBoard(e.target.value as CircleBoard)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              >
                {CIRCLE_BOARDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">Academic Bio</label>
            <textarea
              rows={2}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700">
              Subject Interests
            </label>
            <div className="flex flex-wrap gap-2">
              {CIRCLE_SUBJECTS.map((sub) => {
                const active = interests.includes(sub);
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() =>
                      setInterests((prev) =>
                        active ? prev.filter((x) => x !== sub) : [...prev, sub],
                      )
                    }
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                      active
                        ? 'border-violet-600 bg-violet-50 text-violet-700'
                        : 'border-zinc-200 bg-white text-zinc-600'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          </div>

          {saveError && <p className="text-xs text-rose-600">{saveError}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700">
              <Coins className="h-3.5 w-3.5 text-amber-600" />
              Cost for this edit: <strong>{totalCustomiseCost} ★</strong> (Wallet:{' '}
              {wallet?.totalStars ?? 0} ★)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : totalCustomiseCost > 0
                    ? `Apply Changes (${totalCustomiseCost} ★)`
                    : 'Save Profile'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Moderation Warning & Suspension Appeal Panel */}
      {showAppealPanel && economyAccount && (
        <div className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <ShieldAlert className="h-4 w-4 text-amber-700" />
            Account Status: {economyAccount.moderationStatus.toUpperCase()}
          </div>
          {economyAccount.moderationReason && (
            <p className="text-xs text-amber-900">Reason: {economyAccount.moderationReason}</p>
          )}
          <form onSubmit={handleSubmitAppeal} className="flex gap-2">
            <input
              type="text"
              required
              minLength={5}
              maxLength={300}
              value={appealText}
              onChange={(e) => setAppealText(e.target.value)}
              placeholder="Write a respectful appeal to Study Circle Admin..."
              className="flex-1 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs text-zinc-900"
            />
            <button
              type="submit"
              disabled={submittingAppeal}
              className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white"
            >
              {submittingAppeal ? 'Sending...' : 'Submit Appeal'}
            </button>
          </form>
        </div>
      )}

      {/* Instagram-style Profile Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
            activeTab === 'posts'
              ? 'bg-zinc-900 text-white'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
          }`}
        >
          <Grid className="h-3.5 w-3.5" />
          <span>Posts ({postsDisplayCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('saved')}
          disabled={!viewingOwn}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-40 ${
            activeTab === 'saved'
              ? 'bg-zinc-900 text-white'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Saved{viewingOwn ? ` (${bookmarks.length})` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('badges')}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
            activeTab === 'badges'
              ? 'bg-zinc-900 text-white'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>Badges</span>
        </button>
      </div>

      {/* TAB 1: AUTHORED POSTS */}
      {activeTab === 'posts' && (
        <div className="space-y-3">
          {loadingPosts ? (
            <div className="space-y-2.5">
              {[1, 2].map((n) => (
                <div key={n} className="h-32 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
              ))}
            </div>
          ) : userPosts.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
              <PenSquare className="mx-auto h-7 w-7 text-zinc-400" />
              <p className="mt-2 text-sm font-semibold text-zinc-900">No study posts yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                {viewingOwn
                  ? 'Share chapter summaries, diagrams, notes, or custom quizzes with your Class World.'
                  : `@${profile.username} hasn’t published any feed posts yet.`}
              </p>
              {viewingOwn && onOpenCreateModal && (
                <button
                  type="button"
                  onClick={() => onOpenCreateModal('text')}
                  className="mt-3 rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800"
                >
                  Create First Post
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {userPosts.map((post) => (
                  <article
                    key={post.id}
                    className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                        <span className="font-semibold text-violet-700">
                          {post.classLevel} · {post.subject}
                        </span>
                        {post.chapterTopic && (
                          <>
                            <span>·</span>
                            <span className="truncate max-w-[160px]">{post.chapterTopic}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{formatCircleDate(post.createdAtIso)}</span>
                      </div>

                      {post.title && (
                        <h3 className="mt-1.5 text-sm font-bold text-zinc-900">{post.title}</h3>
                      )}

                      <p
                        className={`mt-1.5 whitespace-pre-line text-xs leading-relaxed ${
                          post.kind === 'summary'
                            ? 'rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 text-zinc-800'
                            : 'text-zinc-700'
                        } line-clamp-5`}
                      >
                        {post.body}
                      </p>

                      {post.attachmentUrl && post.attachmentType === 'image' && (
                        <a
                          href={post.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2.5 block overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50"
                        >
                          <img
                            src={post.attachmentUrl}
                            alt={post.title || 'Post visual'}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="max-h-56 w-full object-contain"
                          />
                        </a>
                      )}

                      {post.attachmentUrl && post.attachmentType === 'pdf' && (
                        <a
                          href={post.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-violet-700"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {post.attachmentName || 'Open PDF'}
                        </a>
                      )}

                      {post.kind === 'quiz_share' && post.sharedQuizCode && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-zinc-900">
                              <Flame className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
                              {post.sharedQuizTitle || 'Quiz Challenge'}
                            </p>
                            <p className="font-mono text-[11px] font-semibold text-amber-900">
                              ID: {post.sharedQuizCode}
                            </p>
                          </div>
                          {onLaunchQuiz && (
                            <button
                              type="button"
                              onClick={() => onLaunchQuiz(post.sharedQuizCode!)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800"
                            >
                              <Play className="h-3 w-3" />
                              Play
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 text-xs text-zinc-500">
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3.5 w-3.5" /> {post.likesCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" /> {post.commentsCount}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSection('home')}
                        className="font-semibold text-violet-700 hover:underline"
                      >
                        Open Feed
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {postsHasMore && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={loadingMorePosts}
                    onClick={() => void handleLoadMorePosts()}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {loadingMorePosts ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      'Load Older Posts'
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: SAVED POSTS (Owner only) */}
      {activeTab === 'saved' && viewingOwn && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-violet-700" />
              <h2 className="text-sm font-bold text-zinc-900">
                Saved Posts &amp; Revision Bookmarks ({bookmarks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('home')}
              className="text-xs font-semibold text-violet-700 hover:underline"
            >
              Browse Feed
            </button>
          </div>
          {bookmarks.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">
              Tap the bookmark icon on any post or note card to save it here for quick exam revision.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-zinc-100">
              {bookmarks.map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() =>
                    onNavigateSection(
                      bm.targetType === 'library'
                        ? 'library'
                        : bm.targetType === 'doubt'
                          ? 'doubts'
                          : 'home',
                    )
                  }
                  className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left hover:bg-zinc-50"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-xs font-bold text-zinc-900">{bm.title}</p>
                    <p className="text-[11px] text-zinc-500">
                      {bm.targetType.toUpperCase()} · {bm.subject}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-violet-700">Open</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACHIEVEMENTS, BADGES & GOLDEN VERIFICATION */}
      {activeTab === 'badges' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-zinc-900">Academic Achievements &amp; Badges</h2>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {milestoneBadges.map((b) => (
                <div
                  key={b.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                    b.earned
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : 'border-zinc-200 bg-zinc-50/70'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-zinc-900">{b.title}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-600">{b.desc}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      b.earned
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-zinc-200 text-zinc-700'
                    }`}
                  >
                    {b.earned ? 'Earned ✓' : b.progress}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Golden Contributor Verification Progress */}
          <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-sm font-bold text-zinc-900">
                    Golden Contributor Verification
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Earned strictly through genuine peer impact, verified quality contributions, and account maturity.
                  </p>
                </div>
              </div>
              {viewingOwn && !profile.goldenVerified && eligibleGolden && (
                <button
                  type="button"
                  disabled={verifyingGolden}
                  onClick={() => void handleActivateGolden()}
                  className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-400"
                >
                  {verifyingGolden ? 'Activating...' : 'Claim Golden Verification'}
                </button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
              {[
                {
                  label: `${GOLDEN_VERIFICATION_THRESHOLDS.minPoints}+ Reputation`,
                  done: profile.reputationPoints >= GOLDEN_VERIFICATION_THRESHOLDS.minPoints,
                  val: `${profile.reputationPoints}/${GOLDEN_VERIFICATION_THRESHOLDS.minPoints}`,
                },
                {
                  label: `${GOLDEN_VERIFICATION_THRESHOLDS.minSolved}+ Solved Doubts`,
                  done: profile.questionsSolved >= GOLDEN_VERIFICATION_THRESHOLDS.minSolved,
                  val: `${profile.questionsSolved}/${GOLDEN_VERIFICATION_THRESHOLDS.minSolved}`,
                },
                {
                  label: `${GOLDEN_VERIFICATION_THRESHOLDS.minNotes}+ Uploaded Notes`,
                  done: profile.notesUploaded >= GOLDEN_VERIFICATION_THRESHOLDS.minNotes,
                  val: `${profile.notesUploaded}/${GOLDEN_VERIFICATION_THRESHOLDS.minNotes}`,
                },
                {
                  label: `${GOLDEN_VERIFICATION_THRESHOLDS.minAccountDays}+ Days Account Age`,
                  done: accountDays >= GOLDEN_VERIFICATION_THRESHOLDS.minAccountDays,
                  val: `${accountDays}/${GOLDEN_VERIFICATION_THRESHOLDS.minAccountDays}d`,
                },
              ].map((req) => (
                <div
                  key={req.label}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    req.done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-600'
                  }`}
                >
                  <span className="font-medium">{req.label}</span>
                  <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                    {req.done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                    {req.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Account Security, Blocked Accounts & India DPDP Privacy Controls (Owner only) */}
      {viewingOwn && (
        <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900">
              Safety, Blocked Accounts &amp; DPDP Data Rights
            </h2>
            <a
              href="/parental-consent"
              className="text-xs font-semibold text-violet-700 hover:underline"
            >
              Parental Consent Portal
            </a>
          </div>

          {blockedUsers.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <p className="mb-2 text-xs font-semibold text-zinc-800">
                Blocked Accounts ({blockedUsers.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {blockedUsers.map((bu) => (
                  <div
                    key={bu.uid}
                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-medium text-zinc-800">@{bu.username}</span>
                    {onBlockUser && (
                      <button
                        type="button"
                        onClick={() => void onBlockUser(bu.uid, bu.displayName || bu.username)}
                        className="font-semibold text-violet-700 hover:underline"
                      >
                        Unblock
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={processingSecurity}
              onClick={() => void handleLogoutAllDevices()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout from all devices
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export &amp; Erase Economy Data (DPDP)
            </button>
          </div>

          {confirmDeleteOpen && (
            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              <p className="inline-flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 text-rose-600" />
                This exports your Study Circle economy JSON record and deletes/anonymises your economy account.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={processingSecurity}
                  onClick={() => void handleExportAndDeleteEconomy()}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  {processingSecurity ? 'Processing...' : 'Confirm Export & Erase'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Followers / Following Modal */}
      {socialModalTab && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
          onClick={() => setSocialModalTab(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-violet-700" />
                <h2 className="text-sm font-bold text-zinc-900">
                  {socialModalTab === 'followers' ? 'Followers' : 'Following'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSocialModalTab(null)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto">
              {(socialModalTab === 'followers'
                ? socialGraph?.followers || []
                : socialGraph?.following || []
              ).length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  {socialModalTab === 'followers'
                    ? 'No followers yet.'
                    : 'Not following anyone yet.'}
                </p>
              ) : (
                (socialModalTab === 'followers'
                  ? socialGraph?.followers || []
                  : socialGraph?.following || []
                ).map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      setSocialModalTab(null);
                      onOpenUserProfile?.(u.uid);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-zinc-50"
                  >
                    <div>
                      <p className="text-xs font-bold text-zinc-900">{u.displayName}</p>
                      <p className="text-[11px] text-zinc-500">
                        @{u.username} · {formatStudyVerseId(u.uid)}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-violet-700">View</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

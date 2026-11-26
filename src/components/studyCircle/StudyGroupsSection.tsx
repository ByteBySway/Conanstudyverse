import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Coins,
  Crown,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { CIRCLE_SUBJECTS } from '../../data/studyCircleCatalog';
import {
  createStudyGroup,
  enforceCircleModeration,
  fetchGroupMembers,
  fetchGroupMessages,
  formatCircleDate,
  joinOrLeaveStudyGroup,
  postGroupMessage,
  uploadCircleAttachment,
} from '../../lib/studyCircleApi';
import {
  createGuildApi,
  fetchGuildAnalyticsApi,
  joinGuildApi,
  postGuildFeedApi,
  updateGuildSettingsApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  ECONOMY_PRICING,
  type CircleClassLevel,
  type CircleGroup,
  type CircleGroupClassLevel,
  type CircleGroupMember,
  type CircleGroupMessage,
  type CircleProfile,
  type GuildAnalyticsReport,
  type GuildRecord,
  type WalletSummary,
} from '../../types/studyCircle';
import { ContributorTierBadge } from './CircleBadge';

const YOUTUBE_URL_RE = /(?:youtube\.com|youtu\.be)/i;

const BANNER_PRESETS = [
  { label: 'Royal Violet', value: '#5b21b6' },
  { label: 'Emerald Scholar', value: '#047857' },
  { label: 'Midnight Indigo', value: '#1e3a8a' },
  { label: 'Amber Gold', value: '#b45309' },
  { label: 'Slate Monochrome', value: '#18181b' },
];

interface StudyGroupsSectionProps {
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  emailVerified: boolean;
  groups: CircleGroup[];
  guilds: GuildRecord[];
  wallet: WalletSummary | null;
  blockedUids?: Set<string>;
  onGroupsChanged: () => void;
  onGuildsChanged: () => void;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onProfileMutated: () => void;
  onRequireAuth: () => void;
  onOpenChallenges: (group: CircleGroup | null, guild?: GuildRecord | null) => void;
  onOpenUserProfile: (uid: string) => void;
}

export const StudyGroupsSection: React.FC<StudyGroupsSectionProps> = ({
  activeWorld,
  currentProfile,
  emailVerified,
  groups,
  guilds,
  wallet,
  blockedUids,
  onGroupsChanged,
  onGuildsChanged,
  onWalletUpdated,
  onProfileMutated,
  onRequireAuth,
  onOpenChallenges,
  onOpenUserProfile,
}) => {
  const [sectionMode, setSectionMode] = useState<'guilds' | 'groups'>('groups');
  const [guildWorldFilter, setGuildWorldFilter] = useState<'ALL' | CircleClassLevel>(activeWorld);

  // ================= COMPETITIVE GUILDS STATE =================
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [createGuildOpen, setCreateGuildOpen] = useState(false);
  const [guildName, setGuildName] = useState('');
  const [guildDesc, setGuildDesc] = useState('');
  const [guildClass, setGuildClass] = useState<CircleClassLevel>(activeWorld);
  const [guildSubjectFocus, setGuildSubjectFocus] = useState('All Subjects');
  const [guildBannerColor, setGuildBannerColor] = useState(BANNER_PRESETS[0].value);
  const [guildMaxMembers, setGuildMaxMembers] = useState(15);
  const [creatingGuild, setCreatingGuild] = useState(false);
  const [guildError, setGuildError] = useState<string | null>(null);
  const [guildNotice, setGuildNotice] = useState<string | null>(null);
  const [joiningGuildId, setJoiningGuildId] = useState<string | null>(null);

  const [guildTab, setGuildTab] = useState<'feed' | 'analytics' | 'members' | 'settings'>('feed');
  const [guildPostBody, setGuildPostBody] = useState('');
  const [postingGuildFeed, setPostingGuildFeed] = useState(false);

  // Analytics state
  const [analyticsReport, setAnalyticsReport] = useState<GuildAnalyticsReport | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [unlockingAnalytics, setUnlockingAnalytics] = useState(false);

  // Guild Settings state
  const [editGuildName, setEditGuildName] = useState('');
  const [editGuildLogoUrl, setEditGuildLogoUrl] = useState('');
  const [editGuildDesc, setEditGuildDesc] = useState('');
  const [editGuildBanner, setEditGuildBanner] = useState(BANNER_PRESETS[0].value);
  const [savingGuildSettings, setSavingGuildSettings] = useState(false);

  // ================= FIRESTORE STUDY GROUPS STATE =================
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classLevel, setClassLevel] = useState<CircleGroupClassLevel>(activeWorld);
  const [subject, setSubject] = useState('All Subjects');
  const [weeklyTarget, setWeeklyTarget] = useState('');
  const [challengeTitle, setChallengeTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [workspaceTab, setWorkspaceTab] = useState<'discussions' | 'notes' | 'members'>(
    'discussions',
  );
  const [members, setMembers] = useState<CircleGroupMember[]>([]);
  const [messages, setMessages] = useState<CircleGroupMessage[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const [messageKind, setMessageKind] = useState<'discussion' | 'note_share'>('discussion');
  const [messageBody, setMessageBody] = useState('');
  const [messageFile, setMessageFile] = useState<File | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);

  useEffect(() => {
    setGuildWorldFilter(activeWorld);
    setGuildClass(currentProfile?.classLevel || activeWorld);
    setClassLevel(currentProfile?.classLevel || activeWorld);
  }, [activeWorld, currentProfile?.classLevel]);

  const selectedGuild = guilds.find((g) => g.id === selectedGuildId) || null;
  const myUid = currentProfile?.uid || '';
  const isGuildMember = Boolean(
    selectedGuild && myUid && selectedGuild.members.some((m) => m.uid === myUid),
  );
  const isGuildLeader = Boolean(selectedGuild && myUid && selectedGuild.leaderUid === myUid);
  const isGuildOfficer = Boolean(
    selectedGuild &&
      myUid &&
      (selectedGuild.leaderUid === myUid || selectedGuild.coLeaderUids.includes(myUid)),
  );

  useEffect(() => {
    if (!selectedGuild) return;
    setEditGuildName(selectedGuild.name);
    setEditGuildLogoUrl(selectedGuild.logoUrl || '');
    setEditGuildDesc(selectedGuild.description);
    setEditGuildBanner(selectedGuild.bannerColor || BANNER_PRESETS[0].value);
    setAnalyticsReport(null);
    setAnalyticsError(null);
  }, [selectedGuild?.id]);

  useEffect(() => {
    if (!selectedGuild || guildTab !== 'analytics') return;
    if (!selectedGuild.analyticsUnlocked || !isGuildOfficer) return;
    let cancelled = false;
    setLoadingAnalytics(true);
    setAnalyticsError(null);
    void fetchGuildAnalyticsApi(selectedGuild.id)
      .then((rep) => {
        if (!cancelled) setAnalyticsReport(rep);
      })
      .catch((err) => {
        if (!cancelled) {
          setAnalyticsError(err instanceof Error ? err.message : 'Unable to load analytics.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAnalytics(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedGuild?.id, selectedGuild?.analyticsUnlocked, guildTab, isGuildOfficer]);

  // Firestore study group workspace loader
  const selectedGroup = groups.find((g) => g.id === selectedGroupId) || null;
  const isMember = Boolean(currentProfile && members.some((m) => m.uid === currentProfile.uid));

  useEffect(() => {
    if (!selectedGroupId) return;
    let cancelled = false;
    setLoadingWorkspace(true);
    setMsgError(null);
    void Promise.all([
      fetchGroupMembers(selectedGroupId),
      currentProfile ? fetchGroupMessages(selectedGroupId) : Promise.resolve([]),
    ])
      .then(([memRows, msgRows]) => {
        if (cancelled) return;
        setMembers(memRows);
        setMessages(msgRows);
      })
      .finally(() => {
        if (!cancelled) setLoadingWorkspace(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedGroupId, currentProfile]);

  // ================= COMPETITIVE GUILD HANDLERS =================
  const handleCreateGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setGuildError(null);
    setGuildNotice(null);
    if (YOUTUBE_URL_RE.test(guildName) || YOUTUBE_URL_RE.test(guildDesc)) {
      setGuildError('External video links are not permitted inside Study Circle guilds.');
      return;
    }
    setCreatingGuild(true);
    try {
      await enforceCircleModeration(currentProfile, [guildName, guildDesc]);
      const created = await createGuildApi({
        name: guildName,
        description: guildDesc,
        classLevel: guildClass,
        subjectFocus: guildSubjectFocus,
        bannerColor: guildBannerColor,
        maxMembers: guildMaxMembers,
      });
      setGuildName('');
      setGuildDesc('');
      setCreateGuildOpen(false);
      setGuildNotice('Guild created for free! Your first Guild Name selection was complimentary.');
      onGuildsChanged();
      setSelectedGuildId(created.id);
    } catch (err) {
      setGuildError(err instanceof Error ? err.message : 'Unable to create guild.');
    } finally {
      setCreatingGuild(false);
    }
  };

  const handleJoinGuild = async (guildId: string) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setGuildError(null);
    setJoiningGuildId(guildId);
    try {
      await joinGuildApi(guildId);
      setGuildNotice('Welcome to the guild! Compete in Quiz Battles to climb Guild Ranks.');
      onGuildsChanged();
    } catch (err) {
      setGuildError(err instanceof Error ? err.message : 'Could not join guild.');
    } finally {
      setJoiningGuildId(null);
    }
  };

  const handlePostGuildFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuild || !currentProfile) return;
    setGuildError(null);
    if (YOUTUBE_URL_RE.test(guildPostBody)) {
      setGuildError('YouTube links are not allowed inside Study Circle guilds.');
      return;
    }
    setPostingGuildFeed(true);
    try {
      await enforceCircleModeration(currentProfile, [guildPostBody]);
      await postGuildFeedApi(selectedGuild.id, guildPostBody.trim());
      setGuildPostBody('');
      onGuildsChanged();
    } catch (err) {
      setGuildError(err instanceof Error ? err.message : 'Could not post guild message.');
    } finally {
      setPostingGuildFeed(false);
    }
  };

  const handleUnlockGuildAnalytics = async () => {
    if (!selectedGuild) return;
    setGuildError(null);
    setUnlockingAnalytics(true);
    try {
      const res = await updateGuildSettingsApi(selectedGuild.id, { unlockAnalytics: true });
      onWalletUpdated(res.wallet);
      onGuildsChanged();
      setGuildNotice(
        `Performance Analytics unlocked for ${res.starsCharged} Stars! Leaders & Co-Leaders now see member-level quiz breakdowns.`,
      );
    } catch (err) {
      setGuildError(err instanceof Error ? err.message : 'Unable to unlock analytics.');
    } finally {
      setUnlockingAnalytics(false);
    }
  };

  const handleSaveGuildSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuild || !currentProfile) return;
    setGuildError(null);
    setGuildNotice(null);
    if (YOUTUBE_URL_RE.test(editGuildName) || YOUTUBE_URL_RE.test(editGuildDesc)) {
      setGuildError('YouTube links are not allowed.');
      return;
    }
    setSavingGuildSettings(true);
    try {
      await enforceCircleModeration(currentProfile, [editGuildName, editGuildDesc]);
      const payload: Parameters<typeof updateGuildSettingsApi>[1] = {
        description: editGuildDesc.trim(),
        bannerColor: editGuildBanner,
      };
      if (editGuildName.trim() !== selectedGuild.name) {
        payload.name = editGuildName.trim();
      }
      if (editGuildLogoUrl.trim() !== (selectedGuild.logoUrl || '')) {
        payload.logoUrl = editGuildLogoUrl.trim();
      }
      const res = await updateGuildSettingsApi(selectedGuild.id, payload);
      onWalletUpdated(res.wallet);
      onGuildsChanged();
      setGuildNotice(
        res.starsCharged > 0
          ? `Guild settings updated (${res.starsCharged} ★ spent).`
          : 'Guild settings updated.',
      );
    } catch (err) {
      setGuildError(err instanceof Error ? err.message : 'Unable to save guild settings.');
    } finally {
      setSavingGuildSettings(false);
    }
  };

  const handleCoLeaderToggle = async (targetUid: string, isCoLeader: boolean) => {
    if (!selectedGuild) return;
    setGuildError(null);
    try {
      const res = await updateGuildSettingsApi(
        selectedGuild.id,
        isCoLeader ? { demoteCoLeaderUid: targetUid } : { promoteCoLeaderUid: targetUid },
      );
      onWalletUpdated(res.wallet);
      onGuildsChanged();
      setGuildNotice(isCoLeader ? 'Member demoted from Co-Leader.' : 'Member promoted to Co-Leader!');
    } catch (err) {
      setGuildError(err instanceof Error ? err.message : 'Unable to update guild role.');
    }
  };

  // ================= FIRESTORE STUDY GROUP HANDLERS =================
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const created = await createStudyGroup({
        creator: currentProfile,
        name,
        description,
        classLevel,
        subject,
        weeklyTarget,
        challengeTitle,
      });
      setName('');
      setDescription('');
      setWeeklyTarget('');
      setChallengeTitle('');
      setCreateGroupOpen(false);
      onGroupsChanged();
      onProfileMutated();
      setSelectedGroupId(created.id);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create group.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleMembership = async (group: CircleGroup) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setJoiningId(group.id);
    try {
      await joinOrLeaveStudyGroup({
        group,
        profile: currentProfile,
        isCurrentlyMember: isMember,
      });
      const [memRows, msgRows] = await Promise.all([
        fetchGroupMembers(group.id),
        fetchGroupMessages(group.id),
      ]);
      setMembers(memRows);
      setMessages(msgRows);
      onGroupsChanged();
      onProfileMutated();
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : 'Could not update group membership.');
    } finally {
      setJoiningId(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    if (!selectedGroup) return;
    if (!isMember) {
      setMsgError('Join this Study Group first to post discussions or share notes.');
      return;
    }
    if (YOUTUBE_URL_RE.test(messageBody)) {
      setMsgError('YouTube links are not permitted inside Study Circle.');
      return;
    }
    setMsgError(null);
    setSendingMsg(true);
    try {
      let attachmentUrl = '';
      let attachmentName = '';
      if (messageFile) {
        await enforceCircleModeration(currentProfile, [messageBody]);
        const up = await uploadCircleAttachment({
          file: messageFile,
          section: 'groups',
          allowPdf: true,
        });
        attachmentUrl = up.url;
        attachmentName = up.fileName;
      }
      const created = await postGroupMessage({
        group: selectedGroup,
        author: currentProfile,
        kind: workspaceTab === 'notes' ? 'note_share' : messageKind,
        body: messageBody,
        attachmentUrl,
        attachmentName,
      });
      setMessages((prev) => [...prev, created]);
      setMessageBody('');
      setMessageFile(null);
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : 'Unable to post message.');
    } finally {
      setSendingMsg(false);
    }
  };

  // ================= GUILD DETAIL WORKSPACE VIEW =================
  if (selectedGuild) {
    const renameCost =
      selectedGuild.nameChangeCount === 0 ? 0 : ECONOMY_PRICING.guildNameChangeStars;
    const logoCost = ECONOMY_PRICING.guildLogoChangeStars;

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedGuildId(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to All Guilds
        </button>

        {/* Guild Hero Banner */}
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
          <div
            className="h-20 w-full px-5 py-3 flex items-end justify-between text-white"
            style={{ backgroundColor: selectedGuild.bannerColor || '#5b21b6' }}
          >
            <span className="rounded-md bg-black/30 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-xs">
              {selectedGuild.classLevel} · {selectedGuild.subjectFocus}
            </span>
            {selectedGuild.isFrozen && (
              <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold">
                Frozen by Admin
              </span>
            )}
          </div>

          <div className="p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                {selectedGuild.logoUrl ? (
                  <img
                    src={selectedGuild.logoUrl}
                    alt={selectedGuild.name}
                    className="h-12 w-12 shrink-0 rounded-xl border border-zinc-200 object-cover bg-zinc-50"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-800 font-bold text-lg border border-violet-200">
                    {selectedGuild.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h1 className="text-xl font-bold text-zinc-900">{selectedGuild.name}</h1>
                  <p className="mt-1 text-xs text-zinc-600">{selectedGuild.description}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenChallenges(null, selectedGuild)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  Play Guild Quiz Battle
                </button>
                {!isGuildMember && (
                  <button
                    type="button"
                    disabled={
                      joiningGuildId === selectedGuild.id ||
                      selectedGuild.members.length >= selectedGuild.maxMembers
                    }
                    onClick={() => void handleJoinGuild(selectedGuild.id)}
                    className="rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                  >
                    {joiningGuildId === selectedGuild.id
                      ? 'Joining...'
                      : selectedGuild.members.length >= selectedGuild.maxMembers
                        ? 'Guild Full'
                        : 'Join Guild'}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                <p className="text-[11px] text-zinc-500">Members</p>
                <p className="text-sm font-bold text-zinc-900 tabular-nums">
                  {selectedGuild.members.length} / {selectedGuild.maxMembers}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                <p className="text-[11px] text-zinc-500">Weekly Quiz Pts</p>
                <p className="text-sm font-bold text-violet-700 tabular-nums">
                  {selectedGuild.weeklyQuizPoints}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                <p className="text-[11px] text-zinc-500">Total Quiz Pts</p>
                <p className="text-sm font-bold text-amber-700 tabular-nums">
                  {selectedGuild.totalQuizPoints}
                </p>
              </div>
            </div>
          </div>
        </div>

        {guildError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {guildError}
          </div>
        )}
        {guildNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
            {guildNotice}
          </div>
        )}

        {/* Guild Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white p-2">
          {(
            [
              ['feed', 'Guild Feed', MessageSquare],
              ['analytics', 'Performance Analytics', BarChart3],
              ['members', `Members (${selectedGuild.members.length})`, Users],
              ...(isGuildOfficer ? ([['settings', 'Guild Settings', Settings]] as const) : []),
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setGuildTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                guildTab === key
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* GUILD FEED */}
        {guildTab === 'feed' && (
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
            {isGuildMember ? (
              <form onSubmit={handlePostGuildFeed} className="flex gap-2">
                <input
                  type="text"
                  maxLength={1200}
                  value={guildPostBody}
                  onChange={(e) => setGuildPostBody(e.target.value)}
                  placeholder="Share quiz battle strategy, chapter targets, or motivational tips..."
                  className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={postingGuildFeed || !guildPostBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                >
                  {postingGuildFeed ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Post
                </button>
              </form>
            ) : (
              <p className="rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                Join this guild to post in the Guild Feed and compete in team Quiz Battles.
              </p>
            )}

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {selectedGuild.feed.filter((p) => !blockedUids?.has(p.authorUid)).length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No guild updates yet. Kick off your squad’s preparation plan!
                </p>
              ) : (
                selectedGuild.feed
                  .filter((post) => !blockedUids?.has(post.authorUid))
                  .map((post) => (
                    <div key={post.id} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-zinc-900">{post.authorName}</span>
                          <span className="text-zinc-500">@{post.authorUsername}</span>
                          {post.role !== 'member' && (
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-800">
                              {post.role.replace('_', '-')}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-zinc-400">
                          {formatCircleDate(post.createdAtIso)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-zinc-800 whitespace-pre-line">{post.body}</p>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* GUILD PERFORMANCE ANALYTICS (150 STARS, LEADER / CO-LEADER ONLY) */}
        {guildTab === 'analytics' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
            {!isGuildOfficer ? (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-center space-y-2">
                <Lock className="mx-auto h-7 w-7 text-zinc-400" />
                <h2 className="text-sm font-bold text-zinc-900">
                  Leader &amp; Co-Leader Access Only
                </h2>
                <p className="text-xs text-zinc-600 max-w-md mx-auto">
                  Only authorized Guild Leaders and Co-Leaders can unlock and view detailed member quiz analytics for their guild.
                </p>
              </div>
            ) : !selectedGuild.analyticsUnlocked ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6 text-center space-y-3">
                <BarChart3 className="mx-auto h-8 w-8 text-amber-600" />
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    Unlock Guild Performance Analytics — {ECONOMY_PRICING.guildAnalyticsUnlockStars} Stars
                  </h2>
                  <p className="mt-1 text-xs text-zinc-600 max-w-lg mx-auto">
                    Inspect individual member quiz scores, correct vs. incorrect breakdowns, subject-wise accuracy, weekly progress curves, group averages, and member improvement deltas.
                  </p>
                </div>
                <p className="text-xs font-semibold text-zinc-700">
                  Your Wallet Balance:{' '}
                  <span className="text-amber-700 font-bold tabular-nums">
                    {wallet?.totalStars ?? 0} ★
                  </span>
                </p>
                <button
                  type="button"
                  disabled={unlockingAnalytics}
                  onClick={() => void handleUnlockGuildAnalytics()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-400" />
                  {unlockingAnalytics
                    ? 'Unlocking...'
                    : `Unlock Analytics (${ECONOMY_PRICING.guildAnalyticsUnlockStars} ★)`}
                </button>
              </div>
            ) : loadingAnalytics ? (
              <div className="h-44 animate-pulse rounded-xl bg-zinc-100" />
            ) : analyticsError ? (
              <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{analyticsError}</p>
            ) : analyticsReport ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
                    <p className="text-xs text-zinc-500">Group Average Score</p>
                    <p className="mt-1 text-2xl font-bold text-violet-700 tabular-nums">
                      {analyticsReport.groupAveragePercent}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
                    <p className="text-xs text-zinc-500">Guild Quiz Matches</p>
                    <p className="mt-1 text-2xl font-bold text-zinc-900 tabular-nums">
                      {analyticsReport.totalMatchesPlayed}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
                    <p className="text-xs text-zinc-500">Active Members Tracked</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                      {analyticsReport.memberStats.length}
                    </p>
                  </div>
                </div>

                {/* Weekly Progress */}
                {analyticsReport.weeklyProgress.length > 0 && (
                  <div className="rounded-xl border border-zinc-200 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Weekly Guild Progress
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {analyticsReport.weeklyProgress.map((w) => (
                        <div key={w.weekLabel} className="rounded-lg bg-zinc-50 p-2.5 text-xs">
                          <p className="font-semibold text-zinc-900">{w.weekLabel}</p>
                          <p className="text-zinc-600 tabular-nums">
                            Avg {w.averagePercent}% · {w.submissionsCount} battles
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Member Breakdown Table */}
                <div className="overflow-x-auto rounded-xl border border-zinc-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 text-zinc-500">
                      <tr>
                        <th className="px-3 py-2.5">Member</th>
                        <th className="px-3 py-2.5">Quizzes</th>
                        <th className="px-3 py-2.5">Correct / Wrong</th>
                        <th className="px-3 py-2.5">Avg Score</th>
                        <th className="px-3 py-2.5">Improvement</th>
                        <th className="px-3 py-2.5">Subjects</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {analyticsReport.memberStats.map((ms) => (
                        <tr key={ms.uid}>
                          <td className="px-3 py-2.5 font-semibold text-zinc-900">
                            {ms.displayName}{' '}
                            <span className="font-normal text-zinc-500">@{ms.username}</span>
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">{ms.quizzesPlayed}</td>
                          <td className="px-3 py-2.5 tabular-nums">
                            <span className="text-emerald-700 font-semibold">{ms.totalCorrect}</span>{' '}
                            /{' '}
                            <span className="text-rose-600 font-semibold">{ms.totalIncorrect}</span>
                          </td>
                          <td className="px-3 py-2.5 font-bold tabular-nums">
                            {ms.averageScorePercent}%
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">
                            <span
                              className={
                                ms.improvementDeltaPercent >= 0
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-rose-600 font-semibold'
                              }
                            >
                              {ms.improvementDeltaPercent >= 0 ? '+' : ''}
                              {ms.improvementDeltaPercent}%
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {Object.entries(ms.subjectAccuracy).map(([sub, acc]) => (
                                <span
                                  key={sub}
                                  className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700"
                                >
                                  {sub}: {acc}%
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Recent Submissions */}
                {analyticsReport.recentSubmissions.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                      Recent Quiz Participation History
                    </h3>
                    <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 px-3">
                      {analyticsReport.recentSubmissions.slice(0, 10).map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between py-2 text-xs">
                          <div>
                            <p className="font-semibold text-zinc-900">
                              {sub.displayName} — {sub.quizTitle}
                            </p>
                            <p className="text-zinc-500">
                              {sub.subject} · {formatCircleDate(sub.submittedAtIso)}
                            </p>
                          </div>
                          <span className="font-bold text-violet-700 tabular-nums">
                            {sub.score}/{sub.totalQuestions} ({sub.percent}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* GUILD MEMBERS & ROLES */}
        {guildTab === 'members' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="divide-y divide-zinc-100">
              {selectedGuild.members.map((m) => {
                const isCo = selectedGuild.coLeaderUids.includes(m.uid);
                return (
                  <div
                    key={m.uid}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(m.uid)}
                      className="text-left hover:text-violet-700"
                    >
                      <p className="text-sm font-semibold text-zinc-900 inline-flex items-center gap-1.5">
                        {m.displayName}
                        {m.role === 'leader' && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            <Crown className="h-3 w-3" /> Leader
                          </span>
                        )}
                        {m.role === 'co_leader' && (
                          <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800">
                            Co-Leader
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-500">
                        @{m.username} · {m.classLevel} · {m.quizScoreTotal} Quiz Pts ({m.quizzesPlayed} played)
                      </p>
                    </button>

                    {isGuildLeader && m.uid !== selectedGuild.leaderUid && (
                      <button
                        type="button"
                        onClick={() => void handleCoLeaderToggle(m.uid, isCo)}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                      >
                        {isCo ? 'Demote Co-Leader' : 'Make Co-Leader'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* GUILD SETTINGS (LEADER / CO-LEADER) */}
        {guildTab === 'settings' && isGuildOfficer && (
          <form
            onSubmit={handleSaveGuildSettings}
            className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-zinc-900">Guild Customisation &amp; Pricing</h2>
            <p className="text-xs text-zinc-500">
              Your 1st Guild Name selection is FREE. Renames cost{' '}
              <strong>{ECONOMY_PRICING.guildNameChangeStars} Stars</strong>; adding or updating a Guild Logo costs{' '}
              <strong>{ECONOMY_PRICING.guildLogoChangeStars} Stars</strong>.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Guild Name ({renameCost === 0 ? '1st FREE' : `${renameCost} ★`})
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={50}
                  value={editGuildName}
                  onChange={(e) => setEditGuildName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Guild Logo Image URL ({logoCost} ★ per change)
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={editGuildLogoUrl}
                  onChange={(e) => setEditGuildLogoUrl(e.target.value)}
                  placeholder="https://example.com/guild-emblem.png"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Description (Free)
              </label>
              <textarea
                rows={2}
                maxLength={280}
                value={editGuildDesc}
                onChange={(e) => setEditGuildDesc(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Banner Theme Color (Free)
              </label>
              <div className="flex flex-wrap gap-2">
                {BANNER_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setEditGuildBanner(preset.value)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      editGuildBanner === preset.value
                        ? 'border-zinc-900 bg-zinc-100 text-zinc-900'
                        : 'border-zinc-200 text-zinc-600'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: preset.value }}
                    />
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingGuildSettings}
                className="rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {savingGuildSettings ? 'Saving...' : 'Save Guild Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // ================= FIRESTORE STUDY GROUP WORKSPACE VIEW =================
  if (selectedGroup) {
    const safeMessages = blockedUids?.size
      ? messages.filter((m) => !blockedUids.has(m.authorUid))
      : messages;
    const sharedNotes = safeMessages.filter(
      (m) => m.kind === 'note_share' || Boolean(m.attachmentUrl),
    );
    const displayedMessages = workspaceTab === 'notes' ? sharedNotes : safeMessages;

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedGroupId(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to All Study Groups
        </button>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-violet-700">
                {selectedGroup.classLevel} · {selectedGroup.subject}
              </p>
              <h1 className="mt-1 text-xl font-bold text-zinc-900">{selectedGroup.name}</h1>
              <p className="mt-1.5 text-sm text-zinc-600">{selectedGroup.description}</p>
            </div>
            <button
              type="button"
              disabled={joiningId === selectedGroup.id}
              onClick={() => void handleToggleMembership(selectedGroup)}
              className={`min-h-[40px] shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition whitespace-nowrap ${
                isMember
                  ? 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                  : 'bg-violet-700 text-white hover:bg-violet-800'
              }`}
            >
              {joiningId === selectedGroup.id
                ? 'Updating...'
                : isMember
                  ? 'Joined ✓ (Leave)'
                  : 'Join Group (+5 pts)'}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
                <Target className="h-4 w-4 text-violet-700" />
                Weekly Group Target
              </div>
              <p className="mt-1 text-xs text-zinc-600">{selectedGroup.weeklyTarget}</p>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <Trophy className="h-4 w-4 text-amber-600" />
                  {selectedGroup.challengeTitle}
                </div>
                <p className="mt-0.5 text-xs text-amber-800 tabular-nums">
                  {selectedGroup.groupPoints} Group Pts · {selectedGroup.memberCount} Members
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChallenges(selectedGroup, null)}
                className="shrink-0 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Group Quizzes
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white p-2">
          {(
            [
              ['discussions', 'Group Posts', MessageSquare],
              ['notes', `Shared Notes (${sharedNotes.length})`, BookOpen],
              ['members', `Members (${members.length})`, Users],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setWorkspaceTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                workspaceTab === key
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {loadingWorkspace ? (
          <div className="h-40 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
        ) : workspaceTab === 'members' ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            {members.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No members yet — click Join Group above to kick off this study circle!
              </p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {members.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => onOpenUserProfile(m.uid)}
                    className="flex w-full items-center justify-between py-2.5 text-left hover:bg-zinc-50 rounded-lg px-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{m.displayName}</p>
                      <p className="text-xs text-zinc-500">
                        @{m.username} · {m.classLevel}
                      </p>
                    </div>
                    <ContributorTierBadge tier={m.contributorTier} />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
            {!currentProfile ? (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-center">
                <p className="text-xs text-zinc-600">
                  Sign in and join {selectedGroup.name} to view live group discussions and shared notes.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="mt-2.5 rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Sign In to Join
                </button>
              </div>
            ) : !isMember ? (
              <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-4 text-center">
                <p className="text-xs font-medium text-violet-900">
                  Join this group to unlock peer chat and shared study material uploads.
                </p>
              </div>
            ) : (
              <>
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {displayedMessages.length === 0 ? (
                    <p className="py-6 text-center text-xs text-zinc-500">
                      {workspaceTab === 'notes'
                        ? 'No notes shared inside this group yet. Attach a PDF or photo note below!'
                        : 'No group discussions yet. Share today’s study target or doubt below!'}
                    </p>
                  ) : (
                    displayedMessages.map((msg) => (
                      <div key={msg.id} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(msg.authorUid)}
                            className="text-xs font-semibold text-zinc-900 hover:text-violet-700"
                          >
                            {msg.authorName}{' '}
                            <span className="font-normal text-zinc-500">@{msg.authorUsername}</span>
                          </button>
                          <span className="text-[11px] text-zinc-400">
                            {formatCircleDate(msg.createdAtIso)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-zinc-800 whitespace-pre-line">{msg.body}</p>
                        {msg.attachmentUrl && (
                          <a
                            href={msg.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-zinc-100"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {msg.attachmentName || 'Open Shared File'}
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleSendMessage}
                  className="space-y-2 border-t border-zinc-100 pt-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {workspaceTab !== 'notes' && (
                      <select
                        value={messageKind}
                        onChange={(e) =>
                          setMessageKind(e.target.value as 'discussion' | 'note_share')
                        }
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700"
                      >
                        <option value="discussion">Discussion</option>
                        <option value="note_share">Shared Note</option>
                      </select>
                    )}

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100">
                      <Paperclip className="h-3.5 w-3.5 text-violet-700" />
                      <span>{messageFile ? messageFile.name.slice(0, 22) : 'Attach PDF / Image'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => setMessageFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={1500}
                      value={messageBody}
                      onChange={(e) => setMessageBody(e.target.value)}
                      placeholder="Write a group update, study plan, or note summary..."
                      className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !messageBody.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                    >
                      {sendingMsg ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Send
                    </button>
                  </div>

                  {msgError && <p className="text-xs text-rose-600">{msgError}</p>}
                </form>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // ================= MAIN DIRECTORY (GUILDS + GROUPS) =================
  const filteredGuilds =
    guildWorldFilter === 'ALL'
      ? guilds
      : guilds.filter((g) => g.classLevel === guildWorldFilter);

  const filteredGroups = groups.filter(
    (g) => g.classLevel === activeWorld || g.classLevel === 'All Classes',
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              {activeWorld} Guilds &amp; Study Groups
            </h1>
            <p className="text-xs text-zinc-500">
              Create free academic guilds (up to 15 members), battle in timed server-graded quizzes, and track squad analytics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1">
              <button
                type="button"
                onClick={() => setSectionMode('guilds')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  sectionMode === 'guilds'
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Competitive Guilds
              </button>
              <button
                type="button"
                onClick={() => setSectionMode('groups')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  sectionMode === 'groups'
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Study Circles
              </button>
            </div>

            {sectionMode === 'guilds' ? (
              <button
                type="button"
                onClick={() => {
                  if (!currentProfile) {
                    onRequireAuth();
                    return;
                  }
                  setCreateGuildOpen((p) => !p);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
              >
                {createGuildOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {createGuildOpen ? 'Close' : 'Create Guild (Free)'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!currentProfile) {
                    onRequireAuth();
                    return;
                  }
                  setCreateGroupOpen((p) => !p);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
              >
                {createGroupOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {createGroupOpen ? 'Close' : 'Create Study Circle'}
              </button>
            )}
          </div>
        </div>

        {/* Create Guild Drawer */}
        {sectionMode === 'guilds' && createGuildOpen && (
          <form
            onSubmit={handleCreateGuild}
            className="mt-4 space-y-3 border-t border-zinc-100 pt-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-violet-50/70 border border-violet-200 px-3 py-2 text-xs text-violet-900">
              <span>
                <strong>Free Guild Creation:</strong> 1st guild name is FREE. Renames cost 20 ★, custom logo costs 50 ★, full member analytics unlock costs 150 ★.
              </span>
              {!emailVerified && (
                <span className="font-semibold text-amber-800">
                  Verify your email first to create guilds.
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                required
                minLength={3}
                maxLength={50}
                value={guildName}
                onChange={(e) => setGuildName(e.target.value)}
                placeholder="Guild Name (e.g., Newton's Knights)"
                className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
              <select
                value={guildClass}
                onChange={(e) => setGuildClass(e.target.value as CircleClassLevel)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800"
              >
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              <select
                value={guildSubjectFocus}
                onChange={(e) => setGuildSubjectFocus(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800"
              >
                <option value="All Subjects">All Subjects</option>
                {CIRCLE_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              required
              minLength={10}
              maxLength={280}
              rows={2}
              value={guildDesc}
              onChange={(e) => setGuildDesc(e.target.value)}
              placeholder="Guild goal, study schedule, or quiz battle focus..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-medium text-zinc-700">
                  Max Members (2–15):
                  <input
                    type="number"
                    min={2}
                    max={15}
                    value={guildMaxMembers}
                    onChange={(e) => setGuildMaxMembers(Number(e.target.value))}
                    className="ml-2 w-16 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs"
                  />
                </label>
                <div className="flex items-center gap-1">
                  {BANNER_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      title={p.label}
                      onClick={() => setGuildBannerColor(p.value)}
                      className={`h-6 w-6 rounded-full border-2 ${
                        guildBannerColor === p.value ? 'border-zinc-900 scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: p.value }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingGuild}
                className="rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {creatingGuild ? 'Creating...' : 'Launch Guild Free'}
              </button>
            </div>
            {guildError && <p className="text-xs text-rose-600">{guildError}</p>}
          </form>
        )}

        {/* Create Study Group Drawer */}
        {sectionMode === 'groups' && createGroupOpen && (
          <form onSubmit={handleCreateGroup} className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                minLength={3}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Study circle name"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value as CircleGroupClassLevel)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800"
              >
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
                <option value="All Classes">All Classes (8–11)</option>
              </select>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800"
              >
                <option value="All Subjects">All Subjects</option>
                {CIRCLE_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              required
              minLength={10}
              maxLength={400}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what members focus on together..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                maxLength={180}
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(e.target.value)}
                placeholder="Weekly target (e.g., Finish 2 NCERT chapters + 15 PYQs)"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
              <input
                type="text"
                maxLength={140}
                value={challengeTitle}
                onChange={(e) => setChallengeTitle(e.target.value)}
                placeholder="Group challenge title"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900"
              />
            </div>

            {createError && <p className="text-xs text-rose-600">{createError}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Study Circle'}
              </button>
            </div>
          </form>
        )}
      </div>

      {sectionMode === 'guilds' ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', ...CIRCLE_CLASS_WORLDS] as const).map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setGuildWorldFilter(cls)}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  guildWorldFilter === cls
                    ? 'border-violet-700 bg-violet-50 text-violet-800'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {cls === 'ALL' ? 'All Class Worlds' : cls}
              </button>
            ))}
          </div>

          {filteredGuilds.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
              <Sparkles className="mx-auto h-7 w-7 text-violet-600" />
              <h2 className="mt-2 text-sm font-bold text-zinc-900">
                No guilds created in {guildWorldFilter === 'ALL' ? 'any world' : guildWorldFilter} yet
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Be the first Guild Leader! Creation and 1st name selection are 100% free.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredGuilds.map((g) => (
                <div
                  key={g.id}
                  className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs transition hover:border-violet-300 flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="h-3 w-full"
                      style={{ backgroundColor: g.bannerColor || '#5b21b6' }}
                    />
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-violet-700">
                          {g.classLevel} · {g.subjectFocus}
                        </span>
                        <span className="font-medium text-zinc-500 tabular-nums">
                          {g.members.length}/{g.maxMembers} Members
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-zinc-900">{g.name}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-600">{g.description}</p>
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                        <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800 tabular-nums">
                          {g.weeklyQuizPoints} Weekly Pts
                        </span>
                        {g.analyticsUnlocked && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800">
                            <ShieldCheck className="h-3 w-3" /> Analytics Enabled
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3">
                    <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                      {g.totalQuizPoints} Total Pts
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setGuildTab('feed');
                        setSelectedGuildId(g.id);
                      }}
                      className="rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      Open Guild
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredGroups.map((grp) => (
            <div
              key={grp.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs transition hover:border-violet-300"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-violet-700">
                    {grp.classLevel} · {grp.subject}
                  </span>
                  <span className="tabular-nums font-medium text-zinc-500">
                    {grp.memberCount} Members
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-zinc-900">{grp.name}</h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">{grp.description}</p>
                <div className="mt-3 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                  <span className="font-semibold text-zinc-900">Weekly Target: </span>
                  {grp.weeklyTarget}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3">
                <span className="text-xs font-semibold text-amber-700 tabular-nums">
                  {grp.groupPoints} Group Pts
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedGroupId(grp.id)}
                  className="rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  Open Circle
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

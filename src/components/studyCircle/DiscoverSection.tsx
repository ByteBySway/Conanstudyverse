import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  FileText,
  Flame,
  Heart,
  HelpCircle,
  MessageSquare,
  Play,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { CIRCLE_CHAPTERS_BY_CLASS, CIRCLE_SUBJECTS } from '../../data/studyCircleCatalog';
import {
  fetchCirclePostsPage,
  fetchDoubtsPage,
  formatCircleDate,
  toggleFollowPeer,
} from '../../lib/studyCircleApi';
import {
  fetchMarketplaceNotesApi,
  fetchQuizzesCatalogApi,
  syncFollowSocialApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleClassLevel,
  type CircleDoubt,
  type CircleGroup,
  type CirclePost,
  type CircleProfile,
  type CircleSubject,
  type NoteMarketplaceItem,
  type QuizCatalogSummary,
  type StudyCircleSection,
} from '../../types/studyCircle';
import { CircleAvatar, ContributorTierBadge } from './CircleBadge';

interface DiscoverSectionProps {
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  groups: CircleGroup[];
  contributors: CircleProfile[];
  followingUids: Set<string>;
  blockedUids: Set<string>;
  onNavigateSection: (sec: StudyCircleSection) => void;
  onOpenUserProfile: (uid: string) => void;
  onFollowingChanged: () => void;
  onRequireAuth: () => void;
  onLaunchQuiz: (quizIdOrCode: string) => void;
}

export const DiscoverSection: React.FC<DiscoverSectionProps> = ({
  activeWorld,
  currentProfile,
  groups,
  contributors,
  followingUids,
  blockedUids,
  onNavigateSection,
  onOpenUserProfile,
  onFollowingChanged,
  onRequireAuth,
  onLaunchQuiz,
}) => {
  const [queryText, setQueryText] = useState('');
  const [classFilter, setClassFilter] = useState<'ALL' | CircleClassLevel>(activeWorld);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CircleSubject>('ALL');
  const [exploreTab, setExploreTab] = useState<'all' | 'posts' | 'students' | 'resources'>('all');

  const [posts, setPosts] = useState<CirclePost[]>([]);
  const [recentDoubts, setRecentDoubts] = useState<CircleDoubt[]>([]);
  const [notes, setNotes] = useState<NoteMarketplaceItem[]>([]);
  const [quizzes, setQuizzes] = useState<QuizCatalogSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    setClassFilter(activeWorld);
  }, [activeWorld]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const targetClass = classFilter === 'ALL' ? undefined : classFilter;
    const targetSubject = subjectFilter === 'ALL' ? undefined : subjectFilter;

    void Promise.all([
      fetchCirclePostsPage({
        sort: 'trending',
        classFilter,
        subjectFilter,
        blockedUids,
        pageSize: 24,
      }),
      fetchDoubtsPage({
        filter: 'unsolved',
        classFilter,
        subjectFilter,
        pageSize: 8,
      }),
      fetchMarketplaceNotesApi({ classLevel: targetClass, subject: targetSubject }).catch(() => []),
      fetchQuizzesCatalogApi(targetClass, targetSubject).catch(() => []),
    ])
      .then(([postPage, doubtPage, noteList, quizList]) => {
        if (cancelled) return;
        setPosts(postPage.items);
        setRecentDoubts(doubtPage.items.filter((d) => !blockedUids.has(d.authorUid)));
        setNotes(noteList.filter((n) => !blockedUids.has(n.authorUid)));
        setQuizzes(quizList);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [classFilter, subjectFilter, blockedUids]);

  // Compute Trending Topics from live posts + NCERT syllabus topics
  const trendingTopics = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      const topic = p.chapterTopic.trim();
      if (topic) counts.set(topic, (counts.get(topic) || 0) + 1 + p.likesCount);
    });
    const activeTopics = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t)
      .slice(0, 6);

    const cls = classFilter === 'ALL' ? activeWorld : classFilter;
    const sub = subjectFilter === 'ALL' ? 'Mathematics' : subjectFilter;
    const syllabusFallback = CIRCLE_CHAPTERS_BY_CLASS[cls]?.[sub] || [];

    const combined = Array.from(new Set([...activeTopics, ...syllabusFallback]));
    return combined.slice(0, 8);
  }, [posts, classFilter, subjectFilter, activeWorld]);

  const q = queryText.trim().toLowerCase();

  const filteredPosts = posts.filter(
    (p) =>
      !blockedUids.has(p.authorUid) &&
      (!q ||
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.chapterTopic.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.authorUsername.toLowerCase().includes(q)),
  );

  const filteredPeers = contributors.filter(
    (c) =>
      !blockedUids.has(c.uid) &&
      (classFilter === 'ALL' || c.classLevel === classFilter) &&
      (!q ||
        c.displayName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.bio.toLowerCase().includes(q)),
  );

  const filteredNotes = notes.filter(
    (n) =>
      !q ||
      n.title.toLowerCase().includes(q) ||
      n.chapter.toLowerCase().includes(q) ||
      n.subject.toLowerCase().includes(q) ||
      n.authorUsername.toLowerCase().includes(q),
  );

  const filteredQuizzes = quizzes.filter(
    (qz) =>
      !q ||
      qz.title.toLowerCase().includes(q) ||
      qz.chapter.toLowerCase().includes(q) ||
      qz.subject.toLowerCase().includes(q) ||
      (qz.shareCode || '').toLowerCase().includes(q),
  );

  const filteredGroups = groups.filter(
    (g) =>
      (classFilter === 'ALL' || g.classLevel === classFilter || g.classLevel === 'All Classes') &&
      (!q ||
        g.name.toLowerCase().includes(q) ||
        g.subject.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q)),
  );

  const handleFollowToggle = async (peer: CircleProfile) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    const next = await toggleFollowPeer({
      myUid: currentProfile.uid,
      targetProfile: peer,
      currentlyFollowing: followingUids.has(peer.uid),
    });
    await syncFollowSocialApi(peer.uid, next).catch(() => null);
    onFollowingChanged();
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Ignore clipboard denials
    }
  };

  return (
    <div className="space-y-4">
      {/* Search, Filters & Trending Topics */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              Explore StudyVerse
            </h1>
            <p className="text-xs text-zinc-500">
              Search students, trending academic posts, handwritten PDF notes, and live quizzes.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter explore by class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value as 'ALL' | CircleClassLevel)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 focus:border-violet-600 focus:outline-none"
            >
              <option value="ALL">All Worlds</option>
              {CIRCLE_CLASS_WORLDS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter explore by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value as 'ALL' | CircleSubject)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 focus:border-violet-600 focus:outline-none"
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

        {/* Search Box */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search students (@username), chapters, posts, notes, or Quiz IDs (SVQ-...)..."
            className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-violet-600 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Trending Educational Topics */}
        {trendingTopics.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 mr-1">
              <TrendingUp className="h-3.5 w-3.5 text-violet-700" />
              Trending:
            </span>
            {trendingTopics.map((topic) => {
              const active = queryText.toLowerCase() === topic.toLowerCase();
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setQueryText(active ? '' : topic)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-violet-700 bg-violet-50 text-violet-800'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-violet-300 hover:bg-white'
                  }`}
                >
                  #{topic}
                </button>
              );
            })}
          </div>
        )}

        {/* Result Category Switcher */}
        <div className="mt-3 flex flex-wrap gap-1 border-t border-zinc-100 pt-3">
          {(
            [
              ['all', 'All Results'],
              ['posts', `Posts (${filteredPosts.length})`],
              ['resources', `Notes & Quizzes (${filteredNotes.length + filteredQuizzes.length})`],
              ['students', `Students (${filteredPeers.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setExploreTab(key)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition ${
                exploreTab === key
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Recommended Quizzes & Notes */}
      {(exploreTab === 'all' || exploreTab === 'resources') && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Recommended Quizzes */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-bold text-zinc-900">Recommended Quizzes</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('quizzes')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
              >
                Quiz Arena <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-zinc-50" />
              ) : filteredQuizzes.length === 0 ? (
                <p className="text-xs text-zinc-500">No matching quizzes for this filter.</p>
              ) : (
                filteredQuizzes.slice(0, exploreTab === 'resources' ? 12 : 4).map((qz) => {
                  const code = qz.shareCode || qz.id;
                  return (
                    <div
                      key={qz.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-zinc-900">{qz.title}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {qz.classLevel} · {qz.subject} · {qz.questionCount} Qs ·{' '}
                          <span className="font-mono font-semibold text-amber-800">{code}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(code)}
                          title="Copy Quiz ID"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                        >
                          {copiedCode === code ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onLaunchQuiz(code)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 text-[11px] font-semibold text-white hover:bg-zinc-800"
                        >
                          <Play className="h-3 w-3" />
                          Play
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Recommended Student Notes */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-violet-700" />
                <h2 className="text-sm font-bold text-zinc-900">Recommended Student Notes</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('library')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
              >
                Notes Library <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-zinc-50" />
              ) : filteredNotes.length === 0 ? (
                <p className="text-xs text-zinc-500">No matching uploaded notes yet.</p>
              ) : (
                filteredNotes.slice(0, exploreTab === 'resources' ? 12 : 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateSection('library')}
                    className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-left transition hover:border-violet-300"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-zinc-900">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        @{item.authorUsername} · {item.classLevel} · {item.subject} · {item.chapter}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                        item.pricingType === 'free'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {item.pricingType === 'free' ? 'Free' : `${item.priceStars} ★`}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Discover Educational Posts */}
      {(exploreTab === 'all' || exploreTab === 'posts') && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-700" />
              <h2 className="text-sm font-bold text-zinc-900">Educational Posts</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('home')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
            >
              Open Feed <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {loading ? (
              <div className="col-span-2 h-28 animate-pulse rounded-xl bg-zinc-50" />
            ) : filteredPosts.length === 0 ? (
              <p className="col-span-2 py-4 text-center text-xs text-zinc-500">
                No educational posts match this filter yet.
              </p>
            ) : (
              filteredPosts.slice(0, exploreTab === 'posts' ? 18 : 6).map((post) => (
                <div
                  key={post.id}
                  className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 transition hover:border-zinc-300"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(post.authorUid)}
                        className="flex min-w-0 items-center gap-2 text-left"
                      >
                        <CircleAvatar
                          name={post.authorName}
                          avatarUrl={post.authorAvatar}
                          size="sm"
                          goldenVerified={post.authorGolden}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-zinc-900 hover:text-violet-700">
                            {post.authorName}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            @{post.authorUsername} · {post.classLevel} · {post.subject}
                          </p>
                        </div>
                      </button>
                      <span className="text-[11px] text-zinc-400 shrink-0">
                        {formatCircleDate(post.createdAtIso)}
                      </span>
                    </div>

                    <h3 className="mt-2.5 line-clamp-1 text-sm font-bold text-zinc-900">
                      {post.title}
                    </h3>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-zinc-600">
                      {post.body}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-zinc-200/70 pt-2 text-[11px] text-zinc-500">
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3" /> {post.likesCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> {post.commentsCount}
                      </span>
                    </div>
                    {post.sharedQuizId ? (
                      <button
                        type="button"
                        onClick={() => onLaunchQuiz(post.sharedQuizCode || post.sharedQuizId!)}
                        className="font-semibold text-amber-800 hover:underline"
                      >
                        Play Quiz →
                      </button>
                    ) : post.attachmentType === 'pdf' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-violet-700">
                        <FileText className="h-3 w-3" /> PDF
                      </span>
                    ) : (
                      <span className="truncate max-w-[120px]">
                        {post.chapterTopic || post.subject}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Students Directory */}
      {(exploreTab === 'all' || exploreTab === 'students') && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <h2 className="text-sm font-bold text-zinc-900">
            Students &amp; Top Contributors
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredPeers.slice(0, exploreTab === 'students' ? 24 : 6).map((peer) => {
              const isSelf = currentProfile?.uid === peer.uid;
              const isFollowing = followingUids.has(peer.uid);
              return (
                <div
                  key={peer.uid}
                  className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(peer.uid)}
                    className="flex min-w-0 items-center gap-2.5 text-left"
                  >
                    <CircleAvatar
                      name={peer.displayName}
                      avatarUrl={peer.avatarUrl}
                      size="md"
                      goldenVerified={peer.goldenVerified}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-bold text-zinc-900 hover:text-violet-700">
                          {peer.displayName}
                        </span>
                        <ContributorTierBadge
                          tier={peer.contributorTier}
                          goldenVerified={peer.goldenVerified}
                        />
                      </div>
                      <p className="truncate text-[11px] text-zinc-500 tabular-nums">
                        @{peer.username} · {peer.classLevel} · {peer.reputationPoints} EXP
                      </p>
                    </div>
                  </button>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => void handleFollowToggle(peer)}
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                        isFollowing
                          ? 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                          : 'bg-violet-700 text-white hover:bg-violet-800'
                      }`}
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
                  )}
                </div>
              );
            })}
            {filteredPeers.length === 0 && (
              <p className="col-span-2 text-xs text-zinc-500">
                No students match your current search.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Groups & Unsolved Doubts Quick Links when on All */}
      {exploreTab === 'all' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-violet-700" />
                <h2 className="text-sm font-bold text-zinc-900">Study Circle Groups</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('groups')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
              >
                All Groups <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {filteredGroups.slice(0, 3).map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => onNavigateSection('groups')}
                  className="block w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-left transition hover:border-violet-300"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-zinc-900">{grp.name}</span>
                    <span className="text-[11px] font-medium text-zinc-500 shrink-0 tabular-nums">
                      {grp.memberCount} members
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                    {grp.classLevel} · {grp.subject}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-violet-700" />
                <h2 className="text-sm font-bold text-zinc-900">Open Doubts</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('doubts')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
              >
                Doubt Arena <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {recentDoubts.slice(0, 3).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onNavigateSection('doubts')}
                  className="block w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-left transition hover:border-violet-300"
                >
                  <p className="truncate text-xs font-bold text-zinc-900">{d.title}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {d.classLevel} · {d.subject} · {d.answersCount} answers
                  </p>
                </button>
              ))}
              {recentDoubts.length === 0 && (
                <p className="text-xs text-zinc-500">No open doubts match this filter.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

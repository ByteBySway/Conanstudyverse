import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Bookmark,
  Check,
  CheckCircle2,
  FileText,
  Flag,
  Flame,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  PenSquare,
  Play,
  Send,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { CIRCLE_SUBJECTS } from '../../data/studyCircleCatalog';
import {
  addPostComment,
  checkPostLikedByUser,
  deleteCirclePost,
  extractCircleUiError,
  fetchCirclePostsPage,
  fetchPostComments,
  formatCircleDate,
  reportCircleContent,
  toggleBookmarkItem,
  toggleFollowPeer,
  togglePostLike,
} from '../../lib/studyCircleApi';
import {
  fetchMarketplaceNotesApi,
  fetchQuizzesCatalogApi,
  syncFollowSocialApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleClassLevel,
  type CircleComment,
  type CircleFeedSort,
  type CirclePost,
  type CircleProfile,
  type CircleSubject,
  type NoteMarketplaceItem,
  type QuizCatalogSummary,
  type StudyCircleSection,
} from '../../types/studyCircle';
import { CircleAvatar, ContributorTierBadge, ReportContentModal } from './CircleBadge';
import type { CreateModeTab } from './CreateComposerModal';

const YOUTUBE_URL_RE = /(?:youtube\.com|youtu\.be)/i;

interface FeedSectionProps {
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  followingUids: Set<string>;
  blockedUids: Set<string>;
  bookmarkedPostIds: Set<string>;
  newlyCreatedPost?: CirclePost | null;
  onRequireAuth: () => void;
  onProfileMutated: () => void;
  onBookmarksChanged: () => void;
  onFollowingChanged: () => void;
  onBlockUser: (targetUid: string, targetLabel: string) => Promise<void>;
  onOpenUserProfile: (uid: string) => void;
  onOpenCreateModal: (mode?: CreateModeTab) => void;
  onLaunchQuiz: (quizIdOrCode: string) => void;
  onNavigateSection: (sec: StudyCircleSection) => void;
}

export const FeedSection: React.FC<FeedSectionProps> = ({
  activeWorld,
  currentProfile,
  followingUids,
  blockedUids,
  bookmarkedPostIds,
  newlyCreatedPost,
  onRequireAuth,
  onProfileMutated,
  onBookmarksChanged,
  onFollowingChanged,
  onBlockUser,
  onOpenUserProfile,
  onOpenCreateModal,
  onLaunchQuiz,
  onNavigateSection,
}) => {
  const [posts, setPosts] = useState<CirclePost[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [sort, setSort] = useState<CircleFeedSort>('recommended');
  const [classFilter, setClassFilter] = useState<'ALL' | CircleClassLevel>(activeWorld);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CircleSubject>('ALL');

  // Recommended Notes & Quizzes shelf
  const [recNotes, setRecNotes] = useState<NoteMarketplaceItem[]>([]);
  const [recQuizzes, setRecQuizzes] = useState<QuizCatalogSummary[]>([]);

  // Per-post interactive states
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [followPendingUid, setFollowPendingUid] = useState<string | null>(null);
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CircleComment[]>>({});
  const [loadingCommentsId, setLoadingCommentsId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const [reportTarget, setReportTarget] = useState<CirclePost | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setClassFilter(activeWorld);
  }, [activeWorld]);

  useEffect(() => {
    if (!newlyCreatedPost) return;
    if (classFilter !== 'ALL' && classFilter !== newlyCreatedPost.classLevel) {
      setClassFilter(newlyCreatedPost.classLevel);
    }
    setPosts((prev) => {
      if (prev.some((p) => p.id === newlyCreatedPost.id)) return prev;
      return [newlyCreatedPost, ...prev];
    });
    setPublishNotice(
      newlyCreatedPost.attachmentUrl
        ? 'Your photo post is now live in the Home Feed and on your Profile.'
        : 'Your post is now live in the Home Feed and on your Profile.',
    );
    const timer = window.setTimeout(() => setPublishNotice(null), 5000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newlyCreatedPost]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetchMarketplaceNotesApi({ classLevel: activeWorld }).catch(() => []),
      fetchQuizzesCatalogApi(activeWorld).catch(() => []),
    ]).then(([notes, quizzes]) => {
      if (cancelled) return;
      setRecNotes(notes.filter((n) => !blockedUids.has(n.authorUid)).slice(0, 2));
      setRecQuizzes(quizzes.slice(0, 2));
    });
    return () => {
      cancelled = true;
    };
  }, [activeWorld, blockedUids]);

  const loadFeed = useCallback(
    async (append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchCirclePostsPage({
          sort,
          classFilter,
          subjectFilter,
          preferredClass: currentProfile?.classLevel ?? activeWorld,
          followingUids,
          blockedUids,
          cursor: append ? lastDoc : null,
          pageSize: 12,
        });
        setPosts((prev) => {
          const merged = append ? [...prev, ...res.items] : res.items;
          const matchesFilter =
            newlyCreatedPost &&
            (classFilter === 'ALL' || newlyCreatedPost.classLevel === classFilter) &&
            (subjectFilter === 'ALL' || newlyCreatedPost.subject === subjectFilter);
          const withNewest =
            !append &&
            matchesFilter &&
            newlyCreatedPost &&
            !merged.some((p) => p.id === newlyCreatedPost.id)
              ? [newlyCreatedPost, ...merged]
              : merged;
          return withNewest.filter((p) => !blockedUids.has(p.authorUid));
        });
        setLastDoc(res.lastDoc);
        setHasMore(res.hasMore);

        if (currentProfile && res.items.length > 0) {
          const checks = await Promise.all(
            res.items.map(async (p) => ({
              id: p.id,
              liked: await checkPostLikedByUser(p.id, currentProfile.uid),
            })),
          );
          setLikedIds((prev) => {
            const next = new Set(prev);
            checks.forEach((c) => {
              if (c.liked) next.add(c.id);
            });
            return next;
          });
        }
      } catch (err) {
        setErrorMsg(extractCircleUiError(err, 'Unable to load community feed.'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      sort,
      classFilter,
      subjectFilter,
      currentProfile,
      activeWorld,
      followingUids,
      blockedUids,
      lastDoc,
    ],
  );

  useEffect(() => {
    void loadFeed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, classFilter, subjectFilter, activeWorld, blockedUids.size]);

  const handleToggleLike = async (post: CirclePost) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    const currentlyLiked = likedIds.has(post.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (currentlyLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              likesCount: currentlyLiked
                ? Math.max(0, p.likesCount - 1)
                : p.likesCount + 1,
            }
          : p,
      ),
    );
    try {
      await togglePostLike({
        postId: post.id,
        uid: currentProfile.uid,
        currentLikesCount: post.likesCount,
        currentlyLiked,
      });
    } catch {
      void loadFeed(false);
    }
  };

  const handleToggleBookmark = async (post: CirclePost) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    const currentlyBookmarked = bookmarkedPostIds.has(post.id);
    await toggleBookmarkItem({
      uid: currentProfile.uid,
      targetType: 'post',
      targetId: post.id,
      title: post.title,
      subject: post.subject,
      currentlyBookmarked,
      currentCount: post.bookmarksCount,
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              bookmarksCount: currentlyBookmarked
                ? Math.max(0, p.bookmarksCount - 1)
                : p.bookmarksCount + 1,
            }
          : p,
      ),
    );
    onBookmarksChanged();
  };

  const handleToggleFollowAuthor = async (post: CirclePost) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    if (post.authorUid === currentProfile.uid) return;
    setFollowPendingUid(post.authorUid);
    const currentlyFollowing = followingUids.has(post.authorUid);
    try {
      const nextState = await toggleFollowPeer({
        myUid: currentProfile.uid,
        targetProfile: {
          uid: post.authorUid,
          displayName: post.authorName,
          username: post.authorUsername,
          avatarUrl: post.authorAvatar,
          classLevel: post.authorClass,
          bio: '',
          interests: [],
          reputationPoints: 0,
          questionsSolved: 0,
          notesUploaded: 0,
          helpfulAnswersCount: 0,
          postsCount: 0,
          groupsCount: 0,
          contributorTier: post.authorTier,
          goldenVerified: post.authorGolden,
          accountCreatedIso: post.createdAtIso,
        },
        currentlyFollowing,
      });
      await syncFollowSocialApi(post.authorUid, nextState).catch(() => null);
      onFollowingChanged();
    } finally {
      setFollowPendingUid(null);
    }
  };

  const handleSharePost = async (post: CirclePost) => {
    const shareText = post.sharedQuizCode
      ? `StudyVerse Quiz Challenge [${post.sharedQuizCode}]: ${post.sharedQuizTitle || post.title}`
      : `${post.title} — StudyVerse ${post.classLevel} ${post.subject}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedPostId(post.id);
      window.setTimeout(() => setCopiedPostId(null), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const handleToggleComments = async (postId: string) => {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      setReplyParentId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    setReplyParentId(null);
    setCommentError(null);
    if (!commentsByPost[postId]) {
      setLoadingCommentsId(postId);
      try {
        const rows = await fetchPostComments(postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: rows }));
      } finally {
        setLoadingCommentsId(null);
      }
    }
  };

  const handleAddComment = async (post: CirclePost, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    if (!commentDraft.trim()) return;
    if (YOUTUBE_URL_RE.test(commentDraft)) {
      setCommentError('External YouTube links are not permitted in comments.');
      return;
    }
    setCommentError(null);
    setSubmittingComment(true);
    try {
      const created = await addPostComment({
        post,
        author: currentProfile,
        body: commentDraft,
        parentCommentId: replyParentId,
      });
      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] || []), created],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p)),
      );
      setCommentDraft('');
      setReplyParentId(null);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Could not post comment.');
      onProfileMutated();
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    await deleteCirclePost(postId);
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setOpenMenuPostId(null);
  };

  const visiblePosts = posts.filter((p) => !blockedUids.has(p.authorUid));

  return (
    <div className="space-y-4">
      {/* Instagram-inspired Quick Create Strip */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center gap-3">
          <CircleAvatar
            name={currentProfile?.displayName || 'Student'}
            avatarUrl={currentProfile?.avatarUrl}
            size="md"
            goldenVerified={currentProfile?.goldenVerified}
          />
          <button
            type="button"
            onClick={() => {
              if (!currentProfile) {
                onRequireAuth();
                return;
              }
              onOpenCreateModal('text');
            }}
            className="flex min-h-[42px] flex-1 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 text-left text-xs text-zinc-500 transition hover:border-violet-300 hover:bg-white sm:text-sm"
          >
            {currentProfile
              ? `Share a note, summary, or quiz with ${currentProfile.classLevel}...`
              : 'Sign in to post notes, chapter summaries & quiz challenges...'}
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-2.5">
          {(
            [
              ['text', 'Text Post', PenSquare],
              ['image', 'Photo', ImageIcon],
              ['pdf_note', 'PDF Notes', FileText],
              ['quiz_share', 'Share Quiz', Flame],
              ['summary', 'Summary', BookOpen],
            ] as const
          ).map(([modeKey, label, Icon]) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => {
                if (!currentProfile) {
                  onRequireAuth();
                  return;
                }
                onOpenCreateModal(modeKey);
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap"
            >
              <Icon className="h-3.5 w-3.5 text-violet-700" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Feed Sort & World/Subject Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['recommended', 'For You'],
              ['latest', 'Newest'],
              ['following', 'Following'],
              ['trending', 'Trending'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSort(key)}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                sort === key
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter feed by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'ALL' | CircleClassLevel)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-violet-600 focus:outline-none"
          >
            <option value="ALL">All Worlds</option>
            {CIRCLE_CLASS_WORLDS.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter feed by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'ALL' | CircleSubject)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-violet-600 focus:outline-none"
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

      {/* Compact Recommended Notes & Quizzes Strip */}
      {(recNotes.length > 0 || recQuizzes.length > 0) && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <Sparkles className="h-3.5 w-3.5 text-violet-700" />
              Recommended in {activeWorld}
            </span>
            <button
              type="button"
              onClick={() => onNavigateSection('discover')}
              className="text-xs font-semibold text-violet-700 hover:underline"
            >
              Explore All
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recQuizzes.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onLaunchQuiz(q.shareCode || q.id)}
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/40 px-3 py-2 text-left transition hover:border-amber-300"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-zinc-900">{q.title}</p>
                  <p className="text-[11px] text-zinc-500">
                    {q.subject} · {q.questionCount} Qs ·{' '}
                    <span className="font-mono text-amber-800">{q.shareCode || q.id}</span>
                  </p>
                </div>
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white">
                  <Play className="h-3 w-3" />
                </span>
              </button>
            ))}
            {recNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onNavigateSection('library')}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-left transition hover:border-violet-300"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-zinc-900">{n.title}</p>
                  <p className="text-[11px] text-zinc-500">
                    @{n.authorUsername} · {n.subject} ·{' '}
                    {n.pricingType === 'free' ? 'Free Note' : `${n.priceStars} ★`}
                  </p>
                </div>
                <FileText className="h-4 w-4 shrink-0 text-violet-700" />
              </button>
            ))}
          </div>
        </div>
      )}

      {publishNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{publishNotice}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss publish notice"
            onClick={() => setPublishNotice(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Feed Cards */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
          ))}
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-zinc-800">
            {sort === 'following'
              ? 'No posts from peers you follow yet.'
              : 'No posts matching these filters yet.'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Switch to For You or tap Create to share your first chapter summary or quiz!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => {
            const isLiked = likedIds.has(post.id);
            const isBookmarked = bookmarkedPostIds.has(post.id);
            const isFollowingAuthor = followingUids.has(post.authorUid);
            const isAuthor = currentProfile?.uid === post.authorUid;
            const comments = (commentsByPost[post.id] || []).filter(
              (c) => !blockedUids.has(c.authorUid),
            );
            const isCommentsOpen = openCommentsPostId === post.id;
            const topComments = comments.filter((c) => !c.parentCommentId);

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-zinc-200 bg-white shadow-xs transition hover:border-zinc-300"
              >
                {/* Instagram-style Post Header */}
                <div className="flex items-start justify-between gap-3 px-4 pt-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(post.authorUid)}
                      className="shrink-0"
                    >
                      <CircleAvatar
                        name={post.authorName}
                        avatarUrl={post.authorAvatar}
                        size="md"
                        goldenVerified={post.authorGolden}
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(post.authorUid)}
                          className="truncate text-sm font-bold text-zinc-900 hover:text-violet-700"
                        >
                          {post.authorName}
                        </button>
                        <ContributorTierBadge
                          tier={post.authorTier}
                          goldenVerified={post.authorGolden}
                        />
                      </div>
                      <p className="truncate text-xs text-zinc-500">
                        @{post.authorUsername} · {post.classLevel} · {post.subject}
                        {post.chapterTopic ? ` · ${post.chapterTopic}` : ''} ·{' '}
                        {formatCircleDate(post.createdAtIso)}
                      </p>
                    </div>
                  </div>

                  <div className="relative flex shrink-0 items-center gap-1.5">
                    {!isAuthor && (
                      <button
                        type="button"
                        disabled={followPendingUid === post.authorUid}
                        onClick={() => void handleToggleFollowAuthor(post)}
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                          isFollowingAuthor
                            ? 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                            : 'bg-violet-50 text-violet-700 hover:bg-violet-100'
                        }`}
                      >
                        {isFollowingAuthor ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="Post options"
                      onClick={() =>
                        setOpenMenuPostId((prev) => (prev === post.id ? null : post.id))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {openMenuPostId === post.id && (
                      <div className="absolute right-0 top-9 z-20 w-44 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg">
                        {isAuthor ? (
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post.id)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete Post
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuPostId(null);
                                if (!currentProfile) {
                                  onRequireAuth();
                                  return;
                                }
                                setReportTarget(post);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                            >
                              <Flag className="h-3.5 w-3.5" />
                              Report Post
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuPostId(null);
                                if (!currentProfile) {
                                  onRequireAuth();
                                  return;
                                }
                                void onBlockUser(post.authorUid, post.authorUsername);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Block @{post.authorUsername}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Post Content Body */}
                <div className="px-4 pt-3">
                  <h2 className="text-base font-bold leading-snug text-zinc-900">
                    {post.title}
                  </h2>

                  {post.kind === 'summary' ? (
                    <div className="mt-2 rounded-xl border border-violet-100 bg-violet-50/40 p-3.5">
                      <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-violet-700">
                        Chapter Summary · {post.subject}
                      </p>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-800">
                        {post.body}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-zinc-700">
                      {post.body}
                    </p>
                  )}

                  {/* Shared Quiz Challenge Card */}
                  {post.sharedQuizId && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                          <Flame className="h-3.5 w-3.5" />
                          Quiz Challenge · ID{' '}
                          <span className="font-mono">{post.sharedQuizCode || post.sharedQuizId}</span>
                        </p>
                        <p className="mt-0.5 truncate text-sm font-bold text-zinc-900">
                          {post.sharedQuizTitle || post.title}
                        </p>
                        <p className="text-xs text-zinc-600">
                          {post.classLevel} · {post.subject}
                          {post.sharedQuizQuestionCount
                            ? ` · ${post.sharedQuizQuestionCount} MCQs`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLaunchQuiz(post.sharedQuizCode || post.sharedQuizId!)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start Quiz
                      </button>
                    </div>
                  )}
                </div>

                {/* Media Attachment */}
                {post.attachmentUrl && (
                  <div className="mt-3 px-4">
                    {post.attachmentType === 'image' ? (
                      brokenImageIds.has(post.id) ? (
                        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-500">
                          <ImageIcon className="h-4 w-4 shrink-0 text-zinc-400" />
                          <span>Image preview unavailable.</span>
                        </div>
                      ) : (
                        <a
                          href={post.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50"
                        >
                          <img
                            src={post.attachmentUrl}
                            alt={post.title || 'Post photo'}
                            loading="lazy"
                            onError={() =>
                              setBrokenImageIds((prev) => new Set(prev).add(post.id))
                            }
                            className="max-h-96 w-full object-contain"
                          />
                        </a>
                      )
                    ) : (
                      <a
                        href={post.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span className="truncate max-w-[260px]">
                          {post.attachmentName || 'Open PDF Study Material'}
                        </span>
                      </a>
                    )}
                  </div>
                )}

                {/* Instagram-style Action Bar */}
                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 px-3 py-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                        isLiked
                          ? 'bg-rose-50 text-rose-600'
                          : 'text-zinc-600 hover:bg-zinc-100'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                      <span className="tabular-nums">{post.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleComments(post.id)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                        isCommentsOpen
                          ? 'bg-violet-50 text-violet-700'
                          : 'text-zinc-600 hover:bg-zinc-100'
                      }`}
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span className="tabular-nums">{post.commentsCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSharePost(post)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-100"
                    >
                      {copiedPostId === post.id ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="h-4 w-4" />
                          <span className="hidden sm:inline">Share</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label={isBookmarked ? 'Remove saved post' : 'Save post'}
                    onClick={() => void handleToggleBookmark(post)}
                    className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                      isBookmarked
                        ? 'bg-violet-50 text-violet-700'
                        : 'text-zinc-600 hover:bg-zinc-100'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-violet-600' : ''}`} />
                    <span className="hidden sm:inline">
                      {isBookmarked ? 'Saved' : 'Save'}
                    </span>
                  </button>
                </div>

                {/* Moderated Comments Drawer */}
                {isCommentsOpen && (
                  <div className="space-y-3 border-t border-zinc-100 bg-zinc-50/50 px-4 py-3.5">
                    {loadingCommentsId === post.id ? (
                      <p className="text-xs text-zinc-500">Loading comments...</p>
                    ) : topComments.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        No comments yet. Share a constructive note or question below.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {topComments.map((cmt) => {
                          const replies = comments.filter((r) => r.parentCommentId === cmt.id);
                          return (
                            <div key={cmt.id} className="rounded-xl border border-zinc-200/80 bg-white p-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile(cmt.authorUid)}
                                  className="flex items-center gap-1.5 text-left"
                                >
                                  <span className="text-xs font-semibold text-zinc-900 hover:text-violet-700">
                                    {cmt.authorName}
                                  </span>
                                  <ContributorTierBadge tier={cmt.authorTier} />
                                </button>
                                <span className="text-[11px] text-zinc-400">
                                  {formatCircleDate(cmt.createdAtIso)}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-zinc-700">{cmt.body}</p>
                              <button
                                type="button"
                                onClick={() => setReplyParentId(cmt.id)}
                                className="mt-1 text-[11px] font-semibold text-violet-700 hover:underline"
                              >
                                Reply
                              </button>

                              {replies.length > 0 && (
                                <div className="mt-2 space-y-1.5 border-l border-zinc-200 pl-3">
                                  {replies.map((rep) => (
                                    <div key={rep.id} className="text-xs text-zinc-700">
                                      <span className="font-semibold text-zinc-900">
                                        {rep.authorName}:{' '}
                                      </span>
                                      <span>{rep.body}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form onSubmit={(e) => void handleAddComment(post, e)} className="space-y-1.5">
                      {replyParentId && (
                        <div className="flex items-center justify-between text-[11px] text-violet-700">
                          <span>Replying to peer comment</span>
                          <button
                            type="button"
                            onClick={() => setReplyParentId(null)}
                            className="underline"
                          >
                            Cancel reply
                          </button>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={1000}
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder={
                            replyParentId ? 'Write a respectful reply...' : 'Add an academic comment...'
                          }
                          className="min-h-[38px] flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 focus:border-violet-600 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={submittingComment || !commentDraft.trim()}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Post</span>
                        </button>
                      </div>
                      {commentError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700"
                        >
                          {commentError}
                        </p>
                      )}
                    </form>
                  </div>
                )}
              </article>
            );
          })}

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadFeed(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-zinc-200 bg-white px-5 py-2 text-xs font-semibold text-zinc-800 shadow-xs hover:bg-zinc-50 disabled:opacity-50"
              >
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Load More Posts
              </button>
            </div>
          )}
        </div>
      )}

      <ReportContentModal
        isOpen={Boolean(reportTarget)}
        targetLabel="post"
        submitting={submittingReport}
        onClose={() => setReportTarget(null)}
        onSubmit={async (reason) => {
          if (!reportTarget) return;
          setSubmittingReport(true);
          try {
            await reportCircleContent({
              targetType: 'post',
              targetId: reportTarget.id,
              currentReportCount: reportTarget.reportCount,
              currentHidden: reportTarget.isHidden,
              reason,
            });
          } finally {
            setSubmittingReport(false);
          }
        }}
      />
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  Flag,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Plus,
  ThumbsUp,
  X,
} from 'lucide-react';
import { CIRCLE_CHAPTERS_BY_CLASS, CIRCLE_SUBJECTS } from '../../data/studyCircleCatalog';
import {
  compressCircleImage,
  createCircleDoubt,
  enforceCircleModeration,
  extractCircleUiError,
  fetchDoubtAnswers,
  fetchDoubtsPage,
  formatCircleDate,
  markDoubtAnswerHelpful,
  reportCircleContent,
  resolveDoubtWithAnswer,
  submitDoubtAnswer,
  toggleDoubtUpvote,
  uploadCircleAttachment,
} from '../../lib/studyCircleApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleClassLevel,
  type CircleDoubt,
  type CircleDoubtAnswer,
  type CircleProfile,
  type CircleSubject,
} from '../../types/studyCircle';
import { ContributorTierBadge, ReportContentModal } from './CircleBadge';

const YOUTUBE_URL_RE = /(?:youtube\.com|youtu\.be)/i;

interface DoubtArenaSectionProps {
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  blockedUids?: Set<string>;
  onRequireAuth: () => void;
  onProfileMutated: () => void;
  onOpenUserProfile: (uid: string) => void;
}

export const DoubtArenaSection: React.FC<DoubtArenaSectionProps> = ({
  activeWorld,
  currentProfile,
  blockedUids,
  onRequireAuth,
  onProfileMutated,
  onOpenUserProfile,
}) => {
  const [doubts, setDoubts] = useState<CircleDoubt[]>([]);
  const [loading, setLoading] = useState(true);
  const [wallTab, setWallTab] = useState<'all' | 'unsolved' | 'resolved'>('unsolved');
  const [classFilter, setClassFilter] = useState<'ALL' | CircleClassLevel>(activeWorld);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CircleSubject>('ALL');

  useEffect(() => {
    setClassFilter(activeWorld);
  }, [activeWorld]);

  // Ask Doubt form
  const [classLevel, setClassLevel] = useState<CircleClassLevel>(
    currentProfile?.classLevel ?? activeWorld,
  );
  const [subject, setSubject] = useState<CircleSubject>('Mathematics');
  const [chapter, setChapter] = useState(
    CIRCLE_CHAPTERS_BY_CLASS[activeWorld].Mathematics[0] || 'Real Numbers',
  );
  const [askOpen, setAskOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submittingDoubt, setSubmittingDoubt] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  useEffect(() => {
    if (currentProfile?.classLevel) {
      setClassLevel(currentProfile.classLevel);
      setChapter(CIRCLE_CHAPTERS_BY_CLASS[currentProfile.classLevel][subject][0] || '');
    }
  }, [currentProfile?.classLevel, subject]);

  // Expanded Doubt & Answers
  const [activeDoubtId, setActiveDoubtId] = useState<string | null>(null);
  const [answersByDoubt, setAnswersByDoubt] = useState<Record<string, CircleDoubtAnswer[]>>({});
  const [loadingAnswersId, setLoadingAnswersId] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<Set<string>>(new Set());

  const [reportTarget, setReportTarget] = useState<CircleDoubt | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);

  const isForeignWorld = Boolean(currentProfile && currentProfile.classLevel !== activeWorld);

  const loadDoubts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchDoubtsPage({
        filter: wallTab,
        classFilter,
        subjectFilter,
        pageSize: 20,
      });
      setDoubts(res.items);
    } finally {
      setLoading(false);
    }
  }, [wallTab, classFilter, subjectFilter]);

  useEffect(() => {
    void loadDoubts();
  }, [loadDoubts]);

  const handleClassOrSubjectChange = (nextClass: CircleClassLevel, nextSub: CircleSubject) => {
    setClassLevel(nextClass);
    setSubject(nextSub);
    const chapters = CIRCLE_CHAPTERS_BY_CLASS[nextClass][nextSub] || [];
    setChapter(chapters[0] || '');
  };

  const handleCreateDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    if (YOUTUBE_URL_RE.test(title) || YOUTUBE_URL_RE.test(description)) {
      setAskError('YouTube links are not allowed inside Study Circle.');
      return;
    }
    setAskError(null);
    setSubmittingDoubt(true);
    try {
      let imageUrl = '';
      if (imageFile) {
        await enforceCircleModeration(currentProfile, [title, description, chapter]);
        const up = await uploadCircleAttachment({
          file: imageFile,
          section: 'doubts',
          allowPdf: false,
        });
        imageUrl = up.url;
      }
      const created = await createCircleDoubt({
        author: currentProfile,
        classLevel: currentProfile.classLevel,
        subject,
        chapter,
        title,
        description,
        imageUrl,
      });
      setDoubts((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setImageFile(null);
      setAskOpen(false);
      setActiveDoubtId(created.id);
    } catch (err) {
      setAskError(extractCircleUiError(err, 'Unable to post question.'));
    } finally {
      setSubmittingDoubt(false);
    }
  };

  const handleExpandDoubt = async (doubtId: string) => {
    if (activeDoubtId === doubtId) {
      setActiveDoubtId(null);
      setReplyParentId(null);
      return;
    }
    setActiveDoubtId(doubtId);
    setReplyParentId(null);
    setAnswerError(null);
    if (!answersByDoubt[doubtId]) {
      setLoadingAnswersId(doubtId);
      try {
        const rows = await fetchDoubtAnswers(doubtId);
        setAnswersByDoubt((prev) => ({ ...prev, [doubtId]: rows }));
      } finally {
        setLoadingAnswersId(null);
      }
    }
  };

  const handlePostAnswer = async (doubt: CircleDoubt, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    if (!answerDraft.trim()) return;
    if (YOUTUBE_URL_RE.test(answerDraft)) {
      setAnswerError('External YouTube links are not permitted in Doubt Arena answers.');
      return;
    }
    setAnswerError(null);
    setSubmittingAnswer(true);
    try {
      const created = await submitDoubtAnswer({
        doubt,
        author: currentProfile,
        body: answerDraft,
        parentAnswerId: replyParentId,
      });
      setAnswersByDoubt((prev) => ({
        ...prev,
        [doubt.id]: [...(prev[doubt.id] || []), created],
      }));
      setDoubts((prev) =>
        prev.map((d) => (d.id === doubt.id ? { ...d, answersCount: d.answersCount + 1 } : d)),
      );
      setAnswerDraft('');
      setReplyParentId(null);
      onProfileMutated();
    } catch (err) {
      setAnswerError(err instanceof Error ? err.message : 'Unable to submit solution.');
      onProfileMutated();
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleUpvote = async (doubt: CircleDoubt) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    const currentlyUpvoted = upvotedIds.has(doubt.id);
    const res = await toggleDoubtUpvote({
      doubtId: doubt.id,
      uid: currentProfile.uid,
      currentUpvotes: doubt.upvotesCount,
      currentlyUpvoted,
    });
    setUpvotedIds((prev) => {
      const next = new Set(prev);
      if (res.upvoted) next.add(doubt.id);
      else next.delete(doubt.id);
      return next;
    });
    setDoubts((prev) =>
      prev.map((d) => (d.id === doubt.id ? { ...d, upvotesCount: res.upvotesCount } : d)),
    );
  };

  const handleMarkHelpful = async (doubt: CircleDoubt, ans: CircleDoubtAnswer) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    const updated = await markDoubtAnswerHelpful({
      doubt,
      answer: ans,
      viewerUid: currentProfile.uid,
    });
    setAnswersByDoubt((prev) => ({
      ...prev,
      [doubt.id]: (prev[doubt.id] || []).map((a) => (a.id === ans.id ? updated : a)),
    }));
    onProfileMutated();
  };

  const handleMarkResolved = async (doubt: CircleDoubt, ans: CircleDoubtAnswer) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    const updated = await resolveDoubtWithAnswer({
      doubt,
      acceptedAnswer: ans,
      authorUid: currentProfile.uid,
    });
    setDoubts((prev) => prev.map((d) => (d.id === doubt.id ? updated : d)));
    onProfileMutated();
  };

  const chapterOptions = CIRCLE_CHAPTERS_BY_CLASS[classLevel][subject] || [];
  const visibleDoubts = blockedUids?.size
    ? doubts.filter((d) => !blockedUids.has(d.authorUid))
    : doubts;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              {activeWorld} Peer Doubt Arena
            </h1>
            <p className="text-xs text-zinc-500">
              Ask chapter-specific doubts, compare multiple student solutions, and earn reputation by helping classmates.
            </p>
          </div>
          <button
            type="button"
            disabled={isForeignWorld}
            onClick={() => {
              if (!currentProfile) {
                onRequireAuth();
                return;
              }
              setAskOpen((prev) => !prev);
            }}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {askOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {askOpen
              ? 'Close'
              : isForeignWorld
                ? `Ask in ${currentProfile?.classLevel}`
                : 'Ask Doubt'}
          </button>
        </div>

        {askOpen && !isForeignWorld && (
          <form onSubmit={handleCreateDoubt} className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700">
                {currentProfile?.classLevel || activeWorld}
              </div>

              <select
                value={subject}
                onChange={(e) =>
                  handleClassOrSubjectChange(classLevel, e.target.value as CircleSubject)
                }
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-800 focus:border-violet-600 focus:bg-white focus:outline-none"
              >
                {CIRCLE_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <select
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800 focus:border-violet-600 focus:bg-white focus:outline-none"
              >
                {chapterOptions.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              required
              minLength={5}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Question title (e.g., Why does resistance become 1/4th when wire is halved?)"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm font-medium text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
            />

            <textarea
              required
              minLength={8}
              maxLength={3000}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write what you tried so peers can pinpoint your exact doubt..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100">
                <ImageIcon className="h-3.5 w-3.5 text-violet-700" />
                <span>{imageFile ? imageFile.name.slice(0, 28) : 'Attach Question Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="sr-only"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    setAskError(null);
                    if (!picked) {
                      setImageFile(null);
                      return;
                    }
                    void compressCircleImage(picked)
                      .then(setImageFile)
                      .catch((err) => {
                        setImageFile(null);
                        setAskError(
                          extractCircleUiError(
                            err,
                            'Please select a valid JPG, JPEG, PNG, or WEBP image.',
                          ),
                        );
                      });
                  }}
                />
              </label>

              <button
                type="submit"
                disabled={submittingDoubt}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {submittingDoubt ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Posting...
                  </>
                ) : (
                  'Post to Doubt Arena'
                )}
              </button>
            </div>

            {askError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {askError}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Unsolved Wall Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['unsolved', 'Unsolved Wall'],
              ['all', 'All Questions'],
              ['resolved', 'Resolved'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setWallTab(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                wallTab === key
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
            aria-label="Filter doubts by class"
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
            aria-label="Filter doubts by subject"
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

      {/* Doubt Cards */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
          ))}
        </div>
      ) : visibleDoubts.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <HelpCircle className="mx-auto h-7 w-7 text-zinc-400" />
          <p className="mt-2 text-sm font-semibold text-zinc-800">
            {wallTab === 'unsolved'
              ? 'No unsolved doubts in this filter right now!'
              : 'No doubts posted for this filter yet.'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Click Ask Doubt to post your NCERT or PYQ problem for peer solutions.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleDoubts.map((doubt) => {
            const isExpanded = activeDoubtId === doubt.id;
            const isAuthor = currentProfile?.uid === doubt.authorUid;
            const isUpvoted = upvotedIds.has(doubt.id);
            const answers = (answersByDoubt[doubt.id] || []).filter(
              (a) => !blockedUids?.has(a.authorUid),
            );
            const topAnswers = answers.filter((a) => !a.parentAnswerId);

            return (
              <article
                key={doubt.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="font-semibold text-violet-700">
                        {doubt.classLevel} · {doubt.subject}
                      </span>
                      <span>·</span>
                      <span className="truncate max-w-[220px]">{doubt.chapter}</span>
                      <span>·</span>
                      <span>{formatCircleDate(doubt.createdAtIso)}</span>
                    </div>
                    <h2 className="mt-1 text-base font-bold text-zinc-900">{doubt.title}</h2>
                  </div>

                  {doubt.isResolved ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                      <CheckCircle2 className="h-3 w-3" />
                      Resolved
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                      Needs Help
                    </span>
                  )}
                </div>

                <p className="mt-2 whitespace-pre-line text-sm text-zinc-700">{doubt.description}</p>

                {doubt.imageUrl && (
                  <a
                    href={doubt.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 block overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50"
                  >
                    <img
                      src={doubt.imageUrl}
                      alt={doubt.title}
                      loading="lazy"
                      className="max-h-72 w-full object-contain"
                    />
                  </a>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleUpvote(doubt)}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                        isUpvoted
                          ? 'bg-violet-50 text-violet-700'
                          : 'text-zinc-600 hover:bg-zinc-100'
                      }`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span className="tabular-nums">{doubt.upvotesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleExpandDoubt(doubt.id)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-zinc-100 px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-200"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>
                        {isExpanded ? 'Hide Solutions' : `Solutions (${doubt.answersCount})`}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(doubt.authorUid)}
                      className="hover:text-violet-700"
                    >
                      Asked by <span className="font-medium text-zinc-800">{doubt.authorName}</span>
                    </button>
                    {!isAuthor && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentProfile) {
                            onRequireAuth();
                            return;
                          }
                          setReportTarget(doubt);
                        }}
                        aria-label="Report doubt"
                        className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Solutions & Peer Replies Thread */}
                {isExpanded && (
                  <div className="mt-3 space-y-3 border-t border-zinc-100 pt-3">
                    {loadingAnswersId === doubt.id ? (
                      <p className="text-xs text-zinc-500">Loading peer solutions...</p>
                    ) : topAnswers.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        No solutions yet. Be the first student to solve this doubt (+10 pts)!
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {topAnswers.map((ans) => {
                          const isAccepted = doubt.acceptedAnswerId === ans.id;
                          const replies = answers.filter((r) => r.parentAnswerId === ans.id);
                          return (
                            <div
                              key={ans.id}
                              className={`rounded-xl border p-3 ${
                                isAccepted
                                  ? 'border-emerald-300 bg-emerald-50/40'
                                  : 'border-zinc-200 bg-zinc-50/70'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile(ans.authorUid)}
                                  className="flex flex-wrap items-center gap-1.5 text-left"
                                >
                                  <span className="text-xs font-semibold text-zinc-900 hover:text-violet-700">
                                    {ans.authorName}
                                  </span>
                                  <ContributorTierBadge
                                    tier={ans.authorTier}
                                    goldenVerified={ans.authorGolden}
                                  />
                                </button>
                                <div className="flex items-center gap-2">
                                  {isAccepted && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Accepted Solution
                                    </span>
                                  )}
                                  <span className="text-[11px] text-zinc-400">
                                    {formatCircleDate(ans.createdAtIso)}
                                  </span>
                                </div>
                              </div>

                              <p className="mt-2 whitespace-pre-line text-sm text-zinc-800">
                                {ans.body}
                              </p>

                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleMarkHelpful(doubt, ans)}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                                    ans.isHelpful
                                      ? 'border-violet-200 bg-violet-50 text-violet-700'
                                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                                  }`}
                                >
                                  <ThumbsUp className="h-3 w-3" />
                                  Helpful ({ans.helpfulCount})
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setReplyParentId(ans.id)}
                                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                                >
                                  Reply
                                </button>

                                {isAuthor && !doubt.isResolved && (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkResolved(doubt, ans)}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Accept &amp; Resolve
                                  </button>
                                )}
                              </div>

                              {replies.length > 0 && (
                                <div className="mt-2.5 space-y-1.5 border-l border-zinc-200 pl-3">
                                  {replies.map((r) => (
                                    <div key={r.id} className="text-xs text-zinc-700">
                                      <span className="font-semibold text-zinc-900">
                                        {r.authorName}:{' '}
                                      </span>
                                      <span>{r.body}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Add Solution Form */}
                    <form
                      onSubmit={(e) => void handlePostAnswer(doubt, e)}
                      className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
                    >
                      {replyParentId && (
                        <div className="flex items-center justify-between text-[11px] text-violet-700">
                          <span>Replying directly to peer solution</span>
                          <button
                            type="button"
                            onClick={() => setReplyParentId(null)}
                            className="underline"
                          >
                            Switch to full answer
                          </button>
                        </div>
                      )}
                      <textarea
                        rows={2}
                        maxLength={3000}
                        value={answerDraft}
                        onChange={(e) => setAnswerDraft(e.target.value)}
                        placeholder={
                          replyParentId
                            ? 'Write your follow-up reply...'
                            : 'Write a clear step-by-step solution (+10 pts, +25 pts if accepted)...'
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-violet-600 focus:outline-none"
                      />
                      {answerError && (
                        <p
                          role="alert"
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                        >
                          {answerError}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submittingAnswer || !answerDraft.trim()}
                          className="rounded-xl bg-violet-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                        >
                          {submittingAnswer
                            ? 'Posting...'
                            : replyParentId
                              ? 'Post Reply'
                              : 'Submit Solution'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ReportContentModal
        isOpen={Boolean(reportTarget)}
        targetLabel="question"
        submitting={submittingReport}
        onClose={() => setReportTarget(null)}
        onSubmit={async (reason) => {
          if (!reportTarget) return;
          setSubmittingReport(true);
          try {
            await reportCircleContent({
              targetType: 'doubt',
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

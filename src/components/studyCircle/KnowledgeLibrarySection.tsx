import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Download,
  Eye,
  FileText,
  Flag,
  Heart,
  Image as ImageIcon,
  Loader2,
  Lock,
  Megaphone,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  CIRCLE_CHAPTERS_BY_CLASS,
  CIRCLE_RESOURCE_TYPES,
  CIRCLE_SUBJECTS,
} from '../../data/studyCircleCatalog';
import { enforceCircleModeration, formatCircleDate } from '../../lib/studyCircleApi';
import {
  fetchAuthorizedNoteResource,
  fetchMarketplaceNotesApi,
  promoteNoteApi,
  reactMarketplaceNoteApi,
  submitReportOrAppealApi,
  unlockPremiumNoteApi,
  uploadMarketplaceNoteApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  ECONOMY_PRICING,
  type CircleClassLevel,
  type CircleProfile,
  type CircleResourceType,
  type CircleSubject,
  type NoteMarketplaceItem,
  type WalletSummary,
} from '../../types/studyCircle';
import { ReportContentModal } from './CircleBadge';

const YOUTUBE_URL_RE = /(?:youtube\.com|youtu\.be)/i;

interface KnowledgeLibrarySectionProps {
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  emailVerified: boolean;
  wallet: WalletSummary | null;
  bookmarkedLibraryIds?: Set<string>;
  onRequireAuth: () => void;
  onProfileMutated: () => void;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onBookmarksChanged?: () => void;
  onOpenUserProfile: (uid: string) => void;
  onOpenWallet: () => void;
}

export const KnowledgeLibrarySection: React.FC<KnowledgeLibrarySectionProps> = ({
  activeWorld,
  currentProfile,
  emailVerified,
  wallet,
  onRequireAuth,
  onProfileMutated,
  onWalletUpdated,
  onOpenUserProfile,
  onOpenWallet,
}) => {
  const [notes, setNotes] = useState<NoteMarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'ALL' | CircleClassLevel>(activeWorld);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CircleSubject>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | CircleResourceType>('ALL');
  const [pricingFilter, setPricingFilter] = useState<'ALL' | 'free' | 'premium'>('ALL');

  // Upload Drawer
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [resourceType, setResourceType] = useState<CircleResourceType>('Handwritten Notes (PDF)');
  const [classLevel, setClassLevel] = useState<CircleClassLevel>(
    currentProfile?.classLevel ?? activeWorld,
  );
  const [subject, setSubject] = useState<CircleSubject>('Science');
  const [chapter, setChapter] = useState(
    CIRCLE_CHAPTERS_BY_CLASS[currentProfile?.classLevel ?? activeWorld].Science[0],
  );
  const [customChapter, setCustomChapter] = useState('');
  const [pricingType, setPricingType] = useState<'free' | 'premium'>('free');
  const [priceStars, setPriceStars] = useState<number>(20);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  // Authorized file viewer modal (avoids window.open & protects paid storage URLs)
  const [viewerNote, setViewerNote] = useState<NoteMarketplaceItem | null>(null);
  const [viewerResource, setViewerResource] = useState<{ url: string; isObjectUrl: boolean } | null>(
    null,
  );
  const [loadingViewer, setLoadingViewer] = useState(false);

  const [reportTarget, setReportTarget] = useState<NoteMarketplaceItem | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    setClassFilter(activeWorld);
    const defaultClass = currentProfile?.classLevel || activeWorld;
    setClassLevel(defaultClass);
    setChapter(CIRCLE_CHAPTERS_BY_CLASS[defaultClass][subject]?.[0] || 'General');
  }, [activeWorld, currentProfile?.classLevel]);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMarketplaceNotesApi({
        classLevel: classFilter === 'ALL' ? undefined : classFilter,
        subject: subjectFilter === 'ALL' ? undefined : subjectFilter,
      });
      setNotes(list);
    } catch {
      setNotes([]);
    } finally {
      setLoading(false);
    }
  }, [classFilter, subjectFilter]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    return () => {
      if (viewerResource?.isObjectUrl) URL.revokeObjectURL(viewerResource.url);
    };
  }, [viewerResource]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    if (!file) {
      setUploadError('Please select a PDF or note image file to upload.');
      return;
    }
    const finalChapter =
      chapter === 'Custom Chapter / Topic' ? customChapter.trim() || 'Custom Topic' : chapter;
    if (
      YOUTUBE_URL_RE.test(title) ||
      YOUTUBE_URL_RE.test(description) ||
      YOUTUBE_URL_RE.test(previewText) ||
      YOUTUBE_URL_RE.test(finalChapter)
    ) {
      setUploadError('YouTube links are not allowed inside Study Circle notes.');
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      await enforceCircleModeration(currentProfile, [
        title,
        description,
        previewText,
        finalChapter,
      ]);
      const created = await uploadMarketplaceNoteApi({
        file,
        title,
        description,
        previewText,
        resourceType,
        classLevel,
        subject,
        chapter: finalChapter,
        pricingType,
        priceStars: pricingType === 'premium' ? priceStars : 0,
      });
      setNotes((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setPreviewText('');
      setCustomChapter('');
      setFile(null);
      setUploadOpen(false);
      setActionMsg(
        created.moderationStatus === 'approved'
          ? 'Notes published to the Student Notes Library!'
          : 'Notes uploaded! Visible to you now and awaiting Admin approval before appearing publicly.',
      );
      onProfileMutated();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload note.');
    } finally {
      setUploading(false);
    }
  };

  const handleUnlockNote = async (note: NoteMarketplaceItem) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setActionErr(null);
    setActionMsg(null);
    setUnlockingId(note.id);
    try {
      const res = await unlockPremiumNoteApi(note.id);
      onWalletUpdated(res.wallet);
      setNotes((prev) => prev.map((x) => (x.id === note.id ? res.note : x)));
      setActionMsg(`Unlocked "${note.title}"! Click View / Download to read it.`);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Unable to unlock note.');
    } finally {
      setUnlockingId(null);
    }
  };

  const handlePromoteNote = async (note: NoteMarketplaceItem) => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setActionErr(null);
    setActionMsg(null);
    setPromotingId(note.id);
    try {
      const res = await promoteNoteApi(note.id);
      onWalletUpdated(res.wallet);
      setNotes((prev) => prev.map((x) => (x.id === note.id ? res.note : x)));
      setActionMsg(`"${note.title}" promoted for 7 days in ${note.classLevel} ${note.subject}!`);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Unable to promote note.');
    } finally {
      setPromotingId(null);
    }
  };

  const handleReact = async (note: NoteMarketplaceItem, action: 'like' | 'helpful') => {
    if (!currentProfile) {
      onRequireAuth();
      return;
    }
    setActionErr(null);
    try {
      const updated = await reactMarketplaceNoteApi(note.id, action);
      setNotes((prev) => prev.map((x) => (x.id === note.id ? updated : x)));
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not save reaction.');
    }
  };

  const handleOpenNoteFile = async (note: NoteMarketplaceItem) => {
    setActionErr(null);
    setLoadingViewer(true);
    setViewerNote(note);
    try {
      if (viewerResource?.isObjectUrl) {
        URL.revokeObjectURL(viewerResource.url);
      }
      setViewerResource(null);
      const resource = await fetchAuthorizedNoteResource(note.id);
      setViewerResource(resource);
    } catch (err) {
      setViewerNote(null);
      setActionErr(err instanceof Error ? err.message : 'Could not open study file.');
    } finally {
      setLoadingViewer(false);
    }
  };

  const closeViewer = () => {
    if (viewerResource?.isObjectUrl) URL.revokeObjectURL(viewerResource.url);
    setViewerResource(null);
    setViewerNote(null);
  };

  const filteredNotes = notes.filter((n) => {
    if (typeFilter !== 'ALL' && n.resourceType !== typeFilter) return false;
    if (pricingFilter !== 'ALL' && n.pricingType !== pricingFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.chapter.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.authorUsername.toLowerCase().includes(q) ||
        n.authorName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const chapterChoices = CIRCLE_CHAPTERS_BY_CLASS[classLevel][subject] || ['General'];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              Student Notes Library
            </h1>
            <p className="text-xs text-zinc-500">
              100% student-uploaded handwritten PDFs, chapter-wise notes, revision sheets, mind maps, important questions &amp; summaries. Free or Premium (Stars), with permanent creator attribution.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentProfile) {
                onRequireAuth();
                return;
              }
              setUploadOpen((prev) => !prev);
            }}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 whitespace-nowrap"
          >
            {uploadOpen ? <X className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
            {uploadOpen ? 'Close Upload' : 'Upload Student Notes'}
          </button>
        </div>

        {uploadOpen && (
          <form onSubmit={handleUploadSubmit} className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
            {!emailVerified && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Verify your email address first before publishing notes to the Marketplace.
              </p>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <select
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value as CircleResourceType)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-800"
              >
                {CIRCLE_RESOURCE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>

              <select
                value={classLevel}
                onChange={(e) => {
                  const next = e.target.value as CircleClassLevel;
                  setClassLevel(next);
                  setChapter(CIRCLE_CHAPTERS_BY_CLASS[next][subject][0] || 'General');
                }}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-800"
              >
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>

              <select
                value={subject}
                onChange={(e) => {
                  const next = e.target.value as CircleSubject;
                  setSubject(next);
                  setChapter(CIRCLE_CHAPTERS_BY_CLASS[classLevel][next][0] || 'General');
                }}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-800"
              >
                {CIRCLE_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800"
              >
                {chapterChoices.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            {chapter === 'Custom Chapter / Topic' && (
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={customChapter}
                onChange={(e) => setCustomChapter(e.target.value)}
                placeholder="Enter exact chapter or subject topic name..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900"
              />
            )}

            <input
              type="text"
              required
              minLength={4}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Notes title (e.g., Electricity Formula Sheet + Solved NCERT Numericals)"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm font-medium text-zinc-900"
            />

            <textarea
              required
              minLength={8}
              maxLength={800}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summary of topics covered, exam relevance, and page quality..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900"
            />

            <textarea
              maxLength={400}
              rows={2}
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder="Public preview snippet (key formulas/highlights visible before unlocking)..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-800"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                  Pricing Mode
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPricingType('free')}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-semibold border ${
                      pricingType === 'free'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-zinc-200 bg-white text-zinc-600'
                    }`}
                  >
                    Free Note
                  </button>
                  <button
                    type="button"
                    onClick={() => setPricingType('premium')}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-semibold border ${
                      pricingType === 'premium'
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-zinc-200 bg-white text-zinc-600'
                    }`}
                  >
                    Premium (Stars)
                  </button>
                </div>
              </div>

              {pricingType === 'premium' && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Unlock Price (5–500 ★)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={priceStars}
                    onChange={(e) => setPriceStars(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-900"
                  />
                </div>
              )}

              <div className="flex items-end">
                <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100">
                  <Plus className="h-3.5 w-3.5 text-violet-700" />
                  <span className="truncate">{file ? file.name : 'Choose PDF or Note Image'}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>

            {uploadError && <p className="text-xs text-rose-600">{uploadError}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Publishing...
                  </>
                ) : (
                  'Publish to Marketplace'
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-zinc-200 bg-white p-3 sm:grid-cols-5">
        <div className="relative sm:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chapters, authors..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-1.5 pl-9 pr-3 text-xs text-zinc-900"
          />
        </div>
        <select
          aria-label="Filter library by class"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value as 'ALL' | CircleClassLevel)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700"
        >
          <option value="ALL">All Class Worlds</option>
          {CIRCLE_CLASS_WORLDS.map((cls) => (
            <option key={cls} value={cls}>
              {cls}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter library by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as 'ALL' | CircleSubject)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700"
        >
          <option value="ALL">All Subjects</option>
          {CIRCLE_SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter library by format"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | CircleResourceType)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700"
        >
          <option value="ALL">All Formats</option>
          {CIRCLE_RESOURCE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter library by pricing"
          value={pricingFilter}
          onChange={(e) => setPricingFilter(e.target.value as 'ALL' | 'free' | 'premium')}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700"
        >
          <option value="ALL">Free &amp; Premium</option>
          <option value="free">Free Notes Only</option>
          <option value="premium">Premium Notes Only</option>
        </select>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <span>{actionErr}</span>
          {actionErr.toLowerCase().includes('stars') && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Buy Stars
            </button>
          )}
        </div>
      )}

      {/* Notes Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-zinc-200 bg-white" />
          ))}
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <FileText className="mx-auto h-7 w-7 text-zinc-400" />
          <p className="mt-2 text-sm font-semibold text-zinc-800">
            No study notes match your current filters yet.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Publish original Free or Premium notes to climb the Weekly Top 10 Creator Leaderboard!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredNotes.map((note) => {
            const isAuthor = currentProfile?.uid === note.authorUid;
            const sizeKb = Math.max(1, Math.round(note.fileSizeBytes / 1024));
            const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

            return (
              <article
                key={note.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 shadow-xs ${
                  note.isPromotedNow
                    ? 'border-amber-300 bg-amber-50/20'
                    : 'border-zinc-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                        {note.fileType === 'pdf' ? (
                          <FileText className="h-3 w-3" />
                        ) : (
                          <ImageIcon className="h-3 w-3" />
                        )}
                        {note.resourceType}
                      </span>
                      {note.isPromotedNow && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                          <Megaphone className="h-3 w-3" />
                          Promoted
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                          note.pricingType === 'free'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {note.pricingType === 'free' ? 'Free' : `Premium · ${note.priceStars} ★`}
                      </span>
                      <span className="text-[11px] text-zinc-400">{sizeLabel}</span>
                    </div>
                  </div>

                  <h2 className="mt-2 text-base font-bold text-zinc-900 leading-snug">
                    {note.title}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-zinc-500">
                    {note.classLevel} · {note.subject} · {note.chapter}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-600">{note.description}</p>

                  {note.previewText && (
                    <div className="mt-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs text-zinc-700">
                      <span className="font-semibold text-zinc-900">Preview: </span>
                      {note.previewText}
                    </div>
                  )}

                  {note.moderationStatus !== 'approved' && (
                    <p
                      className={`mt-2 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                        note.moderationStatus === 'pending_approval'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {note.moderationStatus === 'pending_approval'
                        ? 'Pending Admin Approval (visible only to you until approved)'
                        : `${note.moderationStatus.replace(/_/g, ' ')}: ${note.moderationReason || 'Held for review'}`}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-2.5 border-t border-zinc-100 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(note.authorUid)}
                      className="inline-flex flex-wrap items-center gap-1.5 text-left hover:text-violet-700"
                    >
                      <span>
                        Creator:{' '}
                        <strong className="text-zinc-900">
                          {note.originalCreatorAttribution || `@${note.authorUsername}`}
                        </strong>{' '}
                        <span className="text-[11px] text-zinc-500">({note.authorName})</span>
                      </span>
                      {note.creatorOfTheWeek && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          <Sparkles className="h-2.5 w-2.5" /> Creator of the Week
                        </span>
                      )}
                    </button>
                    <span className="text-[11px] text-zinc-400">
                      {formatCircleDate(note.createdAtIso)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleReact(note, 'like')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${
                          note.viewerLiked
                            ? 'bg-violet-50 text-violet-700'
                            : 'text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${note.viewerLiked ? 'fill-violet-700' : ''}`}
                        />
                        <span className="tabular-nums">{note.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleReact(note, 'helpful')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${
                          note.viewerRatedHelpful
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{note.helpfulCount} Helpful</span>
                      </button>

                      {!isAuthor && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentProfile) {
                              onRequireAuth();
                              return;
                            }
                            setReportTarget(note);
                          }}
                          aria-label="Report note"
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isAuthor && !note.isPromotedNow && (
                        <button
                          type="button"
                          disabled={promotingId === note.id}
                          onClick={() => void handlePromoteNote(note)}
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <Coins className="h-3.5 w-3.5" />
                          {promotingId === note.id
                            ? 'Promoting...'
                            : `Promote (${ECONOMY_PRICING.promoteNote7DaysStars} ★)`}
                        </button>
                      )}

                      {note.viewerUnlocked ? (
                        <button
                          type="button"
                          onClick={() => void handleOpenNoteFile(note)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                        >
                          {note.pricingType === 'premium' ? (
                            <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          View / Download ({note.downloadsCount})
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={unlockingId === note.id}
                          onClick={() => void handleUnlockNote(note)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-400 disabled:opacity-50"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          {unlockingId === note.id
                            ? 'Unlocking...'
                            : `Unlock (${note.priceStars} ★)`}
                        </button>
                      )}
                    </div>
                  </div>

                  {note.viewerUnlocked === false && wallet && wallet.totalStars < note.priceStars && (
                    <p className="text-[11px] text-zinc-500 text-right">
                      Balance: {wallet.totalStars} ★ — need {note.priceStars - wallet.totalStars} more Stars
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* In-App Protected Note File Viewer Modal */}
      {(viewerNote || loadingViewer) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-zinc-900">
                  {viewerNote?.title || 'Loading note...'}
                </h2>
                <p className="text-xs text-zinc-500">{viewerNote?.fileName}</p>
              </div>
              <div className="flex items-center gap-2">
                {viewerResource && viewerNote && (
                  <a
                    href={viewerResource.url}
                    download={viewerNote.fileName || 'studyverse-note'}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Copy
                  </a>
                )}
                <button
                  type="button"
                  onClick={closeViewer}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                  aria-label="Close note viewer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-zinc-100 p-4">
              {loadingViewer || !viewerResource ? (
                <div className="flex h-64 items-center justify-center text-xs text-zinc-600">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Decrypting authorized note stream...
                </div>
              ) : viewerNote?.fileType === 'pdf' ? (
                <iframe
                  title={viewerNote.title}
                  src={viewerResource.url}
                  className="h-[70vh] w-full rounded-xl border border-zinc-200 bg-white"
                />
              ) : (
                <img
                  src={viewerResource.url}
                  alt={viewerNote?.title || 'Note attachment'}
                  className="mx-auto max-h-[70vh] rounded-xl border border-zinc-200 bg-white object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ReportContentModal
        isOpen={Boolean(reportTarget)}
        targetLabel="student note"
        submitting={submittingReport}
        onClose={() => setReportTarget(null)}
        onSubmit={async (reason, category) => {
          if (!reportTarget) return;
          setSubmittingReport(true);
          try {
            await submitReportOrAppealApi({
              type: 'content_report',
              reportCategory: category,
              targetType: 'note',
              targetId: reportTarget.id,
              reason,
            });
            setActionMsg(
              category === 'copyright' || category === 'inappropriate'
                ? 'Report submitted. This note has been held for immediate Admin moderation review.'
                : 'Report submitted for Admin review. Thank you for keeping Student Notes Library clean.',
            );
            void loadNotes();
          } finally {
            setSubmittingReport(false);
          }
        }}
      />
    </div>
  );
};

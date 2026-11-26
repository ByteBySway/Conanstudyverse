import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileText,
  Flame,
  Image as ImageIcon,
  Layers,
  Loader2,
  PenSquare,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { CIRCLE_CHAPTERS_BY_CLASS, CIRCLE_SUBJECTS } from '../../data/studyCircleCatalog';
import { auth } from '../../lib/firebase';
import {
  compressCircleImage,
  createCirclePost,
  enforceCircleModeration,
  extractCircleUiError,
  uploadCircleAttachment,
} from '../../lib/studyCircleApi';
import {
  fetchQuizzesCatalogApi,
  lookupQuizByCodeApi,
  uploadMarketplaceNoteApi,
} from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleClassLevel,
  type CirclePost,
  type CirclePostKind,
  type CircleProfile,
  type CircleResourceType,
  type CircleSubject,
  type NoteMarketplaceItem,
  type QuizCatalogSummary,
} from '../../types/studyCircle';

const YOUTUBE_URL_RE = /(?:youtube\.com|youtu\.be)/i;

const NOTE_RESOURCE_TYPES: CircleResourceType[] = [
  'Handwritten Notes (PDF)',
  'Chapter-wise Notes',
  'Revision Sheets',
  'Mind Maps',
  'Important Questions',
  'Subject Summaries',
];

export type CreateModeTab = 'text' | 'image' | 'pdf_note' | 'quiz_share' | 'summary';

interface CreateComposerModalProps {
  isOpen: boolean;
  initialMode?: CreateModeTab;
  initialQuizToShare?: QuizCatalogSummary | null;
  activeWorld: CircleClassLevel;
  currentProfile: CircleProfile | null;
  emailVerified: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
  onPostCreated: (post: CirclePost) => void;
  onNoteUploaded?: (note: NoteMarketplaceItem) => void;
}

export const CreateComposerModal: React.FC<CreateComposerModalProps> = ({
  isOpen,
  initialMode = 'text',
  initialQuizToShare = null,
  activeWorld,
  currentProfile,
  emailVerified,
  onClose,
  onRequireAuth,
  onPostCreated,
  onNoteUploaded,
}) => {
  const [mode, setMode] = useState<CreateModeTab>(initialMode);
  const [textKind, setTextKind] = useState<'post' | 'question' | 'tip'>('post');
  const [classLevel, setClassLevel] = useState<CircleClassLevel>(
    currentProfile?.classLevel ?? activeWorld,
  );
  const [subject, setSubject] = useState<CircleSubject>('Mathematics');
  const [chapterTopic, setChapterTopic] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  // Image attachment state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  // PDF Notes Library state
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [noteResourceType, setNoteResourceType] =
    useState<CircleResourceType>('Handwritten Notes (PDF)');
  const [notePricing, setNotePricing] = useState<'free' | 'premium'>('free');
  const [notePriceStars, setNotePriceStars] = useState(20);
  const [crossPostNote, setCrossPostNote] = useState(true);

  // Quiz Share state
  const [quizzes, setQuizzes] = useState<QuizCatalogSummary[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(false);
  const [selectedQuiz, setSelectedQuiz] = useState<QuizCatalogSummary | null>(initialQuizToShare);
  const [quizCodeInput, setQuizCodeInput] = useState('');
  const [lookingUpQuiz, setLookingUpQuiz] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [preparingImage, setPreparingImage] = useState(false);
  const [publishStage, setPublishStage] = useState<string | null>(null);
  const [publishSuccessMsg, setPublishSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialQuizToShare ? 'quiz_share' : initialMode);
    setSelectedQuiz(initialQuizToShare);
    setClassLevel(currentProfile?.classLevel ?? activeWorld);
    setErrorMsg(null);
    setPublishStage(null);
    setPublishSuccessMsg(null);
    if (initialQuizToShare) {
      setSubject(initialQuizToShare.subject);
      setChapterTopic(initialQuizToShare.chapter);
      setTitle(`Challenge: ${initialQuizToShare.title}`);
      setBody(
        `Attempt this ${initialQuizToShare.questionCount}-question ${initialQuizToShare.subject} quiz using ID ${initialQuizToShare.shareCode || initialQuizToShare.id} and compare your score!`,
      );
    }
  }, [isOpen, initialMode, initialQuizToShare, currentProfile?.classLevel, activeWorld]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    if (!isOpen || mode !== 'quiz_share') return;
    setLoadingQuizzes(true);
    void fetchQuizzesCatalogApi(classLevel)
      .then(setQuizzes)
      .catch(() => setQuizzes([]))
      .finally(() => setLoadingQuizzes(false));
  }, [isOpen, mode, classLevel]);

  if (!isOpen) return null;

  const targetClass = currentProfile?.classLevel ?? classLevel;
  const chapters = CIRCLE_CHAPTERS_BY_CLASS[targetClass]?.[subject] || [];

  const handleImagePick = async (file: File | null) => {
    setErrorMsg(null);
    setPublishSuccessMsg(null);
    if (!file) {
      setImageFile(null);
      return;
    }
    setPreparingImage(true);
    try {
      const compressed = await compressCircleImage(file);
      setImageFile(compressed);
    } catch (err) {
      setImageFile(null);
      setErrorMsg(
        extractCircleUiError(
          err,
          'Please select a valid JPG, JPEG, PNG, or WEBP image (max 15 MB).',
        ),
      );
    } finally {
      setPreparingImage(false);
    }
  };

  const handleLookupQuizCode = async () => {
    if (!quizCodeInput.trim()) return;
    setLookingUpQuiz(true);
    setErrorMsg(null);
    try {
      const res = await lookupQuizByCodeApi(quizCodeInput.trim());
      setSelectedQuiz(res.quiz);
      if (!title.trim()) {
        setTitle(`Challenge: ${res.quiz.title}`);
      }
      if (!body.trim()) {
        setBody(
          `Join this ${res.quiz.classLevel} ${res.quiz.subject} quiz (${res.quiz.questionCount} MCQs · ${res.quiz.durationMinutes} min). Use Quiz ID ${res.quiz.shareCode || res.quiz.id}.`,
        );
      }
      setSubject(res.quiz.subject);
      setChapterTopic(res.quiz.chapter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Quiz ID not found.');
    } finally {
      setLookingUpQuiz(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setBody('');
    setChapterTopic('');
    setImageFile(null);
    setNoteFile(null);
    setSelectedQuiz(null);
    setQuizCodeInput('');
    setErrorMsg(null);
    setPublishStage(null);
    setPublishSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) {
      onRequireAuth();
      return;
    }
    if (!currentProfile) {
      setErrorMsg('Your Study Circle profile is still loading. Please wait a second and try again.');
      return;
    }
    if (preparingImage) {
      setErrorMsg('Please wait a moment while your photo finishes optimizing.');
      return;
    }
    if (YOUTUBE_URL_RE.test(title) || YOUTUBE_URL_RE.test(body) || YOUTUBE_URL_RE.test(chapterTopic)) {
      setErrorMsg('YouTube links are not allowed anywhere inside Study Circle.');
      return;
    }
    setErrorMsg(null);
    setPublishSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'pdf_note') {
        if (!emailVerified) {
          throw new Error('Verify your email first to publish notes to the Student Notes Library.');
        }
        if (!noteFile) {
          throw new Error('Select a PDF document or compressed image of your handwritten notes.');
        }
        setPublishStage('Preparing file...');
        const isNoteImg =
          noteFile.type.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp)$/i.test(noteFile.name);
        const preparedNoteFile = isNoteImg
          ? await compressCircleImage(noteFile)
          : noteFile;

        const cleanTitle = title.trim();
        const cleanDesc = body.trim();
        await enforceCircleModeration(currentProfile, [cleanTitle, cleanDesc, chapterTopic]);

        setPublishStage('Uploading notes...');
        const uploadedNote = await uploadMarketplaceNoteApi({
          file: preparedNoteFile,
          title: cleanTitle,
          description: cleanDesc,
          previewText: cleanDesc.slice(0, 240),
          resourceType: noteResourceType,
          classLevel: targetClass,
          subject,
          chapter: chapterTopic.trim() || chapters[0] || 'General',
          pricingType: notePricing,
          priceStars: notePricing === 'premium' ? notePriceStars : 0,
        });
        onNoteUploaded?.(uploadedNote);

        if (crossPostNote) {
          setPublishStage('Announcing on feed...');
          const feedPost = await createCirclePost({
            author: currentProfile,
            kind: 'summary',
            classLevel: targetClass,
            subject,
            chapterTopic: chapterTopic.trim() || uploadedNote.chapter,
            title: `Notes Published: ${uploadedNote.title}`,
            body: `${cleanDesc}\n\nResource Type: ${noteResourceType} (${uploadedNote.pricingType === 'free' ? 'Free Access' : `${uploadedNote.priceStars} Stars`}) — Open the Notes Library to read or download.`,
          });
          onPostCreated(feedPost);
        }

        setPublishStage(null);
        setPublishSuccessMsg('Notes uploaded successfully!');
        await new Promise((r) => window.setTimeout(r, 700));
        resetForm();
        onClose();
        return;
      }

      if (mode === 'image' && !imageFile) {
        throw new Error('Please choose a JPG, JPEG, PNG, or WEBP photo before publishing.');
      }

      if (mode === 'quiz_share' && !selectedQuiz) {
        throw new Error('Select a quiz from your class or enter a valid Shareable Quiz ID (e.g. SVQ-10MTH1).');
      }

      const cleanCaption = body.trim();
      if (cleanCaption.length < 5) {
        throw new Error(
          mode === 'image'
            ? 'Please write a photo caption (at least 5 characters) before publishing.'
            : 'Please write at least 5 characters in the explanation.',
        );
      }

      const rawTitle = title.trim();
      const resolvedTitle =
        rawTitle.length >= 3
          ? rawTitle
          : mode === 'image'
            ? cleanCaption.split(/\r?\n/)[0].trim().slice(0, 80) || `${subject} Study Photo`
            : rawTitle;

      if (resolvedTitle.length < 3) {
        throw new Error('Please enter a descriptive headline (at least 3 characters).');
      }

      await enforceCircleModeration(currentProfile, [resolvedTitle, cleanCaption, chapterTopic]);

      let attachmentUrl = '';
      let attachmentType: 'image' | 'pdf' | null = null;
      let attachmentName = '';

      if (mode === 'image' && imageFile) {
        setPublishStage('Uploading photo...');
        const up = await uploadCircleAttachment({
          file: imageFile,
          section: 'posts',
          allowPdf: false,
          onProgress: (pct) => {
            if (pct > 0 && pct < 100) {
              setPublishStage(`Uploading photo (${pct}%)...`);
            }
          },
        });
        if (!up.url) {
          throw new Error('Photo upload did not return a valid URL. Please try again.');
        }
        attachmentUrl = up.url;
        attachmentType = up.fileType;
        attachmentName = up.fileName;
      }

      const finalKind: CirclePostKind =
        mode === 'summary'
          ? 'summary'
          : mode === 'quiz_share'
            ? 'quiz_share'
            : mode === 'image'
              ? 'post'
              : textKind;

      setPublishStage('Publishing post...');
      const created = await createCirclePost({
        author: currentProfile,
        kind: finalKind,
        classLevel: targetClass,
        subject,
        chapterTopic: chapterTopic.trim() || chapters[0] || '',
        title: resolvedTitle,
        body: cleanCaption,
        attachmentUrl,
        attachmentType,
        attachmentName,
        ...(mode === 'quiz_share' && selectedQuiz
          ? {
              sharedQuizId: selectedQuiz.id,
              sharedQuizCode: selectedQuiz.shareCode || selectedQuiz.id,
              sharedQuizTitle: selectedQuiz.title,
              sharedQuizQuestionCount: selectedQuiz.questionCount,
            }
          : {}),
      });

      onPostCreated(created);
      setPublishStage(null);
      setPublishSuccessMsg(
        mode === 'image'
          ? 'Photo published! Visible in Home Feed and your Profile.'
          : 'Post published to Home Feed and your Profile!',
      );
      await new Promise((r) => window.setTimeout(r, 800));
      resetForm();
      onClose();
    } catch (err) {
      setPublishStage(null);
      setPublishSuccessMsg(null);
      setErrorMsg(extractCircleUiError(err, 'Unable to publish right now. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sc-create-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/55 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-100 bg-white/95 px-4 py-3 backdrop-blur-xs">
          <div>
            <h2 id="sc-create-modal-title" className="text-base font-bold text-zinc-900">
              Create &amp; Share
            </h2>
            <p className="text-[11px] text-zinc-500">
              Publishing to <strong className="text-zinc-800">{targetClass} World</strong>
            </p>
          </div>
          <button
            type="button"
            aria-label="Close create composer"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 5 Creation Formats */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
          {(
            [
              ['text', 'Text Post', PenSquare],
              ['image', 'Image Post', ImageIcon],
              ['pdf_note', 'PDF Notes', FileText],
              ['quiz_share', 'Quiz Share', Flame],
              ['summary', 'Summary', BookOpen],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setMode(key);
                setErrorMsg(null);
              }}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                mode === key
                  ? 'bg-zinc-900 text-white shadow-xs'
                  : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-4">
          {/* Class + Subject + Chapter row */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {currentProfile ? (
              <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-700">
                {currentProfile.classLevel} World
              </div>
            ) : (
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value as CircleClassLevel)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800"
              >
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}

            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as CircleSubject)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 focus:border-violet-600 focus:bg-white focus:outline-none"
            >
              {CIRCLE_SUBJECTS.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <input
              type="text"
              maxLength={120}
              value={chapterTopic}
              onChange={(e) => setChapterTopic(e.target.value)}
              list="sc-create-chapter-hints"
              placeholder="Chapter or topic"
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 focus:border-violet-600 focus:bg-white focus:outline-none"
            />
            <datalist id="sc-create-chapter-hints">
              {chapters.map((ch) => (
                <option key={ch} value={ch} />
              ))}
            </datalist>
          </div>

          {mode === 'text' && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['post', 'Study Post'],
                  ['tip', 'Exam Tip'],
                  ['question', 'Discussion'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTextKind(k)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    textKind === k
                      ? 'bg-violet-50 text-violet-800 border border-violet-200'
                      : 'text-zinc-600 hover:bg-zinc-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Quiz Share Selector */}
          {mode === 'quiz_share' && (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-950">
                  Attach Quiz Challenge Card
                </span>
                <span className="text-[11px] text-amber-800">
                  Built-in or Custom Quiz ID
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={quizCodeInput}
                  onChange={(e) => setQuizCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter Quiz ID (e.g. SVQ-10MTH1)"
                  className="flex-1 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-mono uppercase text-zinc-900 focus:border-violet-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={lookingUpQuiz || !quizCodeInput.trim()}
                  onClick={() => void handleLookupQuizCode()}
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {lookingUpQuiz ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  Load ID
                </button>
              </div>

              {loadingQuizzes ? (
                <p className="text-xs text-zinc-500">Loading {classLevel} quizzes...</p>
              ) : (
                <select
                  value={selectedQuiz?.id || ''}
                  onChange={(e) => {
                    const q = quizzes.find((item) => item.id === e.target.value) || null;
                    setSelectedQuiz(q);
                    if (q) {
                      setSubject(q.subject);
                      setChapterTopic(q.chapter);
                      if (!title.trim()) setTitle(`Challenge: ${q.title}`);
                      if (!body.trim()) {
                        setBody(
                          `Attempt this ${q.questionCount}-question ${q.subject} quiz (${q.shareCode || q.id}) and beat my score!`,
                        );
                      }
                    }
                  }}
                  className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800"
                >
                  <option value="">Or pick a {classLevel} quiz from Quiz Arena...</option>
                  {quizzes.map((q) => (
                    <option key={q.id} value={q.id}>
                      [{q.shareCode || q.id}] {q.title} ({q.questionCount} Qs)
                    </option>
                  ))}
                </select>
              )}

              {selectedQuiz && (
                <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-zinc-900">{selectedQuiz.title}</p>
                    <p className="text-[11px] text-zinc-500">
                      ID: <span className="font-mono font-semibold text-violet-700">{selectedQuiz.shareCode || selectedQuiz.id}</span> · {selectedQuiz.questionCount} MCQs · {selectedQuiz.durationMinutes} min
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedQuiz(null)}
                    className="ml-2 text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Image Upload & Preview (Placed upfront for Image Post mode) */}
          {mode === 'image' && (
            <div className="space-y-2.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-xs transition hover:border-violet-300 hover:bg-violet-50/40">
                  {preparingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin text-violet-700" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-violet-700" />
                  )}
                  <span>
                    {preparingImage
                      ? 'Optimizing photo...'
                      : imageFile
                        ? 'Change Photo'
                        : 'Select Photo (Gallery / Computer)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="sr-only"
                    disabled={submitting || preparingImage}
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      void handleImagePick(picked);
                    }}
                  />
                </label>

                <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                  {imageFile
                    ? `Ready · ${Math.max(1, Math.round(imageFile.size / 1024))} KB`
                    : 'JPG, JPEG, PNG, WEBP (≤ 4 MB)'}
                </span>
              </div>

              {imagePreviewUrl && (
                <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-white">
                  <img
                    src={imagePreviewUrl}
                    alt="Selected photo preview"
                    className="max-h-64 w-full object-contain bg-zinc-50"
                  />
                  <button
                    type="button"
                    aria-label="Remove selected photo"
                    disabled={submitting}
                    onClick={() => {
                      setImageFile(null);
                      setErrorMsg(null);
                    }}
                    className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white/95 text-zinc-700 shadow-sm transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Title (Optional on Image Posts; auto-filled from caption if blank) */}
          <input
            type="text"
            required={mode !== 'image'}
            minLength={mode === 'image' ? undefined : 4}
            maxLength={140}
            value={title}
            disabled={submitting}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              mode === 'summary'
                ? 'Chapter summary title (e.g., Ch 12 Electricity — Key Formulas & Circuits)'
                : mode === 'pdf_note'
                  ? 'Notes title (e.g., Carbon Compounds Handwritten Mind Map)'
                  : mode === 'quiz_share'
                    ? 'Post headline (e.g., Who can score 100% on this Trigonometry sprint?)'
                    : mode === 'image'
                      ? 'Headline (optional — auto-filled from caption if blank)'
                      : 'Clear academic headline...'
            }
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm font-medium text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none disabled:opacity-60"
          />

          {/* Body / Summary / Caption */}
          <div>
            {mode === 'image' && (
              <label
                htmlFor="sc-photo-caption"
                className="mb-1 block text-xs font-semibold text-zinc-700"
              >
                Photo Caption
              </label>
            )}
            <textarea
              id="sc-photo-caption"
              required
              minLength={mode === 'pdf_note' ? 10 : 5}
              maxLength={mode === 'pdf_note' ? 1200 : 3000}
              rows={mode === 'summary' ? 5 : mode === 'image' ? 3 : 4}
              value={body}
              disabled={submitting}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                mode === 'summary'
                  ? 'Write bulleted key definitions, NCERT formulas, exceptions, and board exam tips...'
                  : mode === 'pdf_note'
                    ? 'Describe what chapters, diagrams, and solved examples are inside your notes...'
                    : mode === 'image'
                      ? 'Write a caption explaining your diagram, solved problem, or handwritten notes...'
                      : 'Share your insight, diagram explanation, or study strategy...'
              }
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>

          {/* PDF Notes Library Upload Fields */}
          {mode === 'pdf_note' && (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <select
                  value={noteResourceType}
                  onChange={(e) => setNoteResourceType(e.target.value as CircleResourceType)}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800"
                >
                  {NOTE_RESOURCE_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <select
                    value={notePricing}
                    onChange={(e) => setNotePricing(e.target.value as 'free' | 'premium')}
                    className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800"
                  >
                    <option value="free">Free Access</option>
                    <option value="premium">Premium (Stars)</option>
                  </select>
                  {notePricing === 'premium' && (
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={notePriceStars}
                      onChange={(e) => setNotePriceStars(Number(e.target.value) || 20)}
                      aria-label="Price in Stars"
                      className="w-20 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900 tabular-nums"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100">
                  <Upload className="h-4 w-4 text-violet-700" />
                  <span>
                    {noteFile ? noteFile.name.slice(0, 32) : 'Choose PDF (≤10MB) or Image'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
                    className="sr-only"
                    onChange={(e) => setNoteFile(e.target.files?.[0] ?? null)}
                  />
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700">
                  <input
                    type="checkbox"
                    checked={crossPostNote}
                    onChange={(e) => setCrossPostNote(e.target.checked)}
                    className="rounded border-zinc-300 text-violet-700"
                  />
                  <span>Also announce on Feed</span>
                </label>
              </div>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {errorMsg}
            </p>
          )}

          {publishSuccessMsg && !errorMsg && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{publishSuccessMsg}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
              <Layers className="h-3.5 w-3.5 text-zinc-400" />
              No YouTube links · Minor-safe moderation
            </span>
            <button
              type="submit"
              disabled={submitting || preparingImage || Boolean(publishSuccessMsg)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:opacity-60 ${
                publishSuccessMsg
                  ? 'bg-emerald-600 hover:bg-emerald-600'
                  : 'bg-violet-700 hover:bg-violet-800'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{publishStage || 'Publishing...'}</span>
                </>
              ) : publishSuccessMsg ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Published!</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>{mode === 'pdf_note' ? 'Upload Notes' : 'Publish'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

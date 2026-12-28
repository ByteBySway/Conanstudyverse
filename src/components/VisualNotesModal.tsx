import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Crown,
  Download,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  generateVisualNotesFromServer,
  SAMPLE_VISUAL_NOTES_SHEET,
  VisualNotesApiError,
} from '../lib/conanVisualNotesClient';
import { formatFileSize, optimizeImageAttachment } from '../lib/imageUploadOptimizer';
import { downloadDataUrlImage } from '../lib/mediaStudioClient';
import { renderVisualNotesToPngDataUrl } from '../lib/visualNotesCanvasRenderer';
import type {
  ConanAttachment,
  ConanProfile,
  PlanTierId,
  VisualNotesLanguage,
  VisualNotesSheet,
  VisualNotesStyle,
} from '../types/conan';

interface VisualNotesModalProps {
  open: boolean;
  profile: ConanProfile;
  effectivePlanId: PlanTierId;
  isAdminUser: boolean;
  isGuest?: boolean;
  guestImagesRemaining?: number;
  guestImageLimit?: number;
  entitlementToken?: string;
  initialTopic?: string;
  onClose: () => void;
  onOpenBilling: () => void;
  onRequireAuth?: () => void;
  onGuestQuotaUpdate?: (used: number, remaining: number) => void;
  onPreviewImage: (src: string, name: string) => void;
}

const STYLE_OPTIONS: Array<{
  id: VisualNotesStyle;
  label: string;
  caption: string;
}> = [
  { id: 'notebook', label: 'Notebook Page', caption: 'Ruled paper & topper ink' },
  { id: 'midnight', label: 'Midnight Poster', caption: 'Cosmic dark revision sheet' },
  { id: 'cheatsheet', label: 'Exam Cheat-Sheet', caption: 'Print-ready white layout' },
  { id: 'mindmap', label: 'Visual Mind-Map', caption: 'Connected concept branches' },
];

const LANGUAGE_OPTIONS: Array<{ id: VisualNotesLanguage; label: string }> = [
  { id: 'english', label: 'English' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'हिन्दी (Hindi)' },
];

export function VisualNotesModal({
  open,
  profile,
  effectivePlanId,
  isAdminUser,
  isGuest = false,
  guestImagesRemaining = 3,
  guestImageLimit = 3,
  entitlementToken,
  initialTopic = '',
  onClose,
  onOpenBilling,
  onRequireAuth,
  onGuestQuotaUpdate,
  onPreviewImage,
}: VisualNotesModalProps) {
  const hasPremiumAccess =
    !isGuest &&
    (effectivePlanId === 'daily_pass' ||
      effectivePlanId === 'weekly_pass' ||
      effectivePlanId === 'monthly_plus' ||
      effectivePlanId === 'quarterly_pro' ||
      effectivePlanId === 'annual_unlimited' ||
      effectivePlanId === 'plus_monthly' ||
      effectivePlanId === 'plus_quarterly' ||
      effectivePlanId === 'pro_yearly' ||
      isAdminUser);
  const canGuestGenerate = isGuest && guestImagesRemaining > 0;
  const canGenerateNow = hasPremiumAccess || canGuestGenerate;

  const [topic, setTopic] = useState(initialTopic);
  const [style, setStyle] = useState<VisualNotesStyle>('notebook');
  const [language, setLanguage] = useState<VisualNotesLanguage>('english');
  const [photoAttachment, setPhotoAttachment] = useState<ConanAttachment | null>(null);
  const [isOptimizingPhoto, setIsOptimizingPhoto] = useState(false);

  const [activeSheet, setActiveSheet] = useState<VisualNotesSheet>(SAMPLE_VISUAL_NOTES_SHEET);
  const [isSampleSheet, setIsSampleSheet] = useState(true);
  const [renderedPngUrl, setRenderedPngUrl] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsUpgrade, setNeedsUpgrade] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && initialTopic.trim()) {
      setTopic(initialTopic.trim().slice(0, 1200));
    }
  }, [open, initialTopic]);

  // Re-render canvas PNG instantaneously whenever activeSheet or style changes (0 AI cost!)
  useEffect(() => {
    if (!open) return;
    try {
      const png = renderVisualNotesToPngDataUrl(activeSheet, style);
      setRenderedPngUrl(png);
    } catch {
      setRenderedPngUrl('');
    }
  }, [open, activeSheet, style]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setIsOptimizingPhoto(true);
    try {
      const optimized = await optimizeImageAttachment(file);
      setPhotoAttachment(optimized);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach that photo.');
    } finally {
      setIsOptimizingPhoto(false);
    }
  };

  const handleGenerate = async () => {
    if (!canGenerateNow) {
      if (isGuest) {
        setErrorMsg(
          `Guest accounts are limited to ${guestImageLimit} image generations. Sign in free to continue.`,
        );
      } else {
        setNeedsUpgrade(true);
      }
      return;
    }
    const cleanTopic = topic.trim();
    if (!cleanTopic && (!photoAttachment || isGuest)) {
      setErrorMsg(
        isGuest
          ? 'Enter a chapter or topic to generate a visual study note image.'
          : 'Enter a chapter/topic or upload a textbook photo first.',
      );
      return;
    }

    setErrorMsg('');
    setNeedsUpgrade(false);
    setIsGenerating(true);
    try {
      const res = await generateVisualNotesFromServer({
        topic: cleanTopic,
        selectedClass: profile.selectedClass,
        board: profile.board,
        language,
        style,
        entitlementToken,
        attachment: isGuest ? null : photoAttachment,
        isGuest,
      });
      setActiveSheet(res.sheet);
      setIsSampleSheet(false);
      if (
        isGuest &&
        typeof res.guestImagesUsed === 'number' &&
        typeof res.guestImagesRemaining === 'number'
      ) {
        onGuestQuotaUpdate?.(res.guestImagesUsed, res.guestImagesRemaining);
      }
    } catch (err) {
      if (err instanceof VisualNotesApiError) {
        if (err.code === 'PREMIUM_REQUIRED') {
          setNeedsUpgrade(true);
        } else if (err.code === 'GUEST_IMAGE_LIMIT_REACHED') {
          onGuestQuotaUpdate?.(guestImageLimit, 0);
        }
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not generate visual notes image right now. Please try again.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CONAN AI Visual Notes-on-Image Studio"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/14 bg-[#0a0e1a] text-slate-100 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-400/12 text-amber-300">
              <Crown className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-semibold text-white sm:text-lg">
                CONAN AI Visual Notes-on-Image
              </h2>
              <p className="truncate text-xs text-slate-400">
                HD 1200×1600 study note PNGs trained for {profile.selectedClass} ({profile.board})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close visual notes studio"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body Grid */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* LEFT CONTROLS */}
          <div className="flex flex-col gap-4 lg:col-span-6">
            {isGuest ? (
              <div className="rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-indigo-100">
                    Guest Image Trial · {guestImagesRemaining} of {guestImageLimit} left
                  </p>
                  {onRequireAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRequireAuth();
                      }}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#05060b] hover:bg-indigo-100"
                    >
                      Sign In Free
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {guestImagesRemaining > 0
                    ? `Guests can generate up to ${guestImageLimit} HD study note images from text topics. Sign in to unlock photo-to-notes and saved history.`
                    : `You have used all ${guestImageLimit} guest image generations. Sign in to continue using CONAN AI.`}
                </p>
              </div>
            ) : !hasPremiumAccess ? (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-amber-100">
                      Premium Plan Feature
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-100/85">
                      Generate custom HD Handwritten Notebook, Midnight Poster, Exam Cheat-Sheet,
                      and Mind-Map PNG images from any topic or textbook photo. Preview the styles
                      on the right, and unlock instantly with a Study Pass (starting at ₹4).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBilling();
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-200"
                    >
                      <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Unlock with a Study Pass (from ₹4)</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="conan-vnotes-topic"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase"
              >
                Chapter, Topic, or Notes Content
              </label>
              <textarea
                id="conan-vnotes-topic"
                rows={4}
                maxLength={isGuest ? 800 : 3500}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Class 10 Science — Chemical Reactions & Equations (Types, Balancing, Corrosion & Rancidity)"
                disabled={!canGenerateNow || isGenerating}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="conan-dark-input w-full resize-none rounded-2xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white caret-[#10b981] placeholder:text-slate-500 focus:border-indigo-400/60 focus:outline-none disabled:opacity-60"
              />
            </div>

            {/* Optional Textbook Photo Upload */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Optional: Turn a Textbook / Notebook Photo into Clean Notes
              </span>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoSelect(e)}
                className="hidden"
              />
              {photoAttachment ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-300/30 bg-indigo-500/10 p-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {photoAttachment.previewUrl && (
                      <img
                        src={photoAttachment.previewUrl}
                        alt={photoAttachment.name}
                        loading="lazy"
                        decoding="async"
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">
                        {photoAttachment.name}
                      </p>
                      <p className="text-[11px] text-indigo-200/80">
                        {formatFileSize(photoAttachment.sizeBytes)} · Ready to convert
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhotoAttachment(null)}
                    aria-label="Remove textbook photo"
                    className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!hasPremiumAccess || isGenerating || isOptimizingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-3 text-xs font-medium text-slate-300 transition-colors hover:border-indigo-400/50 hover:bg-white/[0.05] hover:text-white disabled:opacity-50"
                >
                  {isOptimizingPhoto ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-300" aria-hidden="true" />
                      <span>Optimizing photo…</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                      <span>Upload Textbook Page or Handwritten Photo</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Visual Style Picker (works live on sample & generated sheet!) */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Notes Image Style (Switch Anytime Instantly)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {STYLE_OPTIONS.map((opt) => {
                  const selected = style === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStyle(opt.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-indigo-400 bg-indigo-500/18 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{opt.caption}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language Selector */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Notes Language
              </span>
              <div className="flex flex-wrap gap-2">
                {LANGUAGE_OPTIONS.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    disabled={!canGenerateNow || isGenerating}
                    onClick={() => setLanguage(lang.id)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                      language === lang.id
                        ? 'border-indigo-400 bg-indigo-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    } disabled:opacity-50`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
              >
                <p>{errorMsg}</p>
                {needsUpgrade && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBilling();
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-300 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-200"
                  >
                    Upgrade to Premium
                  </button>
                )}
              </div>
            )}

            <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-2">
              {canGenerateNow ? (
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={isGenerating || isOptimizingPhoto}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>CONAN AI is designing your notes image…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isGuest
                          ? `Generate HD Notes Image (${guestImagesRemaining} left)`
                          : 'Generate HD Notes Image'}
                      </span>
                    </>
                  )}
                </button>
              ) : isGuest ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireAuth?.();
                  }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Guest Limit Reached ({guestImageLimit}/{guestImageLimit}) · Sign In Free</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBilling();
                  }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-300 px-5 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-200"
                >
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  <span>Upgrade to Premium to Generate</span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT LIVE HD PNG PREVIEW */}
          <div className="flex flex-col rounded-2xl border border-white/10 bg-[#060912] p-3.5 lg:col-span-6">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">
                {isSampleSheet ? 'Live Sample Preview (Try Switching Styles)' : 'Generated HD Study Sheet (1200×1600 PNG)'}
              </span>
              <div className="flex items-center gap-1.5">
                {renderedPngUrl && (
                  <button
                    type="button"
                    onClick={() => onPreviewImage(renderedPngUrl, `${activeSheet.title} — Notes Image`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-white/25 hover:text-white"
                  >
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>Zoom</span>
                  </button>
                )}
                {renderedPngUrl && (hasPremiumAccess || (isGuest && !isSampleSheet)) && (
                  <button
                    type="button"
                    onClick={() => {
                      void downloadDataUrlImage(renderedPngUrl, activeSheet.title).then((res) => {
                        if (!res.ok) {
                          setErrorMsg(res.error || 'Could not save image on this device.');
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-400"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>Download PNG</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/50 p-2">
              {isGenerating && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#060912]/85 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-indigo-300" aria-hidden="true" />
                  <p className="text-xs font-medium text-white">
                    Structuring formulas, concepts &amp; exam tips…
                  </p>
                </div>
              )}

              {renderedPngUrl ? (
                <button
                  type="button"
                  onClick={() => onPreviewImage(renderedPngUrl, `${activeSheet.title} — Notes Image`)}
                  className="block max-h-[540px] cursor-zoom-in overflow-hidden rounded-lg focus:outline-none"
                >
                  <img
                    src={renderedPngUrl}
                    alt={`${activeSheet.title} visual study notes`}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[540px] w-auto rounded-lg object-contain shadow-xl"
                  />
                </button>
              ) : (
                <p className="py-16 text-xs text-slate-500">Preparing visual study sheet…</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

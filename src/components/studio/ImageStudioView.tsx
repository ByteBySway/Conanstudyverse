import { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Image as ImageIcon,
  Info,
  Loader2,
  Maximize2,
  RefreshCw,
} from 'lucide-react';
import {
  generateVisualNotesFromServer,
  SAMPLE_VISUAL_NOTES_SHEET,
  VisualNotesApiError,
} from '../../lib/conanVisualNotesClient';
import { downloadDataUrlImage } from '../../lib/mediaStudioClient';
import { renderVisualNotesToPngDataUrl } from '../../lib/visualNotesCanvasRenderer';
import type {
  ConanProfile,
  PlanTierId,
  VisualNotesLanguage,
  VisualNotesSheet,
  VisualNotesStyle,
} from '../../types/conan';
import type { MediaStudioCapabilities } from '../../types/mediaStudio';

interface ImageStudioViewProps {
  profile: ConanProfile;
  effectivePlanId: PlanTierId;
  isAdminUser: boolean;
  isGuest: boolean;
  guestImagesRemaining: number;
  guestImageLimit: number;
  entitlementToken?: string;
  capabilities: MediaStudioCapabilities | null;
  onRequireAuth?: () => void;
  onOpenBilling: () => void;
  onGuestQuotaUpdate: (used: number, remaining: number) => void;
  onPreviewImage: (src: string, name: string) => void;
  onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
}

type StudioTab = 'poster' | 'ai_image';

const POSTER_STYLES: Array<{ id: VisualNotesStyle; label: string }> = [
  { id: 'notebook', label: 'Notebook' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'cheatsheet', label: 'Cheat-Sheet' },
  { id: 'mindmap', label: 'Mind-Map' },
];

const LANGUAGES: Array<{ id: VisualNotesLanguage; label: string }> = [
  { id: 'english', label: 'English' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'Hindi' },
];

export function ImageStudioView({
  profile,
  effectivePlanId,
  isAdminUser,
  isGuest,
  guestImagesRemaining,
  guestImageLimit,
  entitlementToken,
  capabilities,
  onRequireAuth,
  onOpenBilling,
  onGuestQuotaUpdate,
  onPreviewImage,
  onToast,
}: ImageStudioViewProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>('poster');
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<VisualNotesStyle>('notebook');
  const [language, setLanguage] = useState<VisualNotesLanguage>('english');

  const [activeSheet, setActiveSheet] = useState<VisualNotesSheet>(SAMPLE_VISUAL_NOTES_SHEET);
  const [isSample, setIsSample] = useState(true);
  const [previewUrl, setPreviewUrl] = useState('');
  const [imageReady, setImageReady] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsUpgrade, setNeedsUpgrade] = useState(false);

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

  const canGeneratePoster = hasPremiumAccess || (isGuest && guestImagesRemaining > 0);
  const aiImageReady = Boolean(capabilities?.aiImageConfigured);

  // Instant client-side PNG re-render when switching poster style (zero extra API cost)
  useEffect(() => {
    setImageReady(false);
    try {
      const png = renderVisualNotesToPngDataUrl(activeSheet, style);
      setPreviewUrl(png);
      const raf = window.requestAnimationFrame(() => setImageReady(true));
      return () => window.cancelAnimationFrame(raf);
    } catch {
      setPreviewUrl('');
      return undefined;
    }
  }, [activeSheet, style]);

  const handleGeneratePoster = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setErrorMsg('Enter a topic or description for your study poster first.');
      return;
    }
    if (!canGeneratePoster) {
      if (isGuest) {
        setErrorMsg(
          `Guest trial includes ${guestImageLimit} poster generations. Sign in free to continue.`,
        );
      } else {
        setNeedsUpgrade(true);
      }
      return;
    }

    setErrorMsg('');
    setNeedsUpgrade(false);
    setJustSaved(false);
    setIsGenerating(true);

    try {
      const res = await generateVisualNotesFromServer({
        topic: cleanPrompt,
        selectedClass: profile.selectedClass,
        board: profile.board,
        language,
        style,
        entitlementToken,
        isGuest,
      });
      setActiveSheet(res.sheet);
      setIsSample(false);
      if (
        isGuest &&
        typeof res.guestImagesUsed === 'number' &&
        typeof res.guestImagesRemaining === 'number'
      ) {
        onGuestQuotaUpdate(res.guestImagesUsed, res.guestImagesRemaining);
      }
      onToast('Study poster generated', 'success');
    } catch (err) {
      if (err instanceof VisualNotesApiError) {
        if (err.code === 'PREMIUM_REQUIRED') {
          setNeedsUpgrade(true);
        } else if (err.code === 'GUEST_IMAGE_LIMIT_REACHED') {
          onGuestQuotaUpdate(guestImageLimit, 0);
        }
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not generate the study poster. Please try again.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = async () => {
    if (!previewUrl || isDownloading) return;
    setIsDownloading(true);
    setJustSaved(false);
    setErrorMsg('');
    try {
      const result = await downloadDataUrlImage(previewUrl, activeSheet.title || 'conan-poster');
      if (!result.ok) {
        setErrorMsg(result.error || 'Could not save the image file.');
        onToast(result.error || 'Download failed', 'error');
        return;
      }
      setJustSaved(true);
      onToast(
        result.viaNativeManager
          ? 'Saving to Downloads'
          : `Saved ${result.fileName}`,
        'success',
      );
      window.setTimeout(() => setJustSaved(false), 2400);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="conan-fade-up min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-5 sm:px-6 lg:py-7">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        {/* Heading + Engine Switcher */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              Image Studio
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {studioTab === 'poster'
                ? 'High-resolution 1200×1600 study posters built directly from your prompt.'
                : 'General prompt-to-image generation status.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Image generation mode"
            className="inline-grid w-full grid-cols-2 rounded-xl border border-slate-900/10 bg-slate-200/70 p-0.5 sm:w-auto dark:border-white/10 dark:bg-white/[0.06]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'poster'}
              onClick={() => {
                setStudioTab('poster');
                setErrorMsg('');
              }}
              className={`min-h-[38px] rounded-[10px] px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                studioTab === 'poster'
                  ? 'bg-white text-slate-950 shadow-sm dark:bg-[#1a1f2c] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Study Poster
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'ai_image'}
              onClick={() => {
                setStudioTab('ai_image');
                setErrorMsg('');
              }}
              className={`min-h-[38px] rounded-[10px] px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                studioTab === 'ai_image'
                  ? 'bg-white text-slate-950 shadow-sm dark:bg-[#1a1f2c] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              AI Image
            </button>
          </div>
        </div>

        {studioTab === 'ai_image' && !aiImageReady ? (
          <div className="rounded-2xl border border-slate-900/10 bg-white p-6 sm:p-8 dark:border-white/10 dark:bg-[#11141c]">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                  <Info className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="max-w-xl">
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                    Photorealistic AI image generation is not enabled
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {capabilities?.aiImageReason ||
                      'This workspace is not configured with a billing-enabled image generation provider. CONAN will never fake or substitute placeholder images.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStudioTab('poster')}
                className="min-h-[44px] shrink-0 rounded-xl bg-slate-900 px-5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                Use Study Poster
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* LEFT: Clean Prompt & Controls */}
            <div className="flex flex-col gap-5 lg:col-span-6">
              <div>
                <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <label htmlFor="conan-image-prompt" className="font-medium text-slate-800 dark:text-slate-200">
                    Prompt
                  </label>
                  <span className="tabular-nums">
                    {isGuest
                      ? `${guestImagesRemaining}/${guestImageLimit} free left`
                      : `${profile.selectedClass} · ${profile.board}`}
                  </span>
                </div>
                <textarea
                  id="conan-image-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={5}
                  maxLength={1200}
                  placeholder="Describe the exact topic or poster you want (e.g. Newton's three laws with formulas, examples, and exam tips)…"
                  className="w-full resize-none rounded-2xl border border-slate-900/12 bg-white px-4 py-3.5 text-[15px] leading-relaxed text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/12 dark:bg-[#11141c] dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  CONAN follows your topic directly without adding unrelated objects.
                </p>
              </div>

              {/* Style Selection */}
              <div>
                <p className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                  Style
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {POSTER_STYLES.map((opt) => {
                    const active = style === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStyle(opt.id)}
                        className={`min-h-[42px] rounded-xl border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:border-blue-400 dark:bg-blue-400/15 dark:text-blue-200'
                            : 'border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/25 dark:border-white/10 dark:bg-[#11141c] dark:text-slate-300 dark:hover:border-white/25'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Language Selection */}
              <div>
                <p className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                  Language
                </p>
                <div className="inline-grid w-full grid-cols-3 rounded-xl border border-slate-900/10 bg-slate-200/70 p-0.5 sm:w-auto dark:border-white/10 dark:bg-white/[0.06]">
                  {LANGUAGES.map((opt) => {
                    const active = language === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLanguage(opt.id)}
                        className={`min-h-[38px] rounded-[10px] px-4 text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-white text-slate-950 shadow-sm dark:bg-[#1a1f2c] dark:text-white'
                            : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"
                >
                  {errorMsg}
                </div>
              )}

              {needsUpgrade && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
                  <span>Study Poster generation is included with CONAN paid passes.</span>
                  <button
                    type="button"
                    onClick={isGuest ? onRequireAuth : onOpenBilling}
                    className="min-h-[36px] rounded-lg bg-amber-600 px-3.5 font-semibold text-white hover:bg-amber-500"
                  >
                    {isGuest ? 'Sign In' : 'View Plans'}
                  </button>
                </div>
              )}

              {/* Primary Action */}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleGeneratePoster()}
                  disabled={isGenerating}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition-transform duration-150 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Generating Poster…</span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      <span>{isSample ? 'Generate Poster' : 'Generate New'}</span>
                    </>
                  )}
                </button>

                {!isSample && (
                  <button
                    type="button"
                    onClick={() => void handleGeneratePoster()}
                    disabled={isGenerating}
                    aria-label="Regenerate poster"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-900/12 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:border-slate-900/25 disabled:opacity-60 dark:border-white/12 dark:bg-[#11141c] dark:text-slate-100 dark:hover:border-white/25"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Regenerate</span>
                  </button>
                )}
              </div>
            </div>

            {/* RIGHT: Preview & Download */}
            <div className="flex flex-col gap-3 lg:col-span-6">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {isSample ? 'Sample preview' : activeSheet.title}
                </span>
                <span className="shrink-0 tabular-nums">1200 × 1600 PNG</span>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-900/10 bg-white dark:border-white/10 dark:bg-[#11141c]">
                {isGenerating ? (
                  <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 p-6 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Designing your study poster…
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Structuring concepts, formulas, and visual layout.
                    </p>
                  </div>
                ) : previewUrl ? (
                  <button
                    type="button"
                    onClick={() => onPreviewImage(previewUrl, activeSheet.title)}
                    aria-label="Expand image preview"
                    className="group relative block w-full overflow-hidden text-left"
                  >
                    <img
                      src={previewUrl}
                      alt={activeSheet.title}
                      className={`aspect-[3/4] w-full object-contain transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        imageReady ? 'scale-100 opacity-100' : 'scale-[0.985] opacity-0'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-xl bg-black/65 text-white opacity-90 transition-opacity group-hover:opacity-100">
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                ) : (
                  <div className="flex aspect-[3/4] w-full items-center justify-center p-6 text-sm text-slate-500 dark:text-slate-400">
                    Preview unavailable.
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={!previewUrl || isGenerating || isDownloading}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-900/12 bg-white px-4 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/12 dark:bg-[#11141c] dark:text-white dark:hover:bg-[#171b24]"
                >
                  {isDownloading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Preparing…</span>
                    </>
                  ) : justSaved ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Download PNG</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

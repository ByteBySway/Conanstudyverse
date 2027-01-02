import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { base64ToAudioBlob } from '../../lib/customVoiceStore';
import {
  commitCompletedExplainerJobToFirestore,
  ensureFirestoreExplainerCreditDoc,
  listPersistedExplainerHistory,
  readFirestoreExplainerUsedCount,
} from '../../lib/explainer/explainerCreditFirestore';
import {
  buildAuthenticatedVideoUrl,
  createExplainerJob,
  downloadExplainerCaptionsSrt,
  downloadExplainerVideoMp4,
  fetchExplainerCapabilities,
  fetchExplainerCredits,
  fetchExplainerJob,
  fetchUserExplainerJobs,
  getFreshIdToken,
  requestExplainerVoicePreview,
} from '../../lib/explainer/explainerStudioClient';
import { getUserSubscriptionRecord } from '../../lib/subscriptionFirestore';
import { loadPdfFromFile } from '../../lib/pdfDocumentEngine';
import type {
  ExplainerAspectRatio,
  ExplainerCapabilities,
  ExplainerCredits,
  ExplainerJob,
  ExplainerLanguage,
  ExplainerNarrationStyle,
  ExplainerQualityTier,
} from '../../types/explainerStudio';

interface StarterTopic {
  tag: string;
  title: string;
  topic: string;
  language: ExplainerLanguage;
  style: ExplainerNarrationStyle;
}

const STARTER_TOPICS: StarterTopic[] = [
  {
    tag: 'SaaS Launch',
    title: 'Startup Product Promo',
    topic: 'Create a sleek SaaS product launch video for an AI workflow dashboard with animated UI, bento features, growth metrics, and CTA.',
    language: 'english',
    style: 'energetic',
  },
  {
    tag: 'Cinema Film',
    title: 'Sci-Fi Trailer Teaser',
    topic: 'Create a dramatic cinematic trailer teaser about exploring an unknown ocean planet in deep space.',
    language: 'english',
    style: 'cinematic',
  },
  {
    tag: 'Science',
    title: 'Photosynthesis in 25s',
    topic: 'Explain photosynthesis in 25 seconds with clear visual steps.',
    language: 'english',
    style: 'educator',
  },
  {
    tag: 'Hinglish',
    title: 'Blockchain Simply',
    topic: 'Explain blockchain in simple Hinglish for beginners.',
    language: 'hinglish',
    style: 'storyteller',
  },
  {
    tag: 'Math',
    title: 'Quadratic Equation',
    topic: 'Explain the quadratic equation and its parabola graph visually.',
    language: 'english',
    style: 'educator',
  },
  {
    tag: 'Space',
    title: 'Black Holes',
    topic: 'Create a cinematic explanation of how black holes form and bend light.',
    language: 'english',
    style: 'cinematic',
  },
];

const FALLBACK_STYLES = [
  { id: 'auto', label: 'Auto Style' },
  { id: 'educator', label: 'Professional Educator' },
  { id: 'friendly_teacher', label: 'Friendly Teacher' },
  { id: 'energetic', label: 'Energetic Explainer' },
  { id: 'cinematic', label: 'Cinematic Documentary' },
  { id: 'storyteller', label: 'Conversational Storyteller' },
];

function makeClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatDuration(sec: number | undefined): string {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

interface ExplainerStudioPanelProps {
  userId?: string | null;
  isGuest?: boolean;
}

export function ExplainerStudioPanel({ userId = null, isGuest = true }: ExplainerStudioPanelProps) {
  const [capabilities, setCapabilities] = useState<ExplainerCapabilities | null>(null);
  const [credits, setCredits] = useState<ExplainerCredits | null>(null);
  const [firestoreFloor, setFirestoreFloor] = useState<number>(0);

  // Composer inputs
  const [topic, setTopic] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [attachedFileName, setAttachedFileName] = useState('');
  const [isExtractingDoc, setIsExtractingDoc] = useState(false);

  const [language, setLanguage] = useState<ExplainerLanguage>('english');
  const [aspectRatio, setAspectRatio] = useState<ExplainerAspectRatio>('16:9');
  const [qualityTier, setQualityTier] = useState<ExplainerQualityTier>('high');
  const [entitlementToken, setEntitlementToken] = useState<string>('');
  const [narrationStyle, setNarrationStyle] = useState<ExplainerNarrationStyle>('auto');
  const [voicePersonaId, setVoicePersonaId] = useState<string>('auto');

  // Voice preview
  const [isPreviewingVoice, setIsPreviewingVoice] = useState(false);
  const [voicePreviewError, setVoicePreviewError] = useState('');
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  // Active job & polling
  const [activeJob, setActiveJob] = useState<ExplainerJob | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [videoSrc, setVideoSrc] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDownloadingMp4, setIsDownloadingMp4] = useState(false);
  const [isDownloadingSrt, setIsDownloadingSrt] = useState(false);
  const [showScriptPanel, setShowScriptPanel] = useState(true);
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [history, setHistory] = useState<
    Array<{
      jobId: string;
      title: string;
      domain: string;
      language: string;
      aspectRatio: string;
      durationSec: number;
      resolution: string;
      createdAtIso: string;
    }>
  >([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pollTimerRef = useRef<number>(0);
  const committedJobsRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cleanupPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = '';
      previewAudioRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => () => cleanupPreviewAudio(), [cleanupPreviewAudio]);

  // Load capabilities once
  useEffect(() => {
    let active = true;
    void fetchExplainerCapabilities().then((cap) => {
      if (active && cap) setCapabilities(cap);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load credits (Firestore floor + backend ledger) & persisted history
  useEffect(() => {
    if (!userId || isGuest) {
      setCredits(null);
      setHistory([]);
      return;
    }
    let active = true;
    void (async () => {
      const [initializedFloor, subRecord] = await Promise.all([
        ensureFirestoreExplainerCreditDoc(userId),
        getUserSubscriptionRecord(userId),
      ]);
      const latestFloor = Math.max(initializedFloor, await readFirestoreExplainerUsedCount(userId));
      const activeToken =
        subRecord?.status === 'PRO_ACTIVE' ? subRecord.entitlementToken || '' : '';
      if (!active) return;
      setFirestoreFloor(latestFloor);
      setEntitlementToken(activeToken);

      const [serverCredits, userJobs, persisted] = await Promise.all([
        fetchExplainerCredits(latestFloor, activeToken),
        fetchUserExplainerJobs(activeToken),
        listPersistedExplainerHistory(userId),
      ]);
      if (!active) return;
      if (serverCredits) {
        setCredits(serverCredits);
      } else if (userJobs.credits) {
        setCredits(userJobs.credits);
      }
      setHistory(persisted);

      // Resume an active/in-progress job automatically if user refreshed mid-render
      const running = userJobs.jobs.find((j) => j.status === 'running' || j.status === 'queued');
      if (running) {
        setActiveJob(running);
      } else if (userJobs.jobs[0] && userJobs.jobs[0].status === 'completed') {
        const latest = userJobs.jobs[0];
        setActiveJob(latest);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, isGuest]);

  // Prepare authenticated video stream URL whenever completed job changes
  useEffect(() => {
    if (!activeJob || activeJob.status !== 'completed' || !activeJob.jobId) {
      setVideoSrc('');
      setIsPlaying(false);
      return;
    }
    let active = true;
    void getFreshIdToken().then((tok) => {
      if (!active || !tok) return;
      setVideoSrc(buildAuthenticatedVideoUrl(activeJob.jobId, tok, false));
    });
    return () => {
      active = false;
    };
  }, [activeJob?.jobId, activeJob?.status]);

  // Sync completed job to Firestore once atomically
  useEffect(() => {
    if (
      !userId ||
      isGuest ||
      !activeJob ||
      activeJob.status !== 'completed' ||
      committedJobsRef.current.has(activeJob.jobId)
    ) {
      return;
    }
    committedJobsRef.current.add(activeJob.jobId);
    void (async () => {
      try {
        const nextUsed = await commitCompletedExplainerJobToFirestore(userId, activeJob);
        setFirestoreFloor((prev) => Math.max(prev, nextUsed));
        const persisted = await listPersistedExplainerHistory(userId);
        setHistory(persisted);
      } catch (err) {
        console.warn('[ExplainerStudio] Firestore commit sync notice:', err);
      }
    })();
  }, [activeJob, userId, isGuest]);

  // Real backend polling for running/queued job
  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'queued' && activeJob.status !== 'running')) {
      return;
    }
    const jobId = activeJob.jobId;
    const poll = async () => {
      const updated = await fetchExplainerJob(jobId);
      if (!updated) return;
      setActiveJob(updated);
      if (updated.credits) setCredits(updated.credits);
      if (updated.status === 'failed') {
        setErrorBanner(updated.error || 'Video generation failed. No credit was charged.');
      }
    };
    pollTimerRef.current = window.setInterval(() => {
      void poll();
    }, 2000);
    return () => {
      window.clearInterval(pollTimerRef.current);
    };
  }, [activeJob?.jobId, activeJob?.status]);

  const handleAttachDocument = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorBanner('');
    setIsExtractingDoc(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const pdfDoc = await loadPdfFromFile(file);
        const pagesToRead = Math.min(2, pdfDoc.numPages);
        const chunks: string[] = [];
        for (let p = 1; p <= pagesToRead; p += 1) {
          const page = await pdfDoc.getPage(p);
          const textContent = await page.getTextContent();
          const line = textContent.items
            .map((it) => ('str' in it ? it.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (line) chunks.push(line);
        }
        const combined = chunks.join('\n').slice(0, 3500);
        if (!combined) {
          setErrorBanner('No readable text found in that PDF. Try pasting the concept instead.');
          return;
        }
        setDocumentText(combined);
        setAttachedFileName(`${file.name} (${pagesToRead}p)`);
        if (!topic.trim()) {
          setTopic(`Explain the key concepts from this uploaded PDF (${file.name}).`);
        }
      } else {
        const text = (await file.text()).slice(0, 3500).trim();
        if (!text) {
          setErrorBanner('That file appears empty.');
          return;
        }
        setDocumentText(text);
        setAttachedFileName(file.name);
        if (!topic.trim()) {
          setTopic(`Explain the main idea from ${file.name} clearly.`);
        }
      }
    } catch {
      setErrorBanner('Could not read that file. Please try a smaller PDF or TXT file.');
    } finally {
      setIsExtractingDoc(false);
    }
  };

  const handlePreviewVoice = async () => {
    if (isPreviewingVoice) {
      cleanupPreviewAudio();
      setIsPreviewingVoice(false);
      return;
    }
    setVoicePreviewError('');
    setIsPreviewingVoice(true);
    cleanupPreviewAudio();

    const result = await requestExplainerVoicePreview({
      voicePersonaId,
      narrationStyle: narrationStyle === 'auto' ? 'educator' : narrationStyle,
      language,
    });

    if (!result.ok || !result.audioBase64) {
      setVoicePreviewError(result.error || 'Voice preview unavailable right now.');
      setIsPreviewingVoice(false);
      return;
    }

    try {
      const blob = base64ToAudioBlob(result.audioBase64, result.mimeType || 'audio/wav');
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => {
        setIsPreviewingVoice(false);
        cleanupPreviewAudio();
      };
      audio.onerror = () => {
        setVoicePreviewError('Could not play voice sample.');
        setIsPreviewingVoice(false);
        cleanupPreviewAudio();
      };
      await audio.play();
    } catch {
      setVoicePreviewError('Browser blocked audio playback. Click Preview again.');
      setIsPreviewingVoice(false);
      cleanupPreviewAudio();
    }
  };

  const handleGenerate = async (override?: Partial<StarterTopic>) => {
    const finalTopic = (override?.topic ?? topic).trim();
    if (finalTopic.length < 4) {
      setErrorBanner('Enter a topic or question (at least 4 characters) to explain.');
      return;
    }
    if (!userId || isGuest) {
      setErrorBanner('Sign in with Google to generate MP4 explainer videos and track your 3 free lifetime credits.');
      return;
    }
    if (credits) {
      if (credits.displayMode === 'daily_metered') {
        const tierRem =
          qualityTier === 'high' ? credits.highQualityRemaining ?? 0 : credits.lowQualityRemaining ?? 0;
        if (tierRem <= 0) {
          const otherRem =
            qualityTier === 'high' ? credits.lowQualityRemaining ?? 0 : credits.highQualityRemaining ?? 0;
          setErrorBanner(
            otherRem > 0
              ? `Your ${qualityTier === 'high' ? 'High (1080p)' : 'Low (480p Fast)'} daily quota is used up. Switch to ${qualityTier === 'high' ? 'Low (480p Fast)' : 'High (1080p)'} (${otherRem} left today) or upgrade.`
              : 'Today\'s video allowance is used up. It resets automatically at the start of your next 24-hour entitlement window.',
          );
          return;
        }
      } else if (!credits.isUnlimited && typeof credits.remainingCount === 'number' && credits.remainingCount <= 0) {
        setErrorBanner('You have used all 3 lifetime free Explainer Studio video generations. Upgrade to a Daily Pass (₹4) or Monthly Plus (₹119) to continue.');
        return;
      }
    }

    if (override) {
      setTopic(override.topic || finalTopic);
      if (override.language) setLanguage(override.language);
      if (override.style) setNarrationStyle(override.style);
    }

    setErrorBanner('');
    setIsSubmitting(true);
    cleanupPreviewAudio();

    const result = await createExplainerJob({
      topic: finalTopic,
      documentText: documentText || undefined,
      language: override?.language || language,
      aspectRatio,
      narrationStyle: override?.style || narrationStyle,
      voicePersonaId,
      qualityTier,
      quality: qualityTier === 'low' ? '480p' : '1080p',
      clientRequestId: makeClientRequestId(),
      firestoreUsed: firestoreFloor,
      entitlementToken,
    });

    setIsSubmitting(false);
    if (result.credits) setCredits(result.credits);

    if (!result.ok || !result.job) {
      setErrorBanner(result.error || 'Could not start video generation. No credit was charged.');
      return;
    }

    setActiveJob(result.job);
    setShowScriptPanel(true);
  };

  const togglePlayPause = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleDownloadMp4 = async () => {
    if (!activeJob?.jobId) return;
    setIsDownloadingMp4(true);
    const ok = await downloadExplainerVideoMp4(
      activeJob.jobId,
      activeJob.productionSummary?.title || activeJob.script?.title || 'conan-explainer',
    );
    setIsDownloadingMp4(false);
    if (!ok) setErrorBanner('Could not download MP4. The video may have expired — regenerate if needed.');
  };

  const handleDownloadSrt = async () => {
    if (!activeJob?.jobId) return;
    setIsDownloadingSrt(true);
    const ok = await downloadExplainerCaptionsSrt(activeJob.jobId, `${activeJob.jobId}.srt`);
    setIsDownloadingSrt(false);
    if (!ok) setErrorBanner('Captions file unavailable.');
  };

  const isUnlimited = Boolean(credits?.isUnlimited || credits?.displayMode === 'unlimited_fair_use');
  const isDailyMetered = credits?.displayMode === 'daily_metered';
  const remainingCredits = isUnlimited
    ? null
    : isDailyMetered
      ? (qualityTier === 'high' ? credits?.highQualityRemaining ?? 0 : credits?.lowQualityRemaining ?? 0)
      : credits?.remainingCount ?? null;
  const totalLimit = credits?.totalLifetimeLimit ?? capabilities?.freeLifetimeLimit ?? 3;
  const hasZeroRemaining =
    !isUnlimited &&
    credits !== null &&
    (isDailyMetered
      ? (credits.highQualityRemaining ?? 0) <= 0 && (credits.lowQualityRemaining ?? 0) <= 0
      : typeof credits.remainingCount === 'number' && credits.remainingCount <= 0);
  const isBusy =
    isSubmitting || activeJob?.status === 'queued' || activeJob?.status === 'running';
  const serverUnavailable = capabilities !== null && !capabilities.serverMp4Rendering;

  const voiceOptions = capabilities?.voiceCatalog?.personas ?? [];
  const styleOptions = useMemo(() => {
    const list = capabilities?.voiceCatalog?.narrationStyles ?? [];
    if (!list.length) return FALLBACK_STYLES;
    return [{ id: 'auto', label: 'Auto Style' }, ...list.map((s) => ({ id: s.id, label: s.label }))];
  }, [capabilities]);

  const stages = capabilities?.pipelineStages ?? [];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-8">
      {/* Studio Heading + Lifetime Credit Pill */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wider text-cyan-300 uppercase">
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CONAN AI · Explainer Studio</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            AI-directed MP4 explainer videos.
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Researched script, topic-matched animations, natural English or Hinglish narration, synced captions, verified H.264/AAC MP4 (up to 30s).
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {!isGuest && credits ? (
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                isUnlimited
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                  : hasZeroRemaining
                    ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isUnlimited
                  ? 'UNLIMITED — FAIR USE APPLIES'
                  : isDailyMetered
                    ? `${credits.highQualityRemaining ?? 0} HQ · ${credits.lowQualityRemaining ?? 0} LQ left`
                    : `${remainingCredits ?? 0} / ${totalLimit} free videos left`}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-100 whitespace-nowrap">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in to use 3 free lifetime credits</span>
            </div>
          )}
        </div>
      </div>

      {serverUnavailable && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            Server-side FFmpeg MP4 rendering is unavailable in this hosting environment. Switch to{' '}
            <strong>Character Motion</strong> for live browser animation export, or run on the full Node container.
          </span>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-sm text-rose-100"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorBanner('')}
            className="shrink-0 text-xs text-rose-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Composer Card */}
      <section className="rounded-2xl border border-white/12 bg-[#0b0f18] p-4 shadow-xl sm:p-5">
        <label htmlFor="explainer-topic" className="sr-only">
          Topic to explain
        </label>
        <textarea
          id="explainer-topic"
          rows={3}
          maxLength={600}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={isBusy}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="What should CONAN explain? e.g. 'Explain photosynthesis in 25 seconds' or 'Explain blockchain in simple Hinglish'..."
          className="conan-dark-input conan-bare-input w-full resize-none bg-transparent text-sm leading-relaxed text-white caret-[#10b981] placeholder:text-slate-500 focus:outline-none disabled:opacity-60 sm:text-base"
        />

        {/* Attached Document Chip */}
        {attachedFileName && (
          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="max-w-[260px] truncate">{attachedFileName}</span>
              <button
                type="button"
                aria-label="Remove attached document"
                onClick={() => {
                  setDocumentText('');
                  setAttachedFileName('');
                }}
                className="ml-1 rounded hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          </div>
        )}

        {/* Controls Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="flex flex-col gap-1">
            <label htmlFor="exp-lang" className="text-[11px] font-medium text-slate-400">
              Language
            </label>
            <select
              id="exp-lang"
              value={language}
              disabled={isBusy}
              onChange={(e) => setLanguage(e.target.value as ExplainerLanguage)}
              className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="english">English (Indian)</option>
              <option value="hinglish">Hinglish (Natural)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="exp-aspect" className="text-[11px] font-medium text-slate-400">
              Format
            </label>
            <select
              id="exp-aspect"
              value={aspectRatio}
              disabled={isBusy}
              onChange={(e) => setAspectRatio(e.target.value as ExplainerAspectRatio)}
              className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Shorts</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="exp-quality" className="text-[11px] font-medium text-slate-400">
              Video Quality
            </label>
            <select
              id="exp-quality"
              value={qualityTier}
              disabled={isBusy}
              onChange={(e) => setQualityTier(e.target.value as ExplainerQualityTier)}
              className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="high">
                High (1080p){isDailyMetered ? ` · ${credits?.highQualityRemaining ?? 0} left` : ''}
              </option>
              <option value="low">
                Low (480p Fast){isDailyMetered ? ` · ${credits?.lowQualityRemaining ?? 0} left` : ''}
              </option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="exp-style" className="text-[11px] font-medium text-slate-400">
              Narration Style
            </label>
            <select
              id="exp-style"
              value={narrationStyle}
              disabled={isBusy}
              onChange={(e) => setNarrationStyle(e.target.value as ExplainerNarrationStyle)}
              className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {styleOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
            <label htmlFor="exp-voice" className="text-[11px] font-medium text-slate-400">
              Voice Speaker
            </label>
            <select
              id="exp-voice"
              value={voicePersonaId}
              disabled={isBusy}
              onChange={(e) => setVoicePersonaId(e.target.value)}
              className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="auto">Auto (Matched)</option>
              {voiceOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.accent ? ` · ${p.accent}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Action Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => void handleAttachDocument(e)}
            />
            <button
              type="button"
              disabled={isBusy || isExtractingDoc}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
            >
              {isExtractingDoc ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Attach PDF / Notes</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePreviewVoice()}
              disabled={isBusy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/45 hover:text-cyan-200 disabled:opacity-50"
            >
              {isPreviewingVoice ? (
                <Pause className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              )}
              <span>{isPreviewingVoice ? 'Stop Sample' : 'Preview Voice'}</span>
            </button>
            {voicePreviewError && (
              <span className="text-[11px] text-amber-300">{voicePreviewError}</span>
            )}
          </div>

          <button
            type="button"
            disabled={
              isBusy ||
              serverUnavailable ||
              topic.trim().length < 4 ||
              (!isGuest && !isUnlimited && remainingCredits === 0)
            }
            onClick={() => void handleGenerate()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isSubmitting
                ? 'Starting...'
                : isBusy
                  ? 'Rendering...'
                  : 'Generate Explainer Video'}
            </span>
          </button>
        </div>
      </section>

      {/* Starter Prompt Chips */}
      {!activeJob && !isBusy && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {STARTER_TOPICS.map((ex) => (
            <button
              key={ex.title}
              type="button"
              onClick={() => {
                setTopic(ex.topic);
                setLanguage(ex.language);
                setNarrationStyle(ex.style);
              }}
              className="group flex flex-col items-start gap-1.5 rounded-xl border border-white/10 bg-[#0b0e16] p-3 text-left transition-colors hover:border-cyan-400/45 hover:bg-[#101624]"
            >
              <span className="text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
                {ex.tag}
              </span>
              <span className="text-xs font-semibold text-white group-hover:text-cyan-100">
                {ex.title}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* REAL 8-STAGE PRODUCTION PIPELINE */}
      {activeJob && (activeJob.status === 'queued' || activeJob.status === 'running') && (
        <section className="rounded-2xl border border-cyan-400/25 bg-[#0b101b] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-cyan-400" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-white">Producing your explainer video</h2>
                <p className="text-xs text-slate-400">{activeJob.statusMessage}</p>
              </div>
            </div>
            <span className="font-mono text-sm font-semibold text-cyan-300">
              {Math.round(activeJob.progressPct)}%
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${Math.max(4, Math.min(100, activeJob.progressPct))}%` }}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {stages.map((st, idx) => {
              const done = idx < activeJob.stageIndex;
              const current = idx === activeJob.stageIndex;
              return (
                <div
                  key={st.id}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                    done
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : current
                        ? 'border-cyan-400/45 bg-cyan-500/12 text-white'
                        : 'border-white/8 bg-white/[0.02] text-slate-500'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : current ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-300" />
                  ) : (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600" />
                  )}
                  <span className="truncate">{st.label}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            1 credit is deducted only after final MP4 quality verification passes.
          </p>
        </section>
      )}

      {/* FAILED STATE */}
      {activeJob && activeJob.status === 'failed' && (
        <section className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-rose-100">
                Generation failed — no credit was charged
              </h2>
              <p className="mt-1 text-xs text-rose-200/85">
                {activeJob.error || 'An error occurred during production.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveJob(null);
                setErrorBanner('');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-500/20 px-3 text-xs font-medium text-white hover:bg-rose-500/30"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Try Again</span>
            </button>
          </div>
        </section>
      )}

      {/* COMPLETED VERIFIED MP4 SHOWCASE */}
      {activeJob && activeJob.status === 'completed' && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Player Column */}
          <div className="flex flex-col gap-3 lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-white/12 bg-black shadow-2xl">
              {videoSrc ? (
                <video
                  ref={videoRef}
                  src={videoSrc}
                  controls
                  playsInline
                  preload="metadata"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  className={`mx-auto max-h-[540px] w-full bg-black object-contain ${
                    activeJob.productionSummary?.aspectRatio === '9:16'
                      ? 'aspect-[9/16] max-w-[320px]'
                      : 'aspect-video'
                  }`}
                />
              ) : (
                <div className="flex aspect-video items-center justify-center text-xs text-slate-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading verified MP4 stream...
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={togglePlayPause}
                disabled={!videoSrc}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadMp4()}
                disabled={isDownloadingMp4}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 text-xs font-semibold text-white hover:border-cyan-400/50 hover:bg-cyan-500/15 disabled:opacity-50"
              >
                {isDownloadingMp4 ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Download MP4</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadSrt()}
                disabled={isDownloadingSrt}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white disabled:opacity-50"
              >
                <Subtitles className="h-3.5 w-3.5" />
                <span>Captions (.srt)</span>
              </button>

              <button
                type="button"
                disabled={isBusy || (!isUnlimited && remainingCredits !== null && remainingCredits <= 0)}
                onClick={() => void handleGenerate()}
                className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-xs font-medium text-slate-200 hover:border-indigo-400/45 hover:text-white disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
            </div>
          </div>

          {/* Production Summary Column */}
          <aside className="flex flex-col gap-3 lg:col-span-4">
            <div className="rounded-2xl border border-white/12 bg-[#0b0f18] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>QA-Verified Production</span>
              </div>
              <h2 className="mt-2 font-display text-base font-semibold text-white">
                {activeJob.productionSummary?.title || activeJob.script?.title}
              </h2>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/10 pt-3 text-xs">
                <div>
                  <dt className="text-slate-500">Domain</dt>
                  <dd className="font-medium capitalize text-slate-200">
                    {activeJob.productionSummary?.domain}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Duration</dt>
                  <dd className="font-mono text-slate-200">
                    {formatDuration(activeJob.productionSummary?.durationSec)} ({activeJob.productionSummary?.durationSec?.toFixed(1)}s)
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Resolution</dt>
                  <dd className="font-mono text-slate-200">
                    {activeJob.productionSummary?.resolution}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Codecs</dt>
                  <dd className="font-mono text-slate-200">
                    {activeJob.productionSummary?.codecs}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Voice</dt>
                  <dd className="font-medium text-slate-200">
                    {activeJob.productionSummary?.voicePersona}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">File Size</dt>
                  <dd className="font-mono text-slate-200">
                    {activeJob.productionSummary?.fileSizeKb
                      ? `${(activeJob.productionSummary.fileSizeKb / 1024).toFixed(2)} MB`
                      : '—'}
                  </dd>
                </div>
              </dl>

              {activeJob.productionSummary?.animationEngine && (
                <p className="mt-3 rounded-lg bg-white/[0.04] px-2.5 py-2 text-[11px] text-slate-300">
                  <span className="text-slate-500">Animation: </span>
                  {activeJob.productionSummary.animationEngine}
                </p>
              )}

              {activeJob.qaReport?.checks && activeJob.qaReport.checks.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {activeJob.qaReport.checks.map((c) => (
                    <span
                      key={c.name}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                        c.passed
                          ? 'bg-emerald-500/12 text-emerald-200'
                          : 'bg-rose-500/12 text-rose-200'
                      }`}
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      {c.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Expandable Script & Storyboard Preview */}
            <div className="rounded-2xl border border-white/10 bg-[#0b0e16]">
              <button
                type="button"
                onClick={() => setShowScriptPanel((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:text-white"
              >
                <span>Script & Scene Breakdown ({activeJob.storyboard?.scenes.length || 0})</span>
                {showScriptPanel ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {showScriptPanel && activeJob.storyboard && (
                <div className="max-h-72 space-y-2.5 overflow-y-auto border-t border-white/8 px-4 py-3">
                  {activeJob.storyboard.scenes.map((sc) => (
                    <div key={sc.id} className="space-y-0.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-cyan-200">
                          {sc.index + 1}. {sc.headline}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">
                          {sc.durationSec.toFixed(1)}s
                        </span>
                      </div>
                      <p className="leading-relaxed text-slate-300">{sc.narration}</p>
                      <p className="text-[10px] text-slate-500 capitalize">
                        Template: {sc.template.replace(/_/g, ' ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </section>
      )}

      {/* Persisted Lifetime History */}
      {!isGuest && history.length > 0 && (
        <section className="space-y-2.5 border-t border-white/8 pt-4">
          <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Generated History ({history.length} saved)
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {history.map((item) => (
              <div
                key={item.jobId}
                className="rounded-xl border border-white/10 bg-[#0b0e16] px-3.5 py-2.5"
              >
                <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-400 capitalize">
                  {item.domain} · {item.language} · {item.aspectRatio} · {item.durationSec.toFixed(1)}s
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Honest Engine Notes (collapsible) */}
      <div className="rounded-xl border border-white/8 bg-white/[0.02]">
        <button
          type="button"
          onClick={() => setShowTechDetails((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[11px] font-medium text-slate-400 hover:text-slate-200"
        >
          <span>Production Engine & Voice Compatibility Notes</span>
          {showTechDetails ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
        {showTechDetails && (
          <div className="space-y-1.5 border-t border-white/8 px-4 py-3 text-[11px] leading-relaxed text-slate-400">
            <p>
              <strong className="text-slate-200">Renderer:</strong>{' '}
              {capabilities?.rendererEngine || '@napi-rs/canvas (Skia) + FFmpeg libx264/aac'} — server-rendered MP4 with animated domain templates (Math, Science, History, Technology, General).
            </p>
            <p>
              <strong className="text-slate-200">Voice System:</strong>{' '}
              {capabilities?.voiceCatalog?.honestDisclosure ||
                'Server-side Gemini neural voices with native Indian Hinglish failover. Kokoro-82M was evaluated and skipped because it does not natively handle Roman-script Hinglish code-switching.'}
            </p>
            <p>
              <strong className="text-slate-200">Credit Policy:</strong> Each eligible free account includes exactly 3 lifetime Explainer Studio video generations (not daily). Failed renders never deduct credits.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

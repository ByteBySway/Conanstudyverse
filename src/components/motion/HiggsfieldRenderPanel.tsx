import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Film, Loader2, Sparkles } from 'lucide-react';
import {
  fetchHiggsfieldStatus,
  pollHiggsfieldJob,
  submitHiggsfieldRender,
} from '../../lib/motion/conanMotionClient';
import type {
  HiggsfieldResolution,
  HiggsfieldStatusResponse,
  MotionAspectRatio,
  MotionStylePreset,
  ResolvedMotionStylePreset,
} from '../../types/conanMotion';

const STYLE_LABELS: Record<ResolvedMotionStylePreset, string> = {
  flat_vector: 'Flat Explainer 2D',
  anime_cel: 'Anime 2D Cel',
  lottie_minimal: 'Crisp UI Motion',
  chalk_sketch: 'Chalkboard Sketch',
  cinematic_neon: 'Cinematic Promo',
};

const STYLE_PROMPT_HINTS: Record<ResolvedMotionStylePreset, string> = {
  flat_vector:
    '2D flat vector explainer animation, bold clean shapes, vibrant color contrast, crisp motion graphics, smooth spring easing, no text overlays',
  anime_cel:
    '2D cel-shaded anime animation, expressive character acting, crisp line art, dynamic speedlines and dramatic rim lighting, no text overlays',
  lottie_minimal:
    'Minimalist modern 2D web vector motion graphics, sleek smooth curves, soft rounded shapes, airy composition, clean lighting, no text overlays',
  chalk_sketch:
    'Hand-drawn 2D chalkboard explainer animation, warm chalk textures on dark slate board, charming illustrative lines, cozy studio lighting, no text overlays',
  cinematic_neon:
    'Cinematic dark-stage 2D animation promo, subtle anamorphic light flares, atmospheric depth bokeh, dramatic slow camera push, ultra-clean frame, no text overlays',
};

interface HiggsfieldRenderPanelProps {
  promptText: string;
  aspectRatio: MotionAspectRatio;
  stylePreset?: MotionStylePreset;
  label?: string;
}

const POLL_INTERVAL_MS = 3500;
const MAX_POLL_ATTEMPTS = 80;

export function HiggsfieldRenderPanel({
  promptText,
  aspectRatio,
  stylePreset = 'auto',
  label = 'Higgsfield AI Video',
}: HiggsfieldRenderPanelProps) {
  const [statusInfo, setStatusInfo] = useState<HiggsfieldStatusResponse | null>(null);
  const [selectedModel, setSelectedModel] = useState('alibaba/wan-3.0/text-to-video');
  const [resolution, setResolution] = useState<HiggsfieldResolution>('720p');
  const [duration, setDuration] = useState(5);
  const [generateAudio, setGenerateAudio] = useState(true);

  const [jobState, setJobState] = useState<'idle' | 'submitting' | 'queued' | 'in_progress' | 'completed' | 'failed'>('idle');
  const [videoUrl, setVideoUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const pollTimerRef = useRef<number>(0);
  const copyTimerRef = useRef<number>(0);

  const resolvedStyle: ResolvedMotionStylePreset | undefined =
    stylePreset && stylePreset !== 'auto' ? stylePreset : undefined;

  const enhancedPrompt = (() => {
    const clean = promptText.trim();
    if (!clean) return '';
    if (!resolvedStyle || /no text overlays|cel-shaded|flat vector/i.test(clean)) return clean;
    return `${clean}. Style direction: ${STYLE_PROMPT_HINTS[resolvedStyle]}.`;
  })();

  useEffect(() => {
    let active = true;
    void fetchHiggsfieldStatus().then((res) => {
      if (!active || !res) return;
      setStatusInfo(res);
      if (res.defaultModel) setSelectedModel(res.defaultModel);
    });
    return () => {
      active = false;
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = 0;
    }
  };

  const pollLoop = (requestId: string, attempt = 0) => {
    if (attempt >= MAX_POLL_ATTEMPTS) {
      setJobState('failed');
      setErrorMsg('Render is taking longer than expected. Please try again.');
      return;
    }

    pollTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await pollHiggsfieldJob(requestId);
        const s = (res.status || '').toLowerCase();
        if (s === 'completed' && res.videoUrl) {
          setVideoUrl(res.videoUrl);
          setJobState('completed');
          return;
        }
        if (s === 'failed' || s === 'canceled' || s === 'nsfw') {
          setJobState('failed');
          setErrorMsg(res.error || 'Higgsfield video generation failed.');
          return;
        }
        setJobState(s === 'queued' ? 'queued' : 'in_progress');
        pollLoop(requestId, attempt + 1);
      } catch (err) {
        setJobState('failed');
        setErrorMsg(
          err instanceof Error ? err.message : 'Lost connection while checking render status.',
        );
      }
    }, POLL_INTERVAL_MS);
  };

  const handleRender = async () => {
    const cleanPrompt = promptText.trim();
    if (cleanPrompt.length < 6) {
      setErrorMsg('Enter a short animation description first.');
      return;
    }
    stopPolling();
    setVideoUrl('');
    setErrorMsg('');
    setJobState('submitting');

    try {
      const job = await submitHiggsfieldRender({
        prompt: cleanPrompt,
        stylePreset: resolvedStyle,
        duration,
        aspectRatio,
        resolution,
        modelId: selectedModel,
        generateAudio,
      });
      setJobState(job.status === 'queued' ? 'queued' : 'in_progress');
      pollLoop(job.requestId, 0);
    } catch (err) {
      setJobState('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Could not start Higgsfield render.');
    }
  };

  const handleCopyPrompt = async () => {
    if (!enhancedPrompt) return;
    try {
      await navigator.clipboard?.writeText(enhancedPrompt);
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Could not access clipboard. Please copy the scene prompt manually.');
    }
  };

  const isBusy = jobState === 'submitting' || jobState === 'queued' || jobState === 'in_progress';
  const configured = Boolean(statusInfo?.configured);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0b0e16] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-violet-400" aria-hidden="true" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {label}
          </h3>
        </div>
        <span
          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
            configured
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-white/[0.06] text-slate-400'
          }`}
        >
          {statusInfo === null ? 'Checking...' : configured ? 'Ready' : 'Server Key Pending'}
        </span>
      </div>

      {!configured && statusInfo !== null && (
        <p className="text-[11px] leading-relaxed text-slate-400">
          Add <code className="rounded bg-white/[0.06] px-1 py-0.5 text-[10px] text-slate-200">HIGGSFIELD_API_KEY</code> on the server for direct cloud renders, or copy the 2D director prompt below for Higgsfield &amp; any other video studio.
        </p>
      )}

      {resolvedStyle && (
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>2D Style Cue</span>
          <span className="font-medium text-violet-300">{STYLE_LABELS[resolvedStyle]}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label="Higgsfield video model"
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          disabled={isBusy}
          className="h-8 rounded-lg border border-white/12 bg-[#06070b] px-2 text-[11px] text-slate-200 focus:border-violet-400 focus:outline-none"
        >
          {(statusInfo?.models?.length
            ? statusInfo.models
            : [
                { id: 'alibaba/wan-3.0/text-to-video', label: 'Wan 3.0' },
                { id: 'sand/magi-2/text-to-video', label: 'MAGI-2' },
              ]
          ).map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Higgsfield video resolution"
          value={resolution}
          onChange={(e) => setResolution(e.target.value as HiggsfieldResolution)}
          disabled={isBusy}
          className="h-8 rounded-lg border border-white/12 bg-[#06070b] px-2 text-[11px] text-slate-200 focus:border-violet-400 focus:outline-none"
        >
          <option value="480p">480p Fast</option>
          <option value="720p">720p HD</option>
          <option value="1080p">1080p Full HD</option>
        </select>
      </div>

      <div className="flex items-center justify-between gap-2">
        <select
          aria-label="Higgsfield clip duration"
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          disabled={isBusy}
          className="h-8 flex-1 rounded-lg border border-white/12 bg-[#06070b] px-2 text-[11px] text-slate-200 focus:border-violet-400 focus:outline-none"
        >
          <option value={5}>5 sec clip</option>
          <option value={8}>8 sec clip</option>
          <option value={10}>10 sec clip</option>
        </select>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-slate-300">
          <input
            type="checkbox"
            checked={generateAudio}
            onChange={(e) => setGenerateAudio(e.target.checked)}
            disabled={isBusy}
            className="accent-violet-500"
          />
          <span>Audio</span>
        </label>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleRender()}
          disabled={isBusy || !configured || promptText.trim().length < 6}
          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isBusy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>
                {jobState === 'submitting'
                  ? 'Submitting...'
                  : jobState === 'queued'
                    ? 'Queued on Higgsfield...'
                    : 'Rendering video...'}
              </span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Render with Higgsfield</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => void handleCopyPrompt()}
          disabled={!enhancedPrompt}
          title="Copy style-enhanced 2D prompt for Higgsfield or external video tools"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-violet-400/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Prompt</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
          {errorMsg}
        </p>
      )}

      {jobState === 'completed' && videoUrl && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <video
            src={videoUrl}
            controls
            playsInline
            className="w-full rounded-lg border border-white/10 bg-black"
          />
          <a
            href={videoUrl}
            download="conan-higgsfield-animation.mp4"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Higgsfield Video</span>
          </a>
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Film,
  Layers,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  buildHiggsfieldCameraPrompt,
  checkOpenVideoHealth,
  fetchOpenVideoStatus,
  pollOpenVideoJob,
  submitOpenVideoRender,
} from '../../lib/motion/conanMotionClient';
import type {
  MotionAspectRatio,
  OpenVideoHealthResponse,
  OpenVideoModelSpec,
  OpenVideoStatusResponse,
} from '../../types/conanMotion';

interface OpenVideoHubPanelProps {
  aspectRatio: MotionAspectRatio;
  onLaunchInStudio: (prompt: string) => void;
}

const CAMERA_RIG_PRESETS = [
  { id: 'dolly_in', label: 'Dolly In', hint: 'Smooth focal push' },
  { id: 'orbit_360', label: '360° Orbit', hint: 'Hero turntable sweep' },
  { id: 'crane_up', label: 'Crane Up', hint: 'Epic vertical reveal' },
  { id: 'whip_pan', label: 'Whip Pan', hint: 'Motion-blur cut' },
  { id: 'crash_zoom', label: 'Crash Zoom', hint: 'Punchy detail lock' },
  { id: 'fpv_dive', label: 'FPV Dive', hint: 'Fly-through layers' },
  { id: 'bullet_time', label: 'Bullet Time', hint: 'Frozen slow-mo orbit' },
  { id: 'handheld_doc', label: 'Handheld Doc', hint: 'Organic film drift' },
];

const LIGHTING_PRESETS = [
  { id: 'clean_saas', label: 'Clean SaaS Glass' },
  { id: 'anamorphic_dark', label: 'Anamorphic Dark' },
  { id: 'neon_cinema', label: 'Neon Cinema' },
  { id: 'golden_hour', label: 'Golden Hour' },
  { id: 'natural_studio', label: 'Natural Studio' },
];

const FORMAT_PRESETS = [
  { id: 'saas_promo', label: 'SaaS Product Launch' },
  { id: 'cinema_film', label: 'Cinema Trailer / Film' },
  { id: 'anime_cel', label: 'Anime 2D Feature' },
  { id: '3d_pixar', label: '3D Animated Story' },
  { id: 'educational_3d', label: '3D Science / Anatomy' },
];

const CATEGORY_TABS: Array<{ id: 'all' | OpenVideoModelSpec['category']; label: string }> = [
  { id: 'all', label: 'All Repos' },
  { id: 'video', label: 'Video Diffusion' },
  { id: 'image', label: 'Keyframes' },
  { id: 'avatar', label: 'Lip-Sync & Avatar' },
  { id: 'tts', label: 'Voice' },
];

export function OpenVideoHubPanel({ aspectRatio, onLaunchInStudio }: OpenVideoHubPanelProps) {
  const [status, setStatus] = useState<OpenVideoStatusResponse | null>(null);
  const [health, setHealth] = useState<OpenVideoHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<'all' | OpenVideoModelSpec['category']>('all');
  const [selectedModelId, setSelectedModelId] = useState('wan-2.1-t2v');

  // Higgsfield-style Camera Director composer
  const [subject, setSubject] = useState(
    'Sleek AI SaaS command workspace floating inside an obsidian dark studio with glowing blue and violet glass panels',
  );
  const [cameraPreset, setCameraPreset] = useState('orbit_360');
  const [lightingStyle, setLightingStyle] = useState('clean_saas');
  const [formatStyle, setFormatStyle] = useState('saas_promo');
  const [durationSec, setDurationSec] = useState(5);
  const [copied, setCopied] = useState(false);

  // Worker job state
  const [jobState, setJobState] = useState<'idle' | 'submitting' | 'running' | 'completed' | 'failed'>('idle');
  const [videoUrl, setVideoUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const pollRef = useRef<number>(0);

  const compiledPrompt = useMemo(
    () =>
      buildHiggsfieldCameraPrompt({
        subject,
        cameraPreset,
        lightingStyle,
        formatStyle,
      }),
    [subject, cameraPreset, lightingStyle, formatStyle],
  );

  useEffect(() => {
    let active = true;
    void fetchOpenVideoStatus().then((res) => {
      if (!active || !res) return;
      setStatus(res);
      if (res.defaultModel) setSelectedModelId(res.defaultModel);
    });
    return () => {
      active = false;
      if (pollRef.current) window.clearTimeout(pollRef.current);
    };
  }, []);

  const handleHealthCheck = async () => {
    setCheckingHealth(true);
    const res = await checkOpenVideoHealth();
    setHealth(res);
    setCheckingHealth(false);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard?.writeText(compiledPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Clipboard unavailable — please select and copy the prompt manually.');
    }
  };

  const pollWorker = (jobId: string, attempt = 0) => {
    if (attempt >= 80) {
      setJobState('failed');
      setErrorMsg('Worker render timed out. Check your connected GPU worker logs.');
      return;
    }
    pollRef.current = window.setTimeout(async () => {
      try {
        const res = await pollOpenVideoJob(jobId);
        const s = (res.status || '').toLowerCase();
        if (s === 'completed' && res.videoUrl) {
          setVideoUrl(res.videoUrl);
          setJobState('completed');
          return;
        }
        if (s === 'failed' || s === 'error') {
          setJobState('failed');
          setErrorMsg(res.error || 'Open-source worker reported a render error.');
          return;
        }
        pollWorker(jobId, attempt + 1);
      } catch (err) {
        setJobState('failed');
        setErrorMsg(err instanceof Error ? err.message : 'Lost connection to worker.');
      }
    }, 3500);
  };

  const handleSubmitWorker = async () => {
    if (pollRef.current) window.clearTimeout(pollRef.current);
    setErrorMsg('');
    setVideoUrl('');
    setJobState('submitting');
    try {
      const job = await submitOpenVideoRender({
        prompt: compiledPrompt,
        modelId: selectedModelId,
        aspectRatio,
        durationSec,
      });
      setJobState('running');
      pollWorker(job.jobId, 0);
    } catch (err) {
      setJobState('failed');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Connect a free Kaggle/Colab/local ComfyUI worker URL to render directly, or click Launch in Studio.',
      );
    }
  };

  const filteredModels = (status?.models || []).filter((m) =>
    categoryFilter === 'all' ? true : m.category === categoryFilter,
  );

  const workerConnected = Boolean(status?.configured);

  return (
    <div className="space-y-5">
      {/* Top Cinema Prompt Director (Higgsfield-Style) */}
      <section className="rounded-2xl border border-white/[0.09] bg-[#0a0d15] p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Higgsfield-Style Camera Director</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-white">
              Direct Any Shot — SaaS Launch, Cinema Film, Anime or 3D
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              workerConnected
                ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            {workerConnected ? 'GPU Worker Connected' : 'Built-In Engine Active · GPU Optional'}
          </span>
        </div>

        <div className="space-y-2">
          <label htmlFor="director-subject" className="text-xs font-semibold text-zinc-300">
            What do you imagine?
          </label>
          <textarea
            id="director-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            rows={2}
            placeholder="Describe your product, character, scene, or story moment..."
            className="w-full rounded-xl border border-white/12 bg-[#05070c] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
          />
        </div>

        {/* Camera Rig Presets */}
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Camera Rig Motion
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CAMERA_RIG_PRESETS.map((rig) => (
              <button
                key={rig.id}
                type="button"
                onClick={() => setCameraPreset(rig.id)}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  cameraPreset === rig.id
                    ? 'border-sky-400/70 bg-sky-500/15 text-white'
                    : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-semibold">{rig.label}</div>
                <div className="text-[10px] text-zinc-400">{rig.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Video Format</span>
            <select
              value={formatStyle}
              onChange={(e) => setFormatStyle(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/12 bg-[#05070c] px-2.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              {FORMAT_PRESETS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Lighting &amp; Grade</span>
            <select
              value={lightingStyle}
              onChange={(e) => setLightingStyle(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/12 bg-[#05070c] px-2.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              {LIGHTING_PRESETS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Clip Duration</span>
            <select
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-white/12 bg-[#05070c] px-2.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              <option value={5}>5 sec shot</option>
              <option value={8}>8 sec shot</option>
              <option value={10}>10 sec shot</option>
            </select>
          </label>
        </div>

        {/* Compiled Prompt Output */}
        <div className="rounded-xl border border-white/10 bg-[#05070c] p-3">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Compiled Cinema Director Prompt
            </span>
            <span className="text-[10px] text-sky-300">Ready for Wan 2.1 · LTX · Higgsfield</span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-200">{compiledPrompt}</p>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onLaunchInStudio(subject)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white px-4 text-xs font-bold text-black transition hover:bg-sky-100"
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Video Now in Conan Studio</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white transition hover:border-sky-400/50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-300">Copied Director Prompt</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy for Higgsfield / ComfyUI</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!workerConnected || jobState === 'submitting' || jobState === 'running'}
            onClick={() => void handleSubmitWorker()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {jobState === 'submitting' || jobState === 'running' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>{jobState === 'submitting' ? 'Sending...' : 'Rendering on GPU...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Render on Connected Open GPU</span>
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        {jobState === 'completed' && videoUrl && (
          <div className="space-y-2 border-t border-white/10 pt-3">
            <video src={videoUrl} controls playsInline className="w-full rounded-xl border border-white/10 bg-black" />
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              download="conan-open-video.mp4"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download GPU Rendered Video</span>
            </a>
          </div>
        )}
      </section>

      {/* Active Zero-GPU Graphics & Transitions Stack */}
      <section className="rounded-2xl border border-white/[0.09] bg-[#0a0d15] p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Layers className="h-4 w-4" aria-hidden="true" />
          <span>Active Built-In Open-Source Motion &amp; Graphics Stack (No GPU Needed)</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {(status?.builtInEngines || [
            { id: 'threejs', label: 'Three.js WebGL', repo: 'mrdoob/three.js', license: 'MIT', role: 'Real-time 3D scenes, PBR anatomy & camera rigs' },
            { id: 'gsap', label: 'GSAP Motion', repo: 'greensock/GSAP', license: 'Free Standard', role: 'Timeline easing & kinetic text choreography' },
            { id: 'motion', label: 'Motion (Framer)', repo: 'motiondivision/motion', license: 'MIT', role: 'Physics-spring SaaS UI transitions' },
            { id: 'skia_canvas', label: 'Skia Canvas', repo: 'Brooooooklyn/canvas', license: 'MIT', role: 'Server 1080p SaaS, cinema & vector frames' },
            { id: 'ffmpeg', label: 'FFmpeg libx264/AAC', repo: 'FFmpeg/FFmpeg', license: 'LGPL/GPL', role: 'H.264/AAC mastering & audio beds' },
            { id: 'katex_mermaid', label: 'KaTeX + Mermaid', repo: 'KaTeX/KaTeX', license: 'MIT', role: 'Math equations & architecture diagrams' },
          ]).map((eng) => (
            <div key={eng.id} className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{eng.label}</span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Live
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-300">{eng.role}</p>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500">
                <span>{eng.repo}</span>
                <span>{eng.license}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Free Open-Source Diffusion, Keyframe & Lip-Sync Repos */}
      <section className="rounded-2xl border border-white/[0.09] bg-[#0a0d15] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
              <Cpu className="h-4 w-4" aria-hidden="true" />
              <span>Free Open-Source AI Video &amp; Avatar Repos (Connect Free T4 / RTX GPU)</span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Plug any free Kaggle T4×2, Google Colab, or local ComfyUI tunnel into your server to unlock every model below at zero API cost.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleHealthCheck()}
            disabled={checkingHealth}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-200 hover:border-violet-400/50"
          >
            {checkingHealth ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Film className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>Check GPU Worker</span>
          </button>
        </div>

        {health && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs ${
              health.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-white/10 bg-white/[0.03] text-zinc-300'
            }`}
          >
            {health.message}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                categoryFilter === tab.id
                  ? 'border-violet-400/60 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-transparent text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredModels.map((m) => {
            const selected = selectedModelId === m.id;
            return (
              <div
                key={m.id}
                onClick={() => setSelectedModelId(m.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedModelId(m.id);
                  }
                }}
                className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                  selected
                    ? 'border-violet-400/70 bg-violet-500/12'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">{m.label}</div>
                    <div className="text-[10px] text-zinc-400">{m.license}</div>
                  </div>
                  <span className="shrink-0 rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                    {m.minVramGb === 0 ? 'CPU' : `${m.minVramGb}GB+`}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-zinc-300">{m.description}</p>
                <div className="mt-2 flex items-center justify-between text-[10px]">
                  <span className="font-mono text-zinc-500">{m.repo}</span>
                  <a
                    href={`https://github.com/${m.repo}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-0.5 text-sky-400 hover:text-sky-300"
                  >
                    <span>Repo</span>
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

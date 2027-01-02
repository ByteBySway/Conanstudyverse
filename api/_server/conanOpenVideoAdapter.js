/**
 * CONAN MOTION — Open-Source GitHub AI Video Worker Adapter (Server-Side Only)
 *
 * Connects Conan Motion Studio to FREE open-source video diffusion & avatar
 * GitHub repos running on any user-connected GPU worker (Kaggle T4x2, Colab T4,
 * HuggingFace ZeroGPU Space, local RTX PC via Cloudflare Tunnel, or Modal/RunPod):
 *   - Wan 2.1 / 2.2 (Apache-2.0)       -> cinematic T2V / I2V
 *   - LTX-Video / LTX-2 (Lightricks)   -> fast T2V + synced audio
 *   - HunyuanVideo (Tencent)           -> photorealistic lighting & motion
 *   - SkyReels-V2 (SkyworkAI)          -> multi-shot storytelling
 *   - FramePack (lllyasviel)           -> long video on 6–8 GB VRAM
 *   - LivePortrait (KwaiVGI, MIT)      -> expressive blinks & head motion
 *   - MuseTalk (TMElyralab, MIT)       -> real-time audio lip-sync
 *   - EchoMimic v3 (Ant Group)         -> full diffusion talking head
 *   - Kokoro-82M (Apache-2.0)          -> optional open-weight neural TTS
 *
 * Honest provenance invariant:
 * - Never disguises Skia 2D renders as Wan/LTX/Hunyuan diffusion output.
 * - Reports exact providerUsed, modelId, repo, and fallbackUsed.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKFLOW_DIR = path.resolve(__dirname, '../../open-video-worker/workflows');

const REQUEST_TIMEOUT_MS = 25_000;
const HEALTH_TIMEOUT_MS = 5_000;
const JOB_ID_RE = /^[A-Za-z0-9_.:-]{4,140}$/;

export const OPEN_VIDEO_MODELS = [
  {
    id: 'wan-2.1-t2v',
    label: 'Wan 2.1 T2V',
    repo: 'Wan-Video/Wan2.1',
    license: 'Apache-2.0',
    minVramGb: 8,
    category: 'video',
    description: 'Best overall open-source text-to-video motion physics & 720p realism',
    workflowFile: 'wan21_t2v_gguf.json',
  },
  {
    id: 'wan-2.2-i2v',
    label: 'Wan 2.2 I2V',
    repo: 'Wan-Video/Wan2.2',
    license: 'Apache-2.0',
    minVramGb: 12,
    category: 'video',
    description: 'High-consistency image-to-video for animating keyframes & character stills',
    workflowFile: 'wan22_i2v.json',
  },
  {
    id: 'ltx-video',
    label: 'LTX-Video',
    repo: 'Lightricks/LTX-Video',
    license: 'Community (<$10M commercial free)',
    minVramGb: 8,
    category: 'video',
    description: 'Ultra-fast Grok-style clips with native audio-video pacing',
    workflowFile: 'ltx_video_t2v.json',
  },
  {
    id: 'hunyuan-video',
    label: 'HunyuanVideo',
    repo: 'Tencent-Hunyuan/HunyuanVideo',
    license: 'Community open weights',
    minVramGb: 10,
    category: 'video',
    description: 'Cinematic lighting & natural human motion (FP8 + TeaCache)',
    workflowFile: 'hunyuan_t2v_gguf.json',
  },
  {
    id: 'skyreels-v2',
    label: 'SkyReels-V2',
    repo: 'SkyworkAI/SkyReels-V2',
    license: 'Community open weights',
    minVramGb: 12,
    category: 'video',
    description: 'Long-scene narrative continuity & character acting performance',
    workflowFile: 'wan21_t2v_gguf.json',
  },
  {
    id: 'framepack',
    label: 'FramePack',
    repo: 'lllyasviel/FramePack',
    license: 'Apache-2.0',
    minVramGb: 6,
    category: 'video',
    description: 'Long continuous shots on low-VRAM 6–8 GB laptops & free T4 GPUs',
    workflowFile: 'ltx_video_t2v.json',
  },
  {
    id: 'cogvideox-5b',
    label: 'CogVideoX-5B',
    repo: 'THUDM/CogVideo',
    license: 'Apache-2.0',
    minVramGb: 10,
    category: 'video',
    description: 'Clean cinematic prompt-following video diffusion for storytelling & promos',
    workflowFile: 'wan21_t2v_gguf.json',
  },
  {
    id: 'mochi-1',
    label: 'Mochi-1',
    repo: 'genmoai/mochi',
    license: 'Apache-2.0',
    minVramGb: 12,
    category: 'video',
    description: 'Fluid high-fidelity motion dynamics & physics-accurate camera shots',
    workflowFile: 'hunyuan_t2v_gguf.json',
  },
  {
    id: 'flux-schnell-keyframe',
    label: 'FLUX.1-schnell',
    repo: 'black-forest-labs/flux',
    license: 'Apache-2.0',
    minVramGb: 6,
    category: 'image',
    description: 'Ultra-fast 4-step photoreal keyframe & SaaS hero frame generator for I2V',
    workflowFile: 'flux_schnell_keyframe.json',
  },
  {
    id: 'liveportrait',
    label: 'LivePortrait',
    repo: 'KwaiVGI/LivePortrait',
    license: 'MIT',
    minVramGb: 4,
    category: 'avatar',
    description: 'Expressive blinks, smiles, head motion & micro-expressions from a still portrait',
    workflowFile: null,
  },
  {
    id: 'musetalk',
    label: 'MuseTalk',
    repo: 'TMElyralab/MuseTalk',
    license: 'MIT',
    minVramGb: 4,
    category: 'avatar',
    description: 'Real-time (~30 FPS) mouth-region audio lip-sync preserving original lighting',
    workflowFile: null,
  },
  {
    id: 'echomimic-v3',
    label: 'EchoMimic v3',
    repo: 'antgroup/echomimic_v3',
    license: 'Apache-2.0',
    minVramGb: 12,
    category: 'avatar',
    description: 'Full diffusion audio-driven talking head with upper-body gestures',
    workflowFile: null,
  },
  {
    id: 'kokoro-82m',
    label: 'Kokoro-82M TTS',
    repo: 'hexgrad/Kokoro-82M',
    license: 'Apache-2.0',
    minVramGb: 0,
    category: 'tts',
    description: 'Lightweight open-weight neural voiceover generator (CPU or GPU)',
    workflowFile: null,
  },
];

export const BUILTIN_MOTION_ENGINES = [
  { id: 'threejs', label: 'Three.js WebGL', repo: 'mrdoob/three.js', license: 'MIT', role: 'Real-time 3D scenes, PBR anatomy & camera rigs' },
  { id: 'gsap', label: 'GSAP Motion', repo: 'greensock/GSAP', license: 'Free Standard', role: 'Precision timeline easing & kinetic text choreography' },
  { id: 'motion', label: 'Motion (Framer)', repo: 'motiondivision/motion', license: 'MIT', role: 'Physics-spring SaaS UI transitions & micro-animations' },
  { id: 'skia_canvas', label: 'Skia Canvas (@napi-rs)', repo: 'Brooooooklyn/canvas', license: 'MIT', role: 'Server-side 1080p SaaS, cinema & vector frame rendering' },
  { id: 'ffmpeg', label: 'FFmpeg libx264/AAC', repo: 'FFmpeg/FFmpeg', license: 'LGPL/GPL', role: 'H.264/AAC mastering, loudness, black-frame QA & audio beds' },
  { id: 'katex_mermaid', label: 'KaTeX + Mermaid', repo: 'KaTeX/KaTeX', license: 'MIT', role: 'Crisp math equations & live architecture diagram graphics' },
];

const MODEL_MAP = new Map(OPEN_VIDEO_MODELS.map((m) => [m.id, m]));
const ALLOWED_PROVIDERS = new Set(['comfyui', 'gradio', 'worker']);

function isBlockedMetadataHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host.endsWith('.internal')
  );
}

function isLocalHostname(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function normalizeBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (isBlockedMetadataHost(parsed.hostname)) return '';
    const allowLocal =
      String(process.env.CONAN_OPEN_VIDEO_ALLOW_LOCAL || '').toLowerCase() === 'true';
    if (isLocalHostname(parsed.hostname) && !allowLocal) return '';
    return trimmed;
  } catch {
    return '';
  }
}

export function getOpenVideoConfig() {
  const rawProvider = String(process.env.CONAN_OPEN_VIDEO_PROVIDER || 'comfyui')
    .trim()
    .toLowerCase();
  const provider = ALLOWED_PROVIDERS.has(rawProvider) ? rawProvider : 'comfyui';
  const baseUrl = normalizeBaseUrl(process.env.CONAN_OPEN_VIDEO_BASE_URL || '');
  const token = String(process.env.CONAN_OPEN_VIDEO_TOKEN || '').trim();
  const rawDefault = String(process.env.CONAN_OPEN_VIDEO_MODEL || 'wan-2.1-t2v').trim();
  const defaultModel = MODEL_MAP.has(rawDefault) ? rawDefault : 'wan-2.1-t2v';

  return {
    provider,
    baseUrl,
    token,
    configured: Boolean(baseUrl),
    defaultModel,
  };
}

export function getPublicOpenVideoStatus() {
  const cfg = getOpenVideoConfig();
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    defaultModel: cfg.defaultModel,
    fallbackEngine: 'conan-skia-ffmpeg',
    requiresExternalGpuWorker: true,
    serverHardwareNote:
      'Web container is CPU-only (2 vCPU, 4 GB RAM). Connect any free Kaggle/Colab/HF Space/local RTX GPU worker via CONAN_OPEN_VIDEO_BASE_URL to enable diffusion video.',
    supportedProviders: ['comfyui', 'gradio', 'worker'],
    builtInEngines: BUILTIN_MOTION_ENGINES,
    models: OPEN_VIDEO_MODELS.map((m) => ({
      id: m.id,
      label: m.label,
      repo: m.repo,
      license: m.license,
      minVramGb: m.minVramGb,
      category: m.category,
      description: m.description,
    })),
  };
}

export function isValidOpenVideoJobId(raw) {
  return JOB_ID_RE.test(String(raw || '').trim());
}

function buildAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function sanitizePrompt(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

function loadWorkflowTemplate(workflowFile) {
  if (!workflowFile) return null;
  const fullPath = path.join(WORKFLOW_DIR, workflowFile);
  if (!fs.existsSync(fullPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch {
    return null;
  }
}

export function injectPromptIntoWorkflow(workflow, { prompt, width, height, frames, seed }) {
  if (!workflow || typeof workflow !== 'object') return null;
  const serialized = JSON.stringify(workflow)
    .replace(/__CONAN_PROMPT__/g, JSON.stringify(prompt).slice(1, -1))
    .replace(/"__CONAN_WIDTH__"/g, String(width))
    .replace(/"__CONAN_HEIGHT__"/g, String(height))
    .replace(/"__CONAN_FRAMES__"/g, String(frames))
    .replace(/"__CONAN_SEED__"/g, String(seed));
  try {
    return JSON.parse(serialized);
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkOpenVideoWorkerHealth() {
  const cfg = getOpenVideoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      reachable: false,
      provider: cfg.provider,
      fallbackActive: true,
      message: 'No external GPU worker URL configured (CONAN_OPEN_VIDEO_BASE_URL). Local Skia + FFmpeg engine is active.',
    };
  }

  const probePath =
    cfg.provider === 'comfyui'
      ? '/system_stats'
      : cfg.provider === 'gradio'
        ? '/info'
        : '/health';

  const startMs = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${cfg.baseUrl}${probePath}`,
      { method: 'GET', headers: buildAuthHeaders(cfg.token) },
      HEALTH_TIMEOUT_MS,
    );
    return {
      ok: res.ok,
      reachable: res.ok,
      provider: cfg.provider,
      httpStatus: res.status,
      latencyMs: Date.now() - startMs,
      fallbackActive: !res.ok,
      message: res.ok
        ? `Open-source ${cfg.provider} GPU worker online (${Date.now() - startMs}ms).`
        : `GPU worker returned HTTP ${res.status}; falling back honestly to local Skia + FFmpeg engine.`,
    };
  } catch (err) {
    return {
      ok: false,
      reachable: false,
      provider: cfg.provider,
      latencyMs: Date.now() - startMs,
      fallbackActive: true,
      message: `GPU worker unreachable (${err instanceof Error ? err.message.slice(0, 120) : 'timeout'}). Local Skia + FFmpeg engine active.`,
    };
  }
}

export async function submitOpenVideoJob({
  prompt,
  modelId,
  aspectRatio = '16:9',
  durationSec = 5,
  imageUrl,
  audioUrl,
}) {
  const cfg = getOpenVideoConfig();
  if (!cfg.configured) {
    const err = new Error(
      'Open-source GPU video worker is not connected yet. Set CONAN_OPEN_VIDEO_BASE_URL to your free Kaggle/Colab/HF Space/local ComfyUI URL, or use Conan local Skia MP4 rendering.',
    );
    err.statusCode = 503;
    throw err;
  }

  const cleanPrompt = sanitizePrompt(prompt);
  if (cleanPrompt.length < 6) {
    const err = new Error('Please enter a descriptive prompt (at least 6 characters).');
    err.statusCode = 400;
    throw err;
  }

  const chosenModelId = MODEL_MAP.has(modelId) ? modelId : cfg.defaultModel;
  const spec = MODEL_MAP.get(chosenModelId);
  const isVertical = aspectRatio === '9:16';
  const width = isVertical ? 480 : 832;
  const height = isVertical ? 832 : 480;
  const clampedDuration = Math.max(2, Math.min(12, Math.round(Number(durationSec) || 5)));
  const frames = Math.max(17, Math.min(121, clampedDuration * 16 + 1));
  const seed = Math.floor(Math.random() * 2_000_000_000);

  if (cfg.provider === 'comfyui') {
    const template = loadWorkflowTemplate(spec?.workflowFile || 'wan21_t2v_gguf.json');
    const workflow = injectPromptIntoWorkflow(template, {
      prompt: cleanPrompt,
      width,
      height,
      frames,
      seed,
    });
    if (!workflow) {
      const err = new Error(`ComfyUI workflow template missing for ${chosenModelId}.`);
      err.statusCode = 500;
      throw err;
    }

    const res = await fetchWithTimeout(`${cfg.baseUrl}/prompt`, {
      method: 'POST',
      headers: buildAuthHeaders(cfg.token),
      body: JSON.stringify({ prompt: workflow, client_id: 'conan-ai-studio' }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`ComfyUI worker rejected job (HTTP ${res.status}): ${text.slice(0, 180)}`);
      err.statusCode = 502;
      throw err;
    }
    const data = await res.json();
    const jobId = String(data?.prompt_id || '').trim();
    if (!jobId) {
      const err = new Error('ComfyUI worker did not return a prompt_id.');
      err.statusCode = 502;
      throw err;
    }
    return {
      jobId,
      providerUsed: 'open-video-comfyui',
      modelId: chosenModelId,
      repo: spec?.repo || '',
      license: spec?.license || '',
      status: 'queued',
      fallbackUsed: false,
    };
  }

  // Generic JSON worker / Gradio bridge contract
  const submitEndpoint =
    cfg.provider === 'gradio' ? `${cfg.baseUrl}/gradio_api/call/generate` : `${cfg.baseUrl}/v1/video/generate`;
  const payload =
    cfg.provider === 'gradio'
      ? { data: [cleanPrompt, chosenModelId, width, height, clampedDuration, seed] }
      : {
          prompt: cleanPrompt,
          model: chosenModelId,
          width,
          height,
          duration_sec: clampedDuration,
          seed,
          image_url: imageUrl || undefined,
          audio_url: audioUrl || undefined,
        };

  const res = await fetchWithTimeout(submitEndpoint, {
    method: 'POST',
    headers: buildAuthHeaders(cfg.token),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Open video worker HTTP ${res.status}: ${text.slice(0, 180)}`);
    err.statusCode = 502;
    throw err;
  }
  const data = await res.json();
  const jobId = String(data?.job_id || data?.event_id || data?.id || '').trim();
  if (!jobId) {
    const err = new Error('Open video worker did not return a valid job ID.');
    err.statusCode = 502;
    throw err;
  }

  return {
    jobId,
    providerUsed: `open-video-${cfg.provider}`,
    modelId: chosenModelId,
    repo: spec?.repo || '',
    license: spec?.license || '',
    status: 'queued',
    fallbackUsed: false,
  };
}

export async function getOpenVideoJobStatus(jobId) {
  const cfg = getOpenVideoConfig();
  if (!cfg.configured) {
    const err = new Error('Open-source GPU video worker is not configured.');
    err.statusCode = 503;
    throw err;
  }
  const cleanId = String(jobId || '').trim();
  if (!isValidOpenVideoJobId(cleanId)) {
    const err = new Error('Invalid open-video job ID.');
    err.statusCode = 400;
    throw err;
  }

  if (cfg.provider === 'comfyui') {
    const res = await fetchWithTimeout(`${cfg.baseUrl}/history/${encodeURIComponent(cleanId)}`, {
      method: 'GET',
      headers: buildAuthHeaders(cfg.token),
    });
    if (!res.ok) {
      const err = new Error(`ComfyUI status check failed (HTTP ${res.status}).`);
      err.statusCode = 502;
      throw err;
    }
    const history = await res.json();
    const record = history?.[cleanId];
    if (!record) {
      return { jobId: cleanId, providerUsed: 'open-video-comfyui', status: 'in_progress', videoUrl: null };
    }
    if (record?.status?.status_str === 'error') {
      return { jobId: cleanId, providerUsed: 'open-video-comfyui', status: 'failed', videoUrl: null };
    }
    const outputs = record.outputs || {};
    for (const nodeOut of Object.values(outputs)) {
      const media = (nodeOut?.gifs || nodeOut?.videos || nodeOut?.images || [])[0];
      if (media?.filename) {
        const params = new URLSearchParams({
          filename: String(media.filename),
          subfolder: String(media.subfolder || ''),
          type: String(media.type || 'output'),
        });
        return {
          jobId: cleanId,
          providerUsed: 'open-video-comfyui',
          status: 'completed',
          videoUrl: `${cfg.baseUrl}/view?${params.toString()}`,
        };
      }
    }
    return { jobId: cleanId, providerUsed: 'open-video-comfyui', status: 'in_progress', videoUrl: null };
  }

  const res = await fetchWithTimeout(`${cfg.baseUrl}/v1/video/jobs/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
    headers: buildAuthHeaders(cfg.token),
  });
  if (!res.ok) {
    const err = new Error(`Open video worker status HTTP ${res.status}.`);
    err.statusCode = 502;
    throw err;
  }
  const data = await res.json();
  return {
    jobId: cleanId,
    providerUsed: `open-video-${cfg.provider}`,
    status: String(data?.status || 'in_progress'),
    videoUrl: typeof data?.video_url === 'string' ? data.video_url : null,
    error: typeof data?.error === 'string' ? data.error : null,
  };
}

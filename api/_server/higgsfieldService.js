/**
 * CONAN MOTION — Higgsfield AI Video Generation Service (Server-Side Only)
 * Uses official https://api.higgsfield.ai asynchronous REST API.
 * Credentials are read strictly from server environment variables:
 *   - HIGGSFIELD_API_KEY (recommended format: "<id>:<secret>")
 *   - or HF_API_KEY_ID + HF_API_KEY_SECRET
 */

const HIGGSFIELD_BASE_URL = 'https://api.higgsfield.ai';
const REQUEST_TIMEOUT_MS = 25_000;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{6,120}$/;

export const HIGGSFIELD_MODELS = [
  {
    id: 'alibaba/wan-3.0/text-to-video',
    label: 'Wan 3.0',
    description: 'Cinematic text-to-video with smooth camera motion & native audio',
  },
  {
    id: 'sand/magi-2/text-to-video',
    label: 'MAGI-2',
    description: 'Fast stylized storytelling clips with crisp scene continuity',
  },
];

const ALLOWED_MODEL_PATHS = new Set(HIGGSFIELD_MODELS.map((m) => m.id));
const ALLOWED_ASPECT_RATIOS = new Set(['16:9', '9:16', '1:1', '4:3', '3:4']);
const ALLOWED_RESOLUTIONS = new Set(['480p', '720p', '1080p']);

function resolveHiggsfieldKey() {
  const direct = String(process.env.HIGGSFIELD_API_KEY || process.env.HF_KEY || '').trim();
  if (direct) return direct;
  const id = String(process.env.HF_API_KEY_ID || '').trim();
  const secret = String(process.env.HF_API_KEY_SECRET || '').trim();
  if (id && secret) return `${id}:${secret}`;
  return '';
}

export function getHiggsfieldStatus() {
  const configured = Boolean(resolveHiggsfieldKey());
  const envDefault = String(process.env.HIGGSFIELD_VIDEO_MODEL || '').trim();
  const defaultModel = ALLOWED_MODEL_PATHS.has(envDefault)
    ? envDefault
    : HIGGSFIELD_MODELS[0].id;

  return {
    configured,
    defaultModel,
    models: HIGGSFIELD_MODELS,
  };
}

function sanitizePrompt(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

function sanitizeHttpsUrl(raw) {
  if (typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

export function isValidHiggsfieldRequestId(raw) {
  return REQUEST_ID_RE.test(String(raw || '').trim());
}

const STYLE_HINTS = {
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

export function enhanceHiggsfieldPrompt(rawPrompt, stylePreset) {
  const clean = sanitizePrompt(rawPrompt);
  if (!clean) return '';
  const cue = stylePreset && STYLE_HINTS[stylePreset] ? STYLE_HINTS[stylePreset] : '';
  if (!cue || /no text overlays|cel-shaded|flat vector/i.test(clean)) return clean;
  return sanitizePrompt(`${clean}. Style direction: ${cue}.`);
}

export async function submitHiggsfieldVideo({
  prompt,
  stylePreset,
  duration = 5,
  aspectRatio = '16:9',
  resolution = '720p',
  modelId,
  generateAudio = true,
}) {
  const apiKey = resolveHiggsfieldKey();
  if (!apiKey) {
    const err = new Error(
      'Higgsfield is not configured on the server yet. Add HIGGSFIELD_API_KEY in server secrets to enable cloud video rendering.',
    );
    err.statusCode = 503;
    throw err;
  }

  const cleanPrompt = enhanceHiggsfieldPrompt(prompt, stylePreset);
  if (cleanPrompt.length < 6) {
    const err = new Error('Please provide a descriptive prompt (at least 6 characters) for Higgsfield rendering.');
    err.statusCode = 400;
    throw err;
  }

  const safeModel =
    typeof modelId === 'string' && ALLOWED_MODEL_PATHS.has(modelId)
      ? modelId
      : getHiggsfieldStatus().defaultModel;
  const safeRatio = ALLOWED_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '16:9';
  const safeResolution = ALLOWED_RESOLUTIONS.has(resolution) ? resolution : '720p';
  const safeDuration = Math.max(4, Math.min(15, Math.round(Number(duration) || 5)));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${HIGGSFIELD_BASE_URL}/${safeModel}`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: cleanPrompt,
        duration: safeDuration,
        aspect_ratio: safeRatio,
        resolution: safeResolution,
        generate_audio: Boolean(generateAudio),
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg =
        data?.detail ||
        data?.error ||
        data?.message ||
        `Higgsfield API returned HTTP ${response.status}.`;
      const err = new Error(String(msg).slice(0, 260));
      err.statusCode = response.status >= 400 && response.status < 600 ? response.status : 502;
      throw err;
    }

    const requestId = String(data?.request_id || data?.id || '').trim();
    if (!isValidHiggsfieldRequestId(requestId)) {
      const err = new Error('Higgsfield did not return a valid job request_id.');
      err.statusCode = 502;
      throw err;
    }

    return {
      requestId,
      status: String(data?.status || 'queued').toLowerCase(),
      modelId: safeModel,
      duration: safeDuration,
      aspectRatio: safeRatio,
      resolution: safeResolution,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Higgsfield submission timed out. Please try again.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function getHiggsfieldJobStatus(rawRequestId) {
  const apiKey = resolveHiggsfieldKey();
  if (!apiKey) {
    const err = new Error('Higgsfield is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const requestId = String(rawRequestId || '').trim();
  if (!isValidHiggsfieldRequestId(requestId)) {
    const err = new Error('Invalid Higgsfield job ID.');
    err.statusCode = 400;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${HIGGSFIELD_BASE_URL}/requests/${encodeURIComponent(requestId)}/status`,
      {
        method: 'GET',
        headers: {
          Authorization: `Key ${apiKey}`,
        },
        signal: controller.signal,
      },
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg =
        data?.detail ||
        data?.error ||
        data?.message ||
        `Higgsfield status check failed (HTTP ${response.status}).`;
      const err = new Error(String(msg).slice(0, 260));
      err.statusCode = response.status >= 400 && response.status < 600 ? response.status : 502;
      throw err;
    }

    const rawStatus = String(data?.status || 'in_progress').toLowerCase();
    const videoUrl = sanitizeHttpsUrl(
      data?.video?.url || data?.output?.video_url || data?.video_url || '',
    );
    const errorDetail =
      rawStatus === 'failed' || rawStatus === 'nsfw'
        ? String(data?.error || data?.detail || 'Video generation failed on Higgsfield.').slice(0, 260)
        : '';

    return {
      requestId,
      status: rawStatus,
      videoUrl,
      error: errorDetail,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Higgsfield status check timed out.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

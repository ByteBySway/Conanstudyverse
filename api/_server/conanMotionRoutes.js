import express from 'express';
import { getAdminAuth } from './firebaseAdmin.js';
import { aiGenerationRateLimiter } from './securityMiddleware.js';
import {
  generateMotionProject,
  MOTION_PIPELINE_STAGES,
  regenerateMotionScene,
} from './conanMotionService.js';
import {
  getHiggsfieldJobStatus,
  getHiggsfieldStatus,
  submitHiggsfieldVideo,
} from './higgsfieldService.js';
import {
  getPublicVoiceCatalog,
  synthesizeMotionSceneVoice,
} from './voiceCatalog.js';
import {
  checkOpenVideoWorkerHealth,
  getOpenVideoJobStatus,
  getPublicOpenVideoStatus,
  submitOpenVideoJob,
} from './conanOpenVideoAdapter.js';
import { getPublicMotionModes } from './motionProductionModes.js';

const RATE_WINDOW_MS = 60_000;
const PLAN_RATE_MAX_PER_MIN = 10;
const REGEN_RATE_MAX_PER_MIN = 20;
const HIGGSFIELD_RATE_MAX_PER_MIN = 6;
const TTS_RATE_MAX_PER_MIN = 30;
const DAILY_GUEST_MAX = 20;
const DAILY_SIGNED_IN_MAX = 120;

const motionPlanHits = new Map();
const motionRegenHits = new Map();
const higgsfieldHits = new Map();
const motionTtsHits = new Map();
const motionDailyCounts = new Map();

function getClientKey(req) {
  if (req.authUid) return `uid:${req.authUid}`;
  const ip = (req.ip || req.socket?.remoteAddress || 'anon').slice(0, 64);
  return `ip:${ip}`;
}

function getTodayUtcKey() {
  return new Date().toISOString().slice(0, 10);
}

async function optionalFirebaseAuth(req, _res, next) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    req.authUid = null;
    next();
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    req.authUid = null;
    next();
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid || null;
  } catch {
    req.authUid = null;
  }
  next();
}

function readQuota(req) {
  const key = getClientKey(req);
  const today = getTodayUtcKey();
  const rec = motionDailyCounts.get(key);
  const used = rec && rec.date === today ? rec.count : 0;
  const limit = req.authUid ? DAILY_SIGNED_IN_MAX : DAILY_GUEST_MAX;
  return {
    isGuest: !req.authUid,
    dailyUsed: used,
    dailyLimit: limit,
    dailyRemaining: Math.max(0, limit - used),
  };
}

function consumeDaily(req) {
  const key = getClientKey(req);
  const today = getTodayUtcKey();
  const rec = motionDailyCounts.get(key);
  const current = rec && rec.date === today ? rec.count : 0;
  const limit = req.authUid ? DAILY_SIGNED_IN_MAX : DAILY_GUEST_MAX;
  if (current >= limit) {
    return { allowed: false, quota: readQuota(req) };
  }
  motionDailyCounts.set(key, { date: today, count: current + 1 });
  req.motionQuotaState = { key, today, refunded: false };
  return { allowed: true, quota: readQuota(req) };
}

function refundDaily(req) {
  const state = req?.motionQuotaState;
  if (!state || state.refunded) return;
  state.refunded = true;
  const rec = motionDailyCounts.get(state.key);
  if (rec && rec.date === state.today && rec.count > 0) {
    motionDailyCounts.set(state.key, { date: state.today, count: rec.count - 1 });
  }
}

function checkRate(map, key, maxPerMin) {
  const now = Date.now();
  const recent = (map.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= maxPerMin) return false;
  recent.push(now);
  map.set(key, recent);
  if (map.size > 1000) {
    for (const [k, list] of map.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) map.delete(k);
    }
  }
  return true;
}

export function createConanMotionRouter() {
  const router = express.Router();

  router.get('/conan/motion/quota', optionalFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      quota: readQuota(req),
      pipelineStages: MOTION_PIPELINE_STAGES,
    });
  });

  router.post('/conan/motion/plan', optionalFirebaseAuth, aiGenerationRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const key = getClientKey(req);
    if (!checkRate(motionPlanHits, key, PLAN_RATE_MAX_PER_MIN)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        ok: false,
        error: 'Too many animation requests. Please wait a moment and try again.',
      });
      return;
    }

    const daily = consumeDaily(req);
    if (!daily.allowed) {
      res.status(429).json({
        ok: false,
        error: req.authUid
          ? 'Daily CONAN MOTION limit reached. Please try again tomorrow.'
          : 'Daily guest CONAN MOTION limit reached. Sign in for more generations.',
        quota: daily.quota,
      });
      return;
    }

    try {
      const { prompt, categoryHint, stylePreset, aspectRatio, durationPref, audience, language } = req.body || {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        refundDaily(req);
        res.status(400).json({
          ok: false,
          error: 'Please enter a prompt describing the animation you want to create.',
        });
        return;
      }

      const result = await generateMotionProject({
        prompt,
        categoryHint,
        stylePreset,
        aspectRatio,
        durationPref,
        audience,
        language,
      });

      res.json({
        ok: true,
        ...result,
        quota: readQuota(req),
      });
    } catch (err) {
      refundDaily(req);
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 502;
      console.error('[CONAN MOTION] plan error:', err?.message || err);
      res.status(status).json({
        ok: false,
        error: err?.message || 'Could not generate animation plan right now.',
        quota: readQuota(req),
      });
    }
  });

  router.post('/conan/motion/regenerate-scene', optionalFirebaseAuth, aiGenerationRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const key = getClientKey(req);
    if (!checkRate(motionRegenHits, key, REGEN_RATE_MAX_PER_MIN)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        ok: false,
        error: 'Regenerating scenes too quickly. Please pause for a moment.',
      });
      return;
    }

    try {
      const { project, sceneIndex, instruction } = req.body || {};
      if (!project || typeof project !== 'object' || !Array.isArray(project.scenes)) {
        res.status(400).json({
          ok: false,
          error: 'Missing valid project storyboard for scene regeneration.',
        });
        return;
      }

      const result = await regenerateMotionScene({ project, sceneIndex, instruction });
      res.json({
        ok: true,
        ...result,
        quota: readQuota(req),
      });
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 502;
      console.error('[CONAN MOTION] regenerate-scene error:', err?.message || err);
      res.status(status).json({
        ok: false,
        error: err?.message || 'Could not regenerate this scene right now.',
      });
    }
  });

  // ---- Higgsfield AI Cloud Video Routes ----
  router.get('/conan/motion/higgsfield/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...getHiggsfieldStatus(),
    });
  });

  router.post('/conan/motion/higgsfield/generate', optionalFirebaseAuth, aiGenerationRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const key = getClientKey(req);
    if (!checkRate(higgsfieldHits, key, HIGGSFIELD_RATE_MAX_PER_MIN)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        ok: false,
        error: 'Too many Higgsfield video renders requested. Please wait a minute.',
      });
      return;
    }

    try {
      const { prompt, stylePreset, duration, aspectRatio, resolution, modelId, generateAudio } =
        req.body || {};
      const job = await submitHiggsfieldVideo({
        prompt,
        stylePreset,
        duration,
        aspectRatio,
        resolution,
        modelId,
        generateAudio,
      });
      res.status(202).json({
        ok: true,
        ...job,
      });
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 502;
      console.error('[CONAN MOTION] Higgsfield submit error:', err?.message || err);
      res.status(status).json({
        ok: false,
        error: err?.message || 'Could not start Higgsfield video render.',
      });
    }
  });

  router.get(
    '/conan/motion/higgsfield/jobs/:requestId',
    optionalFirebaseAuth,
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const result = await getHiggsfieldJobStatus(req.params.requestId);
        res.json({
          ok: true,
          ...result,
        });
      } catch (err) {
        const status =
          typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
            ? err.statusCode
            : 502;
        res.status(status).json({
          ok: false,
          error: err?.message || 'Could not check Higgsfield job status.',
        });
      }
    },
  );

  // ---- Expressive Multi-Voice Neural TTS Routes ----
  router.get('/conan/motion/voices', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...getPublicVoiceCatalog(),
    });
  });

  router.post('/conan/motion/tts', optionalFirebaseAuth, aiGenerationRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const key = getClientKey(req);
    if (!checkRate(motionTtsHits, key, TTS_RATE_MAX_PER_MIN)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        ok: false,
        error: 'Too many voice preview requests. Please wait a moment.',
      });
      return;
    }

    try {
      const { text, voicePersonaId, speaker, emotion, language, stylePresetId, qualityMode } =
        req.body || {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({
          ok: false,
          error: 'Text is required to generate voice narration.',
        });
        return;
      }

      const safeSpeaker =
        speaker === 'conan' || speaker === 'supporting' ? speaker : 'narrator';
      const safeLang =
        language === 'hindi' || language === 'hinglish' || language === 'english'
          ? language
          : undefined;

      const result = await synthesizeMotionSceneVoice({
        text: text.slice(0, 700),
        voicePersonaId: typeof voicePersonaId === 'string' ? voicePersonaId.slice(0, 40) : 'auto',
        speaker: safeSpeaker,
        emotion: typeof emotion === 'string' ? emotion.slice(0, 30) : 'warm',
        language: safeLang,
        stylePresetId: typeof stylePresetId === 'string' ? stylePresetId.slice(0, 40) : undefined,
        qualityMode: typeof qualityMode === 'string' ? qualityMode.slice(0, 40) : undefined,
      });

      res.json(result);
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 502;
      console.error('[CONAN MOTION] TTS error:', String(err?.message || err).slice(0, 180));
      res.status(status).json({
        ok: false,
        error: err?.message || 'Could not generate voice narration right now.',
      });
    }
  });

  // ---- Production Modes Catalog (MOTION QUICK / PRO / STORY) ----
  router.get('/conan/motion/modes', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      modes: getPublicMotionModes(),
    });
  });

  // ---- Open-Source GitHub AI Video Worker Routes (Wan 2.1/2.2, LTX, Hunyuan, SkyReels, FramePack, LivePortrait, MuseTalk, EchoMimic) ----
  router.get('/conan/motion/open-video/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...getPublicOpenVideoStatus(),
    });
  });

  router.get('/conan/motion/open-video/health', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const health = await checkOpenVideoWorkerHealth();
    res.json(health);
  });

  router.post('/conan/motion/open-video/submit', optionalFirebaseAuth, aiGenerationRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const key = getClientKey(req);
    if (!checkRate(higgsfieldHits, `ov:${key}`, HIGGSFIELD_RATE_MAX_PER_MIN)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        ok: false,
        error: 'Too many open-source video render requests. Please wait a minute.',
      });
      return;
    }

    try {
      const { prompt, modelId, aspectRatio, durationSec, imageUrl, audioUrl } = req.body || {};
      const submitted = await submitOpenVideoJob({
        prompt,
        modelId,
        aspectRatio,
        durationSec,
        imageUrl,
        audioUrl,
      });
      res.json({
        ok: true,
        ...submitted,
      });
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 502;
      res.status(status).json({
        ok: false,
        fallbackEngine: 'conan-skia-ffmpeg',
        error: err?.message || 'Could not submit open-source video job.',
      });
    }
  });

  router.get(
    '/conan/motion/open-video/status/:jobId',
    optionalFirebaseAuth,
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const result = await getOpenVideoJobStatus(req.params.jobId);
        res.json({
          ok: true,
          ...result,
        });
      } catch (err) {
        const status =
          typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
            ? err.statusCode
            : 502;
        res.status(status).json({
          ok: false,
          error: err?.message || 'Could not check open-source video job status.',
        });
      }
    },
  );

  return router;
}

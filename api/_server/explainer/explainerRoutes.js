/**
 * CONAN AI — Explainer Studio Express Routes
 * Mounted under /api/conan/explainer/*
 * All video generation requires verified Firebase Auth ID token so lifetime
 * free credits (3 total) are strictly enforced per account on the backend.
 */

import express from 'express';
import fs from 'node:fs';
import { getAdminAuth } from '../firebaseAdmin.js';
import { aiGenerationRateLimiter } from '../securityMiddleware.js';
import { resolveSubscriptionEntitlement } from '../entitlementService.js';
import { getVideoAllowanceSnapshot } from '../videoCreditService.js';
import { FREE_LIFETIME_EXPLAINER_LIMIT } from './creditService.js';
import { VIDEO_QUALITY_PROFILES } from '../subscriptionConfig.js';
import {
  EXPLAINER_PIPELINE_STAGES,
  getExplainerJob,
  listUserExplainerJobs,
  serializeJobForClient,
  startExplainerJob,
} from './explainerJobManager.js';
import { isFfmpegAvailable } from './videoRenderer.js';
import {
  getExplainerVoiceCatalog,
  synthesizeExplainerPreview,
} from './voiceEngine.js';

const previewHits = new Map();
const PREVIEW_RATE_MAX_PER_MIN = 20;

async function requireFirebaseAuth(req, res, next) {
  const header = req.get('authorization') || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'Please sign in with Google to use Explainer Studio and track your 3 free lifetime videos.',
    });
    return;
  }
  const token = header.slice(7).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ ok: false, error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded?.uid) {
      res.status(401).json({ ok: false, error: 'Authentication verification failed.' });
      return;
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email || '';
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Your session expired. Please sign in again.' });
  }
}

function checkRate(map, key, maxPerMin) {
  const now = Date.now();
  const list = (map.get(key) || []).filter((ts) => now - ts < 60_000);
  if (list.length >= maxPerMin) return false;
  list.push(now);
  map.set(key, list);
  return true;
}

export function createExplainerStudioRouter() {
  const router = express.Router();

  router.get('/conan/explainer/capabilities', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ffmpegReady = isFfmpegAvailable();
    res.json({
      ok: true,
      serverMp4Rendering: ffmpegReady,
      rendererEngine: ffmpegReady ? '@napi-rs/canvas (Skia) + FFmpeg libx264/aac' : 'unavailable',
      maxDurationSec: 30,
      freeLifetimeLimit: FREE_LIFETIME_EXPLAINER_LIMIT,
      supportedAspectRatios: ['16:9', '9:16'],
      supportedQualities: ['480p', '720p', '1080p'],
      qualityProfiles: VIDEO_QUALITY_PROFILES,
      pipelineStages: EXPLAINER_PIPELINE_STAGES,
      voiceCatalog: getExplainerVoiceCatalog(),
    });
  });

  function resolveReqEntitlement(req) {
    const token =
      (req.body && typeof req.body.entitlementToken === 'string' && req.body.entitlementToken) ||
      req.get('x-conan-entitlement') ||
      (typeof req.query.entitlementToken === 'string' ? req.query.entitlementToken : '') ||
      '';
    return resolveSubscriptionEntitlement({ entitlementToken: token, uid: req.authUid });
  }

  router.get('/conan/explainer/credits', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawFloor = Number(req.query.firestoreUsed || 0);
    const firestoreFloor = Number.isFinite(rawFloor) ? Math.max(0, Math.floor(rawFloor)) : 0;
    const entitlement = resolveReqEntitlement(req);
    res.json({
      ok: true,
      credits: getVideoAllowanceSnapshot({
        uid: req.authUid,
        entitlement,
        firestoreUsed: firestoreFloor,
      }),
    });
  });

  router.post('/conan/explainer/voices/preview', aiGenerationRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const key = req.ip || 'anon';
    if (!checkRate(previewHits, key, PREVIEW_RATE_MAX_PER_MIN)) {
      res.status(429).json({ ok: false, error: 'Too many voice preview requests. Please wait a moment.' });
      return;
    }
    try {
      const { text, voicePersonaId, narrationStyle, language } = req.body || {};
      const out = await synthesizeExplainerPreview({
        text: typeof text === 'string' ? text : '',
        voicePersonaId: typeof voicePersonaId === 'string' ? voicePersonaId : 'auto',
        narrationStyle: typeof narrationStyle === 'string' ? narrationStyle : 'educator',
        language: language === 'hinglish' ? 'hinglish' : 'english',
      });
      res.json(out);
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 502;
      res.status(status).json({
        ok: false,
        error: String(err?.message || 'Could not generate voice preview.'),
      });
    }
  });

  router.get('/conan/explainer/jobs', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const entitlement = resolveReqEntitlement(req);
    res.json({
      ok: true,
      jobs: listUserExplainerJobs(req.authUid),
      credits: getVideoAllowanceSnapshot({ uid: req.authUid, entitlement }),
    });
  });

  router.post('/conan/explainer/jobs', requireFirebaseAuth, aiGenerationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const entitlement = resolveReqEntitlement(req);
    try {
      const {
        topic,
        documentText,
        language,
        aspectRatio,
        narrationStyle,
        voicePersonaId,
        qualityTier,
        quality,
        clientRequestId,
        firestoreUsed,
      } = req.body || {};

      const safeFloor = Number.isFinite(Number(firestoreUsed))
        ? Math.max(0, Math.floor(Number(firestoreUsed)))
        : 0;

      const resolvedTier =
        qualityTier === 'low' || quality === '480p' ? 'low' : 'high';

      const result = startExplainerJob({
        uid: req.authUid,
        entitlement,
        topic: typeof topic === 'string' ? topic : '',
        documentText: typeof documentText === 'string' ? documentText : '',
        language: language === 'hinglish' ? 'hinglish' : language === 'english' ? 'english' : undefined,
        aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
        narrationStyle: typeof narrationStyle === 'string' ? narrationStyle : 'auto',
        voicePersonaId: typeof voicePersonaId === 'string' ? voicePersonaId : 'auto',
        qualityTier: resolvedTier,
        quality: resolvedTier === 'low' ? '480p' : '1080p',
        clientRequestId: typeof clientRequestId === 'string' ? clientRequestId : '',
        firestoreFloor: safeFloor,
      });

      res.status(result.duplicate ? 200 : 202).json({
        ok: true,
        duplicate: result.duplicate,
        job: result.job,
        credits: result.credits,
      });
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 500;
      res.status(status).json({
        ok: false,
        error: String(err?.message || 'Could not start Explainer Studio job.'),
        credits:
          err?.credits ||
          getVideoAllowanceSnapshot({ uid: req.authUid, entitlement }),
      });
    }
  });

  router.get('/conan/explainer/jobs/:jobId', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const job = getExplainerJob(req.params.jobId, req.authUid);
    if (!job) {
      res.status(404).json({ ok: false, error: 'Explainer video job not found.' });
      return;
    }
    res.json({ ok: true, job: serializeJobForClient(job) });
  });

  router.get('/conan/explainer/jobs/:jobId/captions.srt', requireFirebaseAuth, (req, res) => {
    const job = getExplainerJob(req.params.jobId, req.authUid);
    if (!job || job.status !== 'completed') {
      res.status(404).json({ ok: false, error: 'Captions not available for this job.' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${job.jobId}.srt"`);
    res.send(job.srtCaptions || '');
  });

  // Stream MP4 with Range header support so HTML5 <video> scrubbing works cleanly
  router.get('/conan/explainer/jobs/:jobId/video', async (req, res) => {
    // Allow auth via Bearer header OR ?token= query param (for <video src> / direct download)
    let uid = null;
    const authHeader = req.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : typeof req.query.token === 'string'
        ? req.query.token.trim()
        : '';
    if (token) {
      try {
        const decoded = await getAdminAuth().verifyIdToken(token);
        uid = decoded?.uid || null;
      } catch {
        uid = null;
      }
    }
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Authentication required to stream this video.' });
      return;
    }

    const job = getExplainerJob(req.params.jobId, uid);
    if (!job || job.status !== 'completed' || !job.mp4Path) {
      res.status(404).json({ ok: false, error: 'Completed video file not found.' });
      return;
    }

    let stat;
    try {
      stat = await fs.promises.stat(job.mp4Path);
    } catch {
      res.status(404).json({ ok: false, error: 'Video file expired or was cleaned up.' });
      return;
    }

    const fileSize = stat.size;
    const isDownload = req.query.download === '1';
    const range = req.get('range');

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (isDownload) {
      const safeTitle = String(job.script?.title || 'conan-explainer')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'conan-explainer';
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.mp4"`);
    }

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Math.max(0, Number.parseInt(parts[0], 10) || 0);
      const end = parts[1] ? Math.min(fileSize - 1, Number.parseInt(parts[1], 10)) : fileSize - 1;
      if (start >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(job.mp4Path, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(job.mp4Path).pipe(res);
  });

  return router;
}

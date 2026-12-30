/**
 * CONAN AI — Media Studio Express Routes
 * Mounted under /api/conan/media/*
 */

import express from 'express';
import fs from 'node:fs';
import { getAdminAuth } from './firebaseAdmin.js';
import { aiGenerationRateLimiter } from './securityMiddleware.js';
import {
  getMediaArtifact,
  getMediaStudioCapabilities,
  saveValidatedImageExport,
} from './mediaStudioService.js';

const exportRateHits = new Map();
const EXPORT_RATE_MAX_PER_MIN = 20;

function checkRate(map, key, maxPerMin) {
  const now = Date.now();
  const list = (map.get(key) || []).filter((ts) => now - ts < 60_000);
  if (list.length >= maxPerMin) return false;
  list.push(now);
  map.set(key, list);
  if (map.size > 1000) {
    for (const [k, hits] of map.entries()) {
      if (hits.every((ts) => now - ts >= 60_000)) map.delete(k);
    }
  }
  return true;
}

async function optionalFirebaseAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  if (!header.startsWith('Bearer ')) {
    req.authUid = null;
    next();
    return;
  }
  const token = header.slice(7).trim();
  if (!token || token.length > 4096) {
    req.authUid = null;
    next();
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded?.uid || null;
  } catch {
    req.authUid = null;
  }
  next();
}

export function createMediaStudioRouter() {
  const router = express.Router();

  router.get('/conan/media/capabilities', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getMediaStudioCapabilities());
  });

  router.post('/conan/media/image', optionalFirebaseAuth, aiGenerationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Please describe the image you want to create.' });
      return;
    }

    const caps = getMediaStudioCapabilities();
    if (!caps.aiImageConfigured) {
      res.status(503).json({
        ok: false,
        code: 'MEDIA_BILLING_REQUIRED',
        error:
          caps.aiImageReason ||
          'Photorealistic AI image generation requires a billing-enabled Gemini API key.',
      });
      return;
    }

    res.status(503).json({
      ok: false,
      code: 'MEDIA_PROVIDER_NOT_ACTIVE',
      error: 'AI image generation provider is not active in this environment.',
    });
  });

  router.post('/conan/media/video', optionalFirebaseAuth, aiGenerationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const style = typeof req.body?.style === 'string' ? req.body.style.trim().toLowerCase() : 'default';

    if (style === 'explainer') {
      res.status(200).json({
        ok: false,
        code: 'USE_EXPLAINER_STUDIO',
        route: '/api/conan/explainer/jobs',
        message: 'Explainer videos are rendered directly as real MP4 files using CONAN Explainer Studio.',
      });
      return;
    }

    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Please describe the video you want to create.' });
      return;
    }

    const caps = getMediaStudioCapabilities();
    if (caps.higgsfieldConfigured && !caps.aiVideoConfigured) {
      res.status(200).json({
        ok: false,
        code: 'USE_MOTION_STUDIO',
        route: '/api/conan/motion/higgsfield/generate',
        message: 'Use CONAN Motion to submit this prompt to Higgsfield.',
      });
      return;
    }

    res.status(503).json({
      ok: false,
      code: 'MEDIA_BILLING_REQUIRED',
      error:
        caps.aiVideoReason ||
        'AI video generation requires a configured video provider. Explainer MP4 video rendering is available now.',
    });
  });

  router.post('/conan/media/export-image', optionalFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rateKey = req.authUid ? `uid:${req.authUid}` : `ip:${req.ip || 'anon'}`;
    if (!checkRate(exportRateHits, rateKey, EXPORT_RATE_MAX_PER_MIN)) {
      res.status(429).json({
        ok: false,
        error: 'Too many download requests. Please wait a moment and try again.',
      });
      return;
    }

    try {
      const saved = await saveValidatedImageExport({
        dataUrl: req.body?.dataUrl,
        fileName: req.body?.fileName,
        ownerUid: req.authUid || null,
      });
      res.status(201).json({ ok: true, ...saved });
    } catch (err) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 400;
      res.status(status).json({
        ok: false,
        error: String(err?.message || 'Could not prepare image download.'),
      });
    }
  });

  router.get('/conan/media/files/:id', optionalFirebaseAuth, async (req, res) => {
    const dlToken = typeof req.query.dl === 'string' ? req.query.dl : '';
    const artifact = getMediaArtifact(req.params.id, {
      downloadToken: dlToken,
      uid: req.authUid || null,
    });

    if (!artifact) {
      res.status(404).json({ ok: false, error: 'Media file was not found or has expired.' });
      return;
    }

    let stat;
    try {
      stat = await fs.promises.stat(artifact.filePath);
    } catch {
      res.status(404).json({ ok: false, error: 'Media file expired or was cleaned up.' });
      return;
    }

    const fileSize = stat.size;
    const isDownload = req.query.download === '1';
    const range = req.get('range');

    res.setHeader('Content-Type', artifact.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${artifact.fileName}"`);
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
      fs.createReadStream(artifact.filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(artifact.filePath).pipe(res);
  });

  return router;
}

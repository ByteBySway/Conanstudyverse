/**
 * CONAN AI — Independent Model Status & Health Probe Routes
 * Mounted under /api/conan/neuro/*
 */

import express from 'express';
import { getRecentAiTelemetry } from './aiRouter.js';
import {
  getPublicConanNeuroStatus,
  probeConanNeuroHealth,
} from './conanNeuroAdapter.js';

const healthCheckHits = new Map();
const HEALTH_MAX_PER_MIN = 12;

function allowHealthProbe(ipKey) {
  const now = Date.now();
  const list = (healthCheckHits.get(ipKey) || []).filter((ts) => now - ts < 60_000);
  if (list.length >= HEALTH_MAX_PER_MIN) return false;
  list.push(now);
  healthCheckHits.set(ipKey, list);
  return true;
}

export function createConanNeuroRouter() {
  const router = express.Router();

  router.get('/conan/neuro/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const recent = getRecentAiTelemetry(100);
    let neuroRequests = 0;
    let geminiRequests = 0;
    let fallbacks = 0;

    for (const entry of recent) {
      if (entry.providerUsed === 'conan-neuro') neuroRequests += 1;
      else if (entry.providerUsed === 'gemini') geminiRequests += 1;
      if (entry.fallbackUsed) fallbacks += 1;
    }

    res.json({
      ok: true,
      ...getPublicConanNeuroStatus(),
      recentRoutingWindow: {
        sampleSize: recent.length,
        conanNeuroRequests: neuroRequests,
        geminiRequests,
        fallbacks,
      },
    });
  });

  router.post('/conan/neuro/health-check', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = String(req.ip || 'anon').slice(0, 64);
    if (!allowHealthProbe(ipKey)) {
      res.status(429).json({
        ok: false,
        error: 'Too many health checks. Please wait a minute.',
      });
      return;
    }
    const report = await probeConanNeuroHealth();
    res.status(report.ok ? 200 : 503).json(report);
  });

  return router;
}

import express from 'express';
import { createBillingRouter } from './billingRoutes.js';
import { createConanAiRouter } from './conanAiRoutes.js';
import { createConanLearnRouter } from './conanLearnRoutes.js';
import { createConanMotionRouter } from './conanMotionRoutes.js';
import { createConanNeuroRouter } from './conanNeuroRoutes.js';
import { createDuelRouter } from './duelRoutes.js';
import { createExplainerStudioRouter } from './explainer/explainerRoutes.js';
import { createMediaStudioRouter } from './mediaStudioRoutes.js';
import { createQuizRouter } from './quizRoutes.js';
import { createStudentHubRouter } from './studentHubRoutes.js';
import { sanitizeIncomingRequest } from './securityMiddleware.js';

function isAllowedOrigin(origin, reqHost) {
  const normalized = origin.trim().toLowerCase();
  if (!normalized) return false;
  if (
    normalized === 'https://conanstudy.co.in' ||
    normalized === 'https://www.conanstudy.co.in' ||
    normalized === 'https://conanverse.co.in' ||
    normalized === 'https://www.conanverse.co.in' ||
    normalized === 'capacitor://localhost'
  ) {
    return true;
  }

  try {
    const parsed = new URL(normalized);
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
      return true;
    }
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    const vercelUrl = (process.env.VERCEL_URL || '').trim().toLowerCase();
    if (vercelUrl && parsed.protocol === 'https:' && parsed.host.toLowerCase() === vercelUrl) {
      return true;
    }
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.run.app') ||
        (parsed.hostname.endsWith('.vercel.app') &&
          (parsed.hostname.startsWith('conanstudyverse') ||
            parsed.hostname.startsWith('conanstudy'))))
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function attachApiMiddleware(app) {
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, _res, next) => {
    const desc = Object.getOwnPropertyDescriptor(req, 'body');
    if (desc && !req._body && ((desc.get && !desc.set) || desc.writable === false)) {
      if (desc.configurable) {
        delete req.body;
      }
    }
    next();
  });

  app.use(
    express.json({
      limit: '6mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );

  app.use(sanitizeIncomingRequest);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'microphone=(self), camera=(self), display-capture=(self), geolocation=(), usb=()',
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (req.secure || req.get('x-forwarded-proto') === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (req.path.startsWith('/api')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }

    const origin = req.get('origin');
    if (origin) {
      res.setHeader('Vary', 'Origin');
      if (isAllowedOrigin(origin, req.get('host'))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Conan-Guest-Token, X-Conan-Display-Name',
        );
      }
    }

    if (req.method === 'OPTIONS' && req.path.startsWith('/api')) {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'conan-ai',
      runtime: 'native-esm-js',
      buildRevision: '2026-12-29-duel-v2',
      aiConfigured: Boolean(
        (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
      ),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', createConanAiRouter());
  app.use('/api', createConanLearnRouter());
  app.use('/api', createConanMotionRouter());
  app.use('/api', createConanNeuroRouter());
  app.use('/api', createExplainerStudioRouter());
  app.use('/api', createMediaStudioRouter());
  app.use('/api', createBillingRouter());
  app.use('/api', createStudentHubRouter());
  app.use('/api', createQuizRouter());
  app.use('/api', createDuelRouter());

  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'Requested CONAN AI endpoint was not found.',
    });
  });

  app.use((err, _req, res, _next) => {
    console.error('[CONAN AI API ERROR]', err);
    if (res.headersSent) {
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }
    res.status(500).json({
      ok: false,
      error: 'Internal CONAN AI server error.',
    });
  });
}

export function createApiApp() {
  const app = express();
  attachApiMiddleware(app);
  return app;
}

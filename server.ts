import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ADSENSE_CLIENT_ID,
  generateAdsTxt,
  generateRobotsTxt,
  generateSitemapXml,
  injectSeoIntoHtml,
  parseLocationRoute,
  resolveSiteOrigin,
} from './src/lib/seo.ts';
import { resolveFastPyqPdf } from './server/pyqFastPdf.ts';
import type { AuthedRequest } from './server/firebaseAuthMiddleware.ts';
import { createStudyCircleRouter } from './server/studyCircleRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' &&
    fs.existsSync(path.join(__dirname, 'dist', 'index.html')));

// Lightweight in-memory sliding-window rate limiter for API routes (no PII logged)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;
const apiRateHits = new Map<string, number[]>();

function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const clientKey = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const now = Date.now();
  const timestamps = (apiRateHits.get(clientKey) || []).filter((ts) => now - ts < RATE_WINDOW_MS);

  if (timestamps.length >= RATE_MAX_REQUESTS) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({
      ok: false,
      error: 'Too many requests. Please wait a minute and retry.',
    });
    return;
  }

  timestamps.push(now);
  apiRateHits.set(clientKey, timestamps);

  // Periodic cleanup to keep memory bounded
  if (apiRateHits.size > 1000) {
    for (const [key, list] of apiRateHits.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        apiRateHits.delete(key);
      }
    }
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  const jsonParser = express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      (req as AuthedRequest).rawBody = buf;
    },
  });
  app.use((req, res, next) => {
    const cleanPath = req.path.replace(/\/+$/, '');
    if (
      cleanPath === '/api/study-circle/notes/upload' ||
      cleanPath === '/api/study-circle/media/upload'
    ) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  // Basic security headers for hosted responses
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api/', apiRateLimiter);
  app.use('/api', createStudyCircleRouter());

  // Lightweight health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public non-sensitive DPDP security & compliance posture endpoint
  app.get('/api/privacy/status', (_req, res) => {
    res.json({
      ok: true,
      framework: 'India DPDP Act, 2023 & DPDP Rules, 2025 (Phased Readiness)',
      dataMinimizationEnforced: true,
      targetedAdsForMinorsDisabled: true,
      rateLimitWindowSeconds: 60,
      rateLimitMaxPerIp: RATE_MAX_REQUESTS,
    });
  });

  // Fast CBSE PYQ single-PDF accelerator (streams ~1-3 MB Set-1 PDF from official CBSE ZIPs via HTTP Range requests)
  app.get('/api/pyq/fast-pdf', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const stream = typeof req.query.stream === 'string' ? req.query.stream : '';
    const suggestedName = typeof req.query.name === 'string' ? req.query.name : '';
    const forceDownload = req.query.download === '1';

    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'Missing url parameter.' });
      return;
    }

    const result = await resolveFastPyqPdf({ rawUrl, stream, suggestedName });
    if (result.kind === 'error') {
      res.status(result.statusCode || 400).json({ ok: false, error: result.error });
      return;
    }
    if (result.kind === 'redirect' && result.redirectUrl) {
      res.redirect(302, result.redirectUrl);
      return;
    }
    if (result.kind === 'pdf' && result.buffer) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${forceDownload ? 'attachment' : 'inline'}; filename="${result.filename || 'studyverse-cbse-pyq.pdf'}"`,
      );
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
      res.setHeader('Content-Length', String(result.buffer.length));
      res.send(result.buffer);
      return;
    }

    res.status(502).json({ ok: false, error: 'Unable to resolve PDF.' });
  });

  // Ensure unknown /api/* endpoints always return JSON instead of HTML 404 pages
  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'Requested StudyVerse API endpoint was not found.',
    });
  });

  // Dynamic Sitemap & Robots endpoints (serves all populated Class 10 + PYQ + Legal routes)
  app.get('/sitemap.xml', (req, res) => {
    const reqHost = (req.get('host') || '').toLowerCase();
    const hostOrigin =
      reqHost &&
      !reqHost.startsWith('localhost') &&
      !reqHost.startsWith('127.0.0.1') &&
      !reqHost.includes('.run.app')
        ? `https://${reqHost}`
        : undefined;
    const reqOrigin = resolveSiteOrigin(hostOrigin);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateSitemapXml(reqOrigin));
  });

  app.get('/robots.txt', (req, res) => {
    const reqHost = (req.get('host') || '').toLowerCase();
    const hostOrigin =
      reqHost &&
      !reqHost.startsWith('localhost') &&
      !reqHost.startsWith('127.0.0.1') &&
      !reqHost.includes('.run.app')
        ? `https://${reqHost}`
        : undefined;
    const reqOrigin = resolveSiteOrigin(hostOrigin);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(generateRobotsTxt(reqOrigin));
  });

  app.get('/ads.txt', (_req, res) => {
    const adsenseClientId =
      process.env.VITE_ADSENSE_CLIENT_ID ||
      process.env.ADSENSE_CLIENT_ID ||
      process.env.ADSENSE_PUBLISHER_ID ||
      DEFAULT_ADSENSE_CLIENT_ID;
    const body = generateAdsTxt(adsenseClientId);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (!body) {
      res.status(404).send('# AdSense publisher ID not configured.\n');
      return;
    }
    res.send(body);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const baseDistHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf8')
      : null;

    app.use(express.static(distDir, { index: false, redirect: false }));
    app.get('*', (req, res) => {
      if (!baseDistHtml) {
        res.status(404).send('App build not found');
        return;
      }
      const route = parseLocationRoute(req.path);
      const status = route.view === 'not-found' ? 404 : 200;
      const adsenseClientId =
        process.env.VITE_ADSENSE_CLIENT_ID ||
        process.env.ADSENSE_CLIENT_ID ||
        process.env.ADSENSE_PUBLISHER_ID ||
        DEFAULT_ADSENSE_CLIENT_ID;
      const reqHost = (req.get('host') || '').toLowerCase();
      const hostOrigin =
        reqHost &&
        !reqHost.startsWith('localhost') &&
        !reqHost.startsWith('127.0.0.1') &&
        !reqHost.includes('.run.app')
          ? `https://${reqHost}`
          : undefined;
      const html = injectSeoIntoHtml(
        baseDistHtml,
        route,
        resolveSiteOrigin(hostOrigin),
        adsenseClientId,
      );
      res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STUDYVERSE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start STUDYVERSE server:', err);
  process.exit(1);
});

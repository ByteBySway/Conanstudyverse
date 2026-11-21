import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ADSENSE_CLIENT_ID,
  PRODUCTION_SITE_ORIGIN,
  generateAdsTxt,
  generateSitemapXml,
  injectSeoIntoHtml,
  parseLocationRoute,
} from './src/lib/seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' &&
    fs.existsSync(path.join(__dirname, 'dist', 'index.html')));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Lightweight health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Dynamic Sitemap & Robots endpoints (serves all real Class 10 routes)
  app.get('/sitemap.xml', (req, res) => {
    const reqOrigin =
      process.env.APP_URL ||
      (req.get('host')?.includes('vercel.app')
        ? `https://${req.get('host')}`
        : PRODUCTION_SITE_ORIGIN);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateSitemapXml(reqOrigin));
  });

  app.get('/robots.txt', (req, res) => {
    const reqOrigin =
      process.env.APP_URL ||
      (req.get('host')?.includes('vercel.app')
        ? `https://${req.get('host')}`
        : PRODUCTION_SITE_ORIGIN);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      `User-agent: Mediapartners-Google\nAllow: /\n\nUser-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${reqOrigin.replace(/\/+$/, '')}/sitemap.xml\n`,
    );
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
      const html = injectSeoIntoHtml(
        baseDistHtml,
        route,
        PRODUCTION_SITE_ORIGIN,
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

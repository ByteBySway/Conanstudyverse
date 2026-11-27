import 'dotenv/config';
import express, { type Request, type Response } from 'express';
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
import { createConanAiRouter } from './server/conanAiRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' &&
    fs.existsSync(path.join(__dirname, 'dist', 'index.html')));

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '6mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', createConanAiRouter());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'Requested CONAN AI endpoint was not found.' });
  });

  app.get('/sitemap.xml', (req, res) => {
    const reqHost = (req.get('host') || '').toLowerCase();
    const hostOrigin =
      reqHost &&
      !reqHost.startsWith('localhost') &&
      !reqHost.startsWith('127.0.0.1') &&
      !reqHost.includes('.run.app')
        ? `https://${reqHost}`
        : undefined;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateSitemapXml(resolveSiteOrigin(hostOrigin)));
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
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(generateRobotsTxt(resolveSiteOrigin(hostOrigin)));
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
    console.log(`CONAN AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CONAN AI server:', err);
  process.exit(1);
});

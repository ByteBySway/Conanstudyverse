import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ADSENSE_CLIENT_ID,
  generateAdsTxt,
  generateAiInfoJson,
  generateLlmsFullTxt,
  generateLlmsTxt,
  generateRobotsTxt,
  generateSitemapXml,
  injectSeoIntoHtml,
  parseLocationRoute,
  resolveSiteOrigin,
  routeToPath,
} from './src/lib/seo.ts';
import { attachApiMiddleware } from './api/_server/createApiApp.js';
import { globalDuelRealtimeHub } from './api/_server/duelRealtimeHub.js';
import { globalDuelService } from './api/_server/duelService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rawPort = Number(process.env.PORT);
const PORT = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3000;
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const distIndexExists = fs.existsSync(distIndexPath);
const isDevCommand = process.env.npm_lifecycle_event === 'dev';
const isProduction =
  process.env.NODE_ENV === 'production' || (!isDevCommand && distIndexExists);

async function startServer() {
  const app = express();
  attachApiMiddleware(app);

  // Cloud Run startup / liveness probes
  app.get(['/health', '/healthz', '/_ah/health'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, service: 'conan-ai', mode: isProduction ? 'production' : 'development' });
  });

  const getHostOrigin = (req: Request): string | undefined => {
    const reqHost = (req.get('host') || '').toLowerCase();
    return reqHost &&
      !reqHost.startsWith('localhost') &&
      !reqHost.startsWith('127.0.0.1') &&
      !reqHost.includes('.run.app') &&
      !reqHost.includes('.vercel.app')
      ? `https://${reqHost}`
      : undefined;
  };

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateSitemapXml(resolveSiteOrigin(getHostOrigin(req))));
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(generateRobotsTxt(resolveSiteOrigin(getHostOrigin(req))));
  });

  app.get('/llms.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateLlmsTxt(resolveSiteOrigin(getHostOrigin(req))));
  });

  app.get('/llms-full.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateLlmsFullTxt(resolveSiteOrigin(getHostOrigin(req))));
  });

  app.get(['/ai-info.json', '/.well-known/ai-overview.json'], (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateAiInfoJson(resolveSiteOrigin(getHostOrigin(req))));
  });

  app.get('/ads.txt', (_req: Request, res: Response) => {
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

  app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
    const distManifest = path.join(distDir, 'manifest.webmanifest');
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    if (fs.existsSync(distManifest)) {
      res.sendFile(distManifest);
      return;
    }
    res.json({
      id: '/',
      name: 'CONAN AI',
      short_name: 'CONAN',
      description:
        'Your AI study assistant and tutor for Indian students (Classes 6–12 & JEE/NEET).',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      theme_color: '#05070E',
      background_color: '#05070E',
      icons: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 in middlewareMode still injects transport.connect() targeting port 24678 even
    // when hmr/ws are false, which fails behind Cloud Run's single-port HTTPS proxy.
    // Keep all real /@vite/client exports (updateStyle, removeStyle, createHotContext, etc.)
    // intact while disabling only the orphan HMR WebSocket connect call.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in server middleware mode */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const baseDistHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf8')
      : null;

    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false, redirect: false }));
    }

    app.get('*', (req: Request, res: Response) => {
      if (!baseDistHtml) {
        res.status(503).send('CONAN AI production build is unavailable.');
        return;
      }
      try {
        // Canonical host & HTTPS enforcement in production (non-www https://conanstudy.co.in)
        const rawHost = (req.get('host') || '').toLowerCase();
        const fwdProto = (req.get('x-forwarded-proto') || '').toLowerCase();
        if (
          rawHost === 'www.conanstudy.co.in' ||
          rawHost === 'conanverse.co.in' ||
          rawHost === 'www.conanverse.co.in' ||
          (rawHost === 'conanstudy.co.in' && fwdProto === 'http')
        ) {
          const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
          res.redirect(301, `https://conanstudy.co.in${req.path}${qs}`);
          return;
        }

        const route = parseLocationRoute(req.path);

        // Single-hop 301 redirect for trailing slashes, .html suffixes, or alias slugs
        if (route.view !== 'not-found') {
          const canonicalPath = routeToPath(route);
          if (req.path !== canonicalPath) {
            const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
            res.redirect(301, `${canonicalPath}${qs}`);
            return;
          }
        }

        const status = route.view === 'not-found' ? 404 : 200;
        if (route.view === 'auth' || route.view === 'chat') {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        } else if (route.view === 'not-found') {
          res.setHeader('X-Robots-Tag', 'noindex, follow');
        }

        const adsenseClientId =
          process.env.VITE_ADSENSE_CLIENT_ID ||
          process.env.ADSENSE_CLIENT_ID ||
          process.env.ADSENSE_PUBLISHER_ID ||
          DEFAULT_ADSENSE_CLIENT_ID;
        let html = injectSeoIntoHtml(
          baseDistHtml,
          route,
          resolveSiteOrigin(getHostOrigin(req)),
          adsenseClientId,
        );
        if (route.view === 'duel' && route.duelId) {
          const previewRes = globalDuelService.getDuelPreview(route.duelId);
          if (previewRes?.ok && previewRes.preview) {
            const p = previewRes.preview;
            const esc = (v: string) =>
              String(v || '')
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            const ogTitle = esc(
              `${p.createdByName} challenged you to a ${p.classLevel} ${p.subject} Duel!`,
            );
            const ogDesc = esc(
              `5 questions · ${p.difficulty} · ${p.chapter}. Play the same questions and beat their score on CONAN AI.`,
            );
            html = html
              .replace(/<title>[\s\S]*?<\/title>/i, `<title>${ogTitle} — CONAN DUEL</title>`)
              .replace(
                /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
                `<meta property="og:title" content="${ogTitle}" />`,
              )
              .replace(
                /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
                `<meta property="og:description" content="${ogDesc}" />`,
              )
              .replace(
                /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
                `<meta name="twitter:title" content="${ogTitle}" />`,
              )
              .replace(
                /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
                `<meta name="twitter:description" content="${ogDesc}" />`,
              );
          }
        }
        res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } catch (err) {
        console.error('[CONAN AI SSR HTML Error]', err);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(baseDistHtml);
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `CONAN AI server listening on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`,
    );
  });
  globalDuelRealtimeHub.attach(server);

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down CONAN AI server...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start CONAN AI server:', err);
  process.exit(1);
});

import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { createBillingRouter } from './billingRoutes.ts';
import { createConanAiRouter } from './conanAiRoutes.ts';

function isAllowedOrigin(origin: string, reqHost?: string): boolean {
  const normalized = origin.trim().toLowerCase();
  if (!normalized) return false;
  if (
    normalized === 'https://conanstudy.co.in' ||
    normalized === 'https://www.conanstudy.co.in' ||
    normalized === 'https://conanverse.co.in' ||
    normalized === 'https://www.conanverse.co.in'
  ) {
    return true;
  }

  try {
    const parsed = new URL(normalized);
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
      return true;
    }
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return true;
    }
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.vercel.app') || parsed.hostname.endsWith('.run.app'))
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function attachApiMiddleware(app: Express): void {
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req: Request, _res: Response, next: NextFunction) => {
    const mutableReq = req as Request & { _body?: boolean };
    const desc = Object.getOwnPropertyDescriptor(mutableReq, 'body');
    if (desc && !mutableReq._body && ((desc.get && !desc.set) || desc.writable === false)) {
      if (desc.configurable) {
        delete (mutableReq as { body?: unknown }).body;
      }
    }
    next();
  });

  app.use(
    express.json({
      limit: '6mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.get('origin');
    if (origin) {
      res.setHeader('Vary', 'Origin');
      if (isAllowedOrigin(origin, req.get('host'))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }
    }

    if (req.method === 'OPTIONS' && req.path.startsWith('/api')) {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'conan-ai',
      aiConfigured: Boolean(
        (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
      ),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', createConanAiRouter());
  app.use('/api', createBillingRouter());

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: 'Requested CONAN AI endpoint was not found.',
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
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

export function createApiApp(): Express {
  const app = express();
  attachApiMiddleware(app);
  return app;
}

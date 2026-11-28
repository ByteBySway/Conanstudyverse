import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';

let cachedAppPromise: Promise<Express> | null = null;

async function getApiApp(): Promise<Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = import('./_server/createApiApp.js')
      .then((mod) => mod.createApiApp())
      .catch((err) => {
        cachedAppPromise = null;
        throw err;
      });
  }
  return cachedAppPromise;
}

/**
 * Normalize req.url when Vercel rewrites /api/<subpath> to /api/index?__conanPath=<subpath>.
 * Preserves any other query parameters and leaves already-original /api/<subpath> URLs intact.
 */
function normalizeVercelApiUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/api';
  try {
    const parsed = new URL(rawUrl, 'https://conanstudy.co.in');
    const rewrittenPath = parsed.searchParams.get('__conanPath');
    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__conanPath');
      const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
      const remainingQuery = parsed.searchParams.toString();
      const targetPath =
        parsed.pathname === '/api/index' || parsed.pathname === '/api'
          ? `/api/${cleanSubpath}`
          : parsed.pathname;
      req.url = remainingQuery ? `${targetPath}?${remainingQuery}` : targetPath;
    }
  } catch {
    // Keep original req.url if URL parsing fails
  }
}

/**
 * Vercel's Node runtime attaches a getter-only `body` property on `req`.
 * Express `body-parser` attempts `req.body = ...`, which throws a TypeError in ESM strict mode.
 * Safely read any pre-parsed body and replace the descriptor with a writable data property.
 */
function normalizeVercelRequestBody(req: IncomingMessage): void {
  const mutableReq = req as IncomingMessage & {
    body?: unknown;
    _body?: boolean;
    rawBody?: Buffer;
  };

  const desc = Object.getOwnPropertyDescriptor(mutableReq, 'body');
  if (!desc) return;

  let preParsedBody: unknown = undefined;
  let hasPreParsedBody = false;

  if (desc.get) {
    try {
      const value = mutableReq.body;
      if (value !== undefined) {
        preParsedBody = value;
        hasPreParsedBody = true;
      }
    } catch {
      hasPreParsedBody = false;
    }
  } else if (desc.writable === false) {
    preParsedBody = desc.value;
    hasPreParsedBody = desc.value !== undefined;
  } else {
    return;
  }

  if (desc.configurable) {
    delete mutableReq.body;
  }

  if (hasPreParsedBody) {
    Object.defineProperty(mutableReq, 'body', {
      value: preParsedBody,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    mutableReq._body = true;
    if (!mutableReq.rawBody) {
      try {
        if (typeof preParsedBody === 'string') {
          mutableReq.rawBody = Buffer.from(preParsedBody, 'utf8');
        } else if (Buffer.isBuffer(preParsedBody)) {
          mutableReq.rawBody = preParsedBody;
        } else if (preParsedBody && typeof preParsedBody === 'object') {
          mutableReq.rawBody = Buffer.from(JSON.stringify(preParsedBody), 'utf8');
        }
      } catch {
        // Ignore rawBody serialization failure
      }
    }
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  let app: Express;
  try {
    normalizeVercelApiUrl(req);
    normalizeVercelRequestBody(req);
    app = await getApiApp();
  } catch (err) {
    console.error('[CONAN AI Vercel Boot Error]', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.end(
        JSON.stringify({
          ok: false,
          error: 'CONAN AI server failed to initialize. Please retry in a moment.',
        }),
      );
    } else if (!res.writableEnded) {
      res.end();
    }
    return;
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    res.once('finish', finish);
    res.once('close', finish);

    try {
      app(
        req as unknown as Parameters<Express>[0],
        res as unknown as Parameters<Express>[1],
        (err?: unknown) => {
          if (err) {
            console.error('[CONAN AI Vercel API Error]', err);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(
                JSON.stringify({
                  ok: false,
                  error: 'CONAN AI server encountered an unexpected error. Please try again.',
                }),
              );
            } else if (!res.writableEnded) {
              res.end();
            }
          }
          finish();
        },
      );
    } catch (err) {
      console.error('[CONAN AI Vercel Handler Crash]', err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: false,
            error: 'CONAN AI server encountered an unexpected error. Please try again.',
          }),
        );
      } else if (!res.writableEnded) {
        res.end();
      }
      finish();
    }
  });
}

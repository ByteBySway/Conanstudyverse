import { createApiApp } from './createApiApp.js';

let cachedApp = null;

function getApiApp() {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}

function normalizeVercelApiUrl(req) {
  const rawUrl = req.url || '/api';
  try {
    const parsed = new URL(rawUrl, 'https://conanstudy.co.in');
    const rewrittenPath = parsed.searchParams.get('__conanPath');
    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__conanPath');
      const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
      const remainingQuery = parsed.searchParams.toString();
      const targetPath =
        parsed.pathname === '/api/server' ||
        parsed.pathname === '/api/index' ||
        parsed.pathname === '/api'
          ? `/api/${cleanSubpath}`
          : parsed.pathname;
      req.url = remainingQuery ? `${targetPath}?${remainingQuery}` : targetPath;
    }
  } catch {
    // Keep original req.url if URL parsing fails
  }
}

function normalizeVercelRequestBody(req) {
  const desc = Object.getOwnPropertyDescriptor(req, 'body');
  if (!desc) return;

  let preParsedBody = undefined;
  let hasPreParsedBody = false;

  if (desc.get) {
    try {
      const value = req.body;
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
    delete req.body;
  }

  if (hasPreParsedBody) {
    Object.defineProperty(req, 'body', {
      value: preParsedBody,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    req._body = true;
    if (!req.rawBody) {
      try {
        if (typeof preParsedBody === 'string') {
          req.rawBody = Buffer.from(preParsedBody, 'utf8');
        } else if (Buffer.isBuffer(preParsedBody)) {
          req.rawBody = preParsedBody;
        } else if (preParsedBody && typeof preParsedBody === 'object') {
          req.rawBody = Buffer.from(JSON.stringify(preParsedBody), 'utf8');
        }
      } catch {
        // Ignore rawBody serialization failure
      }
    }
  }
}

export default async function handler(req, res) {
  let app;
  try {
    normalizeVercelApiUrl(req);
    normalizeVercelRequestBody(req);
    app = getApiApp();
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

  return new Promise((resolve) => {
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
      app(req, res, (err) => {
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
      });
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

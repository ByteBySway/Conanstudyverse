import 'express';

let cachedHandler = null;

export default async function handler(req, res) {
  try {
    if (!cachedHandler) {
      const mod = await import('./_server/vercelEntry.js');
      cachedHandler = mod.default;
    }
    return await cachedHandler(req, res);
  } catch (err) {
    console.error('[CONAN AI Vercel Load Error]', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.end(
        JSON.stringify({
          ok: false,
          error: 'CONAN AI server failed to initialize. Please retry in a moment.',
          code: err && typeof err === 'object' && 'code' in err ? String(err.code) : 'INIT_ERROR',
          detail: (err instanceof Error ? err.message : String(err)).slice(0, 260),
        }),
      );
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}

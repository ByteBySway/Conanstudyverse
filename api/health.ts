import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(
      JSON.stringify({
        ok: false,
        error: 'Method not allowed.',
      }),
    );
    return;
  }

  res.statusCode = 200;
  res.end(
    JSON.stringify({
      ok: true,
      service: 'conan-ai',
      environment: process.env.NODE_ENV || 'production',
      apiEntry: 'server.js',
      runtime: 'native-esm-js',
      buildRevision: '2026-11-28-esm-v2',
      aiConfigured: Boolean((process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()),
      timestamp: new Date().toISOString(),
    }),
  );
}

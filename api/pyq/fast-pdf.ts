import { resolveFastPyqPdf } from '../../server/pyqFastPdf';

interface VercelReq {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  redirect: (status: number, url: string) => void;
  send: (body: Buffer | string) => void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  const first = (v: string | string[] | undefined): string =>
    Array.isArray(v) ? (v[0] ?? '') : (v ?? '');

  const rawUrl = first(req.query?.url);
  const stream = first(req.query?.stream);
  const suggestedName = first(req.query?.name);
  const forceDownload = first(req.query?.download) === '1';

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
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', String(result.buffer.length));
    res.status(200).send(result.buffer);
    return;
  }

  res.status(502).json({ ok: false, error: 'Unable to resolve PDF.' });
}

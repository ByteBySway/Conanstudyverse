import zlib from 'node:zlib';

const ALLOWED_CBSE_HOSTS = new Set([
  'www.cbse.gov.in',
  'cbse.gov.in',
  'cbseacademic.nic.in',
  'www.cbseacademic.nic.in',
]);

const REQUEST_TIMEOUT_MS = 14_000;
const MAX_CACHE_ENTRIES = 24;
const MAX_CACHE_ITEM_BYTES = 4_200_000; // Keep individual cached items compact & Vercel-safe
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedPdfEntry {
  buffer: Buffer;
  filename: string;
  cachedAt: number;
}

interface ZipPdfEntry {
  fileName: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const pdfCache = new Map<string, CachedPdfEntry>();

function getCachedPdf(key: string): CachedPdfEntry | null {
  const hit = pdfCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.cachedAt > CACHE_TTL_MS) {
    pdfCache.delete(key);
    return null;
  }
  // Refresh LRU order
  pdfCache.delete(key);
  pdfCache.set(key, hit);
  return hit;
}

function setCachedPdf(key: string, entry: CachedPdfEntry): void {
  if (entry.buffer.length > MAX_CACHE_ITEM_BYTES) return;
  if (pdfCache.has(key)) pdfCache.delete(key);
  while (pdfCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = pdfCache.keys().next().value;
    if (!oldestKey) break;
    pdfCache.delete(oldestKey);
  }
  pdfCache.set(key, entry);
}

export function isAllowedCbseUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_CBSE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizePdfFilename(rawName: string, fallback = 'studyverse-cbse-pyq.pdf'): string {
  const base = rawName.split('/').pop() || fallback;
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: '*/*',
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function parseCentralDirectory(cdBuf: Buffer): ZipPdfEntry[] {
  const entries: ZipPdfEntry[] = [];
  let pos = 0;

  while (pos + 46 <= cdBuf.length) {
    const sig = cdBuf.readUInt32LE(pos);
    if (sig !== 0x02014b50) break;

    const compressionMethod = cdBuf.readUInt16LE(pos + 10);
    const compressedSize = cdBuf.readUInt32LE(pos + 20);
    const uncompressedSize = cdBuf.readUInt32LE(pos + 24);
    const nameLen = cdBuf.readUInt16LE(pos + 28);
    const extraLen = cdBuf.readUInt16LE(pos + 30);
    const commentLen = cdBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);

    if (pos + 46 + nameLen > cdBuf.length) break;
    const fileName = cdBuf.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    if (
      fileName.toLowerCase().endsWith('.pdf') &&
      !fileName.includes('__MACOSX') &&
      !fileName.endsWith('/') &&
      (compressionMethod === 0 || compressionMethod === 8) &&
      compressedSize > 0 &&
      uncompressedSize > 0
    ) {
      entries.push({
        fileName,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }
  }

  return entries;
}

function pickBestFastPdfEntry(
  entries: ZipPdfEntry[],
  streamHint: string,
): ZipPdfEntry | null {
  if (entries.length === 0) return null;

  const hint = streamHint.toLowerCase();
  const compactEntries = entries.filter((e) => e.uncompressedSize <= MAX_CACHE_ITEM_BYTES);
  const pool = compactEntries.length > 0 ? compactEntries : entries;

  const scored = pool.map((entry) => {
    const lower = entry.fileName.toLowerCase();
    let score = 0;

    // Prefer regular student question papers over V.I. / Blind alternate formats
    if (lower.includes('v.i') || lower.includes('(b)') || lower.includes('blind')) {
      score -= 80;
    }

    // Match Mathematics Standard (041) vs Basic (241 / 430)
    if (hint === 'standard') {
      if (lower.includes('standard') || lower.includes('041') || /\b30[-_]/.test(lower)) {
        score += 120;
      }
      if (lower.includes('basic') || lower.includes('241') || lower.includes('430')) {
        score -= 140;
      }
    } else if (hint === 'basic') {
      if (lower.includes('basic') || lower.includes('241') || lower.includes('430')) {
        score += 120;
      }
      if (lower.includes('standard') || /\b30[-_]/.test(lower)) {
        score -= 90;
      }
    }

    // Prefer Set-1 so every student gets a canonical first paper consistently
    if (/[-_]1[-_.]|[-_]1\s/.test(lower)) {
      score += 45;
    }

    // Prefer smaller/medium crisp PDFs for fast mobile loading
    if (entry.uncompressedSize <= 2_200_000) {
      score += 30;
    } else if (entry.uncompressedSize <= MAX_CACHE_ITEM_BYTES) {
      score += 15;
    } else {
      score -= 100;
    }

    return { entry, score };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.uncompressedSize - b.entry.uncompressedSize;
  });

  return scored[0]?.entry || null;
}

async function extractSinglePdfFromRemoteZip(
  zipUrl: string,
  streamHint: string,
): Promise<{ buffer: Buffer; filename: string } | null> {
  // Step 1: Discover total ZIP size via HEAD (with minimal Range fallback)
  let totalSize = 0;
  const headRes = await fetchWithTimeout(zipUrl, { method: 'HEAD' });
  if (headRes.ok) {
    totalSize = Number(headRes.headers.get('content-length') || '0');
  }
  if (!totalSize || Number.isNaN(totalSize)) {
    const probeRes = await fetchWithTimeout(zipUrl, {
      headers: { Range: 'bytes=0-0' },
    });
    const contentRange = probeRes.headers.get('content-range') || '';
    const match = contentRange.match(/\/(\d+)$/);
    if (match) totalSize = Number(match[1]);
  }
  if (!totalSize || totalSize < 64) return null;

  // Step 2: Fetch ZIP tail (last 64 KB) to read End of Central Directory (EOCD)
  const tailSize = Math.min(totalSize, 65536);
  const tailStart = totalSize - tailSize;
  const tailRes = await fetchWithTimeout(zipUrl, {
    headers: { Range: `bytes=${tailStart}-${totalSize - 1}` },
  });
  if (!tailRes.ok && tailRes.status !== 206) return null;
  const tailBuf = Buffer.from(await tailRes.arrayBuffer());

  let eocdOffset = -1;
  for (let i = tailBuf.length - 22; i >= 0; i--) {
    if (tailBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const cdSize = tailBuf.readUInt32LE(eocdOffset + 12);
  const cdOffset = tailBuf.readUInt32LE(eocdOffset + 16);
  if (cdSize <= 0 || cdSize > 1_000_000) return null;

  // Step 3: Slice or fetch Central Directory
  let cdBuf: Buffer;
  if (cdOffset >= tailStart && cdOffset + cdSize <= totalSize) {
    const relStart = cdOffset - tailStart;
    cdBuf = tailBuf.subarray(relStart, relStart + cdSize);
  } else {
    const cdRes = await fetchWithTimeout(zipUrl, {
      headers: { Range: `bytes=${cdOffset}-${cdOffset + cdSize - 1}` },
    });
    if (!cdRes.ok && cdRes.status !== 206) return null;
    cdBuf = Buffer.from(await cdRes.arrayBuffer());
  }

  const pdfEntries = parseCentralDirectory(cdBuf);
  const chosen = pickBestFastPdfEntry(pdfEntries, streamHint);
  if (!chosen || chosen.uncompressedSize > MAX_CACHE_ITEM_BYTES) {
    return null;
  }

  // Step 4: Fetch ONLY this single PDF's local header + compressed payload (~1–3 MB max)
  const rangeStart = chosen.localHeaderOffset;
  const rangeEnd = Math.min(
    totalSize - 1,
    rangeStart + 30 + 512 + chosen.compressedSize + 128,
  );
  const entryRes = await fetchWithTimeout(zipUrl, {
    headers: { Range: `bytes=${rangeStart}-${rangeEnd}` },
  });
  if (!entryRes.ok && entryRes.status !== 206) return null;
  const entryBuf = Buffer.from(await entryRes.arrayBuffer());

  if (entryBuf.length < 30 || entryBuf.readUInt32LE(0) !== 0x04034b50) {
    return null;
  }
  const localNameLen = entryBuf.readUInt16LE(26);
  const localExtraLen = entryBuf.readUInt16LE(28);
  const dataStart = 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + chosen.compressedSize;
  if (dataEnd > entryBuf.length) {
    return null;
  }

  const compressedSlice = entryBuf.subarray(dataStart, dataEnd);
  const buffer =
    chosen.compressionMethod === 0
      ? Buffer.from(compressedSlice)
      : zlib.inflateRawSync(compressedSlice);

  return {
    buffer,
    filename: sanitizePdfFilename(chosen.fileName),
  };
}

export interface FastPdfResult {
  kind: 'pdf' | 'redirect' | 'error';
  buffer?: Buffer;
  filename?: string;
  redirectUrl?: string;
  statusCode?: number;
  error?: string;
}

export async function resolveFastPyqPdf(params: {
  rawUrl: string;
  stream?: string;
  suggestedName?: string;
}): Promise<FastPdfResult> {
  const validUrl = isAllowedCbseUrl(params.rawUrl);
  if (!validUrl) {
    return {
      kind: 'error',
      statusCode: 400,
      error: 'Only official cbse.gov.in and cbseacademic.nic.in HTTPS URLs are permitted.',
    };
  }

  const cleanUrl = validUrl.toString();
  const streamHint = (params.stream || '').trim().toLowerCase();
  const cacheKey = `${cleanUrl}::${streamHint || 'default'}`;

  const cached = getCachedPdf(cacheKey);
  if (cached) {
    return {
      kind: 'pdf',
      buffer: cached.buffer,
      filename: cached.filename,
    };
  }

  const lowerPath = validUrl.pathname.toLowerCase();

  try {
    if (lowerPath.endsWith('.pdf')) {
      const res = await fetchWithTimeout(cleanUrl);
      if (!res.ok) {
        return { kind: 'redirect', redirectUrl: cleanUrl };
      }
      const arr = await res.arrayBuffer();
      const buffer = Buffer.from(arr);
      if (buffer.length === 0) {
        return { kind: 'redirect', redirectUrl: cleanUrl };
      }
      const filename = sanitizePdfFilename(
        params.suggestedName || validUrl.pathname,
      );
      setCachedPdf(cacheKey, { buffer, filename, cachedAt: Date.now() });
      return { kind: 'pdf', buffer, filename };
    }

    if (lowerPath.endsWith('.zip')) {
      const extracted = await extractSinglePdfFromRemoteZip(cleanUrl, streamHint);
      if (!extracted || extracted.buffer.length === 0) {
        return { kind: 'redirect', redirectUrl: cleanUrl };
      }
      const filename = params.suggestedName
        ? sanitizePdfFilename(params.suggestedName, extracted.filename)
        : extracted.filename;
      setCachedPdf(cacheKey, {
        buffer: extracted.buffer,
        filename,
        cachedAt: Date.now(),
      });
      return {
        kind: 'pdf',
        buffer: extracted.buffer,
        filename,
      };
    }

    return { kind: 'redirect', redirectUrl: cleanUrl };
  } catch {
    // Never fail a download: gracefully fall back to the verified CBSE official URL
    return { kind: 'redirect', redirectUrl: cleanUrl };
  }
}

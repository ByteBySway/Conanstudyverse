/**
 * CONAN AI — Media Studio Server Service
 * - Reports honest, live server capabilities (never fakes unavailable AI media models).
 * - Stores short-lived validated image/video artifacts in os.tmpdir() so native
 *   Android DownloadManager can save PNG/MP4 files via HTTPS URLs instead of blocked data:/blob: URLs.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isFfmpegAvailable } from './explainer/videoRenderer.js';
import { getHiggsfieldStatus } from './higgsfieldService.js';

const MEDIA_DIR = path.join(os.tmpdir(), 'conan-media-studio');
const ARTIFACT_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_ARTIFACTS = 120;
const MAX_EXPORT_BYTES = 4 * 1024 * 1024; // 4 MB

const ALLOWED_MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
};

/** @type {Map<string, { id: string, ownerUid: string | null, filePath: string, mimeType: string, fileName: string, sizeBytes: number, createdAt: number, downloadToken: string }>} */
const artifactStore = new Map();

function ensureMediaDir() {
  try {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  } catch {
    // ignore race
  }
}

export function cleanupExpiredMediaArtifacts() {
  const now = Date.now();
  for (const [id, entry] of artifactStore.entries()) {
    if (now - entry.createdAt > ARTIFACT_TTL_MS) {
      artifactStore.delete(id);
      fs.promises.unlink(entry.filePath).catch(() => {});
    }
  }
  if (artifactStore.size > MAX_ARTIFACTS) {
    const oldest = [...artifactStore.values()].sort((a, b) => a.createdAt - b.createdAt);
    const excess = oldest.slice(0, artifactStore.size - MAX_ARTIFACTS);
    for (const entry of excess) {
      artifactStore.delete(entry.id);
      fs.promises.unlink(entry.filePath).catch(() => {});
    }
  }
}

function sanitizeFileBase(rawName, fallback = 'conan-media') {
  const cleaned = String(rawName || '')
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function hasValidMagicBytes(buf, mimeType) {
  if (!buf || buf.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'video/mp4') {
    return buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  return false;
}

export function getMediaStudioCapabilities() {
  const geminiKeyConfigured = Boolean(
    (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
  );
  const paidGeminiMediaEnabled =
    process.env.CONAN_PAID_GEMINI_MEDIA === 'true' && geminiKeyConfigured;
  const higgsfield = getHiggsfieldStatus();
  const explainerMp4Ready = isFfmpegAvailable();

  return {
    ok: true,
    studyPosterReady: geminiKeyConfigured,
    aiImageConfigured: paidGeminiMediaEnabled,
    aiImageReason: paidGeminiMediaEnabled
      ? null
      : 'Photorealistic AI image generation requires a billing-enabled Gemini API key. Study Poster PNGs are available now.',
    explainerMp4Ready,
    explainerEngine: explainerMp4Ready
      ? 'FFmpeg H.264/AAC + Skia Canvas'
      : 'unavailable',
    higgsfieldConfigured: Boolean(higgsfield.configured),
    aiVideoConfigured: paidGeminiMediaEnabled || Boolean(higgsfield.configured),
    aiVideoProvider: paidGeminiMediaEnabled
      ? 'gemini-paid'
      : higgsfield.configured
        ? 'higgsfield'
        : null,
    aiVideoReason:
      paidGeminiMediaEnabled || higgsfield.configured
        ? null
        : 'Text-to-video AI styles (Animation, Cartoon, Cinematic, 3D, Product Ad) require a configured video provider. Explainer MP4 video rendering is available now.',
    supportedImageAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    supportedVideoAspectRatios: ['16:9', '9:16'],
    supportedVideoDurations: [5, 8, 10, 15],
  };
}

export async function saveValidatedImageExport({ dataUrl, fileName, ownerUid = null }) {
  cleanupExpiredMediaArtifacts();

  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    const err = new Error('Please provide a valid image data URL to export.');
    err.statusCode = 400;
    throw err;
  }

  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    const err = new Error('Only PNG, JPEG, and WebP images are supported for export.');
    err.statusCode = 400;
    throw err;
  }

  const mimeType = match[1];
  const ext = ALLOWED_MIME_TO_EXT[mimeType];
  if (!ext) {
    const err = new Error('Unsupported image format.');
    err.statusCode = 400;
    throw err;
  }

  const base64Clean = match[2].replace(/\s+/g, '');
  if (base64Clean.length > Math.ceil((MAX_EXPORT_BYTES * 4) / 3) + 64) {
    const err = new Error('Image is too large to export (max 4 MB).');
    err.statusCode = 413;
    throw err;
  }

  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_EXPORT_BYTES) {
    const err = new Error('Image size is invalid or exceeds 4 MB.');
    err.statusCode = 400;
    throw err;
  }

  if (!hasValidMagicBytes(buffer, mimeType)) {
    const err = new Error('Image file contents did not match the declared format.');
    err.statusCode = 400;
    throw err;
  }

  ensureMediaDir();
  const id = `m_${crypto.randomBytes(12).toString('hex')}`;
  const downloadToken = crypto.randomBytes(18).toString('base64url');
  const safeBase = sanitizeFileBase(fileName, 'conan-study-poster');
  const finalFileName = `${safeBase}${ext}`;
  const filePath = path.join(MEDIA_DIR, `${id}${ext}`);

  await fs.promises.writeFile(filePath, buffer);

  const entry = {
    id,
    ownerUid: ownerUid || null,
    filePath,
    mimeType,
    fileName: finalFileName,
    sizeBytes: buffer.length,
    createdAt: Date.now(),
    downloadToken,
  };
  artifactStore.set(id, entry);

  const encodedToken = encodeURIComponent(downloadToken);
  return {
    id,
    mimeType,
    fileName: finalFileName,
    sizeBytes: buffer.length,
    previewUrl: `/api/conan/media/files/${id}?dl=${encodedToken}`,
    downloadUrl: `/api/conan/media/files/${id}?dl=${encodedToken}&download=1`,
  };
}

export function getMediaArtifact(id, { downloadToken = '', uid = null } = {}) {
  cleanupExpiredMediaArtifacts();
  const safeId = String(id || '').trim();
  if (!/^m_[a-f0-9]{24}$/.test(safeId)) return null;

  const entry = artifactStore.get(safeId);
  if (!entry) return null;

  const tokenMatches =
    typeof downloadToken === 'string' &&
    downloadToken.length > 0 &&
    downloadToken.length === entry.downloadToken.length &&
    crypto.timingSafeEqual(Buffer.from(downloadToken), Buffer.from(entry.downloadToken));

  const ownerMatches = Boolean(entry.ownerUid && uid && entry.ownerUid === uid);

  if (!tokenMatches && !ownerMatches) {
    return null;
  }
  return entry;
}

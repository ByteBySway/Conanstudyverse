import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import express from 'express';
import { getAdminAuth } from './firebaseAdmin.js';
import {
  ANDROID_PACKAGE_ID,
  getLatestAndroidRelease,
  getLocalApkDir,
  isTrustedHttpsApkUrl,
  isValidImmutableApkFilename,
  isValidSha256Hex,
  writeStoredRelease,
} from './releaseConfig.js';

const ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';
const APK_MIME = 'application/vnd.android.package-archive';

function createRateLimiter(windowMs, maxRequests) {
  const hits = new Map();
  return function limit(req, res, next) {
    const key = req.authUid ? `uid:${req.authUid}` : `ip:${req.ip || 'unknown'}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        ok: false,
        error: 'Too many requests. Please wait a minute and try again.',
      });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      const oldest = hits.keys().next().value;
      if (oldest !== undefined) hits.delete(oldest);
    }
    next();
  };
}

const publicReadLimiter = createRateLimiter(60_000, 60);
const downloadLimiter = createRateLimiter(60_000, 15);
const adminPublishLimiter = createRateLimiter(60_000, 10);

async function requireAdminAuth(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      res.status(401).json({ ok: false, error: 'Sign in as admin to publish releases.' });
      return;
    }
    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(match[1].trim(), true);
    const email = (decoded.email || '').trim().toLowerCase();
    if (!decoded.uid || !decoded.email_verified || email !== ADMIN_EMAIL) {
      res.status(403).json({ ok: false, error: 'Only the authorized CONAN AI admin can publish releases.' });
      return;
    }
    req.authUid = decoded.uid;
    req.authEmail = email;
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Invalid or expired admin session.' });
  }
}

export function createReleaseRouter() {
  const router = express.Router();

  // Trusted public release metadata endpoint (independent of subscription/user data)
  router.get('/app/latest-release', publicReadLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const release = getLatestAndroidRelease();
    res.json({
      ok: true,
      release,
    });
  });

  // Real APK binary download endpoint — never returns HTML disguised as an APK
  router.get('/app/download-apk', downloadLimiter, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const release = getLatestAndroidRelease();
    if (!release.apkAvailable) {
      res.status(503).json({
        ok: false,
        code: 'APK_NOT_PUBLISHED',
        error:
          'No signed CONAN AI APK binary is currently published on this server. Upload the signed APK to trusted HTTPS storage and publish its SHA-256 release metadata.',
      });
      return;
    }

    const safeFileName = isValidImmutableApkFilename(release.apkFileName)
      ? release.apkFileName
      : `CONAN-AI-v${release.versionName}.apk`;

    // Path 1: Immutable local APK binary stored strictly inside releases/apk/
    if (release.hostingMode === 'local_immutable') {
      const localDir = getLocalApkDir();
      const targetPath = path.resolve(localDir, safeFileName);
      if (!targetPath.startsWith(localDir + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({
          ok: false,
          code: 'APK_FILE_MISSING',
          error: 'Published APK file could not be located on the server.',
        });
        return;
      }

      const stat = fs.statSync(targetPath);
      if (stat.size <= 0) {
        res.status(503).json({ ok: false, error: 'APK file is empty or corrupted.' });
        return;
      }

      res.setHeader('Content-Type', APK_MIME);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Conan-Apk-Version', release.versionName);
      res.setHeader('X-Conan-Apk-Version-Code', String(release.versionCode));
      res.setHeader('X-Conan-Apk-Sha256', release.sha256);

      const stream = fs.createReadStream(targetPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ ok: false, error: 'Failed to stream APK file.' });
        } else {
          res.end();
        }
      });
      stream.pipe(res);
      return;
    }

    // Path 2: Stream from trusted allowlisted HTTPS storage/CDN
    if (!isTrustedHttpsApkUrl(release.apkUrl)) {
      res.status(502).json({
        ok: false,
        code: 'UNTRUSTED_APK_URL',
        error: 'Configured APK download URL is not on the trusted HTTPS allowlist.',
      });
      return;
    }

    try {
      const upstream = await fetch(release.apkUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(30_000),
      });

      if (!upstream.ok || !upstream.body) {
        res.status(502).json({
          ok: false,
          code: 'UPSTREAM_APK_ERROR',
          error: `Could not retrieve the signed APK file from storage (HTTP ${upstream.status}).`,
        });
        return;
      }

      const upstreamContentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (upstreamContentType.includes('text/html') || upstreamContentType.includes('application/json')) {
        res.status(502).json({
          ok: false,
          code: 'INVALID_APK_CONTENT_TYPE',
          error: 'Upstream URL did not return a valid Android APK binary.',
        });
        return;
      }

      res.setHeader('Content-Type', APK_MIME);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      const contentLen = upstream.headers.get('content-length');
      if (contentLen && /^\d+$/.test(contentLen)) {
        res.setHeader('Content-Length', contentLen);
      }
      res.setHeader('X-Conan-Apk-Version', release.versionName);
      res.setHeader('X-Conan-Apk-Version-Code', String(release.versionCode));
      res.setHeader('X-Conan-Apk-Sha256', release.sha256);

      const nodeStream = Readable.fromWeb(upstream.body);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch {
      res.status(502).json({
        ok: false,
        code: 'APK_DOWNLOAD_TIMEOUT',
        error: 'Timed out while downloading the APK file. Please retry.',
      });
    }
  });

  // Protected admin endpoint to publish a new immutable Android release
  router.post(
    '/app/admin/publish-release',
    requireAdminAuth,
    adminPublishLimiter,
    (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const current = getLatestAndroidRelease();

      const packageName = typeof body.packageName === 'string' ? body.packageName.trim() : '';
      if (packageName !== ANDROID_PACKAGE_ID) {
        res.status(400).json({
          ok: false,
          error: `Package ID must strictly match ${ANDROID_PACKAGE_ID} to preserve update compatibility.`,
        });
        return;
      }

      const versionName = typeof body.versionName === 'string' ? body.versionName.trim() : '';
      if (!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9._-]+)?$/.test(versionName)) {
        res.status(400).json({ ok: false, error: 'Version name must follow semantic format (e.g. 1.2.0).' });
        return;
      }

      const versionCode = Number(body.versionCode);
      if (!Number.isInteger(versionCode) || versionCode <= current.versionCode) {
        res.status(400).json({
          ok: false,
          error: `New versionCode must be an integer strictly greater than current (${current.versionCode}).`,
        });
        return;
      }

      const apkFileName =
        typeof body.apkFileName === 'string' && body.apkFileName.trim()
          ? body.apkFileName.trim()
          : `CONAN-AI-v${versionName}.apk`;
      if (!isValidImmutableApkFilename(apkFileName)) {
        res.status(400).json({
          ok: false,
          error: 'APK filename must be immutable and versioned (e.g. CONAN-AI-v1.2.0.apk).',
        });
        return;
      }

      const apkUrl = typeof body.apkUrl === 'string' ? body.apkUrl.trim() : '';
      if (!isTrustedHttpsApkUrl(apkUrl)) {
        res.status(400).json({
          ok: false,
          error: 'APK download URL must use HTTPS on an approved storage/CDN host.',
        });
        return;
      }

      const sha256 = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : '';
      if (!isValidSha256Hex(sha256)) {
        res.status(400).json({ ok: false, error: 'A valid 64-character SHA-256 checksum hex string is required.' });
        return;
      }

      const fileSizeBytes = Number(body.fileSizeBytes);
      if (!Number.isInteger(fileSizeBytes) || fileSizeBytes < 100_000 || fileSizeBytes > 500_000_000) {
        res.status(400).json({ ok: false, error: 'Valid APK file size in bytes is required.' });
        return;
      }

      const signingCertSha256 =
        typeof body.signingCertSha256 === 'string' ? body.signingCertSha256.trim().toLowerCase() : '';
      if (current.signingCertSha256 && signingCertSha256 && signingCertSha256 !== current.signingCertSha256) {
        res.status(409).json({
          ok: false,
          code: 'SIGNING_KEY_MISMATCH',
          error:
            'Signing certificate SHA-256 does not match the existing authorized CONAN AI signing key. Release blocked to protect existing installations.',
        });
        return;
      }

      const releaseNotes = Array.isArray(body.releaseNotes)
        ? body.releaseNotes
            .filter((n) => typeof n === 'string' && n.trim())
            .map((n) => n.trim().slice(0, 220))
            .slice(0, 12)
        : [];

      const nextRelease = {
        packageName: ANDROID_PACKAGE_ID,
        versionName,
        versionCode,
        apkFileName,
        apkUrl,
        fileSizeBytes,
        sha256,
        signingCertSha256: signingCertSha256 || current.signingCertSha256 || '',
        releaseDate: new Date().toISOString().slice(0, 10),
        releaseNotes: releaseNotes.length > 0 ? releaseNotes : ['Performance, stability, and security improvements'],
        minAndroidSdk: Number.isInteger(Number(body.minAndroidSdk)) ? Math.max(21, Number(body.minAndroidSdk)) : 24,
        minAndroidVersion:
          typeof body.minAndroidVersion === 'string' && body.minAndroidVersion.trim()
            ? body.minAndroidVersion.trim().slice(0, 40)
            : 'Android 7.0+',
        mandatory: Boolean(body.mandatory),
        updateChannel: 'stable',
        publishedBy: req.authEmail,
        publishedAtIso: new Date().toISOString(),
      };

      writeStoredRelease(nextRelease);
      res.json({
        ok: true,
        release: getLatestAndroidRelease(),
      });
    },
  );

  return router;
}

import fs from 'node:fs';
import path from 'node:path';

export const ANDROID_PACKAGE_ID = 'in.co.conanstudy.app';

// Trusted HTTPS hosts allowed for hosting CONAN AI signed Android APKs
const DEFAULT_ALLOWED_APK_HOSTS = new Set([
  'conanstudy.co.in',
  'www.conanstudy.co.in',
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
  'github.com',
  'objects.githubusercontent.com',
  'releases.conanstudy.co.in',
]);

function getAllowedApkHosts() {
  const hosts = new Set(DEFAULT_ALLOWED_APK_HOSTS);
  const extra = (process.env.CONAN_ALLOWED_APK_HOSTS || '').trim();
  if (extra) {
    for (const raw of extra.split(',')) {
      const h = raw.trim().toLowerCase();
      if (h && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) {
        hosts.add(h);
      }
    }
  }
  return hosts;
}

export function isTrustedHttpsApkUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // Block loopback, raw IPs, private/link-local hosts
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    const allowed = getAllowedApkHosts();
    if (!allowed.has(host)) return false;
    // Require immutable .apk filename or trusted GitHub/GCS release asset path
    const pathname = parsed.pathname.toLowerCase();
    return pathname.endsWith('.apk') || parsed.searchParams.has('alt');
  } catch {
    return false;
  }
}

export function isValidSha256Hex(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value.trim());
}

export function isValidImmutableApkFilename(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^CONAN-AI-v\d+\.\d+\.\d+(?:-[a-zA-Z0-9._-]+)?\.apk$/.test(trimmed);
}

const RELEASE_STORE_PATH = path.resolve(process.cwd(), 'releases', 'latest-android-release.json');
const LOCAL_APK_DIR = path.resolve(process.cwd(), 'releases', 'apk');

export function getLocalApkDir() {
  return LOCAL_APK_DIR;
}

export function getBaselineReleaseConfig() {
  return {
    packageName: ANDROID_PACKAGE_ID,
    versionName: '1.1.0',
    versionCode: 2,
    apkFileName: 'CONAN-AI-v1.1.0.apk',
    apkUrl: '',
    fileSizeBytes: 0,
    sha256: '',
    signingCertSha256: (process.env.CONAN_ANDROID_SIGNING_CERT_SHA256 || '').trim().toLowerCase(),
    releaseDate: '2026-12-27',
    releaseNotes: [
      'Original CONAN AI futuristic monogram app icon and splash screen',
      '60 FPS animations, smooth dual-theme switching, and tactile feedback',
      'Hardened payment verification and video-credit protections',
      'Built-in verified APK updater with SHA-256 and signing-key checks',
    ],
    minAndroidSdk: 24,
    minAndroidVersion: 'Android 7.0+',
    mandatory: false,
    updateChannel: 'stable',
  };
}

function readStoredRelease() {
  try {
    if (!fs.existsSync(RELEASE_STORE_PATH)) return null;
    const raw = fs.readFileSync(RELEASE_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writeStoredRelease(release) {
  const dir = path.dirname(RELEASE_STORE_PATH);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${RELEASE_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(release, null, 2), 'utf8');
  fs.renameSync(tmpPath, RELEASE_STORE_PATH);
}

/**
 * Returns the authoritative release metadata for CONAN AI Android.
 * Strictly marks `apkAvailable: false` until a real HTTPS APK binary URL
 * (or verified local immutable APK file), byte size, and SHA-256 checksum exist.
 */
export function getLatestAndroidRelease() {
  const baseline = getBaselineReleaseConfig();
  const stored = readStoredRelease();

  const envUrl = (process.env.CONAN_APK_DOWNLOAD_URL || '').trim();
  const envSha = (process.env.CONAN_APK_SHA256 || '').trim().toLowerCase();
  const envSize = Number(process.env.CONAN_APK_SIZE_BYTES || '0');
  const envVersionName = (process.env.CONAN_APK_VERSION_NAME || '').trim();
  const envVersionCode = Number(process.env.CONAN_APK_VERSION_CODE || '0');
  const envMandatory = String(process.env.CONAN_APK_MANDATORY || '').toLowerCase() === 'true';

  const source = stored
    ? {
        ...baseline,
        ...stored,
      }
    : {
        ...baseline,
        ...(envVersionName ? { versionName: envVersionName } : {}),
        ...(Number.isInteger(envVersionCode) && envVersionCode > 0 ? { versionCode: envVersionCode } : {}),
        ...(envUrl ? { apkUrl: envUrl } : {}),
        ...(isValidSha256Hex(envSha) ? { sha256: envSha } : {}),
        ...(Number.isInteger(envSize) && envSize > 0 ? { fileSizeBytes: envSize } : {}),
        ...(envMandatory ? { mandatory: true } : {}),
      };

  const versionName =
    typeof source.versionName === 'string' && /^\d+\.\d+\.\d+/.test(source.versionName.trim())
      ? source.versionName.trim()
      : baseline.versionName;
  const versionCode =
    Number.isInteger(Number(source.versionCode)) && Number(source.versionCode) >= 1
      ? Number(source.versionCode)
      : baseline.versionCode;
  const apkFileName = isValidImmutableApkFilename(source.apkFileName)
    ? source.apkFileName.trim()
    : `CONAN-AI-v${versionName}.apk`;

  // Check for verified local immutable binary inside releases/apk/
  const localCandidate = path.resolve(LOCAL_APK_DIR, apkFileName);
  const isLocalConfined = localCandidate.startsWith(LOCAL_APK_DIR + path.sep);
  const hasLocalBinary = isLocalConfined && fs.existsSync(localCandidate);
  const localStatSize = hasLocalBinary ? fs.statSync(localCandidate).size : 0;

  const hasValidRemoteUrl = isTrustedHttpsApkUrl(source.apkUrl);
  const sha256 = isValidSha256Hex(source.sha256) ? source.sha256.trim().toLowerCase() : '';
  const fileSizeBytes =
    hasLocalBinary && localStatSize > 0
      ? localStatSize
      : Number.isInteger(Number(source.fileSizeBytes)) && Number(source.fileSizeBytes) > 0
        ? Number(source.fileSizeBytes)
        : 0;

  const signingCertSha256 = isValidSha256Hex(source.signingCertSha256)
    ? source.signingCertSha256.trim().toLowerCase()
    : baseline.signingCertSha256;

  const apkAvailable = Boolean(
    (hasLocalBinary || hasValidRemoteUrl) && sha256 && fileSizeBytes > 0,
  );

  return {
    packageName: ANDROID_PACKAGE_ID,
    versionName,
    versionCode,
    apkFileName,
    // Always expose direct same-origin proxy endpoint when available so MIME/filename/headers are guaranteed
    downloadEndpoint: apkAvailable ? '/api/app/download-apk' : '',
    apkUrl: hasValidRemoteUrl ? source.apkUrl.trim() : '',
    hostingMode: hasLocalBinary ? 'local_immutable' : hasValidRemoteUrl ? 'trusted_https_cdn' : 'unconfigured',
    fileSizeBytes,
    sha256,
    signingCertSha256,
    releaseDate: typeof source.releaseDate === 'string' ? source.releaseDate : baseline.releaseDate,
    releaseNotes: Array.isArray(source.releaseNotes)
      ? source.releaseNotes.filter((n) => typeof n === 'string' && n.trim()).slice(0, 12)
      : baseline.releaseNotes,
    minAndroidSdk: Number(source.minAndroidSdk) >= 21 ? Number(source.minAndroidSdk) : 24,
    minAndroidVersion:
      typeof source.minAndroidVersion === 'string' && source.minAndroidVersion.trim()
        ? source.minAndroidVersion.trim()
        : 'Android 7.0+',
    mandatory: Boolean(source.mandatory),
    updateChannel: 'stable',
    apkAvailable,
  };
}

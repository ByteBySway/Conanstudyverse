import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const ANDROID_PACKAGE_ID = 'in.co.conanstudy.app';
export const DEFAULT_APP_VERSION_NAME = '1.1.0';
export const DEFAULT_APP_VERSION_CODE = 2;

export interface AndroidReleaseMetadata {
  packageName: string;
  versionName: string;
  versionCode: number;
  apkFileName: string;
  downloadEndpoint: string;
  apkUrl: string;
  hostingMode: 'local_immutable' | 'trusted_https_cdn' | 'unconfigured';
  fileSizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  releaseDate: string;
  releaseNotes: string[];
  minAndroidSdk: number;
  minAndroidVersion: string;
  mandatory: boolean;
  updateChannel: string;
  apkAvailable: boolean;
}

export interface InstalledAppInfo {
  packageName: string;
  versionName: string;
  versionCode: number;
  signingCertSha256: string;
  isNativeAndroid: boolean;
}

export interface NativeUpdaterProgressEvent {
  phase: 'downloading' | 'verifying' | 'installing' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  message?: string;
}

interface ConanUpdaterPluginInterface {
  getAppInfo(): Promise<{
    packageName: string;
    versionName: string;
    versionCode: number;
    signingCertSha256: string;
  }>;
  downloadAndInstallUpdate(options: {
    url: string;
    fileName: string;
    expectedSha256: string;
    expectedSizeBytes: number;
    expectedSigningCertSha256?: string;
  }): Promise<{ ok: boolean; status: string }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: NativeUpdaterProgressEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const ConanUpdaterPlugin = registerPlugin<ConanUpdaterPluginInterface>('ConanUpdater');

const DISMISS_PREFIX = 'conan_dismissed_update_vcode_';

export function formatApkBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isUpdateDismissed(versionCode: number): boolean {
  try {
    return window.localStorage.getItem(`${DISMISS_PREFIX}${versionCode}`) === '1';
  } catch {
    return false;
  }
}

export function dismissOptionalUpdate(versionCode: number): void {
  try {
    window.localStorage.setItem(`${DISMISS_PREFIX}${versionCode}`, '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function isValidReleaseMetadata(value: unknown): value is AndroidReleaseMetadata {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  if (r.packageName !== ANDROID_PACKAGE_ID) return false;
  if (typeof r.versionName !== 'string' || !/^\d+\.\d+\.\d+/.test(r.versionName)) return false;
  if (typeof r.versionCode !== 'number' || !Number.isInteger(r.versionCode) || r.versionCode < 1) {
    return false;
  }
  if (typeof r.apkAvailable !== 'boolean') return false;
  if (r.apkAvailable) {
    if (typeof r.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(r.sha256)) return false;
    if (typeof r.fileSizeBytes !== 'number' || r.fileSizeBytes <= 0) return false;
    if (typeof r.downloadEndpoint !== 'string' || !r.downloadEndpoint.startsWith('/api/')) return false;
  }
  return true;
}

export async function fetchLatestAndroidRelease(): Promise<AndroidReleaseMetadata | null> {
  try {
    const res = await fetch('/api/app/latest-release', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !data.ok || !isValidReleaseMetadata(data.release)) return null;
    return data.release;
  } catch {
    return null;
  }
}

export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  if (isNativeAndroid) {
    try {
      const info = await ConanUpdaterPlugin.getAppInfo();
      if (info && info.packageName === ANDROID_PACKAGE_ID && info.versionCode >= 1) {
        return {
          packageName: info.packageName,
          versionName: info.versionName || DEFAULT_APP_VERSION_NAME,
          versionCode: info.versionCode,
          signingCertSha256: (info.signingCertSha256 || '').toLowerCase(),
          isNativeAndroid: true,
        };
      }
    } catch {
      // Fallback to compiled web baseline if native plugin isn't present in an older APK shell
    }
  }
  return {
    packageName: ANDROID_PACKAGE_ID,
    versionName: DEFAULT_APP_VERSION_NAME,
    versionCode: DEFAULT_APP_VERSION_CODE,
    signingCertSha256: '',
    isNativeAndroid,
  };
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function hasApkZipHeader(bytes: Uint8Array): boolean {
  // Valid APK files are ZIP archives starting with PK\x03\x04
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export interface VerifiedApkDownloadResult {
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  checksumVerified: boolean;
  viaNativeInstaller: boolean;
}

export async function downloadAndVerifyApk(params: {
  release: AndroidReleaseMetadata;
  signal?: AbortSignal;
  useNativeInstaller?: boolean;
  onProgress?: (event: {
    phase: 'downloading' | 'verifying' | 'installing';
    percent: number;
    receivedBytes: number;
    totalBytes: number;
    message: string;
  }) => void;
}): Promise<VerifiedApkDownloadResult> {
  const { release, signal, onProgress, useNativeInstaller = false } = params;

  if (!release.apkAvailable || !release.downloadEndpoint) {
    throw new Error('No verified signed APK file is currently published for download.');
  }

  const absoluteDownloadUrl = release.downloadEndpoint.startsWith('http')
    ? release.downloadEndpoint
    : `${window.location.origin}${release.downloadEndpoint}`;

  if (!/^https:\/\//i.test(absoluteDownloadUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(absoluteDownloadUrl)) {
    throw new Error('Refused insecure APK download URL. HTTPS is required.');
  }

  // Path A: Native Android app updater — downloads to cache, checks SHA-256 + signing cert, opens system installer
  if (useNativeInstaller && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    let listener: PluginListenerHandle | null = null;
    try {
      listener = await ConanUpdaterPlugin.addListener('downloadProgress', (evt) => {
        onProgress?.({
          phase: evt.phase === 'error' ? 'verifying' : evt.phase,
          percent: Math.max(0, Math.min(100, evt.percent)),
          receivedBytes: evt.receivedBytes,
          totalBytes: evt.totalBytes,
          message:
            evt.message ||
            (evt.phase === 'verifying'
              ? 'Verifying SHA-256 checksum and signing certificate...'
              : evt.phase === 'installing'
                ? 'Opening Android system installer...'
                : 'Downloading CONAN AI update...'),
        });
      });

      const res = await ConanUpdaterPlugin.downloadAndInstallUpdate({
        url: absoluteDownloadUrl,
        fileName: release.apkFileName,
        expectedSha256: release.sha256.toLowerCase(),
        expectedSizeBytes: release.fileSizeBytes,
        expectedSigningCertSha256: release.signingCertSha256 || undefined,
      });

      if (!res.ok) {
        throw new Error('Update could not be launched in the Android installer.');
      }

      return {
        fileName: release.apkFileName,
        fileSizeBytes: release.fileSizeBytes,
        sha256: release.sha256.toLowerCase(),
        checksumVerified: true,
        viaNativeInstaller: true,
      };
    } finally {
      if (listener) {
        await listener.remove().catch(() => undefined);
      }
    }
  }

  // Path B: Browser / Website binary download — real streaming progress + ZIP magic bytes + size + SHA-256 check
  onProgress?.({
    phase: 'downloading',
    percent: 2,
    receivedBytes: 0,
    totalBytes: release.fileSizeBytes,
    message: 'Connecting to secure release server...',
  });

  const response = await fetch(absoluteDownloadUrl, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => null);
    throw new Error(
      errJson?.error || `APK download failed (HTTP ${response.status}). Please retry.`,
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error('Server did not return a valid Android APK file. Download blocked for safety.');
  }

  const headerLength = Number(response.headers.get('content-length') || '0');
  const expectedTotal = headerLength > 0 ? headerLength : release.fileSizeBytes;
  const reader = response.body?.getReader();

  let fullBuffer: ArrayBuffer;

  if (!reader) {
    fullBuffer = await response.arrayBuffer();
    onProgress?.({
      phase: 'verifying',
      percent: 94,
      receivedBytes: fullBuffer.byteLength,
      totalBytes: expectedTotal,
      message: 'Verifying APK integrity and SHA-256 checksum...',
    });
  } else {
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const pct =
          expectedTotal > 0 ? Math.min(92, Math.round((received / expectedTotal) * 92)) : 50;
        onProgress?.({
          phase: 'downloading',
          percent: pct,
          receivedBytes: received,
          totalBytes: expectedTotal,
          message: `Downloading ${release.apkFileName}...`,
        });
      }
    }

    const merged = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    fullBuffer = merged.buffer;
  }

  onProgress?.({
    phase: 'verifying',
    percent: 96,
    receivedBytes: fullBuffer.byteLength,
    totalBytes: release.fileSizeBytes,
    message: 'Verifying file size, APK format, and SHA-256 checksum...',
  });

  if (!hasApkZipHeader(new Uint8Array(fullBuffer))) {
    throw new Error('Downloaded file is not a valid Android APK archive. Save blocked for safety.');
  }

  if (release.fileSizeBytes > 0 && fullBuffer.byteLength !== release.fileSizeBytes) {
    throw new Error(
      `File size mismatch (received ${formatApkBytes(fullBuffer.byteLength)}, expected ${formatApkBytes(release.fileSizeBytes)}). Please retry the download.`,
    );
  }

  const actualSha = await sha256Hex(fullBuffer);
  if (release.sha256 && actualSha.toLowerCase() !== release.sha256.toLowerCase()) {
    throw new Error(
      'SHA-256 checksum verification failed! The downloaded file was discarded for your safety. Please retry.',
    );
  }

  // Trigger real browser file save into Android Downloads / My Files
  const blob = new Blob([fullBuffer], { type: 'application/vnd.android.package-archive' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = release.apkFileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15_000);

  onProgress?.({
    phase: 'installing',
    percent: 100,
    receivedBytes: fullBuffer.byteLength,
    totalBytes: fullBuffer.byteLength,
    message: 'Verified & saved! Open Downloads / My Files and tap the APK to install.',
  });

  return {
    fileName: release.apkFileName,
    fileSizeBytes: fullBuffer.byteLength,
    sha256: actualSha,
    checksumVerified: true,
    viaNativeInstaller: false,
  };
}

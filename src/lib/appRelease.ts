import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroidApp } from './platform';

export const ANDROID_PACKAGE_ID = 'in.co.conanstudy.app';
export const DEFAULT_APP_VERSION_NAME = '1.1.1';
export const DEFAULT_APP_VERSION_CODE = 3;

const DEFAULT_PACKAGE_NAME = ANDROID_PACKAGE_ID;
const DEFAULT_VERSION_NAME = DEFAULT_APP_VERSION_NAME;
const DEFAULT_VERSION_CODE = DEFAULT_APP_VERSION_CODE;
const APK_FILENAME_RE = /^CONAN-AI-v\d+\.\d+\.\d+(?:-[a-zA-Z0-9._-]+)?\.apk$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

export interface AppReleaseInfo {
  packageName: string;
  versionName: string;
  versionCode: number;
  apkAvailable: boolean;
  apkUrl: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  mandatory: boolean;
  releaseNotes: string[];
  buildDate?: string;
}

export type AndroidReleaseMetadata = AppReleaseInfo;

export interface InstalledAppInfo {
  packageName: string;
  versionName: string;
  versionCode: number;
  signingCertSha256: string;
  isNativeAndroid: boolean;
}

export interface ApkDownloadProgress {
  phase: 'downloading' | 'verifying' | 'installing' | 'done';
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  message: string;
}

export interface DownloadAndVerifyApkOptions {
  release: AppReleaseInfo;
  useNativeInstaller?: boolean;
  onProgress?: (event: ApkDownloadProgress) => void;
  signal?: AbortSignal;
}

export interface DownloadAndVerifyApkResult {
  viaNativeInstaller: boolean;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
}

interface ConanUpdaterNativePlugin {
  getAppInfo(): Promise<{
    packageName?: string;
    versionName?: string;
    versionCode?: number;
    signingCertSha256?: string;
  }>;
  downloadAndInstallUpdate(options: {
    url: string;
    fileName: string;
    expectedSha256: string;
    expectedSizeBytes: number;
    expectedSigningCertSha256?: string;
  }): Promise<{ ok: boolean; status?: string }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (payload: Partial<ApkDownloadProgress>) => void,
  ): Promise<PluginListenerHandle>;
}

const ConanUpdater = registerPlugin<ConanUpdaterNativePlugin>('ConanUpdater');

export function formatApkBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  const nativeAndroid = isNativeAndroidApp();
  if (nativeAndroid) {
    try {
      const info = await ConanUpdater.getAppInfo();
      return {
        packageName: info.packageName || DEFAULT_PACKAGE_NAME,
        versionName: info.versionName || DEFAULT_VERSION_NAME,
        versionCode:
          typeof info.versionCode === 'number' && Number.isFinite(info.versionCode)
            ? info.versionCode
            : DEFAULT_VERSION_CODE,
        signingCertSha256: (info.signingCertSha256 || '').toLowerCase(),
        isNativeAndroid: true,
      };
    } catch {
      // Fall through to build metadata defaults if plugin unavailable
    }
  }
  return {
    packageName: DEFAULT_PACKAGE_NAME,
    versionName: DEFAULT_VERSION_NAME,
    versionCode: DEFAULT_VERSION_CODE,
    signingCertSha256: '',
    isNativeAndroid: nativeAndroid,
  };
}

function normalizeReleaseMetadata(raw: unknown): AppReleaseInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const versionName = typeof obj.versionName === 'string' ? obj.versionName.trim() : '';
  const versionCode = Number(obj.versionCode);
  if (!versionName || !Number.isFinite(versionCode) || versionCode <= 0) return null;

  const apkUrl =
    typeof obj.apkUrl === 'string'
      ? obj.apkUrl.trim()
      : typeof obj.downloadUrl === 'string'
        ? obj.downloadUrl.trim()
        : '';
  const rawFileName =
    typeof obj.apkFileName === 'string'
      ? obj.apkFileName.trim()
      : typeof obj.fileName === 'string'
        ? obj.fileName.trim()
        : `CONAN-AI-v${versionName}.apk`;
  const sha256 = typeof obj.sha256 === 'string' ? obj.sha256.trim().toLowerCase() : '';
  const fileSizeBytes = Number(obj.fileSizeBytes || 0);
  const signingCertSha256 =
    typeof obj.signingCertSha256 === 'string' ? obj.signingCertSha256.trim().toLowerCase() : '';
  const notes = Array.isArray(obj.releaseNotes)
    ? obj.releaseNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    : [];

  const hasValidApk =
    apkUrl.toLowerCase().startsWith('https://') &&
    APK_FILENAME_RE.test(rawFileName) &&
    SHA256_RE.test(sha256) &&
    Number.isFinite(fileSizeBytes) &&
    fileSizeBytes > 0;

  return {
    packageName:
      typeof obj.packageName === 'string' && obj.packageName.trim()
        ? obj.packageName.trim()
        : DEFAULT_PACKAGE_NAME,
    versionName,
    versionCode,
    apkAvailable: obj.apkAvailable === false ? false : hasValidApk,
    apkUrl,
    fileName: rawFileName,
    fileSizeBytes: Number.isFinite(fileSizeBytes) && fileSizeBytes > 0 ? fileSizeBytes : 0,
    sha256,
    signingCertSha256,
    mandatory: Boolean(obj.mandatory),
    releaseNotes:
      notes.length > 0
        ? notes
        : ['Performance improvements and stability fixes for CONAN AI.'],
    buildDate: typeof obj.buildDate === 'string' ? obj.buildDate : undefined,
  };
}

export async function fetchLatestAppRelease(signal?: AbortSignal): Promise<AppReleaseInfo | null> {
  const configuredUrl =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_APP_RELEASE_URL === 'string' &&
    import.meta.env.VITE_APP_RELEASE_URL.trim()
      ? import.meta.env.VITE_APP_RELEASE_URL.trim()
      : '/release-metadata.json';

  try {
    const res = await fetch(configuredUrl, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json') && !ct.includes('+json')) {
      // Avoid parsing SPA HTML fallback as JSON when release-metadata.json is not deployed
      return null;
    }
    const data: unknown = await res.json();
    return normalizeReleaseMetadata(data);
  } catch {
    return null;
  }
}

export const fetchLatestAndroidRelease = fetchLatestAppRelease;

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function downloadAndVerifyApk({
  release,
  useNativeInstaller = false,
  onProgress,
  signal,
}: DownloadAndVerifyApkOptions): Promise<DownloadAndVerifyApkResult> {
  if (!release.apkUrl.toLowerCase().startsWith('https://')) {
    throw new Error('Refused insecure update URL. HTTPS is required.');
  }
  if (!APK_FILENAME_RE.test(release.fileName)) {
    throw new Error('Invalid APK filename metadata.');
  }
  if (!SHA256_RE.test(release.sha256)) {
    throw new Error('Missing or invalid SHA-256 checksum metadata.');
  }
  if (!Number.isFinite(release.fileSizeBytes) || release.fileSizeBytes <= 0) {
    throw new Error('Missing or invalid expected APK file size.');
  }

  if (useNativeInstaller && isNativeAndroidApp()) {
    let listener: PluginListenerHandle | null = null;
    try {
      listener = await ConanUpdater.addListener('downloadProgress', (payload) => {
        onProgress?.({
          phase: payload.phase || 'downloading',
          receivedBytes: Number(payload.receivedBytes || 0),
          totalBytes: Number(payload.totalBytes || release.fileSizeBytes),
          percent: Math.min(100, Math.max(0, Math.round(Number(payload.percent || 0)))),
          message: payload.message || 'Downloading CONAN AI update...',
        });
      });

      await ConanUpdater.downloadAndInstallUpdate({
        url: release.apkUrl,
        fileName: release.fileName,
        expectedSha256: release.sha256.toLowerCase(),
        expectedSizeBytes: Math.round(release.fileSizeBytes),
        expectedSigningCertSha256: release.signingCertSha256 || '',
      });

      onProgress?.({
        phase: 'done',
        receivedBytes: release.fileSizeBytes,
        totalBytes: release.fileSizeBytes,
        percent: 100,
        message: 'Verified! Confirm update in Android installer.',
      });

      return {
        viaNativeInstaller: true,
        fileName: release.fileName,
        fileSizeBytes: release.fileSizeBytes,
        sha256: release.sha256.toLowerCase(),
      };
    } finally {
      if (listener) {
        await listener.remove().catch(() => {});
      }
    }
  }

  // Web browser download with streaming progress + SHA-256 verification
  const res = await fetch(release.apkUrl, { method: 'GET', signal });
  if (!res.ok) {
    throw new Error(`Update download failed (HTTP ${res.status}). Please retry.`);
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json')) {
    throw new Error('Update server did not return a valid Android APK binary.');
  }

  const contentLength = Number(res.headers.get('content-length') || 0);
  const totalBytes = contentLength > 0 ? contentLength : release.fileSizeBytes;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let receivedBytes = 0;

  if (res.body) {
    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const copy = new Uint8Array(value.byteLength);
        copy.set(value);
        chunks.push(copy);
        receivedBytes += value.byteLength;
        const pct = totalBytes > 0 ? Math.min(92, Math.round((receivedBytes * 92) / totalBytes)) : 50;
        onProgress?.({
          phase: 'downloading',
          receivedBytes,
          totalBytes,
          percent: pct,
          message: 'Downloading CONAN AI update...',
        });
      }
    }
  } else {
    const ab = await res.arrayBuffer();
    const copy = new Uint8Array(ab);
    chunks.push(copy);
    receivedBytes = copy.byteLength;
  }

  onProgress?.({
    phase: 'verifying',
    receivedBytes,
    totalBytes: release.fileSizeBytes,
    percent: 96,
    message: 'Verifying file size & SHA-256 checksum...',
  });

  if (receivedBytes !== release.fileSizeBytes) {
    throw new Error('Downloaded APK size mismatch. Update discarded for safety.');
  }

  const blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const actualSha256 = bufferToHex(digest);
  if (actualSha256.toLowerCase() !== release.sha256.toLowerCase()) {
    throw new Error('SHA-256 checksum verification failed. Update discarded for safety.');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = release.fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);
  }

  onProgress?.({
    phase: 'done',
    receivedBytes,
    totalBytes: release.fileSizeBytes,
    percent: 100,
    message: `${release.fileName} saved & verified in Downloads.`,
  });

  return {
    viaNativeInstaller: false,
    fileName: release.fileName,
    fileSizeBytes: receivedBytes,
    sha256: actualSha256.toLowerCase(),
  };
}

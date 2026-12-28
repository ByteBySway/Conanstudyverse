import { auth } from './firebaseClient';
import { isNativeAndroidApp } from './platform';
import type { ExportedMediaFile, MediaStudioCapabilities } from '../types/mediaStudio';

const DEFAULT_CAPABILITIES: MediaStudioCapabilities = {
  ok: false,
  studyPosterReady: true,
  aiImageConfigured: false,
  aiImageReason:
    'Photorealistic AI image generation requires a billing-enabled Gemini API key. Study Poster PNGs are available now.',
  explainerMp4Ready: true,
  explainerEngine: 'FFmpeg H.264/AAC + Skia Canvas',
  higgsfieldConfigured: false,
  aiVideoConfigured: false,
  aiVideoProvider: null,
  aiVideoReason:
    'Text-to-video AI styles require a configured video provider. Explainer MP4 video rendering is available now.',
  supportedImageAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
  supportedVideoAspectRatios: ['16:9', '9:16'],
  supportedVideoDurations: [5, 8, 10, 15],
};

function sanitizeSlug(rawName: string, fallback = 'conan-image'): string {
  const cleaned = rawName
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export async function fetchMediaStudioCapabilities(): Promise<MediaStudioCapabilities> {
  try {
    const res = await fetch('/api/conan/media/capabilities', { cache: 'no-store' });
    if (!res.ok) return DEFAULT_CAPABILITIES;
    const data = (await res.json()) as Partial<MediaStudioCapabilities>;
    return {
      ...DEFAULT_CAPABILITIES,
      ...data,
      ok: Boolean(data.ok),
    };
  } catch {
    return DEFAULT_CAPABILITIES;
  }
}

export interface DownloadResult {
  ok: boolean;
  fileName: string;
  viaNativeManager?: boolean;
  error?: string;
}

/**
 * Saves a PNG/JPEG/WebP data URL reliably across both desktop/mobile browsers
 * and the native Android Capacitor WebView (where data:/blob: downloads are blocked
 * by Android DownloadManager — we stage them briefly over HTTPS on our API).
 */
export async function downloadDataUrlImage(
  dataUrl: string,
  title: string,
): Promise<DownloadResult> {
  const extMatch = dataUrl.match(/^data:image\/(png|jpeg|webp);/i);
  const ext = extMatch ? (extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase()) : 'png';
  const fileName = `${sanitizeSlug(title, 'conan-study-poster')}.${ext}`;

  if (isNativeAndroidApp()) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const user = auth.currentUser;
      if (user) {
        try {
          const token = await user.getIdToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch {
          // guest export allowed with rate limit
        }
      }
      const res = await fetch('/api/conan/media/export-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({ dataUrl, fileName }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ExportedMediaFile> & {
        error?: string;
      };
      if (!res.ok || !data.ok || !data.downloadUrl) {
        return {
          ok: false,
          fileName,
          error: data.error || 'Could not prepare image for Android download.',
        };
      }
      const absoluteDownloadUrl = new URL(data.downloadUrl, window.location.origin).href;
      const a = document.createElement('a');
      a.href = absoluteDownloadUrl;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, fileName: data.fileName || fileName, viaNativeManager: true };
    } catch {
      return {
        ok: false,
        fileName,
        error: 'Network error while preparing image download.',
      };
    }
  }

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, fileName };
  } catch {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, fileName };
    } catch {
      return { ok: false, fileName, error: 'Could not save image on this device.' };
    }
  }
}

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage';
import { auth, storage } from '../lib/firebase';
import { compressCircleImage } from '../lib/studyCircleApi';

export type ImageUploadStatus = 'idle' | 'validating' | 'uploading' | 'success' | 'error';

export type ImageUploadSection = 'posts' | 'doubts' | 'library' | 'groups' | 'avatars';

export interface ImageUploadResult {
  url: string;
  storagePath: string;
  fileName: string;
  sizeBytes: number;
  sizeLabel: string;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  source: 'firebase_storage' | 'server_media';
}

export interface ImageUploadProps {
  section?: ImageUploadSection;
  /** Maximum final persisted file size in MB (default 4 MB to match Firebase Storage rules). */
  maxSizeMB?: number;
  /** Maximum raw file size allowed before client-side compression in MB (default 15 MB). */
  maxRawSizeMB?: number;
  /** Compress and resize images safely on-device via canvas before uploading (default true). */
  compressBeforeUpload?: boolean;
  /** Disable file picking and controls while parent form is submitting. */
  disabled?: boolean;
  /**
   * Optional fallback to `/api/study-circle/media/upload` ONLY if the configured
   * Firebase Storage bucket returns 404 / bucket-not-found. Default false.
   */
  enableServerFallback?: boolean;
  /** Reset key — increment or change to clear internal component state cleanly. */
  resetKey?: string | number;
  label?: string;
  helperText?: string;
  className?: string;
  onUploadStart?: () => void;
  onUploadSuccess?: (result: ImageUploadResult) => void;
  onUploadError?: (message: string) => void;
  onRemove?: () => void;
  onRequireAuth?: () => void;
  onStateChange?: (state: {
    status: ImageUploadStatus;
    progress: number;
    error: string | null;
  }) => void;
}

const ALLOWED_MIME_MAP: Record<string, 'image/jpeg' | 'image/png' | 'image/webp'> = {
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/x-png': 'image/png',
  'image/webp': 'image/webp',
};

const ALLOWED_EXT_MAP: Record<string, 'image/jpeg' | 'image/png' | 'image/webp'> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const STALL_TIMEOUT_MS = 25_000;
let cachedStorageBucketReady: boolean | null = null;

async function isFirebaseStorageBucketReady(): Promise<boolean> {
  if (cachedStorageBucketReady !== null) return cachedStorageBucketReady;
  const bucket = storage.app.options.storageBucket;
  if (!bucket) {
    cachedStorageBucketReady = false;
    return false;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1800);
  try {
    const resp = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?prefix=study_circle/&maxResults=1`,
      { signal: controller.signal },
    );
    if (resp.status === 404) {
      const txt = (await resp.text().catch(() => '')).toLowerCase();
      if (txt.includes('not found') || txt.includes('does not exist')) {
        cachedStorageBucketReady = false;
        return false;
      }
    }
    if (resp.status === 200 || resp.status === 401 || resp.status === 403) {
      cachedStorageBucketReady = true;
      return true;
    }
    return true;
  } catch {
    return true;
  } finally {
    window.clearTimeout(timer);
  }
}

function formatBytesLabel(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

function generateSecureHex(lengthBytes = 6): string {
  try {
    const arr = new Uint8Array(lengthBytes);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return Math.random().toString(16).slice(2, 2 + lengthBytes * 2);
  }
}

async function inspectMagicImageMime(
  file: File,
): Promise<'image/jpeg' | 'image/png' | 'image/webp' | null> {
  try {
    const buf = await file.slice(0, 12).arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return 'image/png';
    }
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  } catch {
    return null;
  }
  return null;
}

function isBucketMissingError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const serverResponse =
    typeof err === 'object' && err !== null && 'serverResponse' in err
      ? String((err as { serverResponse?: unknown }).serverResponse || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    code.includes('bucket-not-found') ||
    code.includes('object-not-found') ||
    serverResponse.includes('404') ||
    serverResponse.includes('not found') ||
    serverResponse.includes('bucket does not exist') ||
    msg.includes('bucket does not exist') ||
    msg.includes('404') ||
    (code === 'storage/unknown' && (serverResponse.includes('not found') || msg.includes('not found')))
  );
}

function mapFirebaseStorageError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lowerMsg = msg.toLowerCase();

  if (isBucketMissingError(err)) {
    return 'Firebase Storage bucket is unavailable or not yet enabled (404). Please enable Storage in Firebase Console and tap Retry.';
  }
  if (code.includes('unauthorized') || lowerMsg.includes('permission')) {
    return 'Permission denied by Firebase Storage rules. Sign in and confirm your image is JPG, PNG, or WEBP (≤ 4 MB).';
  }
  if (code.includes('unauthenticated')) {
    return 'Your sign-in session expired. Please sign in again before uploading.';
  }
  if (code.includes('quota-exceeded')) {
    return 'Firebase Storage quota has been exceeded. Please try again later.';
  }
  if (code.includes('canceled')) {
    return 'Upload was cancelled. Tap Retry or choose another photo.';
  }
  if (
    code.includes('retry-limit-exceeded') ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('offline')
  ) {
    return 'Network connection interrupted during upload. Check your internet and tap Retry.';
  }
  return msg || 'Image upload failed. Please check your connection and try again.';
}

export const ImageUpload: React.FC<ImageUploadProps> = ({
  section = 'posts',
  maxSizeMB = 4,
  maxRawSizeMB = 15,
  compressBeforeUpload = true,
  disabled = false,
  enableServerFallback = false,
  resetKey,
  label = 'Select Photo (Gallery / Computer)',
  helperText,
  className = '',
  onUploadStart,
  onUploadSuccess,
  onUploadError,
  onRemove,
  onRequireAuth,
  onStateChange,
}) => {
  const inputId = useId();
  const maxFinalBytes = Math.max(1, maxSizeMB) * 1024 * 1024;
  const maxRawBytes = Math.max(maxSizeMB, maxRawSizeMB) * 1024 * 1024;

  const [status, setStatus] = useState<ImageUploadStatus>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [bytesTransferred, setBytesTransferred] = useState<number>(0);
  const [totalBytes, setTotalBytes] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOfflineError, setIsOfflineError] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [validatedMime, setValidatedMime] = useState<'image/jpeg' | 'image/png' | 'image/webp'>(
    'image/jpeg',
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedResult, setUploadedResult] = useState<ImageUploadResult | null>(null);

  const activeTaskRef = useRef<UploadTask | null>(null);
  const activeXhrRef = useRef<XMLHttpRequest | null>(null);
  const uploadRunIdRef = useRef<number>(0);
  const previewUrlRef = useRef<string | null>(null);

  const emitState = useCallback(
    (nextStatus: ImageUploadStatus, nextProgress: number, nextError: string | null) => {
      onStateChange?.({ status: nextStatus, progress: nextProgress, error: nextError });
    },
    [onStateChange],
  );

  const updatePreviewUrl = useCallback((nextUrl: string | null) => {
    if (previewUrlRef.current && previewUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  const cancelInFlight = useCallback(() => {
    uploadRunIdRef.current += 1;
    if (activeTaskRef.current) {
      try {
        activeTaskRef.current.cancel();
      } catch {
        // Ignore cancellation race
      }
      activeTaskRef.current = null;
    }
    if (activeXhrRef.current) {
      try {
        activeXhrRef.current.abort();
      } catch {
        // Ignore abort race
      }
      activeXhrRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelInFlight();
      if (previewUrlRef.current && previewUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, [cancelInFlight]);

  useEffect(() => {
    if (resetKey === undefined) return;
    cancelInFlight();
    setStatus('idle');
    setProgress(0);
    setBytesTransferred(0);
    setTotalBytes(0);
    setErrorMsg(null);
    setIsOfflineError(false);
    setPendingFile(null);
    setUploadedResult(null);
    updatePreviewUrl(null);
    emitState('idle', 0, null);
  }, [resetKey, cancelInFlight, updatePreviewUrl, emitState]);

  const uploadViaServerEndpoint = useCallback(
    async (
      file: File,
      contentType: 'image/jpeg' | 'image/png' | 'image/webp',
      runId: number,
    ): Promise<ImageUploadResult> => {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Please sign in before uploading photos.');
      }
      const idToken = await user.getIdToken();
      const buffer = await file.arrayBuffer();

      return new Promise<ImageUploadResult>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        activeXhrRef.current = xhr;
        xhr.open('POST', '/api/study-circle/media/upload', true);
        xhr.timeout = STALL_TIMEOUT_MS;
        xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.setRequestHeader('x-media-section', section);
        xhr.setRequestHeader('x-media-type', 'image');
        xhr.setRequestHeader('x-media-name', encodeURIComponent(file.name || 'image.jpg'));

        xhr.upload.onprogress = (ev) => {
          if (uploadRunIdRef.current !== runId) return;
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
            setProgress(pct);
            setBytesTransferred(ev.loaded);
            setTotalBytes(ev.total);
            emitState('uploading', pct, null);
          }
        };

        xhr.onload = () => {
          activeXhrRef.current = null;
          if (uploadRunIdRef.current !== runId) return;
          try {
            const payload = JSON.parse(xhr.responseText || '{}') as {
              ok?: boolean;
              error?: string;
              url?: string;
              fileName?: string;
              sizeBytes?: number;
            };
            if (xhr.status >= 200 && xhr.status < 300 && payload.ok && payload.url) {
              const size = payload.sizeBytes || file.size;
              resolve({
                url: payload.url,
                storagePath: '',
                fileName: (payload.fileName || file.name).slice(0, 160),
                sizeBytes: size,
                sizeLabel: formatBytesLabel(size),
                contentType,
                source: 'server_media',
              });
              return;
            }
            reject(new Error(payload.error || `Upload failed (${xhr.status}). Please retry.`));
          } catch {
            reject(
              new Error(
                xhr.status === 404
                  ? 'Upload endpoint unavailable (404). Please retry or contact support.'
                  : `Upload failed with server status ${xhr.status}. Please retry.`,
              ),
            );
          }
        };

        xhr.onerror = () => {
          activeXhrRef.current = null;
          reject(new Error('Network error during upload. Check your connection and tap Retry.'));
        };
        xhr.ontimeout = () => {
          activeXhrRef.current = null;
          reject(new Error('Upload timed out due to slow network. Check connection and tap Retry.'));
        };
        xhr.onabort = () => {
          activeXhrRef.current = null;
          reject(new Error('Upload was cancelled.'));
        };

        xhr.send(buffer);
      });
    },
    [section, emitState],
  );

  const executeUpload = useCallback(
    async (
      preparedFile: File,
      contentType: 'image/jpeg' | 'image/png' | 'image/webp',
      runId: number,
    ) => {
      const user = auth.currentUser;
      if (!user) {
        const authErr = 'Please sign in before uploading photos.';
        setStatus('error');
        setErrorMsg(authErr);
        setIsOfflineError(false);
        emitState('error', 0, authErr);
        onRequireAuth?.();
        onUploadError?.(authErr);
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offlineMsg = 'You are offline. Reconnect to the internet and tap Retry.';
        setStatus('error');
        setIsOfflineError(true);
        setErrorMsg(offlineMsg);
        emitState('error', 0, offlineMsg);
        onUploadError?.(offlineMsg);
        return;
      }

      setStatus('uploading');
      setProgress(2);
      setBytesTransferred(0);
      setTotalBytes(preparedFile.size);
      setErrorMsg(null);
      setIsOfflineError(false);
      emitState('uploading', 2, null);

      const bucketReady = await isFirebaseStorageBucketReady();
      if (uploadRunIdRef.current !== runId) return;

      if (!bucketReady) {
        if (enableServerFallback) {
          try {
            const fallbackResult = await uploadViaServerEndpoint(preparedFile, contentType, runId);
            if (uploadRunIdRef.current !== runId) return;
            setUploadedResult(fallbackResult);
            setProgress(100);
            setBytesTransferred(preparedFile.size);
            setTotalBytes(preparedFile.size);
            setStatus('success');
            setErrorMsg(null);
            emitState('success', 100, null);
            onUploadSuccess?.(fallbackResult);
            return;
          } catch (fallbackErr) {
            if (uploadRunIdRef.current !== runId) return;
            const fallbackMsg =
              fallbackErr instanceof Error
                ? fallbackErr.message
                : 'Upload failed. Please check your connection and tap Retry.';
            setStatus('error');
            setIsOfflineError(
              fallbackMsg.toLowerCase().includes('offline') ||
                fallbackMsg.toLowerCase().includes('network'),
            );
            setErrorMsg(fallbackMsg);
            emitState('error', 0, fallbackMsg);
            onUploadError?.(fallbackMsg);
            return;
          }
        }
        const bucketErr =
          'Firebase Storage bucket is unavailable or not yet enabled (404). Please enable Storage in Firebase Console and tap Retry.';
        setStatus('error');
        setIsOfflineError(false);
        setErrorMsg(bucketErr);
        emitState('error', 0, bucketErr);
        onUploadError?.(bucketErr);
        return;
      }

      // Prevent Firebase Storage SDK from retrying for its default 10 minutes on transient errors
      storage.maxUploadRetryTime = 15_000;
      storage.maxOperationRetryTime = 10_000;

      const cleanBase = preparedFile.name
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/^\.+/, '')
        .slice(0, 84);
      const storagePath = `study_circle/${user.uid}/${section}/${Date.now()}_${generateSecureHex(5)}_${cleanBase || 'photo.jpg'}`;
      const fileRef = storageRef(storage, storagePath);

      try {
        const url = await new Promise<string>((resolve, reject) => {
          const task = uploadBytesResumable(fileRef, preparedFile, {
            contentType,
            customMetadata: {
              uploadedBy: user.uid,
              section,
            },
          });
          activeTaskRef.current = task;

          let lastTransferred = -1;
          let stallTimer = window.setTimeout(() => {
            try {
              task.cancel();
            } catch {
              // Ignore cancel error
            }
            reject(new Error('Upload timed out due to network interruption. Tap Retry to continue.'));
          }, STALL_TIMEOUT_MS);

          const resetStallTimer = () => {
            window.clearTimeout(stallTimer);
            stallTimer = window.setTimeout(() => {
              try {
                task.cancel();
              } catch {
                // Ignore cancel error
              }
              reject(
                new Error('Upload stalled on slow network. Check your connection and tap Retry.'),
              );
            }, STALL_TIMEOUT_MS);
          };

          const handleOffline = () => {
            window.clearTimeout(stallTimer);
            try {
              task.cancel();
            } catch {
              // Ignore cancel error
            }
            reject(new Error('Internet connection lost during upload. Reconnect and tap Retry.'));
          };

          window.addEventListener('offline', handleOffline);

          const cleanup = () => {
            window.clearTimeout(stallTimer);
            window.removeEventListener('offline', handleOffline);
            if (activeTaskRef.current === task) {
              activeTaskRef.current = null;
            }
          };

          task.on(
            'state_changed',
            (snap) => {
              if (uploadRunIdRef.current !== runId) {
                cleanup();
                return;
              }
              if (snap.bytesTransferred > lastTransferred) {
                lastTransferred = snap.bytesTransferred;
                resetStallTimer();
              }
              if (snap.totalBytes > 0) {
                const pct = Math.min(99, Math.max(2, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
                setProgress(pct);
                setBytesTransferred(snap.bytesTransferred);
                setTotalBytes(snap.totalBytes);
                emitState('uploading', pct, null);
              }
            },
            (err) => {
              cleanup();
              reject(err);
            },
            async () => {
              cleanup();
              try {
                const downloadUrl = await getDownloadURL(fileRef);
                resolve(downloadUrl);
              } catch (urlErr) {
                reject(urlErr);
              }
            },
          );
        });

        if (uploadRunIdRef.current !== runId) return;

        const result: ImageUploadResult = {
          url,
          storagePath,
          fileName: preparedFile.name.slice(0, 160),
          sizeBytes: preparedFile.size,
          sizeLabel: formatBytesLabel(preparedFile.size),
          contentType,
          source: 'firebase_storage',
        };
        setUploadedResult(result);
        setProgress(100);
        setBytesTransferred(preparedFile.size);
        setTotalBytes(preparedFile.size);
        setStatus('success');
        setErrorMsg(null);
        emitState('success', 100, null);
        onUploadSuccess?.(result);
      } catch (err) {
        if (uploadRunIdRef.current !== runId) return;

        if (enableServerFallback && isBucketMissingError(err)) {
          try {
            const fallbackResult = await uploadViaServerEndpoint(preparedFile, contentType, runId);
            if (uploadRunIdRef.current !== runId) return;
            setUploadedResult(fallbackResult);
            setProgress(100);
            setBytesTransferred(preparedFile.size);
            setTotalBytes(preparedFile.size);
            setStatus('success');
            setErrorMsg(null);
            emitState('success', 100, null);
            onUploadSuccess?.(fallbackResult);
            return;
          } catch (fallbackErr) {
            const fallbackMsg =
              fallbackErr instanceof Error
                ? fallbackErr.message
                : 'Upload failed. Please check your connection and tap Retry.';
            setStatus('error');
            setIsOfflineError(
              fallbackMsg.toLowerCase().includes('offline') ||
                fallbackMsg.toLowerCase().includes('network'),
            );
            setErrorMsg(fallbackMsg);
            emitState('error', 0, fallbackMsg);
            onUploadError?.(fallbackMsg);
            return;
          }
        }

        const friendlyError = mapFirebaseStorageError(err);
        setStatus('error');
        setIsOfflineError(
          friendlyError.toLowerCase().includes('offline') ||
            friendlyError.toLowerCase().includes('network') ||
            friendlyError.toLowerCase().includes('internet'),
        );
        setErrorMsg(friendlyError);
        emitState('error', 0, friendlyError);
        onUploadError?.(friendlyError);
      }
    },
    [
      section,
      enableServerFallback,
      emitState,
      onRequireAuth,
      onUploadError,
      onUploadSuccess,
      uploadViaServerEndpoint,
    ],
  );

  const validateAndProcessFile = useCallback(
    async (rawFile: File) => {
      cancelInFlight();
      const runId = ++uploadRunIdRef.current;

      setErrorMsg(null);
      setIsOfflineError(false);
      setUploadedResult(null);
      setProgress(0);
      setBytesTransferred(0);
      setTotalBytes(0);
      onUploadStart?.();

      setStatus('validating');
      emitState('validating', 0, null);

      try {
        if (!rawFile || rawFile.size < 32) {
          throw new Error('Selected file is empty or unreadable. Please choose a valid image.');
        }

        const maxInputLimit = compressBeforeUpload ? maxRawBytes : maxFinalBytes;
        if (rawFile.size > maxInputLimit) {
          const pickedMb = (rawFile.size / (1024 * 1024)).toFixed(1);
          const limitMb = compressBeforeUpload ? maxRawSizeMB : maxSizeMB;
          throw new Error(
            `File "${rawFile.name}" is ${pickedMb} MB, exceeding the ${limitMb} MB limit.`,
          );
        }

        const mimeNormalized = ALLOWED_MIME_MAP[(rawFile.type || '').trim().toLowerCase()];
        const extMatch = rawFile.name.toLowerCase().match(/\.([a-z0-9]+)$/);
        const extNormalized = extMatch ? ALLOWED_EXT_MAP[extMatch[1]] : undefined;
        const magicMime = await inspectMagicImageMime(rawFile);

        if (uploadRunIdRef.current !== runId) return;

        // Require genuine image signature; reject renamed non-image/executable/SVG files
        if (!magicMime) {
          throw new Error(
            'Invalid or unsupported image file. Only genuine JPG, JPEG, PNG, or WEBP photos are allowed.',
          );
        }

        const resolvedMime = magicMime || mimeNormalized || extNormalized;
        if (!resolvedMime) {
          throw new Error(
            'Unsupported format. Please select a JPG, JPEG, PNG, or WEBP image.',
          );
        }

        let finalFile = rawFile;
        let finalMime: 'image/jpeg' | 'image/png' | 'image/webp' = resolvedMime;

        if (compressBeforeUpload) {
          finalFile = await compressCircleImage(rawFile);
          if (uploadRunIdRef.current !== runId) return;
          finalMime =
            ALLOWED_MIME_MAP[(finalFile.type || '').toLowerCase()] ||
            (await inspectMagicImageMime(finalFile)) ||
            resolvedMime;
        }

        if (finalFile.size > maxFinalBytes) {
          const finalMb = (finalFile.size / (1024 * 1024)).toFixed(1);
          throw new Error(
            `Image size (${finalMb} MB) exceeds the ${maxSizeMB} MB upload limit. Please select a smaller image.`,
          );
        }

        setPendingFile(finalFile);
        setValidatedMime(finalMime);
        updatePreviewUrl(URL.createObjectURL(finalFile));

        await executeUpload(finalFile, finalMime, runId);
      } catch (err) {
        if (uploadRunIdRef.current !== runId) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to validate this image. Please choose another JPG, PNG, or WEBP photo.';
        setPendingFile(null);
        updatePreviewUrl(null);
        setStatus('error');
        setIsOfflineError(false);
        setErrorMsg(message);
        emitState('error', 0, message);
        onUploadError?.(message);
      }
    },
    [
      cancelInFlight,
      compressBeforeUpload,
      emitState,
      executeUpload,
      maxFinalBytes,
      maxRawBytes,
      maxRawSizeMB,
      maxSizeMB,
      onUploadError,
      onUploadStart,
      updatePreviewUrl,
    ],
  );

  const handleRetry = () => {
    if (!pendingFile || disabled || status === 'uploading' || status === 'validating') return;
    cancelInFlight();
    const runId = ++uploadRunIdRef.current;
    onUploadStart?.();
    void executeUpload(pendingFile, validatedMime, runId);
  };

  const handleCancelUpload = () => {
    cancelInFlight();
    setStatus('error');
    const cancelledMsg = 'Upload cancelled. Tap Retry or pick another photo.';
    setErrorMsg(cancelledMsg);
    setProgress(0);
    emitState('error', 0, cancelledMsg);
  };

  const handleRemove = () => {
    cancelInFlight();
    if (uploadedResult?.source === 'firebase_storage' && uploadedResult.storagePath) {
      void deleteObject(storageRef(storage, uploadedResult.storagePath)).catch(() => {
        // Ignore cleanup failures if already deleted or unprovisioned
      });
    }
    setPendingFile(null);
    setUploadedResult(null);
    setStatus('idle');
    setProgress(0);
    setBytesTransferred(0);
    setTotalBytes(0);
    setErrorMsg(null);
    setIsOfflineError(false);
    updatePreviewUrl(null);
    emitState('idle', 0, null);
    onRemove?.();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (disabled || status === 'validating' || status === 'uploading') return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      void validateAndProcessFile(dropped);
    }
  };

  const isBusy = status === 'validating' || status === 'uploading';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && !isBusy) setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
      className={`space-y-3 rounded-xl border border-dashed p-3.5 transition ${
        errorMsg
          ? 'border-rose-300 bg-rose-50/40'
          : dragActive
            ? 'border-zinc-900 bg-zinc-100/80'
            : 'border-zinc-300 bg-zinc-50/70'
      } ${className}`}
    >
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-xs transition ${
            disabled || isBusy
              ? 'cursor-not-allowed opacity-60'
              : 'cursor-pointer hover:border-zinc-400 hover:bg-zinc-50'
          }`}
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin text-zinc-800" />
          ) : (
            <UploadCloud className="h-4 w-4 text-zinc-800" />
          )}
          <span>
            {status === 'validating'
              ? 'Validating photo...'
              : status === 'uploading'
                ? `Uploading (${progress}%)...`
                : pendingFile
                  ? 'Change Photo'
                  : label}
          </span>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="sr-only"
            disabled={disabled || isBusy}
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null;
              e.target.value = '';
              if (picked) {
                void validateAndProcessFile(picked);
              }
            }}
          />
        </label>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 tabular-nums">
          <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
          {helperText ||
            (pendingFile
              ? `${pendingFile.name.slice(0, 20)} · ${formatBytesLabel(pendingFile.size)}`
              : `JPG, PNG, WEBP · Max ${maxSizeMB} MB`)}
        </span>
      </div>

      {/* Preview Frame */}
      {previewUrl && (
        <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <img
            src={previewUrl}
            alt="Selected upload preview"
            className="max-h-64 w-full bg-zinc-50 object-contain"
          />

          <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/90 px-3 py-1.5 text-[11px] text-zinc-600">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium">
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <span className="truncate">{pendingFile?.name || 'image.jpg'}</span>
            </span>

            {status === 'success' && uploadedResult && (
              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Saved ({uploadedResult.sizeLabel})
              </span>
            )}
          </div>

          {!disabled && (
            <button
              type="button"
              aria-label="Remove image"
              onClick={handleRemove}
              className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white/95 text-zinc-700 shadow-sm transition hover:bg-rose-50 hover:text-rose-700"
            >
              {status === 'success' ? <Trash2 className="h-3.5 w-3.5" /> : <X className="h-4 w-4" />}
            </button>
          )}
        </div>
      )}

      {/* Determinate Progress Bar */}
      {(status === 'validating' || status === 'uploading') && (
        <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-white p-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-700 tabular-nums">
            <span>
              {status === 'validating'
                ? 'Checking file signature & optimizing...'
                : 'Uploading to storage...'}
            </span>
            <div className="flex items-center gap-2">
              {status === 'uploading' && totalBytes > 0 && (
                <span className="font-normal text-zinc-500">
                  {formatBytesLabel(bytesTransferred)} / {formatBytesLabel(totalBytes)}
                </span>
              )}
              <span>{progress}%</span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Image upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 w-full overflow-hidden rounded-full bg-zinc-200"
          >
            <div
              className="h-full rounded-full bg-zinc-900 transition-[width] duration-200 ease-out"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>

          {status === 'uploading' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCancelUpload}
                className="text-[11px] font-semibold text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline"
              >
                Cancel upload
              </button>
            </div>
          )}
        </div>
      )}

      {/* Clear Error State + Retry Control */}
      {status === 'error' && errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            {isOfflineError ? (
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <p className="font-medium leading-relaxed">{errorMsg}</p>
          </div>

          {pendingFile && !disabled && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ImageUpload;

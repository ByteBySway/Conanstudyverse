import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import {
  CIRCLE_CHAPTERS_BY_CLASS,
  computeContributorTier,
  isGoldenVerificationEligible,
  REPUTATION_POINTS,
  STARTER_STUDY_GROUPS,
} from '../data/studyCircleCatalog';
import type {
  CircleBoard,
  CircleBookmark,
  CircleChallengeSubmission,
  CircleClassLevel,
  CircleComment,
  CircleDoubt,
  CircleDoubtAnswer,
  CircleFeedSort,
  CircleFollowing,
  CircleGroup,
  CircleGroupClassLevel,
  CircleGroupMember,
  CircleGroupMessage,
  CircleLibraryItem,
  CirclePost,
  CirclePostKind,
  CircleProfile,
  CircleResourceType,
  CircleSubject,
} from '../types/studyCircle';
import type { StudentProfile } from '../types/studyverse';
import {
  dedupeInflight,
  getCachedValue,
  invalidateCacheKey,
  setCachedValue,
} from './cache';
import {
  applyStudyVerseExpPenalty,
  auth,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
  storage,
} from './firebase';
import {
  EXP_PENALTY_AMOUNT,
  moderateStudyCircleText,
  ModerationPenaltyError,
  STUDY_CIRCLE_MODERATION_EVENT,
  type ModerationWarningPayload,
} from './profanityModeration';
const CIRCLE_GROUPS_CACHE_KEY = 'sc_groups_v1';
const CIRCLE_LEADERBOARD_CACHE_KEY = 'sc_leaderboard_v1';
const CIRCLE_TTL_MS = 60 * 1000;

export function sanitizeCircleId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  return cleaned || `sc_${Date.now()}`;
}

export function formatCircleDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Recently';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function isMissingIndexError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index');
}

export async function enforceCircleModeration(
  profile: CircleProfile | null | undefined,
  fields: Array<string | undefined | null>,
): Promise<void> {
  const scan = moderateStudyCircleText(fields);
  if (!scan.isFlagged) return;

  const prevPts = Math.max(0, profile?.reputationPoints ?? 0);
  const nextPts = Math.max(0, prevPts - EXP_PENALTY_AMOUNT);
  const nextWarnings = (profile?.warningCount ?? 0) + 1;
  const nowIso = new Date().toISOString();

  if (profile?.uid && auth.currentUser?.uid === profile.uid) {
    try {
      await updateDoc(doc(db, 'circle_profiles', profile.uid), {
        reputationPoints: nextPts,
        contributorTier: computeContributorTier(nextPts),
        goldenVerified: nextPts >= 700 && Boolean(profile.goldenVerified),
        warningCount: nextWarnings,
        lastWarningAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        console.warn('Study Circle reputation penalty update deferred:', error);
      }
    }

    await applyStudyVerseExpPenalty(profile.uid, EXP_PENALTY_AMOUNT);
  }

  const maskedList = scan.maskedTerms.join(', ');
  const payload: ModerationWarningPayload = {
    maskedTerms: scan.maskedTerms,
    category: scan.category || 'Inappropriate Language',
    deductedExp: EXP_PENALTY_AMOUNT,
    newCircleExp: nextPts,
    warningCount: nextWarnings,
    message: `Warning: Inappropriate language detected (${maskedList}). -${EXP_PENALTY_AMOUNT} EXP deducted from your account. Keep Study Circle respectful for all CBSE students.`,
  };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<ModerationWarningPayload>(STUDY_CIRCLE_MODERATION_EVENT, {
        detail: payload,
      }),
    );
  }

  throw new ModerationPenaltyError(payload);
}

const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_UPLOAD_PDF_BYTES = 10 * 1024 * 1024;

let cachedFirebaseBucketExists: boolean | null = null;

export function extractCircleUiError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: string };
      if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
        return extractCircleUiError(new Error(parsed.error), fallback);
      }
    } catch {
      // Fall through to plain message formatting
    }
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'Permission check blocked this action. Please sign in again and retry.';
  }
  if (lower.includes('offline') || lower.includes('unavailable')) {
    return 'Unable to reach the server right now. Check your connection and retry.';
  }
  return trimmed;
}

function formatStorageUploadError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (code.includes('unauthorized') || msg.toLowerCase().includes('permission')) {
    return 'Storage permission denied for this file. Ensure you are signed in and the image is JPG, JPEG, PNG, or WEBP (≤ 4 MB).';
  }
  if (code.includes('unauthenticated')) {
    return 'Please sign in before uploading photos.';
  }
  if (code.includes('quota')) {
    return 'Storage quota exceeded. Please try again later or upload a smaller image.';
  }
  if (code.includes('canceled')) {
    return 'File upload was cancelled.';
  }
  if (code.includes('retry-limit-exceeded') || msg.toLowerCase().includes('timed out')) {
    return 'Upload timed out. Check your internet connection and retry with a smaller photo.';
  }
  return msg || 'Failed to upload file. Please retry with a smaller JPG, PNG, or WEBP image.';
}

async function detectBrowserImageMimeFromHeader(
  file: File,
): Promise<'image/jpeg' | 'image/png' | 'image/webp' | null> {
  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47
    ) {
      return 'image/png';
    }
    if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      header.length >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50
    ) {
      return 'image/webp';
    }
  } catch {
    // Ignore header inspection failure
  }
  return null;
}

export function validateCircleImageFile(
  file: File,
): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (!file || file.size < 32) {
    throw new Error('Selected image file is empty or unreadable. Please pick another photo.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error(
      'Image is too large (max 15 MB before compression). Please choose a smaller photo.',
    );
  }

  const mime = (file.type || '').trim().toLowerCase();
  const extMatch = file.name.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  if (mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (mime === 'image/png' || mime === 'image/x-png') return 'image/png';
  if (mime === 'image/webp') return 'image/webp';

  // Some mobile gallery pickers omit file.type or report application/octet-stream
  if (!mime || mime === 'application/octet-stream') {
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
  }

  throw new Error(
    'Unsupported image format. Please select a JPG, JPEG, PNG, or WEBP photo.',
  );
}

function renderCanvasToBlob(
  img: HTMLImageElement,
  maxDim: number,
  outputMime: 'image/jpeg' | 'image/webp' | 'image/png',
  quality: number,
): Promise<Blob | null> {
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  if (outputMime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), outputMime, quality);
  });
}

export async function compressCircleImage(file: File): Promise<File> {
  if (!file || file.size < 32) {
    throw new Error('Selected image file is empty or unreadable. Please pick another photo.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error(
      'Image is too large (max 15 MB before compression). Please choose a smaller photo.',
    );
  }

  const magicMime = await detectBrowserImageMimeFromHeader(file);
  const normalizedMime = magicMime || validateCircleImageFile(file);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const imageEl = new Image();
    const objectUrl = URL.createObjectURL(file);
    imageEl.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(imageEl);
    };
    imageEl.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'Could not read this image. Please select a valid JPG, JPEG, PNG, or WEBP photo.',
        ),
      );
    };
    imageEl.src = objectUrl;
  });

  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'photo';
  const targetMime: 'image/jpeg' | 'image/webp' =
    normalizedMime === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const targetExt = targetMime === 'image/webp' ? '.webp' : '.jpg';

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1440, quality: 0.84 },
    { maxDim: 1200, quality: 0.72 },
    { maxDim: 960, quality: 0.58 },
  ];

  for (const step of attempts) {
    const blob = await renderCanvasToBlob(img, step.maxDim, targetMime, step.quality);
    if (!blob) continue;

    // Keep original file if it is already smaller and within the 4 MB limit
    if (
      step.maxDim === 1440 &&
      file.size <= MAX_UPLOAD_IMAGE_BYTES &&
      blob.size >= file.size
    ) {
      const origExt =
        normalizedMime === 'image/png' ? '.png' : normalizedMime === 'image/webp' ? '.webp' : '.jpg';
      const normalizedName = file.name.toLowerCase().endsWith(origExt)
        ? file.name
        : `${baseName}${origExt}`;
      return new File([file], normalizedName, { type: normalizedMime });
    }

    if (blob.size <= MAX_UPLOAD_IMAGE_BYTES) {
      return new File([blob], `${baseName}${targetExt}`, { type: targetMime });
    }
  }

  throw new Error(
    'Image is still larger than 4 MB after optimization. Please select a smaller photo.',
  );
}

async function isFirebaseStorageBucketProvisioned(): Promise<boolean> {
  if (cachedFirebaseBucketExists !== null) {
    return cachedFirebaseBucketExists;
  }
  const bucket = storage.app.options.storageBucket;
  if (!bucket) {
    cachedFirebaseBucketExists = false;
    return false;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?prefix=study_circle/&maxResults=1`,
      { signal: controller.signal },
    );
    if (resp.status === 404) {
      const text = (await resp.text().catch(() => '')).toLowerCase();
      if (text.includes('not found') || text.includes('does not exist')) {
        cachedFirebaseBucketExists = false;
        return false;
      }
    }
    // 200, 401, 403 all confirm the bucket exists and Firebase Storage is active
    if (resp.status === 200 || resp.status === 401 || resp.status === 403) {
      cachedFirebaseBucketExists = true;
      return true;
    }
    return true;
  } catch {
    // Network/timeout: let uploadBytesResumable try normally
    return true;
  } finally {
    window.clearTimeout(timer);
  }
}

function isBucketMissingStorageError(err: unknown): boolean {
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

async function uploadViaExistingServerMedia(params: {
  file: File;
  section: 'posts' | 'doubts' | 'library' | 'groups' | 'avatars';
  isPdf: boolean;
  onProgress?: (percent: number) => void;
}): Promise<{ url: string; fileType: 'image' | 'pdf'; fileName: string; sizeLabel: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to upload study materials or photos.');
  }

  params.onProgress?.(25);
  const idToken = await user.getIdToken();
  const contentType = params.isPdf ? 'application/pdf' : params.file.type || 'image/jpeg';
  // Read bytes into ArrayBuffer for consistent binary transmission on Android Chrome & WebViews
  const binaryBody = await params.file.arrayBuffer();

  params.onProgress?.(55);
  const resp = await fetch('/api/study-circle/media/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': contentType,
      'x-media-section': params.section,
      'x-media-type': params.isPdf ? 'pdf' : 'image',
      'x-media-name': encodeURIComponent(params.file.name || 'studyverse_upload'),
    },
    body: binaryBody,
  });

  const respContentType = (resp.headers.get('content-type') || '').toLowerCase();
  const data = respContentType.includes('application/json')
    ? ((await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        url?: string;
        fileType?: 'image' | 'pdf';
        fileName?: string;
        sizeBytes?: number;
      })
    : {};

  if (!resp.ok || !data.ok || !data.url) {
    if (resp.status === 404 && !data.error) {
      throw new Error(
        'Photo upload service returned 404. Please refresh the page and retry your post.',
      );
    }
    throw new Error(data.error || `Upload failed (${resp.status}). Please retry.`);
  }

  params.onProgress?.(100);
  const bytes = data.sizeBytes || params.file.size;
  const kb = Math.max(1, Math.round(bytes / 1024));
  const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
  return {
    url: data.url,
    fileType: data.fileType || (params.isPdf ? 'pdf' : 'image'),
    fileName: (data.fileName || params.file.name).slice(0, 160),
    sizeLabel,
  };
}

export async function uploadCircleAttachment(params: {
  file: File;
  section: 'posts' | 'doubts' | 'library' | 'groups' | 'avatars';
  allowPdf?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<{ url: string; fileType: 'image' | 'pdf'; fileName: string; sizeLabel: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to upload study materials or photos.');
  }

  const isPdf =
    params.file.type === 'application/pdf' ||
    params.file.name.toLowerCase().endsWith('.pdf');

  let preparedFile = params.file;
  if (isPdf) {
    if (!params.allowPdf) {
      throw new Error('Only JPG, JPEG, PNG, or WEBP photos are supported here.');
    }
    if (preparedFile.size < 32) {
      throw new Error('Selected PDF file is empty.');
    }
    if (preparedFile.size > MAX_UPLOAD_PDF_BYTES) {
      throw new Error('PDF file exceeds the 10 MB limit.');
    }
  } else {
    preparedFile = await compressCircleImage(params.file);
    if (preparedFile.size > MAX_UPLOAD_IMAGE_BYTES) {
      throw new Error('Compressed image still exceeds 4 MB. Please pick a smaller photo.');
    }
  }

  const cleanName = preparedFile.name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 96);
  const path = `study_circle/${user.uid}/${params.section}/${Date.now()}_${cleanName}`;
  const kb = Math.max(1, Math.round(preparedFile.size / 1024));
  const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;

  const bucketProvisioned = await isFirebaseStorageBucketProvisioned();
  if (!bucketProvisioned) {
    return uploadViaExistingServerMedia({
      file: preparedFile,
      section: params.section,
      isPdf,
      onProgress: params.onProgress,
    });
  }

  const fileRef = storageRef(storage, path);
  try {
    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(fileRef, preparedFile, {
        contentType: isPdf ? 'application/pdf' : preparedFile.type || 'image/jpeg',
      });
      const stallTimer = window.setTimeout(() => {
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        reject(new Error('Upload timed out. Please check your connection and try again.'));
      }, 20000);

      task.on(
        'state_changed',
        (snap) => {
          if (params.onProgress && snap.totalBytes > 0) {
            params.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => {
          window.clearTimeout(stallTimer);
          reject(err);
        },
        () => {
          window.clearTimeout(stallTimer);
          resolve();
        },
      );
    });
    const url = await getDownloadURL(fileRef);
    return {
      url,
      fileType: isPdf ? 'pdf' : 'image',
      fileName: preparedFile.name.slice(0, 160),
      sizeLabel,
    };
  } catch (err) {
    if (isBucketMissingStorageError(err)) {
      cachedFirebaseBucketExists = false;
      return uploadViaExistingServerMedia({
        file: preparedFile,
        section: params.section,
        isPdf,
        onProgress: params.onProgress,
      });
    }
    throw new Error(formatStorageUploadError(err));
  }
}

// ================= PROFILES & FOLLOWING & BOOKMARKS =================

export function buildDefaultUsername(displayName: string, uid: string): string {
  const base = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 16);
  const tail = uid.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase() || '01';
  return `${base || 'scholar'}_${tail}`.slice(0, 40);
}

export async function fetchCircleProfile(uid: string): Promise<CircleProfile | null> {
  const safeUid = sanitizeCircleId(uid);
  const path = `circle_profiles/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'circle_profiles', safeUid));
    if (!snap.exists()) return null;
    return snap.data() as CircleProfile;
  } catch (error) {
    if (isFirestoreOfflineError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function resolveStudentClassLevel(raw?: string | null): CircleClassLevel {
  const s = String(raw || '');
  if (s.includes('8')) return 'Class 8';
  if (s.includes('9')) return 'Class 9';
  if (s.includes('11')) return 'Class 11';
  return 'Class 10';
}

export async function ensureCircleProfile(
  student: StudentProfile,
  overrides?: {
    username?: string;
    classLevel?: CircleClassLevel;
    board?: CircleBoard;
  },
): Promise<CircleProfile | null> {
  const user = auth.currentUser;
  if (!user || !student.uid || user.uid !== student.uid) return null;

  const existing = await fetchCircleProfile(student.uid);
  if (existing) return existing;

  const inferredClass: CircleClassLevel =
    overrides?.classLevel || resolveStudentClassLevel(student.targetStream);
  const inferredBoard: CircleBoard = overrides?.board || 'CBSE';
  const cleanUsername = (overrides?.username || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 32);

  const newProfile: CircleProfile = {
    uid: student.uid,
    username:
      cleanUsername.length >= 3
        ? cleanUsername
        : buildDefaultUsername(student.name || 'Student', student.uid),
    displayName: (student.name || 'StudyVerse Student').trim().slice(0, 60) || 'Student',
    avatarUrl: (student.photoURL || '').slice(0, 500),
    classLevel: inferredClass,
    board: inferredBoard,
    bio: `${inferredClass} ${inferredBoard} student collaborating on notes, doubts & exam preparation.`,
    interests: ['Mathematics', 'Science'],
    reputationPoints: 0,
    questionsSolved: 0,
    notesUploaded: 0,
    helpfulAnswersCount: 0,
    postsCount: 0,
    groupsCount: 0,
    contributorTier: 'Member',
    goldenVerified: false,
    accountCreatedIso: student.joinedAt || new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'circle_profiles', student.uid), {
      ...newProfile,
      updatedAt: serverTimestamp(),
    });
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return newProfile;
  } catch (error) {
    if (isFirestoreOfflineError(error)) return newProfile;
    handleFirestoreError(error, OperationType.CREATE, `circle_profiles/${student.uid}`);
  }
}

export async function updateCircleProfileDetails(params: {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  classLevel: CircleClassLevel;
  board?: CircleBoard;
  bio: string;
  interests: string[];
}): Promise<CircleProfile> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.uid) {
    throw new Error('Sign in as the profile owner to edit your Study Circle profile.');
  }

  const existingProfile = await fetchCircleProfile(params.uid);
  await enforceCircleModeration(existingProfile, [params.displayName, params.username, params.bio]);

  const safeUsername =
    params.username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, '')
      .slice(0, 40) || buildDefaultUsername(params.displayName, params.uid);

  const safeDisplayName = params.displayName.trim().slice(0, 60) || 'Student';
  const safeBio = params.bio.trim().slice(0, 280);
  const safeInterests = params.interests
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);

  const profileRef = doc(db, 'circle_profiles', params.uid);
  try {
    await updateDoc(profileRef, {
      username: safeUsername.length >= 2 ? safeUsername : `${safeUsername}_9`,
      displayName: safeDisplayName,
      avatarUrl: params.avatarUrl.trim().slice(0, 500),
      classLevel: params.classLevel,
      ...(params.board ? { board: params.board } : {}),
      bio: safeBio,
      interests: safeInterests,
      updatedAt: serverTimestamp(),
    });
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    const updated = await fetchCircleProfile(params.uid);
    if (!updated) throw new Error('Profile updated cleanly.');
    return updated;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('You appear offline. Profile changes require a connection.');
    }
    handleFirestoreError(error, OperationType.UPDATE, `circle_profiles/${params.uid}`);
  }
}

export async function claimGoldenVerification(profile: CircleProfile): Promise<CircleProfile> {
  const user = auth.currentUser;
  if (!user || user.uid !== profile.uid) {
    throw new Error('Sign in to activate your Golden Verification.');
  }
  if (!isGoldenVerificationEligible(profile)) {
    throw new Error(
      'Golden Verification requires 700+ reputation points, 5+ solved doubts, 3+ notes uploaded, and 7+ days account age.',
    );
  }
  try {
    await updateDoc(doc(db, 'circle_profiles', profile.uid), {
      goldenVerified: true,
      contributorTier: 'Golden Contributor',
      updatedAt: serverTimestamp(),
    });
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return { ...profile, goldenVerified: true, contributorTier: 'Golden Contributor' };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Connection needed to verify Golden Contributor status.');
    }
    handleFirestoreError(error, OperationType.UPDATE, `circle_profiles/${profile.uid}`);
  }
}

export async function fetchFollowingUids(uid: string): Promise<Set<string>> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return new Set();
  try {
    const snap = await getDocs(query(collection(db, 'circle_profiles', uid, 'following'), limit(100)));
    return new Set(snap.docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}

export async function toggleFollowPeer(params: {
  myUid: string;
  targetProfile: CircleProfile;
  currentlyFollowing: boolean;
}): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== params.myUid) {
    throw new Error('Sign in to follow peers in Study Circle.');
  }
  if (params.myUid === params.targetProfile.uid) return false;
  const ref = doc(db, 'circle_profiles', params.myUid, 'following', params.targetProfile.uid);
  try {
    if (params.currentlyFollowing) {
      await deleteDoc(ref);
      return false;
    } else {
      const payload: CircleFollowing = {
        targetUid: params.targetProfile.uid,
        targetName: params.targetProfile.displayName.slice(0, 60),
        targetUsername: params.targetProfile.username.slice(0, 40),
      };
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      return true;
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Could not update follow status while offline.');
    }
    handleFirestoreError(error, OperationType.WRITE, `circle_profiles/${params.myUid}/following`);
  }
}

export async function fetchUserBookmarks(uid: string): Promise<CircleBookmark[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return [];
  try {
    const snap = await getDocs(query(collection(db, 'circle_profiles', uid, 'bookmarks'), limit(80)));
    return snap.docs
      .map((d) => d.data() as CircleBookmark)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch {
    return [];
  }
}

export async function toggleBookmarkItem(params: {
  uid: string;
  targetType: 'post' | 'doubt' | 'library';
  targetId: string;
  title: string;
  subject: string;
  currentlyBookmarked: boolean;
  currentCount?: number;
}): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    throw new Error('Sign in to bookmark study resources.');
  }
  const bookmarkId = sanitizeCircleId(`${params.targetType}_${params.targetId}`);
  const bookmarkRef = doc(db, 'circle_profiles', params.uid, 'bookmarks', bookmarkId);
  const batch = writeBatch(db);

  if (params.currentlyBookmarked) {
    batch.delete(bookmarkRef);
    if (params.targetType === 'post' && typeof params.currentCount === 'number') {
      batch.update(doc(db, 'circle_posts', params.targetId), {
        bookmarksCount: Math.max(0, params.currentCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    const item: CircleBookmark = {
      id: bookmarkId,
      targetType: params.targetType,
      targetId: sanitizeCircleId(params.targetId),
      title: params.title.trim().slice(0, 180) || 'Saved resource',
      subject: params.subject.trim().slice(0, 48) || 'General',
      createdAtIso: new Date().toISOString(),
    };
    batch.set(bookmarkRef, { ...item, createdAt: serverTimestamp() });
    if (params.targetType === 'post' && typeof params.currentCount === 'number') {
      batch.update(doc(db, 'circle_posts', params.targetId), {
        bookmarksCount: params.currentCount + 1,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return !params.currentlyBookmarked;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Could not update bookmark while offline.');
    }
    handleFirestoreError(error, OperationType.WRITE, `circle_profiles/${params.uid}/bookmarks`);
  }
}

// ================= COMMUNITY FEED POSTS =================

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchCirclePostsPage(params: {
  sort?: CircleFeedSort;
  classFilter?: 'ALL' | CircleClassLevel;
  subjectFilter?: 'ALL' | CircleSubject;
  authorUid?: string;
  preferredClass?: CircleClassLevel;
  followingUids?: Set<string>;
  blockedUids?: Set<string>;
  searchQuery?: string;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
}): Promise<PaginatedResult<CirclePost>> {
  const size = params.pageSize ?? 12;
  const path = 'circle_posts';

  const applyClientFilters = (raw: CirclePost[]): CirclePost[] => {
    let filtered = raw.filter((p) => !p.isHidden);
    if (params.blockedUids && params.blockedUids.size > 0) {
      filtered = filtered.filter((p) => !params.blockedUids?.has(p.authorUid));
    }
    if (params.authorUid) {
      filtered = filtered.filter((p) => p.authorUid === params.authorUid);
    }
    if (params.classFilter && params.classFilter !== 'ALL') {
      filtered = filtered.filter((p) => p.classLevel === params.classFilter);
    }
    if (params.subjectFilter && params.subjectFilter !== 'ALL') {
      filtered = filtered.filter((p) => p.subject === params.subjectFilter);
    }
    if (params.searchQuery && params.searchQuery.trim()) {
      const q = params.searchQuery.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          p.chapterTopic.toLowerCase().includes(q) ||
          p.subject.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          p.authorUsername.toLowerCase().includes(q),
      );
    }
    if (params.sort === 'following' && params.followingUids) {
      filtered = filtered.filter((p) => params.followingUids?.has(p.authorUid));
    }
    if (params.sort === 'trending') {
      filtered.sort(
        (a, b) =>
          b.likesCount * 2 + b.commentsCount * 3 - (a.likesCount * 2 + a.commentsCount * 3),
      );
    } else if (params.sort === 'recommended') {
      const score = (p: CirclePost) => {
        const classBoost = params.preferredClass && p.classLevel === params.preferredClass ? 8 : 0;
        const followBoost = params.followingUids?.has(p.authorUid) ? 5 : 0;
        const formatBoost =
          p.kind === 'quiz_share' || p.kind === 'summary' || p.attachmentUrl ? 3 : 0;
        const engagement = p.likesCount * 2 + p.commentsCount * 3 + p.bookmarksCount * 2;
        return classBoost + followBoost + formatBoost + engagement;
      };
      filtered.sort((a, b) => score(b) - score(a) || b.createdAtIso.localeCompare(a.createdAtIso));
    } else {
      filtered.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    }
    return filtered;
  };

  try {
    const constraints = params.authorUid
      ? [
          where('isHidden', '==', false),
          where('authorUid', '==', params.authorUid),
          orderBy('createdAt', 'desc'),
        ]
      : [where('isHidden', '==', false), orderBy('createdAt', 'desc')];

    const q = params.cursor
      ? query(collection(db, path), ...constraints, startAfter(params.cursor), limit(size))
      : query(collection(db, path), ...constraints, limit(size));
    const snap = await getDocs(q);
    const items = applyClientFilters(snap.docs.map((d) => d.data() as CirclePost));
    return {
      items,
      lastDoc: snap.docs[snap.docs.length - 1] ?? null,
      hasMore: snap.docs.length === size,
    };
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const fallbackQuery = params.authorUid
          ? query(
              collection(db, path),
              where('isHidden', '==', false),
              where('authorUid', '==', params.authorUid),
              limit(100),
            )
          : query(collection(db, path), where('isHidden', '==', false), limit(150));
        const fallbackSnap = await getDocs(fallbackQuery);
        const items = applyClientFilters(fallbackSnap.docs.map((d) => d.data() as CirclePost));
        return { items, lastDoc: null, hasMore: false };
      } catch (innerError) {
        if (isFirestoreOfflineError(innerError)) {
          return { items: [], lastDoc: null, hasMore: false };
        }
        handleFirestoreError(innerError, OperationType.LIST, path);
      }
    }
    if (isFirestoreOfflineError(error)) {
      return { items: [], lastDoc: null, hasMore: false };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCirclePost(params: {
  author: CircleProfile;
  kind: CirclePostKind;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapterTopic: string;
  title: string;
  body: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'pdf' | null;
  attachmentName?: string;
  sharedQuizId?: string;
  sharedQuizCode?: string;
  sharedQuizTitle?: string;
  sharedQuizQuestionCount?: number;
}): Promise<CirclePost> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.author.uid) {
    throw new Error('Sign in to publish to Study Circle.');
  }

  // Refresh authoritative profile counters so stale client state never trips Firestore update rules
  let authoritativeProfile = params.author;
  let profileDocExists = false;
  try {
    const freshSnap = await getDoc(doc(db, 'circle_profiles', params.author.uid));
    if (freshSnap.exists()) {
      authoritativeProfile = freshSnap.data() as CircleProfile;
      profileDocExists = true;
    }
  } catch {
    // Proceed with provided profile if read is temporarily unavailable
  }

  await enforceCircleModeration(authoritativeProfile, [
    params.title,
    params.body,
    params.chapterTopic,
    params.sharedQuizTitle,
  ]);

  const title = params.title.trim().slice(0, 160);
  const body = params.body.trim().slice(0, 3000);
  if (title.length < 3 || body.length < 5) {
    throw new Error('Please enter a title (min 3 characters) and caption/explanation (min 5 characters).');
  }

  const rawUsername = (authoritativeProfile.username || '').trim();
  const safeUsername =
    rawUsername.length >= 2
      ? rawUsername.slice(0, 40)
      : buildDefaultUsername(authoritativeProfile.displayName || 'Student', params.author.uid);
  const safeAuthorName = (authoritativeProfile.displayName || 'Student').trim().slice(0, 60) || 'Student';

  const id = sanitizeCircleId(`post_${user.uid.slice(0, 8)}_${Date.now()}`);
  const createdAtIso = new Date().toISOString();

  const post: CirclePost = {
    id,
    authorUid: params.author.uid,
    authorName: safeAuthorName,
    authorUsername: safeUsername,
    authorAvatar: (authoritativeProfile.avatarUrl || '').slice(0, 500),
    authorClass: authoritativeProfile.classLevel || params.classLevel,
    authorTier: authoritativeProfile.contributorTier || 'Member',
    authorGolden: Boolean(authoritativeProfile.goldenVerified),
    kind: params.kind,
    classLevel: params.classLevel,
    subject: params.subject,
    chapterTopic: params.chapterTopic.trim().slice(0, 120),
    title,
    body,
    attachmentUrl: (params.attachmentUrl || '').slice(0, 1000),
    attachmentType: params.attachmentType ?? null,
    attachmentName: (params.attachmentName || '').slice(0, 160),
    ...(params.sharedQuizId ? { sharedQuizId: params.sharedQuizId.slice(0, 128) } : {}),
    ...(params.sharedQuizCode ? { sharedQuizCode: params.sharedQuizCode.slice(0, 32) } : {}),
    ...(params.sharedQuizTitle ? { sharedQuizTitle: params.sharedQuizTitle.slice(0, 160) } : {}),
    ...(typeof params.sharedQuizQuestionCount === 'number'
      ? { sharedQuizQuestionCount: Math.max(1, Math.min(50, Math.round(params.sharedQuizQuestionCount))) }
      : {}),
    likesCount: 0,
    commentsCount: 0,
    bookmarksCount: 0,
    reportCount: 0,
    isHidden: false,
    createdAtIso,
  };

  const basePoints = Math.max(0, Number(authoritativeProfile.reputationPoints || 0));
  const basePosts = Math.max(0, Number(authoritativeProfile.postsCount || 0));
  const nextPoints = basePoints + REPUTATION_POINTS.createPost;
  const batch = writeBatch(db);
  batch.set(doc(db, 'circle_posts', id), {
    ...post,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (profileDocExists) {
    batch.update(doc(db, 'circle_profiles', params.author.uid), {
      reputationPoints: nextPoints,
      postsCount: basePosts + 1,
      contributorTier: computeContributorTier(nextPoints),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return post;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Unable to publish while offline. Reconnect and retry.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_posts/${id}`);
  }
}

export async function checkPostLikedByUser(postId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'circle_posts', postId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function togglePostLike(params: {
  postId: string;
  uid: string;
  currentLikesCount: number;
  currentlyLiked: boolean;
}): Promise<{ liked: boolean; likesCount: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    throw new Error('Sign in to like posts.');
  }
  const nextCount = params.currentlyLiked
    ? Math.max(0, params.currentLikesCount - 1)
    : params.currentLikesCount + 1;
  const batch = writeBatch(db);
  const likeRef = doc(db, 'circle_posts', params.postId, 'likes', params.uid);

  if (params.currentlyLiked) {
    batch.delete(likeRef);
  } else {
    batch.set(likeRef, { uid: params.uid, createdAt: serverTimestamp() });
  }
  batch.update(doc(db, 'circle_posts', params.postId), {
    likesCount: nextCount,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { liked: !params.currentlyLiked, likesCount: nextCount };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Like failed while offline.');
    }
    handleFirestoreError(error, OperationType.UPDATE, `circle_posts/${params.postId}`);
  }
}

export async function fetchPostComments(postId: string): Promise<CircleComment[]> {
  const path = `circle_posts/${postId}/comments`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('postId', '==', postId), limit(50)),
    );
    return snap.docs
      .map((d) => d.data() as CircleComment)
      .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addPostComment(params: {
  post: CirclePost;
  author: CircleProfile;
  body: string;
  parentCommentId?: string | null;
}): Promise<CircleComment> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.author.uid) {
    throw new Error('Sign in to comment or reply.');
  }
  const cleanBody = params.body.trim().slice(0, 1500);
  if (!cleanBody) throw new Error('Comment cannot be empty.');
  await enforceCircleModeration(params.author, [cleanBody]);

  const id = sanitizeCircleId(`cmt_${user.uid.slice(0, 6)}_${Date.now()}`);
  const comment: CircleComment = {
    id,
    postId: params.post.id,
    parentCommentId: params.parentCommentId ?? null,
    authorUid: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorUsername: params.author.username.slice(0, 40),
    authorTier: params.author.contributorTier,
    body: cleanBody,
    createdAtIso: new Date().toISOString(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'circle_posts', params.post.id, 'comments', id), {
    ...comment,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'circle_posts', params.post.id), {
    commentsCount: params.post.commentsCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return comment;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Unable to post comment while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_posts/${params.post.id}/comments/${id}`);
  }
}

export async function deleteCirclePost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'circle_posts', postId));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Cannot delete while offline.');
    }
    handleFirestoreError(error, OperationType.DELETE, `circle_posts/${postId}`);
  }
}

// ================= DOUBT ARENA =================

export async function fetchDoubtsPage(params: {
  filter?: 'all' | 'unsolved' | 'resolved';
  classFilter?: 'ALL' | CircleClassLevel;
  subjectFilter?: 'ALL' | CircleSubject;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
}): Promise<PaginatedResult<CircleDoubt>> {
  const size = params.pageSize ?? 15;
  const path = 'circle_doubts';

  const applyFilters = (raw: CircleDoubt[]): CircleDoubt[] => {
    let list = raw.filter((d) => !d.isHidden);
    if (params.filter === 'unsolved') list = list.filter((d) => !d.isResolved);
    if (params.filter === 'resolved') list = list.filter((d) => d.isResolved);
    if (params.classFilter && params.classFilter !== 'ALL') {
      list = list.filter((d) => d.classLevel === params.classFilter);
    }
    if (params.subjectFilter && params.subjectFilter !== 'ALL') {
      list = list.filter((d) => d.subject === params.subjectFilter);
    }
    return list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  };

  try {
    const q = params.cursor
      ? query(
          collection(db, path),
          where('isHidden', '==', false),
          orderBy('createdAt', 'desc'),
          startAfter(params.cursor),
          limit(size),
        )
      : query(
          collection(db, path),
          where('isHidden', '==', false),
          orderBy('createdAt', 'desc'),
          limit(size),
        );
    const snap = await getDocs(q);
    return {
      items: applyFilters(snap.docs.map((d) => d.data() as CircleDoubt)),
      lastDoc: snap.docs[snap.docs.length - 1] ?? null,
      hasMore: snap.docs.length === size,
    };
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const snap = await getDocs(
          query(collection(db, path), where('isHidden', '==', false), limit(45)),
        );
        return {
          items: applyFilters(snap.docs.map((d) => d.data() as CircleDoubt)),
          lastDoc: null,
          hasMore: false,
        };
      } catch (inner) {
        if (isFirestoreOfflineError(inner)) return { items: [], lastDoc: null, hasMore: false };
        handleFirestoreError(inner, OperationType.LIST, path);
      }
    }
    if (isFirestoreOfflineError(error)) return { items: [], lastDoc: null, hasMore: false };
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCircleDoubt(params: {
  author: CircleProfile;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  title: string;
  description: string;
  imageUrl?: string;
}): Promise<CircleDoubt> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.author.uid) {
    throw new Error('Sign in to ask a doubt in Doubt Arena.');
  }
  await enforceCircleModeration(params.author, [params.title, params.description, params.chapter]);
  const title = params.title.trim().slice(0, 180);
  const description = params.description.trim().slice(0, 3000);
  if (title.length < 5 || description.length < 8) {
    throw new Error('Please write a clear question title (min 5 chars) and problem description.');
  }
  const validChapters = CIRCLE_CHAPTERS_BY_CLASS[params.classLevel][params.subject];
  const chapter = params.chapter.trim().slice(0, 120) || validChapters[0] || 'General';

  const id = sanitizeCircleId(`dbt_${user.uid.slice(0, 8)}_${Date.now()}`);
  const doubt: CircleDoubt = {
    id,
    authorUid: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorUsername: params.author.username.slice(0, 40),
    authorClass: params.author.classLevel,
    authorTier: params.author.contributorTier,
    classLevel: params.classLevel,
    subject: params.subject,
    chapter,
    title,
    description,
    imageUrl: (params.imageUrl || '').slice(0, 1000),
    isResolved: false,
    acceptedAnswerId: '',
    answersCount: 0,
    upvotesCount: 0,
    reportCount: 0,
    isHidden: false,
    createdAtIso: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'circle_doubts', id), {
      ...doubt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return doubt;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Unable to post doubt while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_doubts/${id}`);
  }
}

export async function toggleDoubtUpvote(params: {
  doubtId: string;
  uid: string;
  currentUpvotes: number;
  currentlyUpvoted: boolean;
}): Promise<{ upvoted: boolean; upvotesCount: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    throw new Error('Sign in to upvote doubts.');
  }
  const nextCount = params.currentlyUpvoted
    ? Math.max(0, params.currentUpvotes - 1)
    : params.currentUpvotes + 1;
  const batch = writeBatch(db);
  const ref = doc(db, 'circle_doubts', params.doubtId, 'upvotes', params.uid);
  if (params.currentlyUpvoted) {
    batch.delete(ref);
  } else {
    batch.set(ref, { uid: params.uid, createdAt: serverTimestamp() });
  }
  batch.update(doc(db, 'circle_doubts', params.doubtId), {
    upvotesCount: nextCount,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return { upvoted: !params.currentlyUpvoted, upvotesCount: nextCount };
  } catch (error) {
    if (isFirestoreOfflineError(error)) throw new Error('Offline.');
    handleFirestoreError(error, OperationType.UPDATE, `circle_doubts/${params.doubtId}`);
  }
}

export async function fetchDoubtAnswers(doubtId: string): Promise<CircleDoubtAnswer[]> {
  const path = `circle_doubts/${doubtId}/answers`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('doubtId', '==', doubtId), limit(60)),
    );
    return snap.docs
      .map((d) => d.data() as CircleDoubtAnswer)
      .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitDoubtAnswer(params: {
  doubt: CircleDoubt;
  author: CircleProfile;
  body: string;
  parentAnswerId?: string | null;
}): Promise<CircleDoubtAnswer> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.author.uid) {
    throw new Error('Sign in to post a solution.');
  }
  const cleanBody = params.body.trim().slice(0, 3000);
  if (cleanBody.length < 2) {
    throw new Error('Please write a helpful explanation.');
  }
  await enforceCircleModeration(params.author, [cleanBody]);

  const id = sanitizeCircleId(`ans_${user.uid.slice(0, 6)}_${Date.now()}`);
  const answer: CircleDoubtAnswer = {
    id,
    doubtId: params.doubt.id,
    parentAnswerId: params.parentAnswerId ?? null,
    authorUid: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorUsername: params.author.username.slice(0, 40),
    authorTier: params.author.contributorTier,
    authorGolden: params.author.goldenVerified,
    body: cleanBody,
    isHelpful: false,
    helpfulCount: 0,
    createdAtIso: new Date().toISOString(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'circle_doubts', params.doubt.id, 'answers', id), {
    ...answer,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'circle_doubts', params.doubt.id), {
    answersCount: params.doubt.answersCount + 1,
    updatedAt: serverTimestamp(),
  });

  // Award small reputation for contributing a genuine answer on a peer's doubt
  if (params.doubt.authorUid !== params.author.uid) {
    const nextPts = params.author.reputationPoints + REPUTATION_POINTS.answerDoubt;
    batch.update(doc(db, 'circle_profiles', params.author.uid), {
      reputationPoints: nextPts,
      contributorTier: computeContributorTier(nextPts),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return answer;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Unable to submit solution while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_doubts/${params.doubt.id}/answers/${id}`);
  }
}

export async function markDoubtAnswerHelpful(params: {
  doubt: CircleDoubt;
  answer: CircleDoubtAnswer;
  viewerUid: string;
}): Promise<CircleDoubtAnswer> {
  if (!auth.currentUser || auth.currentUser.uid !== params.viewerUid) {
    throw new Error('Sign in to mark answers helpful.');
  }

  const ansRef = doc(db, 'circle_doubts', params.doubt.id, 'answers', params.answer.id);
  const nextCount = params.answer.helpfulCount + 1;
  const batch = writeBatch(db);
  batch.update(ansRef, {
    isHelpful: true,
    helpfulCount: nextCount,
  });

  if (params.answer.authorUid !== params.viewerUid) {
    const solverProfile = await fetchCircleProfile(params.answer.authorUid);
    if (solverProfile) {
      const nextPts = solverProfile.reputationPoints + REPUTATION_POINTS.helpfulAnswer;
      batch.update(doc(db, 'circle_profiles', solverProfile.uid), {
        reputationPoints: nextPts,
        helpfulAnswersCount: solverProfile.helpfulAnswersCount + 1,
        contributorTier: computeContributorTier(nextPts),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return { ...params.answer, isHelpful: true, helpfulCount: nextCount };
  } catch (error) {
    if (isFirestoreOfflineError(error)) throw new Error('Unable to update while offline.');
    handleFirestoreError(error, OperationType.UPDATE, `circle_doubts/${params.doubt.id}/answers/${params.answer.id}`);
  }
}

export async function resolveDoubtWithAnswer(params: {
  doubt: CircleDoubt;
  acceptedAnswer: CircleDoubtAnswer;
  authorUid: string;
}): Promise<CircleDoubt> {
  if (!auth.currentUser || auth.currentUser.uid !== params.authorUid) {
    throw new Error('Only the question author can mark this doubt as resolved.');
  }
  if (params.doubt.isResolved) return params.doubt;

  const batch = writeBatch(db);
  batch.update(doc(db, 'circle_doubts', params.doubt.id), {
    isResolved: true,
    acceptedAnswerId: params.acceptedAnswer.id,
    updatedAt: serverTimestamp(),
  });

  if (params.acceptedAnswer.authorUid !== params.authorUid) {
    const solverProfile = await fetchCircleProfile(params.acceptedAnswer.authorUid);
    if (solverProfile) {
      const nextPts = solverProfile.reputationPoints + REPUTATION_POINTS.resolvedDoubtSolver;
      batch.update(doc(db, 'circle_profiles', solverProfile.uid), {
        reputationPoints: nextPts,
        questionsSolved: solverProfile.questionsSolved + 1,
        contributorTier: computeContributorTier(nextPts),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return {
      ...params.doubt,
      isResolved: true,
      acceptedAnswerId: params.acceptedAnswer.id,
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) throw new Error('Unable to resolve while offline.');
    handleFirestoreError(error, OperationType.UPDATE, `circle_doubts/${params.doubt.id}`);
  }
}

// ================= STUDY GROUPS =================

export async function fetchStudyGroups(forceRefresh = false): Promise<CircleGroup[]> {
  if (!forceRefresh) {
    const cached = getCachedValue<CircleGroup[]>(CIRCLE_GROUPS_CACHE_KEY, 'session');
    if (cached) return cached;
  }

  return dedupeInflight('sc:groups', async () => {
    const path = 'circle_groups';
    const mergeWithStarters = (liveGroups: CircleGroup[]): CircleGroup[] => {
      const map = new Map<string, CircleGroup>();
      STARTER_STUDY_GROUPS.forEach((g) => map.set(g.id, g));
      liveGroups.forEach((g) => map.set(g.id, g));
      return Array.from(map.values()).sort(
        (a, b) => b.groupPoints - a.groupPoints || b.memberCount - a.memberCount,
      );
    };

    try {
      const snap = await getDocs(
        query(collection(db, path), where('memberCount', '>=', 0), limit(50)),
      );
      const merged = mergeWithStarters(snap.docs.map((d) => d.data() as CircleGroup));
      setCachedValue(CIRCLE_GROUPS_CACHE_KEY, merged, CIRCLE_TTL_MS, 'session');
      return merged;
    } catch (error) {
      if (isFirestoreOfflineError(error)) {
        return STARTER_STUDY_GROUPS;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  });
}

export async function createStudyGroup(params: {
  creator: CircleProfile;
  name: string;
  description: string;
  classLevel: CircleGroupClassLevel;
  subject: string;
  weeklyTarget: string;
  challengeTitle: string;
}): Promise<CircleGroup> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.creator.uid) {
    throw new Error('Sign in to create a Study Group.');
  }
  await enforceCircleModeration(params.creator, [
    params.name,
    params.description,
    params.weeklyTarget,
    params.challengeTitle,
  ]);
  const name = params.name.trim().slice(0, 80);
  const description = params.description.trim().slice(0, 400);
  if (name.length < 3 || description.length < 10) {
    throw new Error('Group name (min 3 chars) and description (min 10 chars) are required.');
  }

  const id = sanitizeCircleId(`grp_${name.toLowerCase().slice(0, 24)}_${Date.now().toString().slice(-5)}`);
  const createdAtIso = new Date().toISOString();
  const group: CircleGroup = {
    id,
    name,
    description,
    classLevel: params.classLevel,
    subject: params.subject.trim().slice(0, 48) || 'All Subjects',
    weeklyTarget: params.weeklyTarget.trim().slice(0, 180) || 'Solve 20 NCERT questions weekly',
    challengeTitle: params.challengeTitle.trim().slice(0, 140) || 'Weekly Peer Sprint',
    creatorUid: params.creator.uid,
    creatorName: params.creator.displayName.slice(0, 60),
    memberCount: 1,
    groupPoints: 10,
    createdAtIso,
  };

  const member: CircleGroupMember = {
    uid: params.creator.uid,
    groupId: id,
    displayName: params.creator.displayName.slice(0, 60),
    username: params.creator.username.slice(0, 40),
    classLevel: params.creator.classLevel,
    contributorTier: params.creator.contributorTier,
    joinedAtIso: createdAtIso,
  };

  const nextPoints = params.creator.reputationPoints + REPUTATION_POINTS.joinGroup;
  const batch = writeBatch(db);
  batch.set(doc(db, 'circle_groups', id), {
    ...group,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'circle_groups', id, 'members', params.creator.uid), {
    ...member,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'circle_profiles', params.creator.uid), {
    reputationPoints: nextPoints,
    groupsCount: params.creator.groupsCount + 1,
    contributorTier: computeContributorTier(nextPoints),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_GROUPS_CACHE_KEY);
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return group;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Cannot create group while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_groups/${id}`);
  }
}

export async function fetchGroupMembers(groupId: string): Promise<CircleGroupMember[]> {
  const path = `circle_groups/${groupId}/members`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('groupId', '==', groupId), limit(60)),
    );
    return snap.docs.map((d) => d.data() as CircleGroupMember);
  } catch (error) {
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGroupMessages(groupId: string): Promise<CircleGroupMessage[]> {
  if (!auth.currentUser) return [];
  const path = `circle_groups/${groupId}/messages`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('groupId', '==', groupId), limit(60)),
    );
    return snap.docs
      .map((d) => d.data() as CircleGroupMessage)
      .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinOrLeaveStudyGroup(params: {
  group: CircleGroup;
  profile: CircleProfile;
  isCurrentlyMember: boolean;
}): Promise<CircleGroup> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.profile.uid) {
    throw new Error('Sign in to join or leave Study Groups.');
  }

  const groupRef = doc(db, 'circle_groups', params.group.id);
  const memberRef = doc(db, 'circle_groups', params.group.id, 'members', params.profile.uid);
  const liveSnap = await getDoc(groupRef);
  const batch = writeBatch(db);

  if (params.isCurrentlyMember) {
    if (!liveSnap.exists()) return params.group;
    const nextCount = Math.max(0, (liveSnap.data().memberCount ?? params.group.memberCount) - 1);
    batch.delete(memberRef);
    batch.update(groupRef, {
      memberCount: nextCount,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    invalidateCacheKey(CIRCLE_GROUPS_CACHE_KEY);
    return { ...params.group, memberCount: nextCount };
  }

  const nowIso = new Date().toISOString();
  const memberPayload: CircleGroupMember = {
    uid: params.profile.uid,
    groupId: params.group.id,
    displayName: params.profile.displayName.slice(0, 60),
    username: params.profile.username.slice(0, 40),
    classLevel: params.profile.classLevel,
    contributorTier: params.profile.contributorTier,
    joinedAtIso: nowIso,
  };

  let nextCount = params.group.memberCount + 1;
  if (!liveSnap.exists()) {
    // Hydrate curated starter group cleanly on first join
    nextCount = 1;
    batch.set(groupRef, {
      ...params.group,
      creatorUid: params.profile.uid,
      creatorName: params.profile.displayName.slice(0, 60),
      memberCount: 1,
      groupPoints: params.group.groupPoints,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    nextCount = (liveSnap.data().memberCount ?? params.group.memberCount) + 1;
    batch.update(groupRef, {
      memberCount: nextCount,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(memberRef, {
    ...memberPayload,
    createdAt: serverTimestamp(),
  });

  const nextPts = params.profile.reputationPoints + REPUTATION_POINTS.joinGroup;
  batch.update(doc(db, 'circle_profiles', params.profile.uid), {
    reputationPoints: nextPts,
    groupsCount: params.profile.groupsCount + 1,
    contributorTier: computeContributorTier(nextPts),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_GROUPS_CACHE_KEY);
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return { ...params.group, memberCount: nextCount };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Could not update group membership while offline.');
    }
    handleFirestoreError(error, OperationType.WRITE, `circle_groups/${params.group.id}`);
  }
}

export async function postGroupMessage(params: {
  group: CircleGroup;
  author: CircleProfile;
  kind: 'discussion' | 'note_share';
  body: string;
  attachmentUrl?: string;
  attachmentName?: string;
}): Promise<CircleGroupMessage> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.author.uid) {
    throw new Error('Sign in and join this Study Group to participate.');
  }
  const cleanBody = params.body.trim().slice(0, 1500);
  if (!cleanBody) throw new Error('Message cannot be empty.');
  await enforceCircleModeration(params.author, [cleanBody]);

  const id = sanitizeCircleId(`msg_${user.uid.slice(0, 6)}_${Date.now()}`);
  const message: CircleGroupMessage = {
    id,
    groupId: params.group.id,
    authorUid: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorUsername: params.author.username.slice(0, 40),
    kind: params.kind,
    body: cleanBody,
    attachmentUrl: (params.attachmentUrl || '').slice(0, 1000),
    attachmentName: (params.attachmentName || '').slice(0, 160),
    createdAtIso: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'circle_groups', params.group.id, 'messages', id), {
      ...message,
      createdAt: serverTimestamp(),
    });
    return message;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Cannot send group message while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_groups/${params.group.id}/messages/${id}`);
  }
}

// ================= KNOWLEDGE LIBRARY =================

export async function fetchLibraryItems(params: {
  classFilter?: 'ALL' | CircleClassLevel;
  subjectFilter?: 'ALL' | CircleSubject;
  typeFilter?: 'ALL' | CircleResourceType;
  searchQuery?: string;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
}): Promise<PaginatedResult<CircleLibraryItem>> {
  const size = params.pageSize ?? 16;
  const path = 'circle_library';

  const applyFilters = (raw: CircleLibraryItem[]): CircleLibraryItem[] => {
    let list = raw.filter((item) => !item.isHidden);
    if (params.classFilter && params.classFilter !== 'ALL') {
      list = list.filter((i) => i.classLevel === params.classFilter);
    }
    if (params.subjectFilter && params.subjectFilter !== 'ALL') {
      list = list.filter((i) => i.subject === params.subjectFilter);
    }
    if (params.typeFilter && params.typeFilter !== 'ALL') {
      list = list.filter((i) => i.resourceType === params.typeFilter);
    }
    const q = (params.searchQuery || '').trim().toLowerCase();
    if (q) {
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.chapter.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.authorName.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  };

  try {
    const q = params.cursor
      ? query(
          collection(db, path),
          where('isHidden', '==', false),
          orderBy('createdAt', 'desc'),
          startAfter(params.cursor),
          limit(size),
        )
      : query(
          collection(db, path),
          where('isHidden', '==', false),
          orderBy('createdAt', 'desc'),
          limit(size),
        );
    const snap = await getDocs(q);
    return {
      items: applyFilters(snap.docs.map((d) => d.data() as CircleLibraryItem)),
      lastDoc: snap.docs[snap.docs.length - 1] ?? null,
      hasMore: snap.docs.length === size,
    };
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const snap = await getDocs(
          query(collection(db, path), where('isHidden', '==', false), limit(50)),
        );
        return {
          items: applyFilters(snap.docs.map((d) => d.data() as CircleLibraryItem)),
          lastDoc: null,
          hasMore: false,
        };
      } catch (inner) {
        if (isFirestoreOfflineError(inner)) return { items: [], lastDoc: null, hasMore: false };
        handleFirestoreError(inner, OperationType.LIST, path);
      }
    }
    if (isFirestoreOfflineError(error)) return { items: [], lastDoc: null, hasMore: false };
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchLegacyLibraryForAdminAudit(): Promise<CircleLibraryItem[]> {
  if (!auth.currentUser) return [];
  const path = 'circle_library';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as CircleLibraryItem)
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    if (isFirestoreOfflineError(error)) return [];
    return [];
  }
}

export async function archiveLegacyFirestoreLibraryItem(itemId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'circle_library', itemId), {
      isHidden: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: backend archivedLegacyFirestoreIds still preserves archival state.
  }
}

export async function createLibraryResource(params: {
  author: CircleProfile;
  title: string;
  description: string;
  resourceType: CircleResourceType;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  fileUrl: string;
  fileType: 'pdf' | 'image';
  fileName: string;
  fileSizeLabel: string;
}): Promise<CircleLibraryItem> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.author.uid) {
    throw new Error('Sign in to upload study notes to the Knowledge Library.');
  }
  await enforceCircleModeration(params.author, [params.title, params.description, params.chapter]);
  const title = params.title.trim().slice(0, 160);
  const description = params.description.trim().slice(0, 1200);
  if (title.length < 4 || description.length < 6 || !params.fileUrl) {
    throw new Error('Provide a title, brief note description, and uploaded PDF or image.');
  }

  const id = sanitizeCircleId(`lib_${user.uid.slice(0, 8)}_${Date.now()}`);
  const item: CircleLibraryItem = {
    id,
    authorUid: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorUsername: params.author.username.slice(0, 40),
    authorTier: params.author.contributorTier,
    authorGolden: params.author.goldenVerified,
    title,
    description,
    resourceType: params.resourceType,
    classLevel: params.classLevel,
    subject: params.subject,
    chapter: params.chapter.trim().slice(0, 120) || 'Complete Syllabus',
    fileUrl: params.fileUrl.slice(0, 1000),
    fileType: params.fileType,
    fileName: params.fileName.slice(0, 160) || 'study_notes',
    fileSizeLabel: params.fileSizeLabel.slice(0, 40) || 'File',
    likesCount: 0,
    downloadsCount: 0,
    reportCount: 0,
    isHidden: false,
    createdAtIso: new Date().toISOString(),
  };

  const nextPts = params.author.reputationPoints + REPUTATION_POINTS.uploadNote;
  const batch = writeBatch(db);
  batch.set(doc(db, 'circle_library', id), {
    ...item,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'circle_profiles', params.author.uid), {
    reputationPoints: nextPts,
    notesUploaded: params.author.notesUploaded + 1,
    contributorTier: computeContributorTier(nextPts),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    return item;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Cannot upload resource while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_library/${id}`);
  }
}

export async function toggleLibraryLike(params: {
  itemId: string;
  uid: string;
  currentLikes: number;
  currentlyLiked: boolean;
}): Promise<{ liked: boolean; likesCount: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    throw new Error('Sign in to like Knowledge Library resources.');
  }
  const nextCount = params.currentlyLiked
    ? Math.max(0, params.currentLikes - 1)
    : params.currentLikes + 1;
  const batch = writeBatch(db);
  const likeRef = doc(db, 'circle_library', params.itemId, 'likes', params.uid);
  if (params.currentlyLiked) {
    batch.delete(likeRef);
  } else {
    batch.set(likeRef, { uid: params.uid, createdAt: serverTimestamp() });
  }
  batch.update(doc(db, 'circle_library', params.itemId), {
    likesCount: nextCount,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return { liked: !params.currentlyLiked, likesCount: nextCount };
  } catch (error) {
    if (isFirestoreOfflineError(error)) throw new Error('Offline.');
    handleFirestoreError(error, OperationType.UPDATE, `circle_library/${params.itemId}`);
  }
}

export async function recordLibraryDownload(item: CircleLibraryItem): Promise<number> {
  const nextCount = item.downloadsCount + 1;
  if (!auth.currentUser) return nextCount;
  try {
    await updateDoc(doc(db, 'circle_library', item.id), {
      downloadsCount: nextCount,
      updatedAt: serverTimestamp(),
    });
    return nextCount;
  } catch {
    return item.downloadsCount;
  }
}

// ================= CHALLENGES, LEADERBOARD & REPORTS =================

export async function submitChallengeResult(params: {
  profile: CircleProfile;
  challengeId: string;
  score: number;
  totalQuestions: number;
  pointsEarned: number;
  activeGroup?: CircleGroup | null;
  groupBonusPoints?: number;
}): Promise<CircleChallengeSubmission> {
  const user = auth.currentUser;
  if (!user || user.uid !== params.profile.uid) {
    throw new Error('Sign in to save challenge score and earn reputation points.');
  }

  const id = sanitizeCircleId(`sub_${params.challengeId}_${user.uid.slice(0, 6)}_${Date.now()}`);
  const safeEarned = Math.max(0, Math.min(100, Math.round(params.pointsEarned)));
  const submission: CircleChallengeSubmission = {
    id,
    challengeId: sanitizeCircleId(params.challengeId),
    userId: params.profile.uid,
    groupId: params.activeGroup ? params.activeGroup.id : '',
    score: Math.max(0, Math.min(params.totalQuestions, params.score)),
    totalQuestions: params.totalQuestions,
    pointsEarned: safeEarned,
    completedAtIso: new Date().toISOString(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'circle_challenge_submissions', id), {
    ...submission,
    createdAt: serverTimestamp(),
  });

  const nextPts = params.profile.reputationPoints + safeEarned;
  batch.update(doc(db, 'circle_profiles', params.profile.uid), {
    reputationPoints: nextPts,
    contributorTier: computeContributorTier(nextPts),
    updatedAt: serverTimestamp(),
  });

  if (params.activeGroup && params.groupBonusPoints && params.groupBonusPoints > 0) {
    const memberSnap = await getDoc(
      doc(db, 'circle_groups', params.activeGroup.id, 'members', params.profile.uid),
    );
    if (memberSnap.exists()) {
      const grpSnap = await getDoc(doc(db, 'circle_groups', params.activeGroup.id));
      const basePts = grpSnap.exists()
        ? Number(grpSnap.data().groupPoints || 0)
        : params.activeGroup.groupPoints;
      batch.update(doc(db, 'circle_groups', params.activeGroup.id), {
        groupPoints: basePts + Math.min(100, params.groupBonusPoints),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    invalidateCacheKey(CIRCLE_LEADERBOARD_CACHE_KEY);
    invalidateCacheKey(CIRCLE_GROUPS_CACHE_KEY);
    return submission;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Could not save challenge points while offline.');
    }
    handleFirestoreError(error, OperationType.WRITE, `circle_challenge_submissions/${id}`);
  }
}

export async function fetchMyChallengeSubmissions(uid: string): Promise<CircleChallengeSubmission[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'circle_challenge_submissions'),
        where('userId', '==', uid),
        limit(30),
      ),
    );
    return snap.docs
      .map((d) => d.data() as CircleChallengeSubmission)
      .sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso));
  } catch {
    return [];
  }
}

export async function fetchCircleLeaderboard(forceRefresh = false): Promise<CircleProfile[]> {
  if (!forceRefresh) {
    const cached = getCachedValue<CircleProfile[]>(CIRCLE_LEADERBOARD_CACHE_KEY, 'session');
    if (cached) return cached;
  }

  return dedupeInflight('sc:leaderboard', async () => {
    const path = 'circle_profiles';
    try {
      const snap = await getDocs(
        query(
          collection(db, path),
          where('reputationPoints', '>=', 0),
          orderBy('reputationPoints', 'desc'),
          limit(40),
        ),
      );
      const rows = snap.docs.map((d) => d.data() as CircleProfile);
      setCachedValue(CIRCLE_LEADERBOARD_CACHE_KEY, rows, CIRCLE_TTL_MS, 'session');
      return rows;
    } catch (error) {
      if (isFirestoreOfflineError(error)) return [];
      handleFirestoreError(error, OperationType.LIST, path);
    }
  });
}

export async function reportCircleContent(params: {
  targetType: 'post' | 'doubt' | 'library';
  targetId: string;
  currentReportCount: number;
  currentHidden: boolean;
  reason: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in to report inappropriate content.');
  }
  const cleanReason = params.reason.trim().slice(0, 240);
  if (cleanReason.length < 4) {
    throw new Error('Please enter a brief reason for your report.');
  }
  const reporterProfile = await fetchCircleProfile(user.uid);
  await enforceCircleModeration(reporterProfile, [cleanReason]);

  const reportId = sanitizeCircleId(`${params.targetType}_${params.targetId}_${user.uid}`);
  const reportRef = doc(db, 'circle_reports', reportId);
  const existing = await getDoc(reportRef);
  if (existing.exists()) {
    throw new Error('You have already submitted a report for this item.');
  }

  const nextReportCount = params.currentReportCount + 1;
  const shouldAutoHide = params.currentHidden || nextReportCount >= 5;
  const colName =
    params.targetType === 'post'
      ? 'circle_posts'
      : params.targetType === 'doubt'
        ? 'circle_doubts'
        : 'circle_library';

  const batch = writeBatch(db);
  batch.set(reportRef, {
    reportId,
    targetType: params.targetType,
    targetId: sanitizeCircleId(params.targetId),
    reporterUid: user.uid,
    reason: cleanReason,
    status: 'open',
    createdAtIso: new Date().toISOString(),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, colName, params.targetId), {
    reportCount: nextReportCount,
    isHidden: shouldAutoHide,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      throw new Error('Could not submit report while offline.');
    }
    handleFirestoreError(error, OperationType.CREATE, `circle_reports/${reportId}`);
  }
}

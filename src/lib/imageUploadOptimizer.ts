import type { ConanAttachment } from '../types/conan';

const MAX_RAW_IMAGE_BYTES = 20 * 1024 * 1024; // Accept phone camera photos up to 20 MB before client optimization
const MAX_IMAGE_EDGE_PX = 1600; // Crisp enough for dense NCERT pages & handwritten equations
const TARGET_COMPRESSED_BYTES = 1_100_000; // Keeps base64 JSON well under Vercel's 4.5 MB limit
const MAX_FINAL_BASE64_CHARS = 3_800_000;
const MAX_TEXT_FILE_BYTES = 200 * 1024;
const MAX_TEXT_CHARS = 12_000;

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected text file.'));
    reader.readAsText(file);
  });
}

async function decodeImageForCanvas(
  file: File,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'This image format could not be opened by your browser. Please upload a JPG, PNG, or WebP photo.',
        ),
      );
    };
    img.src = objectUrl;
  });
}

function estimateBase64Bytes(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export async function optimizeImageAttachment(file: File): Promise<ConanAttachment> {
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Please choose a photo smaller than 20 MB.');
  }

  const cleanName = (file.name || `photo-${Date.now()}.jpg`).slice(0, 120);
  const directSupported = new Set(['image/jpeg', 'image/png', 'image/webp']);

  // Fast path: already small JPEG/PNG/WebP — still inspect dimensions via decode if possible,
  // or pass directly when under 450 KB for near-instant UX.
  if (directSupported.has(file.type) && file.size <= 450 * 1024) {
    const dataUrl = await readFileAsDataUrl(file);
    const base64 = stripDataUrlPrefix(dataUrl);
    return {
      kind: 'image',
      name: cleanName,
      mimeType: file.type,
      data: base64,
      previewUrl: dataUrl,
      sizeBytes: file.size,
    };
  }

  const decoded = await decodeImageForCanvas(file);
  try {
    const srcW = Math.max(1, decoded.width);
    const srcH = Math.max(1, decoded.height);
    const longest = Math.max(srcW, srcH);
    const scale = longest > MAX_IMAGE_EDGE_PX ? MAX_IMAGE_EDGE_PX / longest : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not process the photo in this browser.');
    }

    // White backdrop ensures transparent PNG diagrams stay clearly readable as JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.draw(ctx, targetW, targetH);

    let quality = 0.86;
    let outMime = 'image/jpeg';
    let dataUrl = canvas.toDataURL(outMime, quality);
    let base64 = stripDataUrlPrefix(dataUrl);

    while (estimateBase64Bytes(base64) > TARGET_COMPRESSED_BYTES && quality > 0.56) {
      quality = Number((quality - 0.1).toFixed(2));
      dataUrl = canvas.toDataURL(outMime, quality);
      base64 = stripDataUrlPrefix(dataUrl);
    }

    // If still very large (e.g., dense noisy photo), gently downscale one more step
    if (base64.length > MAX_FINAL_BASE64_CHARS) {
      const reducedW = Math.max(1, Math.round(targetW * 0.72));
      const reducedH = Math.max(1, Math.round(targetH * 0.72));
      canvas.width = reducedW;
      canvas.height = reducedH;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, reducedW, reducedH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      decoded.draw(ctx, reducedW, reducedH);
      dataUrl = canvas.toDataURL(outMime, 0.76);
      base64 = stripDataUrlPrefix(dataUrl);
    }

    if (base64.length > MAX_FINAL_BASE64_CHARS) {
      throw new Error('Photo is still too large after optimization. Please crop closer to the question.');
    }

    const finalName = /\.(png|jpe?g|webp)$/i.test(cleanName)
      ? cleanName.replace(/\.[^.]+$/, '.jpg')
      : `${cleanName}.jpg`;

    return {
      kind: 'image',
      name: finalName.slice(0, 120),
      mimeType: outMime,
      data: base64,
      previewUrl: dataUrl,
      sizeBytes: estimateBase64Bytes(base64),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    decoded.cleanup();
  }
}

export async function processStudyAttachmentFile(file: File): Promise<ConanAttachment> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);

  if (isImage) {
    return optimizeImageAttachment(file);
  }

  const isTextLike =
    file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name);

  if (isTextLike) {
    if (file.size > MAX_TEXT_FILE_BYTES) {
      throw new Error('Please choose a text study file smaller than 200 KB.');
    }
    const text = (await readFileAsText(file)).slice(0, MAX_TEXT_CHARS);
    return {
      kind: 'text',
      name: (file.name || 'study-notes.txt').slice(0, 120),
      mimeType: file.type || 'text/plain',
      data: text,
      sizeBytes: file.size,
    };
  }

  throw new Error(
    'Supported uploads: Photos (JPG, PNG, WebP, screenshots) or study text files (TXT, MD, CSV, JSON).',
  );
}

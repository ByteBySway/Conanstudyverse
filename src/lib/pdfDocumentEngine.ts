/**
 * Client-side PDF.js & image document engine for CONAN LEARN.
 * Renders individual PDF pages on demand with local bundled worker — never sends full PDFs to the backend.
 * Extracts text inside and immediately surrounding any student-selected bounding box.
 */
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextBox {
  str: string;
  x: number; // normalized 0..1 relative to page width
  y: number; // normalized 0..1 relative to page height (top-down)
  w: number;
  h: number;
}

export interface RenderedPageResult {
  width: number;
  height: number;
  textBoxes: PdfTextBox[];
  fullPageText: string;
}

export const MAX_PDF_FILE_BYTES = 25 * 1024 * 1024; // 25 MB (rendered locally in browser)
export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export async function loadPdfFromFile(file: File): Promise<PDFDocumentProxy> {
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw new Error('PDF is larger than 25 MB. Please upload a smaller chapter or textbook PDF.');
  }
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  return loadingTask.promise;
}

const activeCanvasRenderTasks = new WeakMap<
  HTMLCanvasElement,
  { cancel: () => void; promise: Promise<unknown> }
>();

export async function renderPdfPageToCanvas(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
): Promise<RenderedPageResult> {
  // Cancel any in-flight pdf.js render on this same canvas (e.g. rapid zoom clicks)
  const existingTask = activeCanvasRenderTasks.get(canvas);
  if (existingTask) {
    try {
      existingTask.cancel();
      await existingTask.promise.catch(() => undefined);
    } catch {
      // ignore cancellation
    }
    activeCanvasRenderTasks.delete(canvas);
  }

  const safePage = Math.min(Math.max(1, pageNumber), pdfDoc.numPages);
  const page = await pdfDoc.getPage(safePage);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssViewport = page.getViewport({ scale });
  const renderViewport = page.getViewport({ scale: scale * dpr });

  canvas.width = Math.round(renderViewport.width);
  canvas.height = Math.round(renderViewport.height);
  canvas.style.width = `${Math.round(cssViewport.width)}px`;
  canvas.style.height = `${Math.round(cssViewport.height)}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering context is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const renderTask = page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  });
  activeCanvasRenderTasks.set(canvas, renderTask);

  try {
    await renderTask.promise;
  } finally {
    if (activeCanvasRenderTasks.get(canvas) === renderTask) {
      activeCanvasRenderTasks.delete(canvas);
    }
  }

  // Extract positioned text items for region & surrounding context awareness
  const textContent = await page.getTextContent();
  const baseViewport = page.getViewport({ scale: 1 });
  const pageW = Math.max(1, baseViewport.width);
  const pageH = Math.max(1, baseViewport.height);

  const textBoxes: PdfTextBox[] = [];
  const allStrings: string[] = [];

  for (const rawItem of textContent.items) {
    if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
    const str = rawItem.str.trim();
    if (!str) continue;
    allStrings.push(str);

    const tx = pdfjsLib.Util.transform(baseViewport.transform, rawItem.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || 12;
    const xPx = tx[4];
    const yPx = tx[5] - fontHeight;
    const wPx = Math.max(rawItem.width || fontHeight * str.length * 0.5, 4);

    textBoxes.push({
      str,
      x: Math.max(0, Math.min(1, xPx / pageW)),
      y: Math.max(0, Math.min(1, yPx / pageH)),
      w: Math.max(0.005, Math.min(1, wPx / pageW)),
      h: Math.max(0.008, Math.min(1, (fontHeight * 1.25) / pageH)),
    });
  }

  return {
    width: Math.round(cssViewport.width),
    height: Math.round(cssViewport.height),
    textBoxes,
    fullPageText: allStrings.join(' ').replace(/\s+/g, ' ').trim().slice(0, 6000),
  };
}

export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export function extractRegionAndContextText(
  textBoxes: PdfTextBox[],
  rect: NormalizedRect,
): { extractedText: string; surroundingContext: string } {
  if (!textBoxes.length) {
    return { extractedText: '', surroundingContext: '' };
  }

  const rLeft = rect.x;
  const rRight = rect.x + rect.w;
  const rTop = rect.y;
  const rBottom = rect.y + rect.h;

  // Surrounding context window expands 12% around the selected box
  const ctxLeft = Math.max(0, rLeft - 0.12);
  const ctxRight = Math.min(1, rRight + 0.12);
  const ctxTop = Math.max(0, rTop - 0.14);
  const ctxBottom = Math.min(1, rBottom + 0.14);

  const selectedWords: string[] = [];
  const contextWords: string[] = [];

  for (const box of textBoxes) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const inSelected = cx >= rLeft - 0.01 && cx <= rRight + 0.01 && cy >= rTop - 0.01 && cy <= rBottom + 0.01;
    if (inSelected) {
      selectedWords.push(box.str);
    } else if (cx >= ctxLeft && cx <= ctxRight && cy >= ctxTop && cy <= ctxBottom) {
      contextWords.push(box.str);
    }
  }

  return {
    extractedText: selectedWords.join(' ').replace(/\s+/g, ' ').trim().slice(0, 3500),
    surroundingContext: contextWords.join(' ').replace(/\s+/g, ' ').trim().slice(0, 2200),
  };
}

/**
 * Crops a normalized rectangle from a source HTMLCanvasElement or HTMLImageElement
 * with smart padding and resolution cap (max 1500px longest side) for crisp, fast multimodal AI reading.
 */
export function cropSelectionToJpeg(
  source: HTMLCanvasElement | HTMLImageElement,
  rect: NormalizedRect | null,
  maxDimension = 1480,
): { imageDataUrl: string; base64Data: string; mimeType: 'image/jpeg' } {
  const srcW = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const srcH = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;

  if (!srcW || !srcH) {
    throw new Error('Document canvas is not ready yet.');
  }

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (rect && rect.w > 0.01 && rect.h > 0.01) {
    // Include slight 2.5% breathing room around the crop so symbols/borders aren't clipped
    const padX = Math.max(0.015, rect.w * 0.04);
    const padY = Math.max(0.015, rect.h * 0.04);
    const nx = Math.max(0, rect.x - padX);
    const ny = Math.max(0, rect.y - padY);
    const nx2 = Math.min(1, rect.x + rect.w + padX);
    const ny2 = Math.min(1, rect.y + rect.h + padY);
    sx = Math.round(nx * srcW);
    sy = Math.round(ny * srcH);
    sw = Math.max(24, Math.round((nx2 - nx) * srcW));
    sh = Math.max(24, Math.round((ny2 - ny) * srcH));
  }

  const scale = Math.min(1, maxDimension / Math.max(sw, sh));
  const outW = Math.max(40, Math.round(sw * scale));
  const outH = Math.max(40, Math.round(sh * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not prepare cropped selection image.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH);

  const imageDataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
  const commaIdx = imageDataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? imageDataUrl.slice(commaIdx + 1) : '';
  return { imageDataUrl, base64Data, mimeType: 'image/jpeg' };
}

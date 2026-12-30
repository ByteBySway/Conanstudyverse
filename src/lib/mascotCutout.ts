import {
  CONAN_CANONICAL_ALT_REF_URL,
  CONAN_CANONICAL_HAIR_REF_URL,
  CONAN_MASCOT_EXPRESSIONS,
  type ConanMascotExpressionId,
} from '../data/conanUniverseWalls';

export const MASCOT_SOURCE_WIDTH = 600;
export const MASCOT_SOURCE_HEIGHT = 798;
export const MASCOT_ASPECT = MASCOT_SOURCE_WIDTH / MASCOT_SOURCE_HEIGHT;

// Internal working resolution tuned for sharp display & fast non-blocking mobile processing
const PROC_W = 360;
const PROC_H = 479;
const SCALE_X = PROC_W / MASCOT_SOURCE_WIDTH;
const SCALE_Y = PROC_H / MASCOT_SOURCE_HEIGHT;

interface CanonicalMaskData {
  alphaMask: Uint8Array;
  hairHighlightOverlay: ImageData;
}

let canonicalMaskPromise: Promise<CanonicalMaskData> | null = null;
const processedDataUrlCache = new Map<ConanMascotExpressionId, string>();
const processedPromiseCache = new Map<ConanMascotExpressionId, Promise<HTMLCanvasElement>>();

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load mascot image: ${url}`));
    img.src = url;
  });
}

function isNearBlack(r: number, g: number, b: number, threshold = 22): boolean {
  return r <= threshold && g <= threshold && b <= threshold;
}

/**
 * Builds the exact canonical hair + body cutout mask from WA0018 & WA0011.
 * Because the character has black anime hair on a pure black background, naive chroma-keying
 * would erase the hair. Instead, we combine:
 *   1. Exterior BFS flood-fill from image borders on the brightly outlined body/head,
 *   2. Exact hair-dome polygon anchor matching the canonical 600x798 hair contour + tail spike,
 *   3. A crisp 1.5px anime rim highlight so the dark silhouette pops cleanly against deep space.
 */
function buildCanonicalMask(): Promise<CanonicalMaskData> {
  if (canonicalMaskPromise) return canonicalMaskPromise;

  canonicalMaskPromise = Promise.all([
    loadHtmlImage(CONAN_CANONICAL_HAIR_REF_URL),
    loadHtmlImage(CONAN_CANONICAL_ALT_REF_URL),
  ]).then(([hairRefImg, altRefImg]) => {
    const canvas = document.createElement('canvas');
    canvas.width = PROC_W;
    canvas.height = PROC_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D context unavailable for mascot cutout');

    ctx.drawImage(hairRefImg, 0, 0, PROC_W, PROC_H);
    const refData = ctx.getImageData(0, 0, PROC_W, PROC_H);

    ctx.clearRect(0, 0, PROC_W, PROC_H);
    ctx.drawImage(altRefImg, 0, 0, PROC_W, PROC_H);
    const altData = ctx.getImageData(0, 0, PROC_W, PROC_H);

    const total = PROC_W * PROC_H;
    const fg = new Uint8Array(total);

    // 1. Mark all non-black pixels from both canonical references as solid foreground seed
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      const r1 = refData.data[o];
      const g1 = refData.data[o + 1];
      const b1 = refData.data[o + 2];
      const r2 = altData.data[o];
      const g2 = altData.data[o + 1];
      const b2 = altData.data[o + 2];
      if (!isNearBlack(r1, g1, b1, 20) || !isNearBlack(r2, g2, b2, 20)) {
        fg[i] = 1;
      }
    }

    // 2. Sculpt the exact upper hair dome & right spiky tail silhouette in source coords (600x798)
    //    so solid black hair interior stays 100% intact across all 8 expressions.
    const hairCanvas = document.createElement('canvas');
    hairCanvas.width = PROC_W;
    hairCanvas.height = PROC_H;
    const hctx = hairCanvas.getContext('2d', { willReadFrequently: true });
    if (hctx) {
      hctx.fillStyle = '#ffffff';
      hctx.beginPath();
      // Main anime hair dome enclosing top crown (y:82), bangs (y:215), and ear/side locks
      const px = (x: number) => x * SCALE_X;
      const py = (y: number) => y * SCALE_Y;
      hctx.moveTo(px(166), py(222));
      hctx.quadraticCurveTo(px(158), py(155), px(188), py(108));
      hctx.quadraticCurveTo(px(230), py(76), px(306), py(74));
      hctx.quadraticCurveTo(px(368), py(75), px(398), py(104));
      hctx.lineTo(px(418), py(86));
      hctx.lineTo(px(444), py(94));
      hctx.lineTo(px(436), py(116));
      hctx.lineTo(px(444), py(132));
      hctx.lineTo(px(418), py(156));
      hctx.lineTo(px(408), py(192));
      hctx.quadraticCurveTo(px(404), py(226), px(378), py(240));
      hctx.lineTo(px(352), py(246));
      hctx.lineTo(px(186), py(246));
      hctx.closePath();
      hctx.fill();

      // Secondary smooth bridge covering face/glasses inner dark pixels down to collar
      hctx.beginPath();
      hctx.ellipse(px(286), py(250), px(96), py(66), 0, 0, Math.PI * 2);
      hctx.fill();

      // Also punch out the crisp concave notch between the spiky ponytail & left shoulder?
      // Fill the solid hair pixels cleanly from our polygon mask.
      const poly = hctx.getImageData(0, 0, PROC_W, PROC_H).data;
      for (let i = 0; i < total; i++) {
        if (poly[i * 4] > 128) fg[i] = 1;
      }
    }

    // 3. Dilate fg slightly (radius 2) then flood-fill exterior from borders to close any tiny outline gaps
    const dilated = new Uint8Array(total);
    for (let y = 1; y < PROC_H - 1; y++) {
      for (let x = 1; x < PROC_W - 1; x++) {
        const idx = y * PROC_W + x;
        if (fg[idx]) {
          dilated[idx] = 1;
          continue;
        }
        if (
          fg[idx - 1] ||
          fg[idx + 1] ||
          fg[idx - PROC_W] ||
          fg[idx + PROC_W] ||
          fg[idx - PROC_W - 1] ||
          fg[idx - PROC_W + 1] ||
          fg[idx + PROC_W - 1] ||
          fg[idx + PROC_W + 1]
        ) {
          dilated[idx] = 1;
        }
      }
    }

    // Flood-fill exterior from borders (plus leg gap seed strictly between the two legs)
    const exterior = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const pushSeed = (x: number, y: number) => {
      if (x < 0 || x >= PROC_W || y < 0 || y >= PROC_H) return;
      const idx = y * PROC_W + x;
      if (exterior[idx] || dilated[idx]) return;
      exterior[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < PROC_W; x++) {
      pushSeed(x, 0);
      pushSeed(x, PROC_H - 1);
    }
    for (let y = 0; y < PROC_H; y++) {
      pushSeed(0, y);
      pushSeed(PROC_W - 1, y);
    }
    // Clear the enclosed black triangle between left and right shorts legs if any
    const legGapX = Math.round(295 * SCALE_X);
    const legGapY = Math.round(610 * SCALE_Y);
    if (!dilated[legGapY * PROC_W + legGapX]) {
      pushSeed(legGapX, legGapY);
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % PROC_W;
      const y = (idx - x) / PROC_W;
      if (x > 0) {
        const n = idx - 1;
        if (!exterior[n] && !dilated[n]) {
          exterior[n] = 1;
          queue[tail++] = n;
        }
      }
      if (x < PROC_W - 1) {
        const n = idx + 1;
        if (!exterior[n] && !dilated[n]) {
          exterior[n] = 1;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - PROC_W;
        if (!exterior[n] && !dilated[n]) {
          exterior[n] = 1;
          queue[tail++] = n;
        }
      }
      if (y < PROC_H - 1) {
        const n = idx + PROC_W;
        if (!exterior[n] && !dilated[n]) {
          exterior[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    // 4. Build final smooth alpha mask (0 = transparent background, 255 = solid character)
    const alphaMask = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      alphaMask[i] = exterior[i] ? 0 : 255;
    }

    // Gentle 1px feathering on the boundary for anti-aliased anime cutout edges
    const feathered = new Uint8Array(total);
    for (let y = 1; y < PROC_H - 1; y++) {
      for (let x = 1; x < PROC_W - 1; x++) {
        const idx = y * PROC_W + x;
        const sum =
          alphaMask[idx] * 4 +
          alphaMask[idx - 1] +
          alphaMask[idx + 1] +
          alphaMask[idx - PROC_W] +
          alphaMask[idx + PROC_W];
        feathered[idx] = Math.round(sum / 8);
      }
    }

    // 5. Extract crisp white anime hair highlight hatching strictly from the upper hair dome
    //    (y < 208 in source coords) so the 4 frames without highlights share identical hair detail.
    const hairHighlightOverlay = ctx.createImageData(PROC_W, PROC_H);
    const maxHairY = Math.round(208 * SCALE_Y);
    for (let y = 0; y < maxHairY; y++) {
      for (let x = 0; x < PROC_W; x++) {
        const idx = y * PROC_W + x;
        const o = idx * 4;
        const r = refData.data[o];
        const g = refData.data[o + 1];
        const b = refData.data[o + 2];
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        // Capture bright white hair cross-hatch strokes & spiky tail highlights only
        const isWhiteStroke = lum > 115 && Math.abs(r - g) < 28 && Math.abs(g - b) < 28;
        if (isWhiteStroke && feathered[idx] > 90) {
          hairHighlightOverlay.data[o] = r;
          hairHighlightOverlay.data[o + 1] = g;
          hairHighlightOverlay.data[o + 2] = b;
          hairHighlightOverlay.data[o + 3] = Math.min(255, Math.round((lum - 85) * 1.45));
        }
      }
    }

    return { alphaMask: feathered, hairHighlightOverlay };
  });

  return canonicalMaskPromise;
}

const FRAMES_NEEDING_HAIR_HIGHLIGHTS = new Set<ConanMascotExpressionId>([
  'excited',
  'curious',
  'calm',
  'thinking',
]);

export function getProcessedMascotCanvas(
  id: ConanMascotExpressionId,
): Promise<HTMLCanvasElement> {
  const existing = processedPromiseCache.get(id);
  if (existing) return existing;

  const entry = CONAN_MASCOT_EXPRESSIONS.find((e) => e.id === id);
  if (!entry) {
    return Promise.reject(new Error(`Unknown mascot expression: ${id}`));
  }

  const promise = Promise.all([buildCanonicalMask(), loadHtmlImage(entry.imageUrl)]).then(
    ([maskData, img]) => {
      const canvas = document.createElement('canvas');
      canvas.width = PROC_W;
      canvas.height = PROC_H;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('2D context unavailable');

      ctx.drawImage(img, 0, 0, PROC_W, PROC_H);
      const imgData = ctx.getImageData(0, 0, PROC_W, PROC_H);
      const px = imgData.data;
      const mask = maskData.alphaMask;
      const overlay = maskData.hairHighlightOverlay.data;
      const addHighlights = FRAMES_NEEDING_HAIR_HIGHLIGHTS.has(id);

      const starZoneMinX = Math.round(290 * SCALE_X);
      const starZoneMaxX = Math.round(375 * SCALE_X);
      const starZoneMinY = Math.round(115 * SCALE_Y);
      const starZoneMaxY = Math.round(190 * SCALE_Y);

      for (let y = 0; y < PROC_H; y++) {
        for (let x = 0; x < PROC_W; x++) {
          const i = y * PROC_W + x;
          const o = i * 4;
          const a = mask[i];

          if (a === 0) {
            px[o + 3] = 0;
            continue;
          }

          // Lift pure #000000 hair ink very slightly to deep anime midnight navy (#090d1a)
          // so the mascot hair never merges into the dark #010205 universe void
          if (px[o] < 14 && px[o + 1] < 14 && px[o + 2] < 18) {
            px[o] = 9;
            px[o + 1] = 13;
            px[o + 2] = 28;
          }

          // Add crisp white anime hair hatching on frames that omitted the top-rim strokes
          if (addHighlights && overlay[o + 3] > 0) {
            // Preserve the cute yellow hair star on the 'calm' (WA0014) expression!
            const inStarZone =
              id === 'calm' &&
              x >= starZoneMinX &&
              x <= starZoneMaxX &&
              y >= starZoneMinY &&
              y <= starZoneMaxY;
            const isYellowStar = px[o] > 180 && px[o + 1] > 160 && px[o + 2] < 130;
            if (!(inStarZone && isYellowStar)) {
              const oa = overlay[o + 3] / 255;
              px[o] = Math.round(px[o] * (1 - oa) + overlay[o] * oa);
              px[o + 1] = Math.round(px[o + 1] * (1 - oa) + overlay[o + 1] * oa);
              px[o + 2] = Math.round(px[o + 2] * (1 - oa) + overlay[o + 2] * oa);
            }
          }

          // Subtle 1px cool anime cel-rim right on the outer edge for razor-sharp cosmic separation
          if (a > 24 && a < 215) {
            const rimStrength = (1 - Math.abs(a - 120) / 120) * 0.62;
            px[o] = Math.min(255, Math.round(px[o] + 150 * rimStrength));
            px[o + 1] = Math.min(255, Math.round(px[o + 1] + 195 * rimStrength));
            px[o + 2] = Math.min(255, Math.round(px[o + 2] + 255 * rimStrength));
          }

          px[o + 3] = a;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      return canvas;
    },
  );

  processedPromiseCache.set(id, promise);
  return promise;
}

export async function getProcessedMascotDataUrl(id: ConanMascotExpressionId): Promise<string> {
  const cached = processedDataUrlCache.get(id);
  if (cached) return cached;
  const canvas = await getProcessedMascotCanvas(id);
  const url = canvas.toDataURL('image/png');
  processedDataUrlCache.set(id, url);
  return url;
}

export function preloadAllMascotFrames(priorityId: ConanMascotExpressionId = 'friendly'): void {
  if (typeof window === 'undefined') return;
  const ordered = [
    ...CONAN_MASCOT_EXPRESSIONS.filter((e) => e.id === priorityId),
    ...CONAN_MASCOT_EXPRESSIONS.filter((e) => e.id !== priorityId),
  ];

  let idx = 0;
  const scheduleNext = () => {
    if (idx >= ordered.length) return;
    const expr = ordered[idx++];
    void getProcessedMascotCanvas(expr.id).catch(() => {
      // Fallback safely to original JPG if canvas read fails
    }).finally(() => {
      if (idx >= ordered.length) return;
      const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof idle === 'function') {
        idle(scheduleNext, { timeout: 450 });
      } else {
        window.setTimeout(scheduleNext, 160);
      }
    });
  };

  scheduleNext();
}

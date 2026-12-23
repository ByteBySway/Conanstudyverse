import type { AnnotationColorToken, ScreenAnnotation } from './types';

export interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AnnotationPalette {
  stroke: string;
  fill: string;
  badgeBg: string;
  badgeText: string;
  glow: string;
}

export const ANNOTATION_PALETTES: Record<AnnotationColorToken, AnnotationPalette> = {
  blue: {
    stroke: '#3B82F6',
    fill: 'rgba(59, 130, 246, 0.16)',
    badgeBg: '#1E3A8A',
    badgeText: '#EFF6FF',
    glow: 'rgba(59, 130, 246, 0.4)',
  },
  violet: {
    stroke: '#8B5CF6',
    fill: 'rgba(139, 92, 246, 0.16)',
    badgeBg: '#4C1D95',
    badgeText: '#F5F3FF',
    glow: 'rgba(139, 92, 246, 0.4)',
  },
  emerald: {
    stroke: '#10B981',
    fill: 'rgba(16, 185, 129, 0.14)',
    badgeBg: '#065F46',
    badgeText: '#ECFDF5',
    glow: 'rgba(16, 185, 129, 0.45)',
  },
  sky: {
    stroke: '#38BDF8',
    fill: 'rgba(56, 189, 248, 0.14)',
    badgeBg: '#075985',
    badgeText: '#F0F9FF',
    glow: 'rgba(56, 189, 248, 0.45)',
  },
  amber: {
    stroke: '#F59E0B',
    fill: 'rgba(245, 158, 11, 0.16)',
    badgeBg: '#92400E',
    badgeText: '#FFFBEB',
    glow: 'rgba(245, 158, 11, 0.45)',
  },
  rose: {
    stroke: '#F43F5E',
    fill: 'rgba(244, 63, 94, 0.14)',
    badgeBg: '#9F1239',
    badgeText: '#FFF1F2',
    glow: 'rgba(244, 63, 94, 0.45)',
  },
};

/**
 * Computes the exact rendered video bounds inside an object-contain container
 * so normalized (0..1) AI screen annotations align pixel-accurately regardless
 * of window aspect ratio or letterboxing.
 */
export function computeContainedVideoRect(
  containerW: number,
  containerH: number,
  videoW: number,
  videoH: number,
): BoxRect {
  if (containerW <= 0 || containerH <= 0) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }
  if (videoW <= 0 || videoH <= 0) {
    return { left: 0, top: 0, width: containerW, height: containerH };
  }

  const containerRatio = containerW / containerH;
  const videoRatio = videoW / videoH;

  if (videoRatio > containerRatio) {
    const width = containerW;
    const height = containerW / videoRatio;
    return { left: 0, top: (containerH - height) / 2, width, height };
  }

  const height = containerH;
  const width = containerH * videoRatio;
  return { left: (containerW - width) / 2, top: 0, width, height };
}

export interface MappedAnnotationGeometry {
  id: string;
  type: ScreenAnnotation['type'];
  stepNumber?: number;
  palette: AnnotationPalette;
  label: string;
  active: boolean;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  rectX: number;
  rectY: number;
  rectW: number;
  rectH: number;
  rx: number;
  ry: number;
  labelX: number;
  labelY: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function mapAnnotationToViewport(
  ann: ScreenAnnotation,
  bounds: BoxRect,
): MappedAnnotationGeometry {
  const palette = ANNOTATION_PALETTES[ann.color] || ANNOTATION_PALETTES.emerald;
  const w = Math.max(1, bounds.width);
  const h = Math.max(1, bounds.height);

  const cx = bounds.left + clamp(ann.x, 0.01, 0.99) * w;
  const cy = bounds.top + clamp(ann.y, 0.01, 0.99) * h;

  const normW = clamp(ann.w ?? 0.14, 0.04, 0.9);
  const normH = clamp(ann.h ?? 0.09, 0.04, 0.9);
  const rectW = normW * w;
  const rectH = normH * h;
  const rectX = clamp(cx - rectW / 2, bounds.left + 2, bounds.left + w - rectW - 2);
  const rectY = clamp(cy - rectH / 2, bounds.top + 2, bounds.top + h - rectH - 2);

  const x1 = cx;
  const y1 = cy;
  const x2 = bounds.left + clamp(ann.x2 ?? Math.min(0.95, ann.x + 0.14), 0.01, 0.99) * w;
  const y2 = bounds.top + clamp(ann.y2 ?? Math.max(0.05, ann.y - 0.08), 0.01, 0.99) * h;

  const rx = Math.max(18, (normW * w) / 2);
  const ry = Math.max(18, ((ann.h ?? normW) * h) / 2);

  const anchorY = ann.type === 'rect' || ann.type === 'highlight' ? rectY : ann.type === 'circle' ? cy - ry : cy;
  const labelY = anchorY - 12 < bounds.top + 20 ? anchorY + 26 : anchorY - 10;
  const labelX = clamp(ann.type === 'arrow' ? (x1 + x2) / 2 : cx, bounds.left + 32, bounds.left + w - 32);

  return {
    id: ann.id,
    type: ann.type,
    stepNumber: ann.stepNumber,
    palette,
    label: ann.label || '',
    active: Boolean(ann.active),
    cx,
    cy,
    x1,
    y1,
    x2,
    y2,
    rectX,
    rectY,
    rectW,
    rectH,
    rx,
    ry,
    labelX,
    labelY,
  };
}

export function pruneExpiredAnnotations(
  annotations: ScreenAnnotation[],
  nowMs = Date.now(),
): ScreenAnnotation[] {
  return annotations.filter((ann) => nowMs - ann.createdAt < ann.durationMs);
}

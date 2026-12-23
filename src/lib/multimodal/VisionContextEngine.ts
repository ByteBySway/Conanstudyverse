import type { CaptureSourceKind, VisionContextSnapshot } from './types';

export interface SampledFrame {
  base64Jpeg: string;
  previewDataUrl: string;
  width: number;
  height: number;
  diffScore: number;
  ts: number;
}

/**
 * Pure helper computing average normalized absolute pixel luminance difference (0..1)
 * between two equal-length 8-bit grayscale signatures.
 */
export function computeLuminanceDiff(
  prev: Uint8Array | null,
  next: Uint8Array,
): number {
  if (!prev || prev.length !== next.length || next.length === 0) {
    return 1;
  }
  let sum = 0;
  for (let i = 0; i < next.length; i += 1) {
    sum += Math.abs(next[i] - prev[i]);
  }
  return sum / (next.length * 255);
}

/**
 * VisionContextEngine adaptively samples live video frames at <= 1 FPS,
 * uses a lightweight 16x16 perceptual luminance diff gate to skip unchanged screens,
 * and keeps a compact in-memory ring buffer of screen context snapshots for replay/rewind.
 */
export class VisionContextEngine {
  private readonly maxWidth: number;
  private readonly jpegQuality: number;
  private readonly minIntervalMs: number;
  private readonly diffThreshold: number;
  private readonly heartbeatMs: number;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private sigCanvas: HTMLCanvasElement | null = null;
  private sigCtx: CanvasRenderingContext2D | null = null;
  private prevSignature: Uint8Array | null = null;
  private lastSentAt = 0;
  private timer: number | null = null;
  private history: VisionContextSnapshot[] = [];
  private maxHistory = 18;

  constructor(options?: {
    maxWidth?: number;
    jpegQuality?: number;
    minIntervalMs?: number;
    diffThreshold?: number;
    heartbeatMs?: number;
  }) {
    this.maxWidth = options?.maxWidth ?? 1024;
    this.jpegQuality = options?.jpegQuality ?? 0.72;
    this.minIntervalMs = Math.max(1000, options?.minIntervalMs ?? 1100); // Strictly <= 1 FPS
    this.diffThreshold = options?.diffThreshold ?? 0.025;
    this.heartbeatMs = options?.heartbeatMs ?? 6000;
  }

  start(
    getVideoEl: () => HTMLVideoElement | null,
    sourceKind: CaptureSourceKind,
    onFrame: (frame: SampledFrame) => void,
    shouldSkip?: () => boolean,
  ): void {
    this.stop();
    if (typeof document === 'undefined') return;

    this.ensureCanvases();
    this.prevSignature = null;
    this.lastSentAt = 0;

    const tick = () => {
      if (shouldSkip?.()) return;
      const video = getVideoEl();
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }
      const frame = this.sampleVideo(video, sourceKind, false);
      if (frame) {
        onFrame(frame);
      }
    };

    // Immediate first frame once stream stabilizes
    window.setTimeout(tick, 350);
    this.timer = window.setInterval(tick, this.minIntervalMs);
  }

  captureNow(
    video: HTMLVideoElement | null,
    sourceKind: CaptureSourceKind,
  ): SampledFrame | null {
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    this.ensureCanvases();
    return this.sampleVideo(video, sourceKind, true);
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.prevSignature = null;
  }

  getLatestSnapshot(): VisionContextSnapshot | null {
    return this.history.length > 0 ? this.history[this.history.length - 1] : null;
  }

  getHistory(): VisionContextSnapshot[] {
    return [...this.history];
  }

  clearHistory(): void {
    this.history = [];
    this.prevSignature = null;
  }

  private ensureCanvases(): void {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    }
    if (!this.sigCanvas) {
      this.sigCanvas = document.createElement('canvas');
      this.sigCanvas.width = 16;
      this.sigCanvas.height = 16;
      this.sigCtx = this.sigCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  private sampleVideo(
    video: HTMLVideoElement,
    sourceKind: CaptureSourceKind,
    force: boolean,
  ): SampledFrame | null {
    const now = Date.now();
    if (!force && now - this.lastSentAt < this.minIntervalMs) {
      return null;
    }

    if (!this.canvas || !this.ctx || !this.sigCanvas || !this.sigCtx) {
      return null;
    }

    // 16x16 perceptual luminance signature
    this.sigCtx.drawImage(video, 0, 0, 16, 16);
    const sigData = this.sigCtx.getImageData(0, 0, 16, 16).data;
    const signature = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) {
      const o = i * 4;
      signature[i] = Math.round(sigData[o] * 0.299 + sigData[o + 1] * 0.587 + sigData[o + 2] * 0.114);
    }

    const diffScore = computeLuminanceDiff(this.prevSignature, signature);
    const heartbeatDue = now - this.lastSentAt >= this.heartbeatMs;
    if (!force && !heartbeatDue && diffScore < this.diffThreshold) {
      return null;
    }

    const scale = video.videoWidth > this.maxWidth ? this.maxWidth / video.videoWidth : 1;
    const targetW = Math.max(16, Math.round(video.videoWidth * scale));
    const targetH = Math.max(16, Math.round(video.videoHeight * scale));

    this.canvas.width = targetW;
    this.canvas.height = targetH;
    this.ctx.drawImage(video, 0, 0, targetW, targetH);

    const previewDataUrl = this.canvas.toDataURL('image/jpeg', this.jpegQuality);
    const commaIdx = previewDataUrl.indexOf(',');
    const base64Jpeg = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;

    this.prevSignature = signature;
    this.lastSentAt = now;

    this.history.push({
      id: `snap-${now}`,
      ts: now,
      diffScore,
      width: targetW,
      height: targetH,
      sourceKind,
      previewDataUrl,
    });
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }

    return {
      base64Jpeg,
      previewDataUrl,
      width: targetW,
      height: targetH,
      diffScore,
      ts: now,
    };
  }
}

import type { NeuroPerformanceProfile } from './RealtimeVoiceEngine';
import type { CaptureSourceKind, VisionContextSnapshot } from './types';

export interface SampledFrame {
  base64Jpeg: string;
  previewDataUrl: string;
  width: number;
  height: number;
  diffScore: number;
  ts: number;
  highRes: boolean;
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
 * Pure quadrant-aware diff helper inspired by Freefall's smart screen delta gate.
 * Catches localized popups, errors, or notifications in one corner of a 16x16 grid
 * even when the full-screen global average hardly changes.
 */
export function computeQuadrantLuminanceDiff(
  prev: Uint8Array | null,
  next: Uint8Array,
): number {
  if (!prev || prev.length !== next.length || next.length !== 256) {
    return computeLuminanceDiff(prev, next);
  }
  let totalSum = 0;
  const quadSum = [0, 0, 0, 0];
  for (let y = 0; y < 16; y += 1) {
    const qy = y < 8 ? 0 : 2;
    for (let x = 0; x < 16; x += 1) {
      const idx = y * 16 + x;
      const d = Math.abs(next[idx] - prev[idx]);
      totalSum += d;
      quadSum[qy + (x < 8 ? 0 : 1)] += d;
    }
  }
  const globalAvg = totalSum / (256 * 255);
  const maxQuadAvg = Math.max(...quadSum) / (64 * 255);
  return Math.max(globalAvg, maxQuadAvg * 0.72);
}

interface ProfilePreset {
  bgMaxWidth: number;
  bgQuality: number;
  forcedMaxWidth: number;
  forcedQuality: number;
  minIntervalMs: number;
}

const PROFILE_PRESETS: Record<NeuroPerformanceProfile, ProfilePreset> = {
  turbo: {
    bgMaxWidth: 768,
    bgQuality: 0.58,
    forcedMaxWidth: 1280,
    forcedQuality: 0.76,
    minIntervalMs: 850,
  },
  balanced: {
    bgMaxWidth: 896,
    bgQuality: 0.66,
    forcedMaxWidth: 1280,
    forcedQuality: 0.78,
    minIntervalMs: 1000,
  },
  detail: {
    bgMaxWidth: 1280,
    bgQuality: 0.8,
    forcedMaxWidth: 1440,
    forcedQuality: 0.85,
    minIntervalMs: 1100,
  },
};

/**
 * VisionContextEngine (Dual-Resolution Quadrant-Diff Upgrade):
 * - Lightweight background frames (fast upload, zero stall) when watching passively
 * - Crisp high-res forced frames on explicit user commands (equations, code errors, PDFs)
 * - 16x16 quadrant-aware luminance delta gate detects corner popups/toasts instantly
 */
export class VisionContextEngine {
  private profile: NeuroPerformanceProfile = 'turbo';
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
  private activeSourceKind: CaptureSourceKind = 'screen';
  private activeGetVideo: (() => HTMLVideoElement | null) | null = null;
  private activeOnFrame: ((frame: SampledFrame) => void) | null = null;
  private activeShouldSkip: (() => boolean) | undefined;

  constructor(options?: {
    profile?: NeuroPerformanceProfile;
    diffThreshold?: number;
    heartbeatMs?: number;
  }) {
    this.profile = options?.profile ?? 'turbo';
    this.diffThreshold = options?.diffThreshold ?? 0.022;
    this.heartbeatMs = options?.heartbeatMs ?? 6000;
  }

  setPerformanceProfile(profile: NeuroPerformanceProfile): void {
    this.profile = profile;
    // If actively running, restart interval with the new cadence cleanly
    if (this.timer !== null && this.activeGetVideo && this.activeOnFrame) {
      window.clearInterval(this.timer);
      const preset = PROFILE_PRESETS[this.profile];
      this.timer = window.setInterval(() => this.tick(), preset.minIntervalMs);
    }
  }

  getPerformanceProfile(): NeuroPerformanceProfile {
    return this.profile;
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
    this.activeSourceKind = sourceKind;
    this.activeGetVideo = getVideoEl;
    this.activeOnFrame = onFrame;
    this.activeShouldSkip = shouldSkip;

    const preset = PROFILE_PRESETS[this.profile];
    window.setTimeout(() => this.tick(), 220);
    this.timer = window.setInterval(() => this.tick(), preset.minIntervalMs);
  }

  private tick(): void {
    if (this.activeShouldSkip?.()) return;
    const video = this.activeGetVideo?.() ?? null;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }
    const frame = this.sampleVideo(video, this.activeSourceKind, false);
    if (frame) {
      this.activeOnFrame?.(frame);
    }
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
    this.activeGetVideo = null;
    this.activeOnFrame = null;
    this.activeShouldSkip = undefined;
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
    const preset = PROFILE_PRESETS[this.profile];
    const now = Date.now();
    if (!force && now - this.lastSentAt < preset.minIntervalMs) {
      return null;
    }

    if (!this.canvas || !this.ctx || !this.sigCanvas || !this.sigCtx) {
      return null;
    }

    // 16x16 perceptual luminance signature with quadrant delta sensitivity
    this.sigCtx.drawImage(video, 0, 0, 16, 16);
    const sigData = this.sigCtx.getImageData(0, 0, 16, 16).data;
    const signature = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) {
      const o = i * 4;
      signature[i] = Math.round(sigData[o] * 0.299 + sigData[o + 1] * 0.587 + sigData[o + 2] * 0.114);
    }

    const diffScore = computeQuadrantLuminanceDiff(this.prevSignature, signature);
    const heartbeatDue = now - this.lastSentAt >= this.heartbeatMs;
    if (!force && !heartbeatDue && diffScore < this.diffThreshold) {
      return null;
    }

    const maxWidth = force ? preset.forcedMaxWidth : preset.bgMaxWidth;
    const quality = force ? preset.forcedQuality : preset.bgQuality;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const targetW = Math.max(16, Math.round(video.videoWidth * scale));
    const targetH = Math.max(16, Math.round(video.videoHeight * scale));

    if (this.canvas.width !== targetW) this.canvas.width = targetW;
    if (this.canvas.height !== targetH) this.canvas.height = targetH;
    this.ctx.drawImage(video, 0, 0, targetW, targetH);

    const previewDataUrl = this.canvas.toDataURL('image/jpeg', quality);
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
      highRes: force,
    };
  }
}

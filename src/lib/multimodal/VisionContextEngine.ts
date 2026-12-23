import {
  QuantumVectorEngine,
  type QuantumFrameAnalysis,
  type QuantumVectorTelemetry,
  type ScreenQuadrant,
} from './QuantumVectorEngine';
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
  /** Real Quantum Vector Engine metadata for wire deduplication & live diagnostics */
  vectorMeta?: {
    hashKey: string;
    noveltyScore: number;
    edgeDensity: number;
    entropyScore: number;
    activeQuadrant: ScreenQuadrant;
    cacheHit: boolean;
    skipRatio: number;
    avgComputeUs: number;
    adaptiveIntervalMs: number;
    reason: QuantumFrameAnalysis['reason'];
  };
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

/**
 * VisionContextEngine (Quantum Vector Engine Upgrade):
 * - Zero-GC 64-D spatial-frequency embedding & 64-bit dHash ring-buffer gating
 * - Adaptive self-scheduling timeout (fast 420ms during motion, up to 1850ms when idle)
 * - Auto-upgrades resolution/quality when dense text/code/equations are detected
 * - Filters blank/fade frames & recent duplicate tabs to save tokens and bandwidth
 * - Properly clears all scheduled timers on stop() to eliminate dangling callbacks
 */
export class VisionContextEngine {
  readonly vectorEngine: QuantumVectorEngine;
  private profile: NeuroPerformanceProfile = 'turbo';

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private sigCanvas: HTMLCanvasElement | null = null;
  private sigCtx: CanvasRenderingContext2D | null = null;
  private timer: number | null = null;
  private firstTickTimer: number | null = null;
  private running = false;
  private lastTelemetryEmit: QuantumVectorTelemetry | null = null;
  private history: VisionContextSnapshot[] = [];
  private maxHistory = 18;
  private activeSourceKind: CaptureSourceKind = 'screen';
  private activeGetVideo: (() => HTMLVideoElement | null) | null = null;
  private activeOnFrame: ((frame: SampledFrame) => void) | null = null;
  private activeShouldSkip: (() => boolean) | undefined;
  private activeOnTelemetry: ((telemetry: QuantumVectorTelemetry) => void) | undefined;

  constructor(options?: {
    profile?: NeuroPerformanceProfile;
    diffThreshold?: number;
    heartbeatMs?: number;
    vectorEngine?: QuantumVectorEngine;
  }) {
    this.profile = options?.profile ?? 'turbo';
    this.vectorEngine =
      options?.vectorEngine ??
      new QuantumVectorEngine({
        profile: this.profile,
        heartbeatMs: options?.heartbeatMs ?? 6000,
      });
  }

  setPerformanceProfile(profile: NeuroPerformanceProfile): void {
    this.profile = profile;
    this.vectorEngine.setPerformanceProfile(profile);
    // If actively running, reschedule with the new profile's cadence immediately
    if (this.running) {
      this.clearTimers();
      this.scheduleNextTick(this.vectorEngine.getCurrentIntervalMs());
    }
  }

  getPerformanceProfile(): NeuroPerformanceProfile {
    return this.profile;
  }

  getVectorTelemetry(): QuantumVectorTelemetry {
    return this.vectorEngine.getTelemetry();
  }

  start(
    getVideoEl: () => HTMLVideoElement | null,
    sourceKind: CaptureSourceKind,
    onFrame: (frame: SampledFrame) => void,
    shouldSkip?: () => boolean,
    onTelemetry?: (telemetry: QuantumVectorTelemetry) => void,
  ): void {
    this.stop();
    if (typeof document === 'undefined') return;

    this.ensureCanvases();
    this.vectorEngine.reset();
    this.activeSourceKind = sourceKind;
    this.activeGetVideo = getVideoEl;
    this.activeOnFrame = onFrame;
    this.activeShouldSkip = shouldSkip;
    this.activeOnTelemetry = onTelemetry;
    this.running = true;

    // Immediate first frame after brief settle, properly tracked for cleanup
    this.firstTickTimer = window.setTimeout(() => {
      this.firstTickTimer = null;
      if (!this.running) return;
      this.tick();
    }, 220);
  }

  private scheduleNextTick(delayMs: number): void {
    if (!this.running) return;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    const clamped = Math.max(320, Math.min(2500, Math.round(delayMs)));
    this.timer = window.setTimeout(() => {
      this.timer = null;
      if (!this.running) return;
      this.tick();
    }, clamped);
  }

  private tick(): void {
    if (!this.running) return;

    let nextDelay = this.vectorEngine.getCurrentIntervalMs();
    if (!this.activeShouldSkip?.()) {
      const video = this.activeGetVideo?.() ?? null;
      if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const result = this.sampleVideo(video, this.activeSourceKind, false);
        nextDelay = result.nextIntervalMs;
        if (result.frame) {
          this.activeOnFrame?.(result.frame);
        }
        const telemetry = this.vectorEngine.getTelemetry();
        this.lastTelemetryEmit = telemetry;
        this.activeOnTelemetry?.(telemetry);
      }
    }

    this.scheduleNextTick(nextDelay);
  }

  captureNow(
    video: HTMLVideoElement | null,
    sourceKind: CaptureSourceKind,
  ): SampledFrame | null {
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    this.ensureCanvases();
    const result = this.sampleVideo(video, sourceKind, true);
    const telemetry = this.vectorEngine.getTelemetry();
    this.lastTelemetryEmit = telemetry;
    this.activeOnTelemetry?.(telemetry);
    return result.frame;
  }

  private clearTimers(): void {
    if (this.firstTickTimer !== null) {
      window.clearTimeout(this.firstTickTimer);
      this.firstTickTimer = null;
    }
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  stop(): void {
    this.running = false;
    this.clearTimers();
    this.vectorEngine.reset();
    this.activeGetVideo = null;
    this.activeOnFrame = null;
    this.activeShouldSkip = undefined;
    this.activeOnTelemetry = undefined;
  }

  getLatestSnapshot(): VisionContextSnapshot | null {
    return this.history.length > 0 ? this.history[this.history.length - 1] : null;
  }

  getLastTelemetry(): QuantumVectorTelemetry | null {
    return this.lastTelemetryEmit;
  }

  getHistory(): VisionContextSnapshot[] {
    return [...this.history];
  }

  clearHistory(): void {
    this.history = [];
    this.vectorEngine.reset();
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
  ): { frame: SampledFrame | null; nextIntervalMs: number } {
    if (!this.canvas || !this.ctx || !this.sigCanvas || !this.sigCtx) {
      return { frame: null, nextIntervalMs: this.vectorEngine.getCurrentIntervalMs() };
    }

    const now = Date.now();
    // Draw 16x16 thumbnail and feed RGBA straight into zero-GC QuantumVectorEngine
    this.sigCtx.drawImage(video, 0, 0, 16, 16);
    const sigData = this.sigCtx.getImageData(0, 0, 16, 16).data;
    const analysis = this.vectorEngine.analyzeRgbaFrame(sigData, { force, ts: now });

    if (!analysis.shouldEmit) {
      return { frame: null, nextIntervalMs: analysis.recommendedNextIntervalMs };
    }

    const maxWidth = analysis.recommendedMaxWidth;
    const quality = analysis.recommendedQuality;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const targetW = Math.max(16, Math.round(video.videoWidth * scale));
    const targetH = Math.max(16, Math.round(video.videoHeight * scale));

    if (this.canvas.width !== targetW) this.canvas.width = targetW;
    if (this.canvas.height !== targetH) this.canvas.height = targetH;
    this.ctx.drawImage(video, 0, 0, targetW, targetH);

    const previewDataUrl = this.canvas.toDataURL('image/jpeg', quality);
    const commaIdx = previewDataUrl.indexOf(',');
    const base64Jpeg = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;

    const telemetry = this.vectorEngine.getTelemetry();

    this.history.push({
      id: `snap-${now}`,
      ts: now,
      diffScore: analysis.noveltyScore,
      width: targetW,
      height: targetH,
      sourceKind,
      previewDataUrl,
    });
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }

    return {
      frame: {
        base64Jpeg,
        previewDataUrl,
        width: targetW,
        height: targetH,
        diffScore: analysis.noveltyScore,
        ts: now,
        highRes: force || analysis.edgeDensity >= 0.24,
        vectorMeta: {
          hashKey: analysis.hashKey,
          noveltyScore: analysis.noveltyScore,
          edgeDensity: analysis.edgeDensity,
          entropyScore: analysis.entropyScore,
          activeQuadrant: analysis.activeQuadrant,
          cacheHit: analysis.cacheHit,
          skipRatio: telemetry.skipRatio,
          avgComputeUs: telemetry.avgComputeUs,
          adaptiveIntervalMs: analysis.recommendedNextIntervalMs,
          reason: analysis.reason,
        },
      },
      nextIntervalMs: analysis.recommendedNextIntervalMs,
    };
  }
}

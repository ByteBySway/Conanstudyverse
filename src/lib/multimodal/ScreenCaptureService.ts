import type { CaptureSourceKind } from './types';

export interface ActiveCaptureInfo {
  sourceKind: CaptureSourceKind;
  stream: MediaStream;
  label: string;
  width: number;
  height: number;
  paused: boolean;
}

/**
 * ScreenCaptureService handles permission-based desktop screen streaming
 * (getDisplayMedia) with a graceful mobile rear-camera fallback (getUserMedia).
 * Tracks the native browser "Stop sharing" button and cleans up all tracks reliably.
 */
export class ScreenCaptureService {
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private sourceKind: CaptureSourceKind = 'screen';
  private paused = false;
  private onEndedCallback: (() => void) | null = null;

  async start(
    sourceKind: CaptureSourceKind,
    onEnded?: () => void,
  ): Promise<ActiveCaptureInfo> {
    this.stop();
    this.onEndedCallback = onEnded ?? null;
    this.sourceKind = sourceKind;
    this.paused = false;

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const secErr = new Error(
        `Screen/camera capture requires HTTPS or localhost (current: ${window.location?.protocol || 'unknown'}).`,
      );
      secErr.name = 'SecurityError';
      throw secErr;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      const unsupported = new Error('navigator.mediaDevices API is unavailable in this browser.');
      unsupported.name = 'NotSupportedError';
      throw unsupported;
    }

    let stream: MediaStream;
    if (sourceKind === 'screen') {
      if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        const unsupported = new Error(
          'Desktop screen sharing is not supported in this browser. Use Live Camera mode instead.',
        );
        unsupported.name = 'NotSupportedError';
        throw unsupported;
      }
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 10, max: 15 },
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 },
          },
          audio: false, // Mic is captured separately via RealtimeVoiceEngine at 16kHz PCM
        });
      } catch (err) {
        const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
        if (errName === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        } else {
          throw err;
        }
      }
    } else {
      if (typeof navigator.mediaDevices.getUserMedia !== 'function') {
        const unsupported = new Error('Camera capture is not supported in this browser.');
        unsupported.name = 'NotSupportedError';
        throw unsupported;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (err) {
        const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
        if (errName === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw err;
        }
      }
    }

    this.stream = stream;
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.addEventListener('ended', () => {
        if (this.stream === stream) {
          this.stop();
          this.onEndedCallback?.();
        }
      });
    }

    if (this.videoEl) {
      this.bindVideoElement(this.videoEl);
    }

    const settings = videoTrack?.getSettings?.() || {};
    return {
      sourceKind,
      stream,
      label: videoTrack?.label || (sourceKind === 'screen' ? 'Shared Screen' : 'Live Camera'),
      width: Number(settings.width) || 1280,
      height: Number(settings.height) || 720,
      paused: false,
    };
  }

  bindVideoElement(videoEl: HTMLVideoElement | null): void {
    this.videoEl = videoEl;
    if (!videoEl) return;
    if (this.stream) {
      if (videoEl.srcObject !== this.stream) {
        videoEl.srcObject = this.stream;
      }
      void videoEl.play().catch(() => {
        // Autoplay policies handled via muted inline attributes
      });
    } else {
      videoEl.srcObject = null;
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.stream) return;
    for (const track of this.stream.getVideoTracks()) {
      track.enabled = !paused;
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  isActive(): boolean {
    return Boolean(this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live'));
  }

  getSourceKind(): CaptureSourceKind {
    return this.sourceKind;
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.videoEl;
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  stop(): void {
    const active = this.stream;
    this.stream = null;
    this.paused = false;
    if (active) {
      for (const track of active.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }
}

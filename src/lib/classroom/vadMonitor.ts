/**
 * Lightweight Web Audio Voice Activity Detection (VAD) & noise-resistant mic level monitor.
 * Uses browser echoCancellation, noiseSuppression, and autoGainControl for clean speaking detection.
 */
export interface VadMonitor {
  start: (onLevel: (level: number, isSpeaking: boolean) => void) => Promise<void>;
  stop: () => void;
}

export function createVadMonitor(): VadMonitor {
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let rafId: number | null = null;
  let active = false;

  const stop = () => {
    active = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
  };

  const start = async (onLevel: (level: number, isSpeaking: boolean) => void) => {
    stop();
    if (typeof window !== 'undefined' && !window.isSecureContext) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stop();
        return;
      }

      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      active = true;

      const tick = () => {
        if (!active) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const normalized = Math.min(1, rms * 4.5);
        onLevel(normalized, normalized > 0.14);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      stop();
    }
  };

  return { start, stop };
}

import type {
  CaptureSourceKind,
  LiveLanguageCode,
  ServerToClientWsMessage,
} from './types';

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (!inputSampleRate || Math.abs(inputSampleRate - 16000) < 100) {
    return input;
  }
  const ratio = inputSampleRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    result[i] = s0 + (s1 - s0) * frac;
  }
  return result;
}

function float32ToInt16Base64(input: Float32Array): string {
  const bytes = new Uint8Array(input.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < input.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length - (binary.length % 2);
  const sampleCount = len / 2;
  const out = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < sampleCount; i += 1) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

export interface RealtimeVoiceCallbacks {
  onServerMessage: (msg: ServerToClientWsMessage) => void;
  onSocketState: (state: 'connecting' | 'open' | 'reconnecting' | 'closed', detail?: string) => void;
  onMicLevel?: (level: number) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  getEpoch: () => number;
}

export interface StartVoiceSessionOptions {
  language: LiveLanguageCode;
  voiceId: string;
  sourceKind: CaptureSourceKind;
  proactiveVision: boolean;
  idToken?: string | null;
  enableMic: boolean;
}

/**
 * RealtimeVoiceEngine manages:
 * 1) Real WebSocket transport to /ws/neuro-live with exponential-backoff auto-reconnect
 * 2) 16 kHz PCM microphone streaming input
 * 3) 24 kHz gapless PCM audio playback with click-free instant barge-in flushing
 */
export class RealtimeVoiceEngine {
  readonly id = 'gemini-live-ws' as const;
  readonly label = 'Gemini 4 Live WebSocket';
  private ws: WebSocket | null = null;
  private callbacks: RealtimeVoiceCallbacks;
  private lastOptions: StartVoiceSessionOptions | null = null;
  private intentionalClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;

  // Mic capture (16kHz PCM)
  private micStream: MediaStream | null = null;
  private micCtx: AudioContext | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micProcessor: ScriptProcessorNode | null = null;
  private micMuted = false;

  // Output playback (24kHz PCM)
  private outCtx: AudioContext | null = null;
  private outGain: GainNode | null = null;
  private scheduledSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private speaking = false;
  private speakingDecayTimer: number | null = null;
  private blockedEpochFloor = -1;

  constructor(callbacks: RealtimeVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/neuro-live`;
  }

  async connectAndStart(options: StartVoiceSessionOptions): Promise<void> {
    this.intentionalClose = false;
    this.lastOptions = options;
    this.reconnectAttempts = 0;
    this.blockedEpochFloor = -1;

    this.ensureOutputAudio();
    if (options.enableMic && !this.micStream) {
      await this.startMic();
    }
    this.openSocket();
  }

  private openSocket(): void {
    this.clearReconnectTimer();
    this.closeSocketOnly();

    const isRetry = this.reconnectAttempts > 0;
    this.callbacks.onSocketState(isRetry ? 'reconnecting' : 'connecting');

    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.callbacks.onSocketState('open');
      if (this.lastOptions) {
        this.sendJson({
          type: 'start',
          language: this.lastOptions.language,
          voiceId: this.lastOptions.voiceId,
          sourceKind: this.lastOptions.sourceKind,
          proactiveVision: this.lastOptions.proactiveVision,
          idToken: this.lastOptions.idToken || undefined,
        });
      }
      this.startHeartbeat();
    };

    ws.onmessage = (event) => {
      let msg: ServerToClientWsMessage;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'audio') {
        if (msg.epoch <= this.blockedEpochFloor || msg.epoch < this.callbacks.getEpoch()) {
          return; // Drop obsolete interrupted audio
        }
        this.enqueuePcm24k(msg.data);
        return;
      }

      if (msg.type === 'interrupted') {
        this.flushPlayback(msg.epoch);
      }

      this.callbacks.onServerMessage(msg);
    };

    ws.onerror = () => {
      // onclose handles retry messaging
    };

    ws.onclose = (ev) => {
      this.stopHeartbeat();
      if (this.intentionalClose) {
        this.callbacks.onSocketState('closed', ev.reason || 'Closed by user');
        return;
      }
      if (this.reconnectAttempts < 3 && this.lastOptions) {
        this.reconnectAttempts += 1;
        const delayMs = Math.min(8000, 1000 * 2 ** (this.reconnectAttempts - 1));
        this.callbacks.onSocketState('reconnecting', `Reconnecting (${this.reconnectAttempts}/3)…`);
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.intentionalClose) {
            this.openSocket();
          }
        }, delayMs);
      } else {
        this.callbacks.onSocketState(
          'closed',
          ev.reason || 'Live connection closed. Tap Start Live to reconnect.',
        );
      }
    };
  }

  async startMic(): Promise<void> {
    if (this.micStream && this.micStream.getAudioTracks().some((t) => t.readyState === 'live')) {
      return;
    }
    this.stopMic();

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const secErr = new Error(
        `Microphone access requires HTTPS or localhost (current: ${window.location?.protocol || 'unknown'}).`,
      );
      secErr.name = 'SecurityError';
      throw secErr;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const unsupported = new Error('Microphone capture is not supported in this browser.');
      unsupported.name = 'NotSupportedError';
      throw unsupported;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: { ideal: 1 },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
      if (errName === 'OverconstrainedError') {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } else {
        throw err;
      }
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        const unsupported = new Error('Web Audio API is not supported in this browser.');
        unsupported.name = 'NotSupportedError';
        throw unsupported;
      }

      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(2048, 1, 1);

      processor.onaudioprocess = (event) => {
        const channel = event.inputBuffer.getChannelData(0);
        if (this.micMuted) {
          this.callbacks.onMicLevel?.(0);
          return;
        }

        // Live RMS audio level for orb reactivity
        let sumSq = 0;
        for (let i = 0; i < channel.length; i += 1) {
          sumSq += channel[i] * channel[i];
        }
        const rms = Math.sqrt(sumSq / channel.length);
        this.callbacks.onMicLevel?.(Math.min(1, rms * 4.8));

        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          const resampled = downsampleTo16k(channel, ctx.sampleRate);
          const base64 = float32ToInt16Base64(resampled);
          this.sendJson({ type: 'audio', data: base64 });
        }
      };

      source.connect(processor);
      processor.connect(ctx.destination);
      this.micStream = stream;
      this.micCtx = ctx;
      this.micSource = source;
      this.micProcessor = processor;
    } catch (setupErr) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.stopMic();
      throw setupErr;
    }
  }

  hasLiveMic(): boolean {
    return Boolean(
      this.micStream && this.micStream.getAudioTracks().some((t) => t.readyState === 'live'),
    );
  }

  releaseMic(): void {
    this.stopMic();
  }

  setMicMuted(muted: boolean): void {
    this.micMuted = muted;
    if (muted) {
      this.callbacks.onMicLevel?.(0);
    }
    if (this.micStream) {
      for (const track of this.micStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  isMicMuted(): boolean {
    return this.micMuted;
  }

  sendVideoFrame(base64Jpeg: string, tabChanged = false): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendJson({ type: 'video_frame', data: base64Jpeg, tabChanged });
    return true;
  }

  sendText(text: string): boolean {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendJson({ type: 'text', text: clean });
    return true;
  }

  sendInterrupt(steerText?: string): void {
    this.flushPlayback(this.callbacks.getEpoch());
    this.sendJson({
      type: 'interrupt',
      steerText: steerText?.trim() || undefined,
    });
  }

  sendContextUpdate(update: {
    language?: LiveLanguageCode;
    sourceKind?: CaptureSourceKind;
    note?: string;
  }): void {
    if (this.lastOptions) {
      if (update.language) this.lastOptions.language = update.language;
      if (update.sourceKind) this.lastOptions.sourceKind = update.sourceKind;
    }
    this.sendJson({
      type: 'context_update',
      ...update,
    });
  }

  sendConfirmationResponse(id: string, approved: boolean): void {
    this.sendJson({
      type: 'confirmation_response',
      id,
      approved,
    });
  }

  /**
   * Immediately halts all queued 24kHz PCM audio with a quick click-free fade
   * and blocks stale chunks from earlier epochs.
   */
  flushPlayback(newEpoch?: number): void {
    if (typeof newEpoch === 'number') {
      this.blockedEpochFloor = Math.max(this.blockedEpochFloor, newEpoch - 1);
    }

    if (this.outCtx && this.outGain) {
      const now = this.outCtx.currentTime;
      try {
        this.outGain.gain.cancelScheduledValues(now);
        this.outGain.gain.setValueAtTime(this.outGain.gain.value, now);
        this.outGain.gain.linearRampToValueAtTime(0, now + 0.02);
        this.outGain.gain.setValueAtTime(1, now + 0.03);
      } catch {
        // ignore audio param race
      }
    }

    for (const src of this.scheduledSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore already ended source
      }
    }
    this.scheduledSources.clear();
    if (this.outCtx) {
      this.nextStartTime = this.outCtx.currentTime;
    }
    this.setSpeaking(false);
  }

  stop(): void {
    this.intentionalClose = true;
    this.lastOptions = null;
    this.clearReconnectTimer();
    this.stopHeartbeat();

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendJson({ type: 'stop' });
    }
    this.closeSocketOnly();
    this.flushPlayback();
    this.stopMic();
  }

  private ensureOutputAudio(): void {
    if (!this.outCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.outCtx = new AudioCtx({ sampleRate: 24000 });
      } catch {
        this.outCtx = new AudioCtx();
      }
      this.outGain = this.outCtx.createGain();
      this.outGain.gain.value = 1;
      this.outGain.connect(this.outCtx.destination);
      this.nextStartTime = this.outCtx.currentTime;
    }
    if (this.outCtx.state === 'suspended') {
      void this.outCtx.resume().catch(() => {});
    }
  }

  private enqueuePcm24k(base64: string): void {
    this.ensureOutputAudio();
    if (!this.outCtx || !this.outGain) return;

    const samples = base64PcmToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = this.outCtx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const source = this.outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outGain);

    const now = this.outCtx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.025;
    }
    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;
    this.scheduledSources.add(source);
    this.setSpeaking(true);

    source.onended = () => {
      this.scheduledSources.delete(source);
      if (this.scheduledSources.size === 0) {
        if (this.speakingDecayTimer) window.clearTimeout(this.speakingDecayTimer);
        this.speakingDecayTimer = window.setTimeout(() => {
          if (this.scheduledSources.size === 0) {
            this.setSpeaking(false);
          }
        }, 180);
      }
    };
  }

  private setSpeaking(value: boolean): void {
    if (this.speaking === value) return;
    this.speaking = value;
    this.callbacks.onSpeakingChange?.(value);
  }

  private stopMic(): void {
    try {
      this.micProcessor?.disconnect();
      this.micSource?.disconnect();
    } catch {
      // ignore
    }
    this.micProcessor = null;
    this.micSource = null;

    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.micStream = null;
    }
    if (this.micCtx) {
      void this.micCtx.close().catch(() => {});
      this.micCtx = null;
    }
    this.callbacks.onMicLevel?.(0);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendJson({ type: 'ping' });
      }
    }, 20_000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocketOnly(): void {
    if (!this.ws) return;
    const old = this.ws;
    this.ws = null;
    old.onopen = null;
    old.onmessage = null;
    old.onerror = null;
    old.onclose = null;
    try {
      old.close();
    } catch {
      // ignore
    }
  }

  private sendJson(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }
}

import type {
  CaptureSourceKind,
  LiveLanguageCode,
  ServerToClientWsMessage,
} from './types';

export type NeuroPerformanceProfile = 'turbo' | 'balanced' | 'detail';

/**
 * High-speed AudioWorklet processor source running on a dedicated audio thread.
 * Emits compact PCM buffers (~20ms at 16 kHz) without blocking the React UI thread.
 */
const MIC_WORKLET_CODE = `
class ConanMicCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetChunk = 320;
    this.buffer = new Float32Array(this.targetChunk * 4);
    this.writeOffset = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const ch = input[0];
    let i = 0;
    while (i < ch.length) {
      const remaining = this.targetChunk - this.writeOffset;
      const take = Math.min(remaining, ch.length - i);
      this.buffer.set(ch.subarray(i, i + take), this.writeOffset);
      this.writeOffset += take;
      i += take;
      if (this.writeOffset >= this.targetChunk) {
        const out = new Float32Array(this.targetChunk);
        out.set(this.buffer.subarray(0, this.targetChunk));
        this.port.postMessage(out, [out.buffer]);
        this.writeOffset = 0;
      }
    }
    return true;
  }
}
registerProcessor('conan-mic-capture', ConanMicCaptureProcessor);
`;

const FAST_B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function uint8ToBase64Fast(bytes: Uint8Array): string {
  const len = bytes.length;
  let result = '';
  const extra = len % 3;
  const mainLen = len - extra;
  for (let i = 0; i < mainLen; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    result +=
      FAST_B64_CHARS[(n >> 18) & 63] +
      FAST_B64_CHARS[(n >> 12) & 63] +
      FAST_B64_CHARS[(n >> 6) & 63] +
      FAST_B64_CHARS[n & 63];
  }
  if (extra === 1) {
    const n = bytes[mainLen];
    result += FAST_B64_CHARS[n >> 2] + FAST_B64_CHARS[(n & 3) << 4] + '==';
  } else if (extra === 2) {
    const n = (bytes[mainLen] << 8) | bytes[mainLen + 1];
    result +=
      FAST_B64_CHARS[(n >> 10) & 63] +
      FAST_B64_CHARS[(n >> 4) & 63] +
      FAST_B64_CHARS[(n & 15) << 2] +
      '=';
  }
  return result;
}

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

export function float32ToInt16Base64(input: Float32Array): string {
  const bytes = new Uint8Array(input.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < input.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return uint8ToBase64Fast(bytes);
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
  onLatencySample?: (latencyMs: number) => void;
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

const SILENCE_RMS_THRESHOLD = 0.0045;
const SILENCE_HANGOVER_MS = 380;

/**
 * RealtimeVoiceEngine (Freefall-Turbo Upgrade):
 * 1) Low-latency AudioWorklet mic pipeline (~20ms chunks off main thread) with ScriptProcessor(512) fallback
 * 2) Smart RMS silence gate with 380ms hangover to eliminate idle dead-air packets
 * 3) Zero-spread fast base64 encoder & adaptive 12-24ms output jitter buffer
 * 4) Real end-to-end turn latency tracking (command sent -> first audio/transcript byte)
 * 5) Force-frame bypass for instant command-grounded screen understanding
 */
export class RealtimeVoiceEngine {
  readonly id = 'gemini-live-ws' as const;
  readonly label = 'Gemini 4 Live WebSocket (Turbo)';
  private ws: WebSocket | null = null;
  private callbacks: RealtimeVoiceCallbacks;
  private lastOptions: StartVoiceSessionOptions | null = null;
  private intentionalClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private profile: NeuroPerformanceProfile = 'turbo';

  // Mic capture (16kHz PCM)
  private micStream: MediaStream | null = null;
  private micCtx: AudioContext | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micProcessor: ScriptProcessorNode | null = null;
  private micWorklet: AudioWorkletNode | null = null;
  private micWorkletUrl: string | null = null;
  private micMuted = false;
  private lastVoiceActivityAt = 0;

  // Output playback (24kHz PCM)
  private outCtx: AudioContext | null = null;
  private outGain: GainNode | null = null;
  private scheduledSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private speaking = false;
  private speakingDecayTimer: number | null = null;
  private blockedEpochFloor = -1;

  // Real measured turn latency
  private pendingTurnStartMs: number | null = null;

  constructor(callbacks: RealtimeVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  setPerformanceProfile(profile: NeuroPerformanceProfile): void {
    this.profile = profile;
  }

  getPerformanceProfile(): NeuroPerformanceProfile {
    return this.profile;
  }

  private getJitterLeadSeconds(): number {
    if (this.profile === 'turbo') return 0.012;
    if (this.profile === 'detail') return 0.024;
    return 0.018;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/neuro-live`;
  }

  prewarmOutputAudio(): void {
    this.ensureOutputAudio();
  }

  async connectAndStart(options: StartVoiceSessionOptions): Promise<void> {
    this.intentionalClose = false;
    this.lastOptions = options;
    this.reconnectAttempts = 0;
    this.blockedEpochFloor = -1;
    this.pendingTurnStartMs = null;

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
          performanceProfile: this.profile,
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
          return;
        }
        this.recordFirstResponseLatency();
        this.enqueuePcm24k(msg.data);
        return;
      }

      if (
        msg.type === 'output_transcript' ||
        msg.type === 'annotation_add' ||
        msg.type === 'diagram_show'
      ) {
        this.recordFirstResponseLatency();
      }

      if (msg.type === 'interrupted') {
        this.pendingTurnStartMs = null;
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
        const delayMs = Math.min(4000, 600 * 2 ** (this.reconnectAttempts - 1));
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

  private recordFirstResponseLatency(): void {
    if (this.pendingTurnStartMs === null) return;
    const elapsed = Math.max(1, Math.round(performance.now() - this.pendingTurnStartMs));
    this.pendingTurnStartMs = null;
    this.callbacks.onLatencySample?.(elapsed);
  }

  private handleMicFrame(channel: Float32Array, sampleRate: number): void {
    if (this.micMuted) {
      this.callbacks.onMicLevel?.(0);
      return;
    }

    let sumSq = 0;
    for (let i = 0; i < channel.length; i += 1) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, channel.length));
    this.callbacks.onMicLevel?.(Math.min(1, rms * 5.0));

    const now = performance.now();
    if (rms >= SILENCE_RMS_THRESHOLD) {
      this.lastVoiceActivityAt = now;
    }

    // Smart silence gate: skip dead-air chunks to reduce WS traffic & boost turn responsiveness
    const withinHangover = now - this.lastVoiceActivityAt <= SILENCE_HANGOVER_MS;
    if (!withinHangover && this.profile !== 'detail') {
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const resampled = downsampleTo16k(channel, sampleRate);
      const base64 = float32ToInt16Base64(resampled);
      this.sendJson({ type: 'audio', data: base64 });
    }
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
        ctx = new AudioCtx({ sampleRate: 16000, latencyHint: 'interactive' });
      } catch {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      let attachedWorklet = false;

      if (typeof AudioWorkletNode !== 'undefined' && ctx.audioWorklet) {
        try {
          const blob = new Blob([MIC_WORKLET_CODE], { type: 'application/javascript' });
          const url = URL.createObjectURL(blob);
          await ctx.audioWorklet.addModule(url);
          const worklet = new AudioWorkletNode(ctx, 'conan-mic-capture');
          worklet.port.onmessage = (ev) => {
            if (ev.data instanceof Float32Array) {
              this.handleMicFrame(ev.data, ctx.sampleRate);
            }
          };
          source.connect(worklet);
          worklet.connect(ctx.destination);
          this.micWorklet = worklet;
          this.micWorkletUrl = url;
          attachedWorklet = true;
        } catch {
          // Gracefully fall back to low-buffer ScriptProcessorNode below
          if (this.micWorkletUrl) {
            URL.revokeObjectURL(this.micWorkletUrl);
            this.micWorkletUrl = null;
          }
        }
      }

      if (!attachedWorklet) {
        const processor = ctx.createScriptProcessor(512, 1, 1);
        processor.onaudioprocess = (event) => {
          this.handleMicFrame(event.inputBuffer.getChannelData(0), ctx.sampleRate);
        };
        source.connect(processor);
        processor.connect(ctx.destination);
        this.micProcessor = processor;
      }

      this.micStream = stream;
      this.micCtx = ctx;
      this.micSource = source;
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

  isSocketOpen(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  reconnectSocket(): void {
    if (!this.lastOptions) return;
    this.intentionalClose = false;
    this.reconnectAttempts = 0;
    this.openSocket();
  }

  sendVideoFrame(
    base64Jpeg: string,
    tabChanged = false,
    force = false,
    frameHash?: string,
  ): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendJson({
      type: 'video_frame',
      data: base64Jpeg,
      tabChanged,
      force,
      frameHash: frameHash || undefined,
    });
    return true;
  }

  sendText(text: string): boolean {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.pendingTurnStartMs = performance.now();
    this.sendJson({ type: 'text', text: clean });
    return true;
  }

  sendInterrupt(steerText?: string): void {
    this.flushPlayback(this.callbacks.getEpoch());
    this.pendingTurnStartMs = steerText?.trim() ? performance.now() : null;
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

  flushPlayback(newEpoch?: number): void {
    if (typeof newEpoch === 'number') {
      this.blockedEpochFloor = Math.max(this.blockedEpochFloor, newEpoch - 1);
    }

    if (this.outCtx && this.outGain) {
      const now = this.outCtx.currentTime;
      try {
        this.outGain.gain.cancelScheduledValues(now);
        this.outGain.gain.setValueAtTime(this.outGain.gain.value, now);
        this.outGain.gain.linearRampToValueAtTime(0, now + 0.015);
        this.outGain.gain.setValueAtTime(1, now + 0.022);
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
    if (this.speakingDecayTimer !== null) {
      window.clearTimeout(this.speakingDecayTimer);
      this.speakingDecayTimer = null;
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
    this.pendingTurnStartMs = null;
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
        this.outCtx = new AudioCtx({ sampleRate: 24000, latencyHint: 'interactive' });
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

    const lead = this.getJitterLeadSeconds();
    const now = this.outCtx.currentTime;
    if (this.nextStartTime < now + 0.008) {
      this.nextStartTime = now + lead;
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
        }, 120);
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
      if (this.micWorklet) {
        this.micWorklet.port.onmessage = null;
        this.micWorklet.port.close();
        this.micWorklet.disconnect();
      }
      this.micProcessor?.disconnect();
      this.micSource?.disconnect();
    } catch {
      // ignore
    }
    if (this.micWorkletUrl) {
      URL.revokeObjectURL(this.micWorkletUrl);
      this.micWorkletUrl = null;
    }
    this.micWorklet = null;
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

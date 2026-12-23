import { openLearnTtsStream, type LearnTtsStreamEvent } from '../conanLearnClient';
import type { LearnLanguage } from '../../types/learn';

export interface StreamingPcmPlayOptions {
  text: string;
  language: LearnLanguage;
  voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  liveVoiceId?: string;
  stylePrompt?: string;
  playbackRate?: number;
  startRatio?: number; // 0..1 seek offset inside cached clip for accurate rewind/forward
  cacheKey?: string;
  onStart?: () => void;
  onMeta?: (engine: 'gemini_live' | 'cartesia', voiceId: string) => void;
  onProgress?: (ratio: number) => void;
  onEnd?: () => void;
}

interface CachedPcmClip {
  sampleRate: number;
  engine: 'gemini_live' | 'cartesia';
  voiceId: string;
  chunks: Float32Array[];
  totalSamples: number;
}

const MAX_PCM_CACHE = 24;
const pcmCache = new Map<string, CachedPcmClip>();
const PREBUFFER_SAMPLES = 2400; // ~100ms at 24kHz for smooth, stutter-free startup

function cachePcmClip(key: string, clip: CachedPcmClip): void {
  if (!key || !clip.chunks.length) return;
  if (pcmCache.size >= MAX_PCM_CACHE) {
    const oldest = pcmCache.keys().next().value;
    if (oldest) pcmCache.delete(oldest);
  }
  pcmCache.set(key, clip);
}

/**
 * Decodes base64 raw 16-bit little-endian mono PCM into normalized Float32 samples (-1..1).
 * Never uses AudioContext.decodeAudioData on raw headerless streams.
 */
function decodePcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const sampleCount = Math.floor(binary.length / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let value = (hi << 8) | lo;
    if (value >= 0x8000) value -= 0x10000;
    out[i] = value / 32768;
  }
  return out;
}

export interface StreamingPcmPlayer {
  playStream: (opts: StreamingPcmPlayOptions) => Promise<{ engine: 'gemini_live' | 'cartesia'; voiceId: string }>;
  setPlaybackRate: (rate: number) => void;
  stop: () => void;
}

/**
 * Gapless Web Audio streaming PCM player with:
 * - Jitter pre-buffering (~100ms) to eliminate stuttering on variable networks
 * - Precise nextStartTime scheduling to prevent gaps or overlaps
 * - Micro gain-ramp fades to prevent clicks/pops on start & interrupt
 * - Live playbackRate adjustment without stopping playback
 * - Real-time AudioContext clock progress tracking for synchronized board visuals
 */
export function createStreamingPcmPlayer(): StreamingPcmPlayer {
  let audioCtx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let activeSources: AudioBufferSourceNode[] = [];
  let activeAbort: AbortController | null = null;
  let rafId: number | null = null;
  let runToken = 0;
  let playbackRate = 1;

  const ensureContext = async (sampleRate: number): Promise<AudioContext> => {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new Ctor({ sampleRate });
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    return audioCtx;
  };

  const stopRaf = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const stop = () => {
    runToken += 1;
    stopRaf();
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    // Smooth 10ms fade-out prevents audible click/pop when user interrupts mid-word
    if (audioCtx && masterGain && audioCtx.state === 'running') {
      try {
        const now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.012);
      } catch {
        // ignore
      }
    }
    const toStop = activeSources;
    activeSources = [];
    for (const src of toStop) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    if (audioCtx && masterGain) {
      try {
        const now = audioCtx.currentTime;
        masterGain.gain.setValueAtTime(1, now + 0.02);
      } catch {
        // ignore
      }
    }
  };

  const setPlaybackRate = (rate: number) => {
    playbackRate = Math.max(0.75, Math.min(1.5, rate));
    for (const src of activeSources) {
      try {
        src.playbackRate.value = playbackRate;
      } catch {
        // ignore
      }
    }
  };

  const playStream = async (
    opts: StreamingPcmPlayOptions,
  ): Promise<{ engine: 'gemini_live' | 'cartesia'; voiceId: string }> => {
    stop();
    const myToken = runToken;
    playbackRate = Math.max(0.75, Math.min(1.5, opts.playbackRate ?? playbackRate));

    const cached = opts.cacheKey ? pcmCache.get(opts.cacheKey) : undefined;
    const sampleRate = cached?.sampleRate || 24000;
    const ctx = await ensureContext(sampleRate);
    if (myToken !== runToken) throw new Error('Cancelled');

    if (masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(1, now + 0.015);
    }

    const estimatedDurationSec = Math.max(
      2.2,
      Math.min(35, (opts.text.split(/\s+/).length * 0.36) / playbackRate),
    );

    let nextStartTime = ctx.currentTime + 0.05;
    let firstStartTime: number | null = null;
    let scheduledDurationSec = 0;
    let seekOffsetRatio = Math.max(0, Math.min(0.98, Number.isFinite(opts.startRatio) ? Number(opts.startRatio) : 0));
    let fullClipDurationSec = cached
      ? Math.max(0.25, cached.totalSamples / Math.max(1, cached.sampleRate) / playbackRate)
      : estimatedDurationSec;
    let streamDone = false;
    let engineUsed: 'gemini_live' | 'cartesia' = cached?.engine || 'gemini_live';
    let voiceUsed = cached?.voiceId || opts.liveVoiceId || 'en-in-assistant-10';
    let notifiedStart = false;
    let totalSamples = 0;
    let pendingChunks: Float32Array[] = [];
    let pendingSamples = 0;
    const recordChunks: Float32Array[] = [];

    const finishWaiters: Array<() => void> = [];
    const checkFinished = () => {
      if (myToken !== runToken) return;
      if (streamDone && activeSources.length === 0 && pendingSamples === 0) {
        stopRaf();
        opts.onProgress?.(1);
        opts.onEnd?.();
        while (finishWaiters.length) finishWaiters.pop()?.();
      }
    };

    const startProgressLoop = () => {
      if (rafId !== null) return;
      const tick = () => {
        if (myToken !== runToken || !audioCtx) return;
        if (firstStartTime !== null) {
          const played = Math.max(0, audioCtx.currentTime - firstStartTime);
          const denom = streamDone
            ? Math.max(fullClipDurationSec, 0.25)
            : Math.max(estimatedDurationSec, scheduledDurationSec + 0.6);
          const ratio = Math.min(
            streamDone ? 0.99 : 0.96,
            seekOffsetRatio + played / denom,
          );
          opts.onProgress?.(ratio);
        }
        if (!streamDone || activeSources.length > 0) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const scheduleFloat32 = (samples: Float32Array, sr: number) => {
      if (myToken !== runToken || !samples.length || !audioCtx || !masterGain) return;
      const buffer = audioCtx.createBuffer(1, samples.length, sr);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);

      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = playbackRate;
      source.connect(masterGain);

      const startAt = Math.max(audioCtx.currentTime + 0.015, nextStartTime);
      if (firstStartTime === null) firstStartTime = startAt;
      source.start(startAt);
      const effectiveDur = buffer.duration / playbackRate;
      nextStartTime = startAt + effectiveDur;
      scheduledDurationSec += effectiveDur;

      activeSources.push(source);
      if (!notifiedStart) {
        notifiedStart = true;
        opts.onMeta?.(engineUsed, voiceUsed);
        opts.onStart?.();
        startProgressLoop();
      }

      source.onended = () => {
        activeSources = activeSources.filter((s) => s !== source);
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        checkFinished();
      };
    };

    const flushPending = () => {
      if (!pendingSamples) return;
      const merged = new Float32Array(pendingSamples);
      let offset = 0;
      for (const c of pendingChunks) {
        merged.set(c, offset);
        offset += c.length;
      }
      pendingChunks = [];
      pendingSamples = 0;
      scheduleFloat32(merged, sampleRate);
    };

    // Instant 0ms cached replay WITH sample-accurate rewind/forward seeking
    if (cached) {
      const targetStartSample = Math.floor(cached.totalSamples * seekOffsetRatio);
      let cursor = 0;
      let scheduledAny = false;
      for (const chunk of cached.chunks) {
        const chunkEnd = cursor + chunk.length;
        if (chunkEnd > targetStartSample) {
          const sliceOffset = Math.max(0, targetStartSample - cursor);
          const slice = sliceOffset > 0 ? chunk.subarray(sliceOffset) : chunk;
          if (slice.length > 0) {
            scheduleFloat32(slice, cached.sampleRate);
            scheduledAny = true;
          }
        }
        cursor = chunkEnd;
      }
      streamDone = true;
      if (!scheduledAny) {
        opts.onProgress?.(1);
        opts.onEnd?.();
        return { engine: engineUsed, voiceId: voiceUsed };
      }
      await new Promise<void>((resolve) => {
        finishWaiters.push(resolve);
        checkFinished();
      });
      return { engine: engineUsed, voiceId: voiceUsed };
    }
    // Live stream always starts fresh from 0 if clip is not cached yet
    seekOffsetRatio = 0;

    const abort = new AbortController();
    activeAbort = abort;

    try {
      const response = await openLearnTtsStream({
        text: opts.text,
        language: opts.language,
        voiceName: opts.voiceName,
        liveVoiceId: opts.liveVoiceId,
        stylePrompt: opts.stylePrompt,
        signal: abort.signal,
      });

      if (!response.body) {
        throw new Error('Streaming audio response body missing.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let lineBuf = '';
      let streamError: string | null = null;

      while (true) {
        if (myToken !== runToken) break;
        const { done, value } = await reader.read();
        if (done) break;
        lineBuf += decoder.decode(value, { stream: true });
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let ev: LearnTtsStreamEvent;
          try {
            ev = JSON.parse(line) as LearnTtsStreamEvent;
          } catch {
            continue;
          }
          if (ev.type === 'meta') {
            engineUsed = ev.engine === 'cartesia' ? 'cartesia' : 'gemini_live';
            voiceUsed = ev.voiceId || voiceUsed;
          } else if (ev.type === 'audio' && ev.pcm) {
            const floats = decodePcm16Base64ToFloat32(ev.pcm);
            if (!floats.length) continue;
            recordChunks.push(floats);
            totalSamples += floats.length;
            if (!notifiedStart) {
              pendingChunks.push(floats);
              pendingSamples += floats.length;
              if (pendingSamples >= PREBUFFER_SAMPLES) {
                flushPending();
              }
            } else {
              scheduleFloat32(floats, sampleRate);
            }
          } else if (ev.type === 'error') {
            streamError = ev.error || 'Voice stream failed.';
          }
        }
      }

      if (myToken !== runToken) {
        return { engine: engineUsed, voiceId: voiceUsed };
      }

      // Flush remaining pre-buffered audio (short sentences shorter than jitter buffer)
      flushPending();

      if (totalSamples === 0) {
        throw new Error(streamError || 'No audio received from live voice stream.');
      }

      if (opts.cacheKey) {
        cachePcmClip(opts.cacheKey, {
          sampleRate,
          engine: engineUsed,
          voiceId: voiceUsed,
          chunks: recordChunks,
          totalSamples,
        });
      }
      fullClipDurationSec = Math.max(0.25, totalSamples / Math.max(1, sampleRate) / playbackRate);

      streamDone = true;
      await new Promise<void>((resolve) => {
        finishWaiters.push(resolve);
        checkFinished();
      });

      return { engine: engineUsed, voiceId: voiceUsed };
    } finally {
      if (activeAbort === abort) activeAbort = null;
    }
  };

  return { playStream, setPlaybackRate, stop };
}

export function hasCachedPcmClip(key: string): boolean {
  return Boolean(key && pcmCache.has(key));
}

export async function prefetchLivePcmClip(opts: {
  text: string;
  language: LearnLanguage;
  voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  liveVoiceId?: string;
  stylePrompt?: string;
  cacheKey: string;
}): Promise<void> {
  if (!opts.cacheKey || pcmCache.has(opts.cacheKey)) return;
  try {
    const response = await openLearnTtsStream({
      text: opts.text,
      language: opts.language,
      voiceName: opts.voiceName,
      liveVoiceId: opts.liveVoiceId,
      stylePrompt: opts.stylePrompt,
    });
    if (!response.body) return;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let lineBuf = '';
    const chunks: Float32Array[] = [];
    let totalSamples = 0;
    let engine: 'gemini_live' | 'cartesia' = 'gemini_live';
    let voiceId = opts.liveVoiceId || 'en-in-assistant-10';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      lineBuf += decoder.decode(value, { stream: true });
      const lines = lineBuf.split('\n');
      lineBuf = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          const ev = JSON.parse(line) as LearnTtsStreamEvent;
          if (ev.type === 'meta') {
            engine = ev.engine === 'cartesia' ? 'cartesia' : 'gemini_live';
            voiceId = ev.voiceId || voiceId;
          } else if (ev.type === 'audio' && ev.pcm) {
            const floats = decodePcm16Base64ToFloat32(ev.pcm);
            if (floats.length) {
              chunks.push(floats);
              totalSamples += floats.length;
            }
          }
        } catch {
          // ignore malformed line
        }
      }
    }

    if (totalSamples > 0) {
      cachePcmClip(opts.cacheKey, {
        sampleRate: 24000,
        engine,
        voiceId,
        chunks,
        totalSamples,
      });
    }
  } catch {
    // Silent prefetch failure
  }
}

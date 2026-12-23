import {
  fetchLearnVoiceStatus,
  requestLearnTts,
  type LearnVoiceStatus,
} from '../conanLearnClient';
import { refineVoiceTranscript } from '../conanChatClient';
import { resolveVoicePreset } from './voicePresets';
import { normalizeTextForNaturalSpeech } from './speechNormalizer';
import {
  createStreamingPcmPlayer,
  hasCachedPcmClip,
  prefetchLivePcmClip,
  type StreamingPcmPlayer,
} from './streamingPcmPlayer';
import type { NeuroLanguage } from './types';

export interface SttCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface SttEngine {
  readonly id: string;
  readonly supported: boolean;
  start(language: NeuroLanguage, callbacks: SttCallbacks): void;
  stop(): void;
  abort(): void;
}

export type TtsEngineKind =
  | 'owner_clone'
  | 'elevenlabs'
  | 'cartesia'
  | 'gemini_live'
  | 'gemini_neural'
  | 'browser_tts';

export interface TtsEngine {
  readonly id: string;
  speak(params: {
    text: string;
    language: NeuroLanguage;
    preferNeural: boolean;
    presetId?: string;
    playbackRate?: number;
    startRatio?: number; // 0..1 accurate seek offset inside narration clip
    onStart?: () => void;
    onProgress?: (ratio: number, spokenText: string) => void;
    onEngineUsed?: (engine: TtsEngineKind, label: string) => void;
    onEnd?: () => void;
    onError?: (msg: string) => void;
  }): Promise<void>;
  setPlaybackRate?: (rate: number) => void;
  stop(): void;
}

export function detectSpeechLanguage(text: string, fallback: NeuroLanguage): NeuroLanguage {
  const sample = text.trim();
  if (!sample) return fallback;
  if (/[\u0900-\u097F]/.test(sample)) return 'hi-IN';
  const hinglishHits =
    /\b(hai|hain|nahi|kya|kaise|kyu|samjha|batao|bata|karo|bhai|yaar|mein|aur|woh|yeh|iska|uska|hota|hoti|paani|samajh|chalo)\b/i.test(
      sample,
    );
  if (hinglishHits) return 'hinglish';
  if (sample.split(/\s+/).length >= 4 && /^[a-zA-Z0-9\s.,?!'"()-]+$/.test(sample)) {
    return 'en-IN';
  }
  return fallback;
}

function toLearnLanguage(language: NeuroLanguage): 'hindi' | 'english' | 'hinglish' {
  if (language === 'hi-IN') return 'hindi';
  if (language === 'en-IN') return 'english';
  return 'hinglish';
}

function buildCacheKey(presetId: string | undefined, language: NeuroLanguage, text: string): string {
  return `${presetId || 'default'}|${language}|${text.slice(0, 220)}`;
}

interface CachedTtsEntry {
  blob: Blob;
  engine: TtsEngineKind;
  label: string;
}

const MAX_TTS_CACHE = 24;
const ttsAudioCache = new Map<string, CachedTtsEntry>();

function setCachedTts(key: string, entry: CachedTtsEntry): void {
  if (ttsAudioCache.size >= MAX_TTS_CACHE) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, entry);
}

export async function prefetchNeuralTts(params: {
  text: string;
  language: NeuroLanguage;
  presetId?: string;
}): Promise<void> {
  const spokenText = sanitizeTextForSpeech(params.text);
  if (!spokenText) return;
  const cacheKey = buildCacheKey(params.presetId, params.language, spokenText);
  if (hasCachedPcmClip(cacheKey) || ttsAudioCache.has(cacheKey)) return;

  try {
    const status = await getCachedVoiceStatus();
    if (!status.neuralTtsAvailable && !status.cloneConfigured && !status.geminiLiveAvailable) return;
    const preset = resolveVoicePreset(params.presetId, status.cloneConfigured);
    const useElevenLabs =
      (preset.voiceSource === 'owner_clone' && status.cloneConfigured) ||
      Boolean(status.elevenLabsConfigured);

    if (useElevenLabs) {
      const ttsRes = await requestLearnTts({
        text: spokenText,
        language: toLearnLanguage(params.language),
        voiceSource: preset.voiceSource === 'owner_clone' && status.cloneConfigured ? 'owner_clone' : 'studio_ai',
        voiceName: preset.voiceName,
        liveVoiceId: preset.liveVoiceId,
        elevenLabsVoiceId: preset.elevenLabsVoiceId,
        stylePrompt: preset.stylePrompt[params.language] || preset.stylePrompt.hinglish,
        fastMode: true,
      });
      const binary = atob(ttsRes.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: ttsRes.mimeType || 'audio/mpeg' });
      const label =
        ttsRes.engine === 'owner_clone'
          ? `${status.ownerVoiceName || 'Cloned'} (ElevenLabs)`
          : `${preset.name} (ElevenLabs)`;
      setCachedTts(cacheKey, { blob, engine: ttsRes.engine, label });
      return;
    }

    // Default: prefetch streaming raw 24kHz PCM from Gemini 4 Live (or Cartesia)
    await prefetchLivePcmClip({
      text: spokenText,
      language: toLearnLanguage(params.language),
      voiceName: preset.voiceName,
      liveVoiceId: preset.liveVoiceId,
      stylePrompt: preset.stylePrompt[params.language] || preset.stylePrompt.hinglish,
      cacheKey,
    });
  } catch {
    // Silent prefetch failure — live play will stream normally
  }
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function resolveBcp47Language(language: NeuroLanguage): string {
  if (language === 'hi-IN') return 'hi-IN';
  return 'en-IN';
}

export function createBrowserSttEngine(): SttEngine {
  const Ctor = getSpeechRecognitionCtor();
  let recognition: SpeechRecognitionLike | null = null;
  let manuallyStopped = false;

  return {
    id: 'browser-web-speech',
    supported: Boolean(Ctor),
    start(language, callbacks) {
      if (!Ctor) {
        callbacks.onError(
          'Live speech recognition is not supported in this browser. Try Chrome, Edge, or Android Chrome, or type below.',
        );
        return;
      }

      if (recognition) {
        try {
          manuallyStopped = true;
          recognition.abort();
        } catch {
          // ignore
        }
        recognition = null;
      }

      manuallyStopped = false;
      const rec = new Ctor();
      rec.lang = resolveBcp47Language(language);
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let accumulatedFinal = '';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const item = event.results[i];
          const text = item?.[0]?.transcript || '';
          if (item.isFinal) {
            accumulatedFinal += `${text} `;
          } else {
            interim += text;
          }
        }
        const combined = `${accumulatedFinal}${interim}`.replace(/\s+/g, ' ').trim();
        if (combined) {
          callbacks.onInterim(combined);
        }
      };

      rec.onerror = (event) => {
        if (manuallyStopped) return;
        const code = event?.error || 'unknown';
        if (code === 'no-speech' || code === 'aborted') return;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          callbacks.onError(
            'Microphone access is blocked. Allow microphone permission in your browser settings and try again.',
          );
          return;
        }
        if (code === 'network') {
          callbacks.onError(
            'Voice recognition needs an internet connection in this browser. Check your network or type instead.',
          );
          return;
        }
        callbacks.onError(`Voice capture error (${code}). Please try tapping the mic again.`);
      };

      rec.onend = () => {
        const finalText = accumulatedFinal.replace(/\s+/g, ' ').trim();
        if (finalText) {
          callbacks.onFinal(finalText);
        }
        recognition = null;
        callbacks.onEnd();
      };

      recognition = rec;
      try {
        rec.start();
      } catch {
        recognition = null;
        callbacks.onError('Could not start the microphone. Wait a moment and tap again.');
      }
    },
    stop() {
      if (!recognition) return;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
    abort() {
      if (!recognition) return;
      manuallyStopped = true;
      try {
        recognition.abort();
      } catch {
        // ignore
      }
      recognition = null;
    },
  };
}

/**
 * Strips Markdown, code blocks, LaTeX, chemistry subscripts, URLs, and emojis into
 * clean conversational spoken words matching the server normalizer.
 */
export function sanitizeTextForSpeech(raw: string): string {
  return normalizeTextForNaturalSpeech(raw, 900);
}

let cachedVoiceStatus: LearnVoiceStatus | null = null;

export async function getCachedVoiceStatus(): Promise<LearnVoiceStatus> {
  if (cachedVoiceStatus) return cachedVoiceStatus;
  cachedVoiceStatus = await fetchLearnVoiceStatus().catch(() => ({
    elevenLabsConfigured: false,
    cartesiaConfigured: false,
    geminiLiveAvailable: false,
    primaryEngine: 'browser_tts' as const,
    cloneConfigured: false,
    neuralTtsAvailable: false,
    ownerVoiceName: 'CONAN',
  }));
  return cachedVoiceStatus;
}

export function createHybridTtsEngine(): TtsEngine {
  let pcmPlayer: StreamingPcmPlayer | null = null;
  let activeAudio: HTMLAudioElement | null = null;
  let activeObjectUrl: string | null = null;
  let activeAbort: AbortController | null = null;
  let rafId: number | null = null;
  let progressTimer: number | null = null;
  let cancelled = false;
  let currentRate = 1;

  const ensurePcmPlayer = () => {
    if (!pcmPlayer) pcmPlayer = createStreamingPcmPlayer();
    return pcmPlayer;
  };

  const stopTimers = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (progressTimer !== null) {
      window.clearInterval(progressTimer);
      progressTimer = null;
    }
  };

  const cleanupAudio = () => {
    stopTimers();
    pcmPlayer?.stop();
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.src = '';
      } catch {
        // ignore
      }
      activeAudio = null;
    }
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };

  const speakWithBrowserFallback = (
    spokenText: string,
    language: NeuroLanguage,
    presetId: string | undefined,
    playbackRate: number,
    onStart?: () => void,
    onProgress?: (ratio: number, spokenText: string) => void,
    onEngineUsed?: (engine: TtsEngineKind, label: string) => void,
    onEnd?: () => void,
    onError?: (msg: string) => void,
  ) => {
    const effectiveRate = Math.max(0.7, Math.min(1.6, playbackRate));
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onStart?.();
      onEngineUsed?.('browser_tts', 'Visual Playback');
      const totalMs = Math.max(3800, Math.min(20000, (spokenText.split(/\s+/).length * 360) / effectiveRate));
      const started = performance.now();
      progressTimer = globalThis.setInterval(() => {
        if (cancelled) {
          stopTimers();
          return;
        }
        const ratio = Math.min(1, (performance.now() - started) / totalMs);
        onProgress?.(ratio, spokenText);
        if (ratio >= 1) {
          stopTimers();
          onEnd?.();
        }
      }, 90) as unknown as number;
      return;
    }

    const preset = resolveVoicePreset(presetId, false);
    const utterance = new SpeechSynthesisUtterance(spokenText);
    const targetLang = resolveBcp47Language(language);
    utterance.lang = targetLang;
    utterance.rate = Math.max(0.7, Math.min(1.6, preset.browserRate * effectiveRate));
    utterance.pitch = preset.browserPitch;

    const voices = window.speechSynthesis.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(language === 'hi-IN' ? 'hi' : 'en-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (matched) utterance.voice = matched;

    const estimatedMs = Math.max(
      3400,
      Math.min(28000, (spokenText.split(/\s+/).length * 340) / effectiveRate),
    );
    let startedAt = 0;
    let boundaryRatio = 0;

    utterance.onstart = () => {
      if (cancelled) return;
      startedAt = performance.now();
      onStart?.();
      onEngineUsed?.('browser_tts', `${preset.name} (Offline Fallback)`);
      onProgress?.(0.02, spokenText);
      progressTimer = window.setInterval(() => {
        if (cancelled) {
          stopTimers();
          return;
        }
        const elapsedRatio = Math.min(0.98, (performance.now() - startedAt) / estimatedMs);
        onProgress?.(Math.max(boundaryRatio, elapsedRatio), spokenText);
      }, 100);
    };

    utterance.onboundary = (event) => {
      if (cancelled || !spokenText.length) return;
      if (typeof event.charIndex === 'number') {
        boundaryRatio = Math.max(boundaryRatio, Math.min(0.98, event.charIndex / spokenText.length));
        onProgress?.(boundaryRatio, spokenText);
      }
    };

    utterance.onend = () => {
      stopTimers();
      if (!cancelled) {
        onProgress?.(1, spokenText);
        onEnd?.();
      }
    };

    utterance.onerror = () => {
      stopTimers();
      if (!cancelled) {
        onProgress?.(1, spokenText);
        onEnd?.();
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      onError?.('Could not play spoken reply.');
      onEnd?.();
    }
  };

  return {
    id: 'gemini-live-streaming-tts',
    setPlaybackRate(rate: number) {
      currentRate = Math.max(0.75, Math.min(1.5, rate));
      pcmPlayer?.setPlaybackRate(currentRate);
      if (activeAudio) {
        try {
          activeAudio.playbackRate = currentRate;
        } catch {
          // ignore
        }
      }
    },
    async speak({
      text,
      language,
      preferNeural,
      presetId,
      playbackRate = 1,
      startRatio = 0,
      onStart,
      onProgress,
      onEngineUsed,
      onEnd,
      onError,
    }) {
      cleanupAudio();
      cancelled = false;

      const clampedStart = Math.max(0, Math.min(0.98, Number.isFinite(startRatio) ? startRatio : 0));
      const spokenText = sanitizeTextForSpeech(text);
      if (!spokenText) {
        onProgress?.(1, '');
        onEnd?.();
        return;
      }

      currentRate = Math.max(0.75, Math.min(1.5, playbackRate));
      const cacheKey = buildCacheKey(presetId, language, spokenText);

      const playBlob = async (blob: Blob, engine: TtsEngineKind, label: string) => {
        activeObjectUrl = URL.createObjectURL(blob);
        const audio = new Audio(activeObjectUrl);
        audio.playbackRate = currentRate;
        activeAudio = audio;

        audio.onloadedmetadata = () => {
          if (!cancelled && clampedStart > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
            try {
              audio.currentTime = audio.duration * clampedStart;
            } catch {
              // ignore seek race
            }
          }
        };

        const tickProgress = () => {
          if (cancelled || !activeAudio) return;
          const dur = activeAudio.duration;
          if (Number.isFinite(dur) && dur > 0) {
            onProgress?.(Math.min(1, activeAudio.currentTime / dur), spokenText);
          }
          if (!activeAudio.paused && !activeAudio.ended) {
            rafId = requestAnimationFrame(tickProgress);
          }
        };

        audio.onplay = () => {
          if (cancelled) return;
          onStart?.();
          onEngineUsed?.(engine, label);
          onProgress?.(Math.max(0.01, clampedStart), spokenText);
          rafId = requestAnimationFrame(tickProgress);
        };
        audio.onended = () => {
          cleanupAudio();
          if (!cancelled) {
            onProgress?.(1, spokenText);
            onEnd?.();
          }
        };
        audio.onerror = () => {
          cleanupAudio();
          if (!cancelled) {
            speakWithBrowserFallback(
              spokenText,
              language,
              presetId,
              currentRate,
              onStart,
              onProgress,
              onEngineUsed,
              onEnd,
              onError,
            );
          }
        };
        await audio.play();
      };

      if (preferNeural) {
        try {
          const status = await getCachedVoiceStatus();
          const preset = resolveVoicePreset(presetId, status.cloneConfigured);
          const useElevenLabs =
            (preset.voiceSource === 'owner_clone' && status.cloneConfigured) ||
            Boolean(status.elevenLabsConfigured);

          // 1. Optional ElevenLabs path when server key is configured
          if (useElevenLabs) {
            const cachedBlob = ttsAudioCache.get(cacheKey);
            if (cachedBlob && !cancelled) {
              await playBlob(cachedBlob.blob, cachedBlob.engine, cachedBlob.label);
              return;
            }
            activeAbort = new AbortController();
            const ttsRes = await requestLearnTts({
              text: spokenText,
              language: toLearnLanguage(language),
              voiceSource: preset.voiceSource === 'owner_clone' && status.cloneConfigured ? 'owner_clone' : 'studio_ai',
              voiceName: preset.voiceName,
              liveVoiceId: preset.liveVoiceId,
              elevenLabsVoiceId: preset.elevenLabsVoiceId,
              stylePrompt: preset.stylePrompt[language] || preset.stylePrompt.hinglish,
              fastMode: true,
              signal: activeAbort.signal,
            });
            if (cancelled) return;
            const binary = atob(ttsRes.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: ttsRes.mimeType || 'audio/mpeg' });
            const label =
              ttsRes.engine === 'owner_clone'
                ? `${status.ownerVoiceName || 'Cloned'} (ElevenLabs)`
                : `${preset.name} (ElevenLabs)`;
            setCachedTts(cacheKey, { blob, engine: ttsRes.engine, label });
            await playBlob(blob, ttsRes.engine, label);
            return;
          }

          // 2. Primary Real-Time Streaming Neural Engine: Gemini 4 Live (or Cartesia Sonic)
          if (status.geminiLiveAvailable || status.cartesiaConfigured || status.neuralTtsAvailable) {
            let endedCalled = false;
            await ensurePcmPlayer().playStream({
              text: spokenText,
              language: toLearnLanguage(language),
              voiceName: preset.voiceName,
              liveVoiceId: preset.liveVoiceId,
              stylePrompt: preset.stylePrompt[language] || preset.stylePrompt.hinglish,
              playbackRate: currentRate,
              startRatio: clampedStart,
              cacheKey,
              onMeta: (engine) => {
                if (cancelled) return;
                const label =
                  engine === 'cartesia'
                    ? `${preset.name} (Cartesia Live)`
                    : `${preset.name} (Gemini Live)`;
                onEngineUsed?.(engine, label);
              },
              onStart: () => {
                if (!cancelled) onStart?.();
              },
              onProgress: (ratio) => {
                if (!cancelled) onProgress?.(ratio, spokenText);
              },
              onEnd: () => {
                endedCalled = true;
                if (!cancelled) onEnd?.();
              },
            });
            if (!cancelled && !endedCalled) {
              onEnd?.();
            }
            return;
          }
        } catch (err) {
          if (cancelled) return;
          // Fall through cleanly to offline fallback ONLY when network/cloud stream fails
          console.warn('[CONAN NEURO VOICE] Live stream unavailable, using offline fallback:', err);
        }
      }

      if (!cancelled) {
        speakWithBrowserFallback(
          spokenText,
          language,
          presetId,
          currentRate,
          onStart,
          onProgress,
          onEngineUsed,
          onEnd,
          onError,
        );
      }
    },
    stop() {
      cancelled = true;
      cleanupAudio();
    },
  };
}

export async function refineNeuroVoiceInput(
  transcript: string,
  selectedClass: string,
  board: string,
  language: NeuroLanguage,
): Promise<string> {
  const result = await refineVoiceTranscript({
    transcript,
    selectedClass,
    board,
    language: language === 'hi-IN' ? 'hi-IN' : 'en-IN',
  });
  return result.refinedText || transcript;
}

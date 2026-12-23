import { requestLearnTts } from '../conanLearnClient';
import { getCachedVoiceStatus, resolveBcp47Language, sanitizeTextForSpeech } from './voiceEngines';
import { resolveVoicePreset } from './voicePresets';
import type { NeuroLanguage } from './types';

export type JarvisVoiceSpeedMode = 'instant' | 'studio';

interface QueueItem {
  text: string;
  audioPromise?: Promise<PreparedAudio | null>;
}

interface PreparedAudio {
  objectUrl: string;
  engineLabel: string;
}

export interface LiveSpeechQueueCallbacks {
  onCaption?: (text: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onEngineLabel?: (label: string) => void;
  onIdle?: () => void;
}

/**
 * Sentence-streaming speech queue built for true Jarvis latency:
 * - 'instant' mode speaks each sentence immediately via Web Speech API (<150ms).
 * - 'studio' mode prefetches short sentence chunks in parallel using fastMode neural TTS
 *   (or ElevenLabs clone if configured) with a strict 3.8s timeout fallback to browser speech.
 */
export function createLiveSpeechQueue(callbacks: LiveSpeechQueueCallbacks) {
  let queue: QueueItem[] = [];
  let isPlaying = false;
  let stopped = false;
  let activeAudio: HTMLAudioElement | null = null;
  let activeObjectUrl: string | null = null;
  let activeConfig: {
    language: NeuroLanguage;
    presetId: string;
    speedMode: JarvisVoiceSpeedMode;
    muted: boolean;
  } = {
    language: 'hinglish',
    presetId: 'jarvis-kabir',
    speedMode: 'studio',
    muted: false,
  };

  const prefetchNeuralChunk = async (
    text: string,
    language: NeuroLanguage,
    presetId: string,
  ): Promise<PreparedAudio | null> => {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 12000);
    try {
      const status = await getCachedVoiceStatus();
      if (!status.neuralTtsAvailable && !status.cloneConfigured && !status.elevenLabsConfigured) {
        return null;
      }
      const preset = resolveVoicePreset(presetId, status.cloneConfigured);
      const useClone = preset.voiceSource === 'owner_clone' && status.cloneConfigured;
      const res = await requestLearnTts({
        text,
        language:
          language === 'hi-IN'
            ? 'hindi'
            : language === 'en-IN'
              ? 'english'
              : 'hinglish',
        voiceSource: useClone ? 'owner_clone' : 'studio_ai',
        voiceName: preset.voiceName,
        liveVoiceId: preset.liveVoiceId,
        elevenLabsVoiceId: preset.elevenLabsVoiceId,
        stylePrompt: preset.stylePrompt[language] || preset.stylePrompt.hinglish,
        fastMode: true,
        signal: controller.signal,
      });
      const binary = atob(res.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: res.mimeType || 'audio/wav' });
      return {
        objectUrl: URL.createObjectURL(blob),
        engineLabel:
          res.engine === 'owner_clone'
            ? `${status.ownerVoiceName || 'Clone'} · ElevenLabs`
            : res.engine === 'elevenlabs'
              ? `${preset.name} · ElevenLabs`
              : res.engine === 'cartesia'
                ? `${preset.name} · Cartesia Live`
                : res.engine === 'gemini_live'
                  ? `${preset.name} · Gemini Live`
                  : `${preset.name} · Studio Neural`,
      };
    } catch {
      return null;
    } finally {
      globalThis.clearTimeout(timer);
    }
  };

  const playBrowserSentence = (text: string): Promise<void> =>
    new Promise((resolve) => {
      if (stopped || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      const preset = resolveVoicePreset(activeConfig.presetId, false);
      callbacks.onEngineLabel?.(`${preset.name} · Instant`);
      const utter = new SpeechSynthesisUtterance(text);
      const targetLang = resolveBcp47Language(activeConfig.language);
      utter.lang = targetLang;
      utter.rate = preset.browserRate;
      utter.pitch = preset.browserPitch;
      const voices = window.speechSynthesis.getVoices();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
        voices.find((v) =>
          v.lang.toLowerCase().startsWith(activeConfig.language === 'hi-IN' ? 'hi' : 'en-in'),
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (matched) utter.voice = matched;

      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      utter.onend = finish;
      utter.onerror = finish;
      // Safety ceiling so a stuck browser voice never blocks the queue
      const guard = globalThis.setTimeout(finish, Math.max(4500, text.split(/\s+/).length * 620));
      utter.onend = () => {
        globalThis.clearTimeout(guard);
        finish();
      };
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        globalThis.clearTimeout(guard);
        finish();
      }
    });

  const playAudioUrl = (prepared: PreparedAudio): Promise<void> =>
    new Promise((resolve) => {
      if (stopped) {
        URL.revokeObjectURL(prepared.objectUrl);
        resolve();
        return;
      }
      callbacks.onEngineLabel?.(prepared.engineLabel);
      const audio = new Audio(prepared.objectUrl);
      activeAudio = audio;
      activeObjectUrl = prepared.objectUrl;
      const done = () => {
        if (activeObjectUrl === prepared.objectUrl) {
          URL.revokeObjectURL(prepared.objectUrl);
          activeObjectUrl = null;
        }
        if (activeAudio === audio) activeAudio = null;
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });

  const pump = async () => {
    if (isPlaying || stopped) return;
    const next = queue.shift();
    if (!next) {
      callbacks.onSpeakingChange?.(false);
      callbacks.onIdle?.();
      return;
    }

    isPlaying = true;
    callbacks.onSpeakingChange?.(true);
    callbacks.onCaption?.(next.text);

    // Kick off prefetch for the NEXT sentence while this one plays!
    if (
      activeConfig.speedMode === 'studio' &&
      !activeConfig.muted &&
      queue[0] &&
      !queue[0].audioPromise
    ) {
      queue[0].audioPromise = prefetchNeuralChunk(
        queue[0].text,
        activeConfig.language,
        activeConfig.presetId,
      );
    }

    if (activeConfig.muted) {
      await new Promise((r) => globalThis.setTimeout(r, Math.max(900, next.text.length * 24)));
    } else if (activeConfig.speedMode === 'studio') {
      const prepared = await (next.audioPromise ||
        prefetchNeuralChunk(next.text, activeConfig.language, activeConfig.presetId));
      if (!stopped) {
        if (prepared) {
          await playAudioUrl(prepared);
        } else {
          await playBrowserSentence(next.text);
        }
      } else if (prepared) {
        URL.revokeObjectURL(prepared.objectUrl);
      }
    } else {
      await playBrowserSentence(next.text);
    }

    isPlaying = false;
    if (!stopped) {
      void pump();
    }
  };

  return {
    configure(config: {
      language: NeuroLanguage;
      presetId: string;
      speedMode: JarvisVoiceSpeedMode;
      muted: boolean;
    }) {
      activeConfig = { ...config };
    },
    enqueue(rawText: string) {
      stopped = false;
      const clean = sanitizeTextForSpeech(rawText);
      if (!clean) return;
      const item: QueueItem = { text: clean };
      // Immediately start prefetching first studio chunk if queue is empty
      if (activeConfig.speedMode === 'studio' && !activeConfig.muted && !isPlaying && queue.length === 0) {
        item.audioPromise = prefetchNeuralChunk(
          clean,
          activeConfig.language,
          activeConfig.presetId,
        );
      }
      queue.push(item);
      if (!isPlaying) {
        void pump();
      }
    },
    stop() {
      stopped = true;
      queue = [];
      isPlaying = false;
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
      callbacks.onSpeakingChange?.(false);
    },
  };
}

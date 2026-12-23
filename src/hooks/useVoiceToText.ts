import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceLanguage = 'en-IN' | 'hi-IN';

export const VOICE_LANGUAGE_OPTIONS: ReadonlyArray<{
  code: VoiceLanguage;
  label: string;
  shortLabel: string;
}> = [
  { code: 'en-IN', label: 'English (India)', shortLabel: 'EN-IN' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)', shortLabel: 'हिन्दी' },
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onerror: ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionEventLike) => void) | null;
  onsoundstart?: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onspeechstart?: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeechAndAudio extends Window {
  SpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitAudioContext?: typeof AudioContext;
}

const VOICE_LANG_STORAGE_KEY = 'conan_voice_lang';

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeechAndAudio;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function readStoredLanguage(): VoiceLanguage {
  if (typeof window === 'undefined') return 'en-IN';
  try {
    const saved = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    if (saved === 'hi-IN' || saved === 'en-IN') return saved;
  } catch {
    // ignore private mode storage errors
  }
  return 'en-IN';
}

function mapFatalSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was blocked. Please allow microphone permission in your browser settings.';
    case 'audio-capture':
      return 'No microphone was detected on this device. Connect a mic and try again.';
    case 'network':
      return 'Voice recognition requires an active internet connection. Please check your network.';
    case 'language-not-supported':
      return 'Selected voice language is not supported on this browser. Switch to English (India).';
    default:
      return '';
  }
}

export interface AudioSampleFrame {
  level: number;
  isSpeaking: boolean;
}

export interface UseVoiceToTextReturn {
  isSupported: boolean;
  isListening: boolean;
  hasDetectedSpeech: boolean;
  elapsedSeconds: number;
  voiceError: string;
  language: VoiceLanguage;
  setLanguage: (lang: VoiceLanguage) => void;
  startListening: () => void;
  finishAndGetTranscript: () => Promise<string>;
  cancelListening: () => void;
  clearVoiceError: () => void;
  sampleAudioFrame: (outBands: Float32Array) => AudioSampleFrame;
}

export function useVoiceToText(): UseVoiceToTextReturn {
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [hasDetectedSpeech, setHasDetectedSpeech] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState('');
  const [language, setLanguageState] = useState<VoiceLanguage>(readStoredLanguage);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const languageRef = useRef<VoiceLanguage>(language);
  const userStoppedRef = useRef(true);
  const restartTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);

  // Accumulated spoken segments across automatic pause restarts
  const accumulatedPartsRef = useRef<string[]>([]);
  const latestInterimRef = useRef<string>('');
  const finishResolverRef = useRef<((text: string) => void) | null>(null);

  // Web Audio real-time microphone analyser refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const freqBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const timeBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const speechFallbackEnergyRef = useRef<number>(0);

  languageRef.current = language;

  const stopElapsedTimer = useCallback(() => {
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const teardownAudioAnalyser = useCallback(() => {
    analyserRef.current = null;
    freqBufferRef.current = null;
    timeBufferRef.current = null;
    speechFallbackEnergyRef.current = 0;

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      void ctx.close().catch(() => {});
    }
  }, []);

  const startAudioAnalyser = useCallback(async () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (userStoppedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      const win = window as WindowWithSpeechAndAudio;
      const AudioCtx = window.AudioContext || win.webkitAudioContext;
      if (!AudioCtx) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.76;
      source.connect(analyser);

      mediaStreamRef.current = stream;
      audioContextRef.current = ctx;
      analyserRef.current = analyser;
      freqBufferRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      timeBufferRef.current = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    } catch {
      if (stream) {
        for (const t of stream.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
      }
      // Fallback reactive animation driven by speech events if getUserMedia is unavailable
    }
  }, []);

  const buildCombinedTranscript = useCallback((): string => {
    const pieces = [...accumulatedPartsRef.current];
    const trailing = latestInterimRef.current.trim();
    if (trailing) {
      const last = pieces[pieces.length - 1] || '';
      if (!last || last.toLowerCase() !== trailing.toLowerCase()) {
        pieces.push(trailing);
      }
    }
    return pieces.join(' ').replace(/\s+/g, ' ').trim();
  }, []);

  const launchRecognitionSession = useCallback(
    (langToUse: VoiceLanguage) => {
      if (userStoppedRef.current) return;
      const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
      if (!SpeechRecognitionCtor) {
        setVoiceError(
          'Voice input is not supported in this browser. Please try Chrome, Edge, or Safari.',
        );
        userStoppedRef.current = true;
        setIsListening(false);
        stopElapsedTimer();
        teardownAudioAnalyser();
        return;
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }

      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = langToUse;

      recognition.onsoundstart = () => {
        speechFallbackEnergyRef.current = Math.max(speechFallbackEnergyRef.current, 0.55);
      };

      recognition.onspeechstart = () => {
        speechFallbackEnergyRef.current = Math.max(speechFallbackEnergyRef.current, 0.85);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let newFinals = '';
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (!text) continue;
          if (result.isFinal) {
            newFinals += ` ${text}`;
          } else {
            currentInterim += ` ${text}`;
          }
        }

        const cleanFinal = newFinals.replace(/\s+/g, ' ').trim();
        const cleanInterim = currentInterim.replace(/\s+/g, ' ').trim();

        if (cleanFinal) {
          accumulatedPartsRef.current.push(cleanFinal);
          latestInterimRef.current = '';
          setHasDetectedSpeech(true);
          speechFallbackEnergyRef.current = 0.92;
        }
        if (cleanInterim) {
          latestInterimRef.current = cleanInterim;
          setHasDetectedSpeech(true);
          speechFallbackEnergyRef.current = Math.max(speechFallbackEnergyRef.current, 0.78);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        // Ignore silence/abort errors while user hasn't clicked Stop — we seamlessly restart!
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        const fatalMsg = mapFatalSpeechError(event.error);
        if (fatalMsg) {
          userStoppedRef.current = true;
          clearRestartTimer();
          stopElapsedTimer();
          teardownAudioAnalyser();
          setIsListening(false);
          setVoiceError(fatalMsg);
          if (finishResolverRef.current) {
            const resolve = finishResolverRef.current;
            finishResolverRef.current = null;
            resolve(buildCombinedTranscript());
          }
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }

        // Preserve any trailing interim chunk before restarting or finishing
        const pendingInterim = latestInterimRef.current.trim();
        if (pendingInterim) {
          accumulatedPartsRef.current.push(pendingInterim);
          latestInterimRef.current = '';
        }

        // If the user explicitly clicked Stop, resolve finishAndGetTranscript immediately
        if (userStoppedRef.current) {
          if (finishResolverRef.current) {
            const resolve = finishResolverRef.current;
            finishResolverRef.current = null;
            resolve(buildCombinedTranscript());
          }
          return;
        }

        // User has NOT stopped the mic yet — seamlessly restart so pauses never cut off dictation!
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (!userStoppedRef.current) {
            launchRecognitionSession(languageRef.current);
          }
        }, 120);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        if (!userStoppedRef.current) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            if (!userStoppedRef.current) {
              launchRecognitionSession(languageRef.current);
            }
          }, 260);
        }
      }
    },
    [buildCombinedTranscript, clearRestartTimer, stopElapsedTimer, teardownAudioAnalyser],
  );

  const startListening = useCallback(() => {
    const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecognitionCtor) {
      setVoiceError(
        'Voice input is not supported in this browser. Try Chrome, Edge, or Safari.',
      );
      return;
    }

    clearRestartTimer();
    stopElapsedTimer();
    teardownAudioAnalyser();

    userStoppedRef.current = false;
    accumulatedPartsRef.current = [];
    latestInterimRef.current = '';
    finishResolverRef.current = null;

    setVoiceError('');
    setHasDetectedSpeech(false);
    setElapsedSeconds(0);
    setIsListening(true);

    elapsedTimerRef.current = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    void startAudioAnalyser();
    launchRecognitionSession(languageRef.current);
  }, [clearRestartTimer, launchRecognitionSession, startAudioAnalyser, stopElapsedTimer, teardownAudioAnalyser]);

  const finishAndGetTranscript = useCallback((): Promise<string> => {
    return new Promise((resolve) => {
      userStoppedRef.current = true;
      clearRestartTimer();
      stopElapsedTimer();
      teardownAudioAnalyser();
      setIsListening(false);

      const rec = recognitionRef.current;
      if (!rec) {
        resolve(buildCombinedTranscript());
        return;
      }

      let settled = false;
      const done = (text: string) => {
        if (settled) return;
        settled = true;
        finishResolverRef.current = null;
        resolve(text);
      };

      finishResolverRef.current = done;
      try {
        rec.stop();
      } catch {
        done(buildCombinedTranscript());
        return;
      }

      // Guarantee prompt resolution even if browser doesn't emit onend quickly
      window.setTimeout(() => {
        if (!settled) {
          if (recognitionRef.current === rec) {
            try {
              rec.abort();
            } catch {
              // ignore
            }
            recognitionRef.current = null;
          }
          done(buildCombinedTranscript());
        }
      }, 340);
    });
  }, [buildCombinedTranscript, clearRestartTimer, stopElapsedTimer, teardownAudioAnalyser]);

  const cancelListening = useCallback(() => {
    userStoppedRef.current = true;
    clearRestartTimer();
    stopElapsedTimer();
    teardownAudioAnalyser();

    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }

    accumulatedPartsRef.current = [];
    latestInterimRef.current = '';
    finishResolverRef.current = null;
    setHasDetectedSpeech(false);
    setElapsedSeconds(0);
    setIsListening(false);
  }, [clearRestartTimer, stopElapsedTimer, teardownAudioAnalyser]);

  const setLanguage = useCallback(
    (nextLang: VoiceLanguage) => {
      setLanguageState(nextLang);
      languageRef.current = nextLang;
      try {
        window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, nextLang);
      } catch {
        // ignore
      }
      // Seamlessly switch recognition language while preserving already captured words
      if (!userStoppedRef.current && recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          launchRecognitionSession(nextLang);
        }
      }
    },
    [launchRecognitionSession],
  );

  const clearVoiceError = useCallback(() => {
    setVoiceError('');
  }, []);

  const sampleAudioFrame = useCallback((outBands: Float32Array): AudioSampleFrame => {
    const analyser = analyserRef.current;
    const freqBuf = freqBufferRef.current;
    const timeBuf = timeBufferRef.current;

    if (analyser && freqBuf && timeBuf) {
      analyser.getByteFrequencyData(freqBuf);
      analyser.getByteTimeDomainData(timeBuf);

      // Compute vocal RMS amplitude from time-domain waveform
      let sumSq = 0;
      for (let i = 0; i < timeBuf.length; i += 1) {
        const centered = (timeBuf[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / timeBuf.length);
      const level = Math.min(1, Math.max(0, (rms - 0.014) * 5.2));

      // Map lower-to-mid human speech frequency bins (bins 1..38) into outBands
      const usableBins = Math.min(freqBuf.length - 1, 38);
      for (let b = 0; b < outBands.length; b += 1) {
        const idx = 1 + Math.floor((b / outBands.length) * usableBins);
        const rawVal = (freqBuf[idx] || 0) / 255;
        outBands[b] = Math.min(1, Math.pow(rawVal, 1.15) * 1.25);
      }

      return { level, isSpeaking: level > 0.08 };
    }

    // Smooth synthetic fallback if Web Audio stream couldn't attach separately
    const energy = speechFallbackEnergyRef.current;
    speechFallbackEnergyRef.current = Math.max(0, energy * 0.92);
    const now = performance.now() * 0.006;
    for (let b = 0; b < outBands.length; b += 1) {
      const wave = 0.5 + 0.5 * Math.sin(now + b * 0.55);
      outBands[b] = energy * (0.35 + 0.65 * wave);
    }
    return { level: energy, isSpeaking: energy > 0.12 };
  }, []);

  useEffect(() => {
    return () => {
      userStoppedRef.current = true;
      clearRestartTimer();
      stopElapsedTimer();
      teardownAudioAnalyser();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, [clearRestartTimer, stopElapsedTimer, teardownAudioAnalyser]);

  return {
    isSupported,
    isListening,
    hasDetectedSpeech,
    elapsedSeconds,
    voiceError,
    language,
    setLanguage,
    startListening,
    finishAndGetTranscript,
    cancelListening,
    clearVoiceError,
    sampleAudioFrame,
  };
}

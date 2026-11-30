import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceLanguage = 'en-IN' | 'hi-IN';

export const VOICE_LANGUAGE_OPTIONS: ReadonlyArray<{ code: VoiceLanguage; label: string; shortLabel: string }> = [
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
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
}

const VOICE_LANG_STORAGE_KEY = 'conan_voice_lang';

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeechRecognition;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function readStoredLanguage(): VoiceLanguage {
  if (typeof window === 'undefined') return 'en-IN';
  try {
    const saved = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    if (saved === 'hi-IN' || saved === 'en-IN') return saved;
  } catch {
    // ignore storage failures in private mode
  }
  return 'en-IN';
}

function mapSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was blocked. Allow microphone permission in your browser to use voice input.';
    case 'audio-capture':
      return 'No microphone was detected. Connect a microphone and try again.';
    case 'no-speech':
      return 'No speech detected. Tap the mic and speak your question clearly.';
    case 'network':
      return 'Voice recognition needs an active internet connection. Please check your network and try again.';
    case 'language-not-supported':
      return 'Selected voice language is not supported on this device. Try switching to English (India).';
    case 'aborted':
      return '';
    default:
      return 'Voice input stopped unexpectedly. Tap the mic to try again.';
  }
}

interface UseVoiceToTextOptions {
  onFinalTranscript: (transcript: string) => void;
}

export interface UseVoiceToTextReturn {
  isSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  voiceError: string;
  language: VoiceLanguage;
  setLanguage: (lang: VoiceLanguage) => void;
  startListening: () => void;
  stopListening: () => void;
  abortListening: () => void;
  toggleListening: () => void;
  clearVoiceError: () => void;
}

export function useVoiceToText({ onFinalTranscript }: UseVoiceToTextOptions): UseVoiceToTextReturn {
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [language, setLanguageState] = useState<VoiceLanguage>(readStoredLanguage);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const languageRef = useRef<VoiceLanguage>(language);
  const isListeningRef = useRef(false);
  const restartWithNewLangRef = useRef(false);

  onFinalTranscriptRef.current = onFinalTranscript;
  languageRef.current = language;

  const stopListening = useCallback(() => {
    restartWithNewLangRef.current = false;
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore if already stopped
      }
    }
    isListeningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const abortListening = useCallback(() => {
    restartWithNewLangRef.current = false;
    const rec = recognitionRef.current;
    if (rec) {
      rec.onresult = null;
      try {
        rec.abort();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    isListeningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startListeningWithLang = useCallback((langToUse: VoiceLanguage) => {
    const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecognitionCtor) {
      setVoiceError('Voice-to-text is not supported in this browser. Try Chrome, Edge, or Safari.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    setVoiceError('');
    setInterimTranscript('');

    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.lang = langToUse;

    recognition.onstart = () => {
      isListeningRef.current = true;
      setIsListening(true);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let finalChunk = '';
      let liveInterim = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? '';
        if (!transcript) continue;
        if (result.isFinal) {
          finalChunk += transcript;
        } else {
          liveInterim += transcript;
        }
      }

      if (finalChunk.trim()) {
        onFinalTranscriptRef.current(finalChunk.trim());
      }
      setInterimTranscript(liveInterim.trim());
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const friendlyMessage = mapSpeechError(event.error);
      if (friendlyMessage) {
        setVoiceError(friendlyMessage);
      }
      if (event.error !== 'no-speech') {
        isListeningRef.current = false;
        setIsListening(false);
        setInterimTranscript('');
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      setInterimTranscript('');
      if (restartWithNewLangRef.current) {
        restartWithNewLangRef.current = false;
        startListeningWithLang(languageRef.current);
        return;
      }
      isListeningRef.current = false;
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      isListeningRef.current = false;
      setIsListening(false);
      setVoiceError('Could not start microphone. Please check permissions and try again.');
    }
  }, []);

  const startListening = useCallback(() => {
    startListeningWithLang(languageRef.current);
  }, [startListeningWithLang]);

  const toggleListening = useCallback(() => {
    if (isListeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

  const setLanguage = useCallback((nextLang: VoiceLanguage) => {
    setLanguageState(nextLang);
    languageRef.current = nextLang;
    try {
      window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage failures
    }
    if (isListeningRef.current && recognitionRef.current) {
      restartWithNewLangRef.current = true;
      try {
        recognitionRef.current.stop();
      } catch {
        restartWithNewLangRef.current = false;
        startListeningWithLang(nextLang);
      }
    }
  }, [startListeningWithLang]);

  const clearVoiceError = useCallback(() => {
    setVoiceError('');
  }, []);

  useEffect(() => {
    return () => {
      restartWithNewLangRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    voiceError,
    language,
    setLanguage,
    startListening,
    stopListening,
    abortListening,
    toggleListening,
    clearVoiceError,
  };
}

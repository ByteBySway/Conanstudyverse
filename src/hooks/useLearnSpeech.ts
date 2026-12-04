import { useCallback, useEffect, useRef, useState } from 'react';
import type { LearnLanguage } from '../types/learn';

export type SpeechSpeed = 0.85 | 1 | 1.15 | 1.3;

export const SPEECH_SPEED_OPTIONS: ReadonlyArray<SpeechSpeed> = [0.85, 1, 1.15, 1.3];

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$]+)\$/g, ' $1 ')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 over $2')
    .replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1')
    .replace(/\\times/g, ' times ')
    .replace(/\\cdot/g, ' times ')
    .replace(/\\pi/g, ' pi ')
    .replace(/\\theta/g, ' theta ')
    .replace(/\\Delta/g, ' delta ')
    .replace(/\\rightarrow/g, ' gives ')
    .replace(/\\le/g, ' less than or equal to ')
    .replace(/\\ge/g, ' greater than or equal to ')
    .replace(/[_*^#`~]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoSpeechChunks(text: string): string[] {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return [];
  const sentences = cleaned.split(/(?<=[.!?।])\s+/u).filter(Boolean);
  const chunks: string[] = [];
  let buffer = '';
  for (const s of sentences) {
    if ((buffer + ' ' + s).trim().length <= 185) {
      buffer = (buffer ? `${buffer} ` : '') + s;
    } else {
      if (buffer) chunks.push(buffer);
      if (s.length <= 200) {
        buffer = s;
      } else {
        const subParts = s.split(/,\s*/);
        for (const p of subParts) {
          if (p.trim()) chunks.push(p.trim());
        }
        buffer = '';
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  language: LearnLanguage,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const lower = (s: string) => s.toLowerCase();

  if (language === 'hindi') {
    const hiGoogle = voices.find((v) => lower(v.lang).startsWith('hi') && lower(v.name).includes('google'));
    if (hiGoogle) return hiGoogle;
    const hiAny = voices.find((v) => lower(v.lang).startsWith('hi'));
    if (hiAny) return hiAny;
  }

  // Prefer Indian English voice for Hinglish & English in India
  const enInGoogle = voices.find((v) => lower(v.lang) === 'en-in' && lower(v.name).includes('google'));
  if (enInGoogle) return enInGoogle;
  const enInAny = voices.find((v) => lower(v.lang) === 'en-in');
  if (enInAny) return enInAny;

  const enNatural = voices.find(
    (v) =>
      lower(v.lang).startsWith('en') &&
      (lower(v.name).includes('google') ||
        lower(v.name).includes('natural') ||
        lower(v.name).includes('samantha') ||
        lower(v.name).includes('aria')),
  );
  if (enNatural) return enNatural;

  return voices.find((v) => lower(v.lang).startsWith('en')) || voices[0] || null;
}

export interface UseLearnSpeechReturn {
  isSupported: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  rate: SpeechSpeed;
  autoSpeak: boolean;
  activeText: string;
  setRate: (nextRate: SpeechSpeed) => void;
  setAutoSpeak: (next: boolean) => void;
  speak: (text: string, language?: LearnLanguage) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  replay: () => void;
}

export function useLearnSpeech(defaultLanguage: LearnLanguage = 'hinglish'): UseLearnSpeechReturn {
  const [isSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [rate, setRateState] = useState<SpeechSpeed>(1);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [activeText, setActiveText] = useState('');

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const chunksRef = useRef<string[]>([]);
  const chunkIndexRef = useRef(0);
  const sessionIdRef = useRef(0);
  const rateRef = useRef<SpeechSpeed>(rate);
  const langRef = useRef<LearnLanguage>(defaultLanguage);
  const lastTextRef = useRef('');
  const speakDelayTimerRef = useRef<number | null>(null);

  rateRef.current = rate;
  langRef.current = defaultLanguage;

  const clearSpeakDelayTimer = useCallback(() => {
    if (speakDelayTimerRef.current !== null) {
      window.clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      clearSpeakDelayTimer();
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    };
  }, [clearSpeakDelayTimer, isSupported]);

  const stop = useCallback(() => {
    clearSpeakDelayTimer();
    sessionIdRef.current += 1;
    chunksRef.current = [];
    chunkIndexRef.current = 0;
    if (isSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
    setIsPaused(false);
  }, [clearSpeakDelayTimer, isSupported]);

  const speakNextChunk = useCallback(
    (sessionId: number, language: LearnLanguage) => {
      if (!isSupported || sessionId !== sessionIdRef.current) return;
      const idx = chunkIndexRef.current;
      const chunks = chunksRef.current;
      if (idx >= chunks.length) {
        setIsSpeaking(false);
        setIsPaused(false);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[idx]);
      const voice = pickBestVoice(voicesRef.current, language);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = language === 'hindi' ? 'hi-IN' : 'en-IN';
      }
      utterance.rate = rateRef.current;
      utterance.pitch = 1.0;

      utterance.onend = () => {
        if (sessionId !== sessionIdRef.current) return;
        chunkIndexRef.current += 1;
        speakNextChunk(sessionId, language);
      };
      utterance.onerror = () => {
        if (sessionId !== sessionIdRef.current) return;
        setIsSpeaking(false);
        setIsPaused(false);
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setIsPaused(false);
      }
    },
    [isSupported],
  );

  const speak = useCallback(
    (text: string, language?: LearnLanguage) => {
      if (!isSupported) return;
      const effectiveLang = language || langRef.current;
      const chunks = splitIntoSpeechChunks(text);
      if (chunks.length === 0) return;

      clearSpeakDelayTimer();
      sessionIdRef.current += 1;
      const sid = sessionIdRef.current;
      lastTextRef.current = text;
      setActiveText(text);

      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      chunksRef.current = chunks;
      chunkIndexRef.current = 0;
      setIsSpeaking(true);
      setIsPaused(false);
      // Small delay prevents Chromium from dropping the first utterance right after cancel()
      speakDelayTimerRef.current = window.setTimeout(() => {
        speakDelayTimerRef.current = null;
        speakNextChunk(sid, effectiveLang);
      }, 40);
    },
    [clearSpeakDelayTimer, isSupported, speakNextChunk],
  );

  const pause = useCallback(() => {
    if (!isSupported || !isSpeaking) return;
    try {
      window.speechSynthesis.pause();
      setIsPaused(true);
    } catch {
      // ignore
    }
  }, [isSupported, isSpeaking]);

  const resume = useCallback(() => {
    if (!isSupported || !isPaused) return;
    try {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } catch {
      // ignore
    }
  }, [isSupported, isPaused]);

  const replay = useCallback(() => {
    if (lastTextRef.current) {
      speak(lastTextRef.current, langRef.current);
    }
  }, [speak]);

  const setRate = useCallback(
    (nextRate: SpeechSpeed) => {
      setRateState(nextRate);
      rateRef.current = nextRate;
      if (isSpeaking && lastTextRef.current) {
        const currentIdx = chunkIndexRef.current;
        const currentChunks = [...chunksRef.current];
        if (currentChunks.length > 0 && currentIdx < currentChunks.length) {
          clearSpeakDelayTimer();
          sessionIdRef.current += 1;
          const sid = sessionIdRef.current;
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore
          }
          chunksRef.current = currentChunks;
          chunkIndexRef.current = currentIdx;
          setIsSpeaking(true);
          setIsPaused(false);
          speakDelayTimerRef.current = window.setTimeout(() => {
            speakDelayTimerRef.current = null;
            speakNextChunk(sid, langRef.current);
          }, 40);
        }
      }
    },
    [clearSpeakDelayTimer, isSpeaking, speakNextChunk],
  );

  return {
    isSupported,
    isSpeaking,
    isPaused,
    rate,
    autoSpeak,
    activeText,
    setRate,
    setAutoSpeak,
    speak,
    pause,
    resume,
    stop,
    replay,
  };
}

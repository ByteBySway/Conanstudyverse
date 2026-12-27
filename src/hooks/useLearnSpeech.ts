import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchLearnVoiceStatus,
  requestLearnTts,
  type LearnVoiceStatus,
} from '../lib/conanLearnClient';
import {
  base64ToAudioBlob,
  loadCustomVoiceProfile,
  loadSavedVoiceMode,
  loadSavedVoicePersonaId,
  loadSavedVoiceQualityMode,
  loadSavedVoiceStylePresetId,
  pickBestBrowserVoice,
  saveCustomVoiceProfile,
  saveVoiceMode,
  saveVoicePersonaId,
  saveVoiceQualityMode,
  saveVoiceStylePresetId,
  type CustomVoiceProfile,
  type LearnVoiceMode,
  type VoiceQualityMode,
  type VoiceStylePresetId,
} from '../lib/customVoiceStore';
import type { LearnLanguage } from '../types/learn';

export type SpeechSpeed = 0.85 | 1 | 1.15 | 1.3;

export const SPEECH_SPEED_OPTIONS: ReadonlyArray<SpeechSpeed> = [0.85, 1, 1.15, 1.3];

const MAX_AUDIO_CACHE_ITEMS = 12;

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
  gender?: 'male' | 'female',
): SpeechSynthesisVoice | null {
  return pickBestBrowserVoice(voices, language, gender);
}

export interface UseLearnSpeechReturn {
  isSupported: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  isSynthesizing: boolean;
  rate: SpeechSpeed;
  autoSpeak: boolean;
  activeText: string;
  voiceProfile: CustomVoiceProfile | null;
  voiceStatus: LearnVoiceStatus | null;
  activeVoiceMode: LearnVoiceMode;
  activeVoiceLabel: string;
  voicePersonaId: string;
  stylePresetId: VoiceStylePresetId;
  qualityMode: VoiceQualityMode;
  setRate: (nextRate: SpeechSpeed) => void;
  setAutoSpeak: (next: boolean) => void;
  setVoiceProfile: (profile: CustomVoiceProfile | null) => void;
  setVoiceMode: (mode: LearnVoiceMode) => void;
  setVoicePersonaId: (personaId: string) => void;
  setStylePresetId: (presetId: VoiceStylePresetId) => void;
  setQualityMode: (mode: VoiceQualityMode) => void;
  speak: (text: string, language?: LearnLanguage, overridePersonaId?: string) => void;
  speakAudioBlob: (blob: Blob, label?: string) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  replay: () => void;
  refreshVoiceStatus: () => Promise<void>;
}

export function useLearnSpeech(defaultLanguage: LearnLanguage = 'hinglish'): UseLearnSpeechReturn {
  const [hasWebSpeech] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  );
  const [hasAudioElement] = useState(() => typeof window !== 'undefined' && typeof Audio !== 'undefined');
  const isSupported = hasWebSpeech || hasAudioElement;

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [rate, setRateState] = useState<SpeechSpeed>(1);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [activeText, setActiveText] = useState('');

  const [voiceProfile, setVoiceProfileState] = useState<CustomVoiceProfile | null>(() =>
    loadCustomVoiceProfile(),
  );
  const [voiceStatus, setVoiceStatus] = useState<LearnVoiceStatus | null>(null);
  const [activeVoiceMode, setActiveVoiceModeState] = useState<LearnVoiceMode>(() => {
    const saved = loadSavedVoiceMode();
    if (saved === 'browser_tts' || saved === 'studio_ai') return saved;
    return 'studio_ai';
  });
  const [voicePersonaId, setVoicePersonaIdState] = useState<string>(() =>
    loadSavedVoicePersonaId(),
  );
  const [stylePresetId, setStylePresetIdState] = useState<VoiceStylePresetId>(() =>
    loadSavedVoiceStylePresetId(),
  );
  const [qualityMode, setQualityModeState] = useState<VoiceQualityMode>(() =>
    loadSavedVoiceQualityMode(),
  );

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const chunksRef = useRef<string[]>([]);
  const chunkIndexRef = useRef(0);
  const sessionIdRef = useRef(0);
  const rateRef = useRef<SpeechSpeed>(rate);
  const langRef = useRef<LearnLanguage>(defaultLanguage);
  const lastTextRef = useRef('');
  const lastBlobRef = useRef<{ blob: Blob; label: string } | null>(null);
  const speakDelayTimerRef = useRef<number | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const audioCacheRef = useRef<Map<string, Blob>>(new Map());
  const playbackDriverRef = useRef<'audio' | 'webspeech' | null>(null);

  const voiceProfileRef = useRef(voiceProfile);
  const voiceStatusRef = useRef(voiceStatus);
  const activeVoiceModeRef = useRef(activeVoiceMode);
  const voicePersonaIdRef = useRef(voicePersonaId);
  const stylePresetIdRef = useRef(stylePresetId);
  const qualityModeRef = useRef(qualityMode);

  rateRef.current = rate;
  langRef.current = defaultLanguage;
  voiceProfileRef.current = voiceProfile;
  voiceStatusRef.current = voiceStatus;
  activeVoiceModeRef.current = activeVoiceMode;
  voicePersonaIdRef.current = voicePersonaId;
  stylePresetIdRef.current = stylePresetId;
  qualityModeRef.current = qualityMode;

  const refreshVoiceStatus = useCallback(async () => {
    try {
      const status = await fetchLearnVoiceStatus();
      setVoiceStatus(status);
      if (
        activeVoiceModeRef.current !== 'studio_ai' &&
        activeVoiceModeRef.current !== 'browser_tts'
      ) {
        setActiveVoiceModeState('studio_ai');
        saveVoiceMode('studio_ai');
      }
    } catch {
      // Keep fallback
    }
  }, []);

  useEffect(() => {
    void refreshVoiceStatus();
  }, [refreshVoiceStatus]);

  const clearSpeakDelayTimer = useCallback(() => {
    if (speakDelayTimerRef.current !== null) {
      window.clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
  }, []);

  const cleanupAudioElement = useCallback(() => {
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.src = '';
      } catch {
        // ignore
      }
      audioElRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(audioObjectUrlRef.current);
      } catch {
        // ignore
      }
      audioObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!hasWebSpeech) return;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      clearSpeakDelayTimer();
      ttsAbortRef.current?.abort();
      cleanupAudioElement();
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    };
  }, [cleanupAudioElement, clearSpeakDelayTimer, hasWebSpeech]);

  const stop = useCallback(() => {
    clearSpeakDelayTimer();
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    sessionIdRef.current += 1;
    chunksRef.current = [];
    chunkIndexRef.current = 0;
    playbackDriverRef.current = null;
    cleanupAudioElement();
    if (hasWebSpeech) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSynthesizing(false);
    setIsSpeaking(false);
    setIsPaused(false);
  }, [cleanupAudioElement, clearSpeakDelayTimer, hasWebSpeech]);

  const speakNextChunk = useCallback(
    (sessionId: number, language: LearnLanguage) => {
      if (!hasWebSpeech || sessionId !== sessionIdRef.current) return;
      const idx = chunkIndexRef.current;
      const chunks = chunksRef.current;
      if (idx >= chunks.length) {
        playbackDriverRef.current = null;
        setIsSpeaking(false);
        setIsPaused(false);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[idx]);
      const activePersonaObj = voiceStatusRef.current?.personas?.find(
        (p) => p.id === voicePersonaIdRef.current,
      );
      const voice = pickBestVoice(voicesRef.current, language, activePersonaObj?.gender);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = language === 'hindi' ? 'hi-IN' : 'en-IN';
      }
      utterance.rate = Math.min(
        1.35,
        Math.max(0.78, rateRef.current * (activePersonaObj?.fallbackRate ?? 0.96)),
      );
      utterance.pitch = activePersonaObj?.fallbackPitch ?? 1.0;

      utterance.onend = () => {
        if (sessionId !== sessionIdRef.current) return;
        chunkIndexRef.current += 1;
        speakNextChunk(sessionId, language);
      };
      utterance.onerror = () => {
        if (sessionId !== sessionIdRef.current) return;
        playbackDriverRef.current = null;
        setIsSpeaking(false);
        setIsPaused(false);
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        playbackDriverRef.current = null;
        setIsSpeaking(false);
        setIsPaused(false);
      }
    },
    [hasWebSpeech],
  );

  const speakWithWebSpeech = useCallback(
    (text: string, language: LearnLanguage, sessionId: number) => {
      if (!hasWebSpeech || sessionId !== sessionIdRef.current) {
        setIsSpeaking(false);
        setIsPaused(false);
        return;
      }
      const chunks = splitIntoSpeechChunks(text);
      if (chunks.length === 0) {
        setIsSpeaking(false);
        setIsPaused(false);
        return;
      }
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      playbackDriverRef.current = 'webspeech';
      chunksRef.current = chunks;
      chunkIndexRef.current = 0;
      setIsSynthesizing(false);
      setIsSpeaking(true);
      setIsPaused(false);
      speakDelayTimerRef.current = window.setTimeout(() => {
        speakDelayTimerRef.current = null;
        speakNextChunk(sessionId, language);
      }, 40);
    },
    [hasWebSpeech, speakNextChunk],
  );

  const playBlobInternal = useCallback(
    (blob: Blob, sessionId: number, onFailFallback?: () => void) => {
      if (sessionId !== sessionIdRef.current) return;
      cleanupAudioElement();
      const url = URL.createObjectURL(blob);
      audioObjectUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = rateRef.current;
      audioElRef.current = audio;
      playbackDriverRef.current = 'audio';

      audio.onended = () => {
        if (sessionId !== sessionIdRef.current) return;
        cleanupAudioElement();
        playbackDriverRef.current = null;
        setIsSpeaking(false);
        setIsPaused(false);
      };
      audio.onerror = () => {
        if (sessionId !== sessionIdRef.current) return;
        cleanupAudioElement();
        playbackDriverRef.current = null;
        if (onFailFallback) {
          onFailFallback();
        } else {
          setIsSpeaking(false);
          setIsPaused(false);
        }
      };

      setIsSynthesizing(false);
      setIsSpeaking(true);
      setIsPaused(false);

      audio.play().catch(() => {
        if (sessionId !== sessionIdRef.current) return;
        cleanupAudioElement();
        playbackDriverRef.current = null;
        if (onFailFallback) {
          onFailFallback();
        } else {
          setIsSpeaking(false);
          setIsPaused(false);
        }
      });
    },
    [cleanupAudioElement],
  );

  const speakAudioBlob = useCallback(
    (blob: Blob, label = 'My recorded voice') => {
      if (!hasAudioElement) return;
      clearSpeakDelayTimer();
      ttsAbortRef.current?.abort();
      ttsAbortRef.current = null;
      if (hasWebSpeech) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      sessionIdRef.current += 1;
      const sid = sessionIdRef.current;
      lastBlobRef.current = { blob, label };
      lastTextRef.current = '';
      setActiveText(label);
      playBlobInternal(blob, sid);
    },
    [clearSpeakDelayTimer, hasAudioElement, hasWebSpeech, playBlobInternal],
  );

  const speak = useCallback(
    (text: string, language?: LearnLanguage, overridePersonaId?: string) => {
      if (!isSupported) return;
      const cleaned = cleanTextForSpeech(text);
      if (!cleaned) return;
      const effectiveLang = language || langRef.current;

      clearSpeakDelayTimer();
      ttsAbortRef.current?.abort();
      ttsAbortRef.current = null;
      cleanupAudioElement();
      if (hasWebSpeech) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }

      sessionIdRef.current += 1;
      const sid = sessionIdRef.current;
      lastTextRef.current = text;
      lastBlobRef.current = null;
      setActiveText(text);

      const mode = activeVoiceModeRef.current;
      const status = voiceStatusRef.current;
      const profile = voiceProfileRef.current;

      const canUseServerTts =
        hasAudioElement &&
        mode !== 'browser_tts' &&
        (status === null || status.neuralTtsAvailable || status.cloneConfigured);

      if (!canUseServerTts) {
        speakWithWebSpeech(text, effectiveLang, sid);
        return;
      }

      const voiceSource: 'owner_clone' | 'my_match' | 'studio_ai' =
        mode === 'owner_clone' && status?.cloneConfigured
          ? 'owner_clone'
          : mode === 'my_match' && profile
            ? 'my_match'
            : 'studio_ai';

      const activePersona = overridePersonaId || voicePersonaIdRef.current || 'kabir';
      const activeStyle = stylePresetIdRef.current || 'friend';
      const activeQuality = qualityModeRef.current || 'ultra_human';
      const voiceName = voiceSource === 'my_match' && profile ? profile.voiceName : undefined;
      const stylePrompt = voiceSource === 'my_match' && profile ? profile.stylePrompt : undefined;
      const cacheKey = `${voiceSource}|${activePersona}|${activeStyle}|${activeQuality}|${voiceName || ''}|${stylePrompt || ''}|${effectiveLang}|${cleaned.slice(0, 600)}`;

      const cachedBlob = audioCacheRef.current.get(cacheKey);
      if (cachedBlob) {
        playBlobInternal(cachedBlob, sid, () => speakWithWebSpeech(text, effectiveLang, sid));
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setIsSynthesizing(true);
      setIsSpeaking(false);
      setIsPaused(false);

      void requestLearnTts({
        text: cleaned,
        language: effectiveLang,
        voiceSource,
        voiceName,
        voicePersonaId: voiceSource === 'studio_ai' ? activePersona : undefined,
        stylePresetId: activeStyle,
        qualityMode: activeQuality,
        stylePrompt,
        signal: controller.signal,
      })
        .then((res) => {
          if (sid !== sessionIdRef.current) return;
          const blob = base64ToAudioBlob(res.audioBase64, res.mimeType);
          const cache = audioCacheRef.current;
          if (cache.size >= MAX_AUDIO_CACHE_ITEMS) {
            const oldestKey = cache.keys().next().value;
            if (oldestKey) cache.delete(oldestKey);
          }
          cache.set(cacheKey, blob);
          playBlobInternal(blob, sid, () => speakWithWebSpeech(text, effectiveLang, sid));
        })
        .catch((err) => {
          if (sid !== sessionIdRef.current) return;
          if ((err as Error)?.name === 'AbortError') return;
          // Graceful fallback to built-in browser TTS so the student always hears the lesson
          speakWithWebSpeech(text, effectiveLang, sid);
        });
    },
    [
      cleanupAudioElement,
      clearSpeakDelayTimer,
      hasAudioElement,
      hasWebSpeech,
      isSupported,
      playBlobInternal,
      speakWithWebSpeech,
    ],
  );

  const pause = useCallback(() => {
    if (!isSpeaking) return;
    if (playbackDriverRef.current === 'audio' && audioElRef.current) {
      try {
        audioElRef.current.pause();
        setIsPaused(true);
      } catch {
        // ignore
      }
      return;
    }
    if (hasWebSpeech) {
      try {
        window.speechSynthesis.pause();
        setIsPaused(true);
      } catch {
        // ignore
      }
    }
  }, [hasWebSpeech, isSpeaking]);

  const resume = useCallback(() => {
    if (!isPaused) return;
    if (playbackDriverRef.current === 'audio' && audioElRef.current) {
      audioElRef.current.play().then(
        () => setIsPaused(false),
        () => setIsPaused(false),
      );
      return;
    }
    if (hasWebSpeech) {
      try {
        window.speechSynthesis.resume();
        setIsPaused(false);
      } catch {
        // ignore
      }
    }
  }, [hasWebSpeech, isPaused]);

  const replay = useCallback(() => {
    if (lastBlobRef.current) {
      speakAudioBlob(lastBlobRef.current.blob, lastBlobRef.current.label);
      return;
    }
    if (lastTextRef.current) {
      speak(lastTextRef.current, langRef.current);
    }
  }, [speak, speakAudioBlob]);

  const setRate = useCallback(
    (nextRate: SpeechSpeed) => {
      setRateState(nextRate);
      rateRef.current = nextRate;
      if (playbackDriverRef.current === 'audio' && audioElRef.current) {
        audioElRef.current.playbackRate = nextRate;
        return;
      }
      if (playbackDriverRef.current === 'webspeech' && isSpeaking && lastTextRef.current) {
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

  const setVoiceProfile = useCallback((profile: CustomVoiceProfile | null) => {
    setVoiceProfileState(profile);
    saveCustomVoiceProfile(profile);
    if (profile) {
      setActiveVoiceModeState(profile.mode);
      saveVoiceMode(profile.mode);
    } else if (activeVoiceModeRef.current === 'my_match') {
      const fallback: LearnVoiceMode = voiceStatusRef.current?.cloneConfigured
        ? 'owner_clone'
        : 'studio_ai';
      setActiveVoiceModeState(fallback);
      saveVoiceMode(fallback);
    }
  }, []);

  const setVoiceMode = useCallback((mode: LearnVoiceMode) => {
    setActiveVoiceModeState(mode);
    saveVoiceMode(mode);
    if (voiceProfileRef.current) {
      const updated: CustomVoiceProfile = { ...voiceProfileRef.current, mode };
      setVoiceProfileState(updated);
      saveCustomVoiceProfile(updated);
    }
  }, []);

  const setVoicePersonaId = useCallback((personaId: string) => {
    setVoicePersonaIdState(personaId);
    saveVoicePersonaId(personaId);
  }, []);

  const setStylePresetId = useCallback((presetId: VoiceStylePresetId) => {
    setStylePresetIdState(presetId);
    saveVoiceStylePresetId(presetId);
  }, []);

  const setQualityMode = useCallback((mode: VoiceQualityMode) => {
    setQualityModeState(mode);
    saveVoiceQualityMode(mode);
  }, []);

  const selectedPersonaName =
    voiceStatus?.personas?.find((p) => p.id === voicePersonaId)?.name ||
    voicePersonaId.charAt(0).toUpperCase() + voicePersonaId.slice(1);

  const activeVoiceLabel =
    activeVoiceMode === 'owner_clone' && voiceStatus?.cloneConfigured
      ? voiceStatus.ownerVoiceName || 'My Voice'
      : activeVoiceMode === 'my_match' && voiceProfile
        ? voiceProfile.label
        : activeVoiceMode === 'studio_ai'
          ? selectedPersonaName || 'CONAN Voice'
          : 'Offline Voice';

  return {
    isSupported,
    isSpeaking,
    isPaused,
    isSynthesizing,
    rate,
    autoSpeak,
    activeText,
    voiceProfile,
    voiceStatus,
    activeVoiceMode,
    activeVoiceLabel,
    voicePersonaId,
    stylePresetId,
    qualityMode,
    setRate,
    setAutoSpeak,
    setVoiceProfile,
    setVoiceMode,
    setVoicePersonaId,
    setStylePresetId,
    setQualityMode,
    speak,
    speakAudioBlob,
    pause,
    resume,
    stop,
    replay,
    refreshVoiceStatus,
  };
}

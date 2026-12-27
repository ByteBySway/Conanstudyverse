import { refineVoiceTranscript, streamConanChatReply } from '../conanChatClient';
import { requestLearnTts } from '../conanLearnClient';
import {
  clearAllConanMemories,
  createConanMemory,
  deleteConanMemory,
  retrievePriorConversationContext,
  selectRelevantMemories,
  subscribeUserMemories,
  updateConanMemory,
} from '../conanMemory';
import {
  base64ToAudioBlob,
  loadSavedVoiceMode,
  loadSavedVoicePersonaId,
  loadSavedVoiceQualityMode,
  loadSavedVoiceStylePresetId,
  pickBestBrowserVoice,
} from '../customVoiceStore';
import { DocumentUnderstandingEngine } from '../engines/DocumentUnderstandingEngine';
import type {
  ConanCoreMode,
  ConanIntelligenceMeta,
  ConanResponseDepth,
  ConanSourceCitation,
} from '../../types/conan';

export interface ConanCapabilitiesManifest {
  version: string;
  configured: boolean;
  systems: Record<string, { name: string; status: string; [key: string]: unknown }>;
  routing: {
    strategy: string;
    tiers: Array<{ id: string; label: string; role: string }>;
  };
  neuroIntegrationContract: {
    ready: boolean;
    sharedPipeline: string;
    supportsStructuredIntelligenceMeta: boolean;
  };
}

export async function fetchCoreCapabilities(): Promise<ConanCapabilitiesManifest | null> {
  try {
    const res = await fetch('/api/conan/core/capabilities', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as ConanCapabilitiesManifest & { ok?: boolean };
    return data.ok ? data : null;
  } catch {
    return null;
  }
}

export const ConanCore = {
  stream: streamConanChatReply,
  fetchCapabilities: fetchCoreCapabilities,
  modes: ['auto', 'reason', 'research', 'vision'] as ConanCoreMode[],
  depths: ['concise', 'balanced', 'deep'] as ConanResponseDepth[],
};

export const ConanReason = {
  mode: 'reason' as ConanCoreMode,
  isActive: (meta?: ConanIntelligenceMeta) =>
    Boolean(meta?.capabilitiesUsed?.includes('reason') || meta?.mode === 'reason'),
};

export const ConanMemory = {
  subscribe: subscribeUserMemories,
  create: createConanMemory,
  update: updateConanMemory,
  remove: deleteConanMemory,
  clearAll: clearAllConanMemories,
  selectRelevant: selectRelevantMemories,
  retrievePriorConversations: retrievePriorConversationContext,
};

export const ConanVision = {
  processAttachment: (file: File) => DocumentUnderstandingEngine.processAttachment(file),
};

export const ConanResearch = {
  mode: 'research' as ConanCoreMode,
  sanitizeSources: (sources?: ConanSourceCitation[]): ConanSourceCitation[] => {
    if (!Array.isArray(sources)) return [];
    return sources.filter((src) => {
      try {
        const u = new URL(src.url);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    });
  },
};

let chatVoiceAudio: HTMLAudioElement | null = null;
let chatVoiceObjectUrl: string | null = null;
let chatVoiceAbort: AbortController | null = null;
let chatVoiceSessionId = 0;
const chatVoiceCache = new Map<string, Blob>();

function cleanChatTextForSpeech(raw: string): string {
  return raw
    .replace(/```neuro-board[\s\S]*?```/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#*_~>`|]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1400);
}

function cleanupChatVoiceAudio() {
  if (chatVoiceAudio) {
    try {
      chatVoiceAudio.pause();
      chatVoiceAudio.onended = null;
      chatVoiceAudio.onerror = null;
      chatVoiceAudio.src = '';
    } catch {
      // ignore
    }
    chatVoiceAudio = null;
  }
  if (chatVoiceObjectUrl) {
    try {
      URL.revokeObjectURL(chatVoiceObjectUrl);
    } catch {
      // ignore
    }
    chatVoiceObjectUrl = null;
  }
}

function speakChatBrowserFallback(
  text: string,
  lang: string,
  sessionId: number,
  onEnd?: () => void,
) {
  if (sessionId !== chatVoiceSessionId) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const detectedLang = lang === 'hi-IN' ? 'hindi' : 'hinglish';
    const voices = window.speechSynthesis.getVoices();
    const preferred = pickBestBrowserVoice(voices, detectedLang);
    if (preferred) {
      utterance.voice = preferred;
      utterance.lang = preferred.lang;
    } else {
      utterance.lang = lang;
    }
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.onend = () => {
      if (sessionId === chatVoiceSessionId) onEnd?.();
    };
    utterance.onerror = () => {
      if (sessionId === chatVoiceSessionId) onEnd?.();
    };
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

/**
 * Modular CONAN VOICE adapter.
 * Uses CONAN's neural human TTS (ElevenLabs / Gemini 3.8 Flash TTS / Gemini 4 Live)
 * respecting the student's chosen voice persona, speaking style preset, and quality mode.
 * Gracefully falls back to scored natural browser voices only when offline.
 */
export const ConanVoice = {
  refineTranscript: refineVoiceTranscript,
  canSpeak: () =>
    typeof window !== 'undefined' &&
    (typeof Audio !== 'undefined' || 'speechSynthesis' in window),
  stopSpeaking: () => {
    chatVoiceSessionId += 1;
    chatVoiceAbort?.abort();
    chatVoiceAbort = null;
    cleanupChatVoiceAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  },
  speak: (
    text: string,
    lang = 'en-IN',
    onEnd?: () => void,
    onLoadingChange?: (loading: boolean) => void,
  ) => {
    if (typeof window === 'undefined') {
      onEnd?.();
      return false;
    }
    ConanVoice.stopSpeaking();
    const cleaned = cleanChatTextForSpeech(text);
    if (!cleaned) {
      onEnd?.();
      return false;
    }

    const sessionId = chatVoiceSessionId;
    const savedMode = loadSavedVoiceMode();
    if (savedMode === 'browser_tts' || typeof Audio === 'undefined') {
      onLoadingChange?.(false);
      speakChatBrowserFallback(cleaned, lang, sessionId, onEnd);
      return true;
    }

    const personaId = loadSavedVoicePersonaId();
    const stylePresetId = loadSavedVoiceStylePresetId();
    const qualityMode = loadSavedVoiceQualityMode();
    const languageHint = lang === 'hi-IN' ? 'hindi' : undefined;
    const cacheKey = `${personaId}|${stylePresetId}|${qualityMode}|${lang}|${cleaned.slice(0, 500)}`;

    const playBlob = (blob: Blob) => {
      if (sessionId !== chatVoiceSessionId) return;
      cleanupChatVoiceAudio();
      const url = URL.createObjectURL(blob);
      chatVoiceObjectUrl = url;
      const audio = new Audio(url);
      chatVoiceAudio = audio;
      audio.onended = () => {
        if (sessionId !== chatVoiceSessionId) return;
        cleanupChatVoiceAudio();
        onEnd?.();
      };
      audio.onerror = () => {
        if (sessionId !== chatVoiceSessionId) return;
        cleanupChatVoiceAudio();
        speakChatBrowserFallback(cleaned, lang, sessionId, onEnd);
      };
      onLoadingChange?.(false);
      audio.play().catch(() => {
        if (sessionId !== chatVoiceSessionId) return;
        cleanupChatVoiceAudio();
        speakChatBrowserFallback(cleaned, lang, sessionId, onEnd);
      });
    };

    const cached = chatVoiceCache.get(cacheKey);
    if (cached) {
      playBlob(cached);
      return true;
    }

    const controller = new AbortController();
    chatVoiceAbort = controller;
    onLoadingChange?.(true);

    void requestLearnTts({
      text: cleaned,
      language: languageHint,
      voiceSource: savedMode === 'owner_clone' ? 'owner_clone' : 'studio_ai',
      voicePersonaId: personaId,
      stylePresetId,
      qualityMode,
      signal: controller.signal,
    })
      .then((res) => {
        if (sessionId !== chatVoiceSessionId) return;
        const blob = base64ToAudioBlob(res.audioBase64, res.mimeType);
        if (chatVoiceCache.size >= 16) {
          const oldest = chatVoiceCache.keys().next().value;
          if (oldest) chatVoiceCache.delete(oldest);
        }
        chatVoiceCache.set(cacheKey, blob);
        playBlob(blob);
      })
      .catch((err) => {
        if (sessionId !== chatVoiceSessionId || (err as Error)?.name === 'AbortError') return;
        onLoadingChange?.(false);
        speakChatBrowserFallback(cleaned, lang, sessionId, onEnd);
      });

    return true;
  },
};

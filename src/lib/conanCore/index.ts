import { refineVoiceTranscript, streamConanChatReply } from '../conanChatClient';
import {
  clearAllConanMemories,
  createConanMemory,
  deleteConanMemory,
  retrievePriorConversationContext,
  selectRelevantMemories,
  subscribeUserMemories,
  updateConanMemory,
} from '../conanMemory';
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

/**
 * Modular CONAN VOICE adapter.
 * Exposes STT refinement, streaming abort/interruption, and browser TTS playback
 * so future CONAN NEURO can reuse the exact same interface.
 */
export const ConanVoice = {
  refineTranscript: refineVoiceTranscript,
  canSpeak: () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  stopSpeaking: () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  },
  speak: (text: string, lang = 'en-IN', onEnd?: () => void) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEnd?.();
      return false;
    }
    window.speechSynthesis.cancel();
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*_`>~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200);
    if (!cleaned) {
      onEnd?.();
      return false;
    }
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = lang;
    utterance.rate = 1.02;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  },
};

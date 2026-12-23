import {
  createBrowserSttEngine,
  createHybridTtsEngine,
  detectSpeechLanguage,
  prefetchNeuralTts,
  refineNeuroVoiceInput,
  sanitizeTextForSpeech,
  type SttEngine,
  type TtsEngine,
  type TtsEngineKind,
} from '../neuro/voiceEngines';
import { normalizeTextForNaturalSpeech } from '../neuro/speechNormalizer';

/**
 * Shared real-time VoiceEngine powering natural speech input (STT) and
 * streaming 24kHz PCM neural narration (TTS) with seek/rewind support.
 */
export const VoiceEngine = {
  createStt: createBrowserSttEngine,
  createTts: createHybridTtsEngine,
  detectLanguage: detectSpeechLanguage,
  prefetch: prefetchNeuralTts,
  refineInput: refineNeuroVoiceInput,
  normalizeForSpeech: normalizeTextForNaturalSpeech,
  sanitizeForSpeech: sanitizeTextForSpeech,
} as const;

export type { SttEngine, TtsEngine, TtsEngineKind };

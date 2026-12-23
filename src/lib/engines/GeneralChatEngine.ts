import {
  DEFAULT_MODEL_OPTIONS,
  fetchAvailableModels,
  fetchGuestQuotaStatus,
  refineVoiceTranscript,
  streamConanChatReply,
  type ChatStreamDoneResult,
  type GuestQuotaStatus,
} from '../conanChatClient';
import {
  appendMessageToConversation,
  createConversationWithUserMessage,
  deleteConversation,
  renameConversation,
  replaceAssistantMessage,
  subscribeConversationMessages,
  subscribeUserConversations,
} from '../conanFirestore';

/**
 * System 1 — CONAN AI (General Intelligence) modular chat & context engine.
 * Maintains completely isolated conversation history and model routing from CONAN NEURO.
 */
export const GeneralChatEngine = {
  defaultModels: DEFAULT_MODEL_OPTIONS,
  fetchModels: fetchAvailableModels,
  fetchGuestQuota: fetchGuestQuotaStatus,
  streamReply: streamConanChatReply,
  refineVoice: refineVoiceTranscript,
  history: {
    subscribeConversations: subscribeUserConversations,
    subscribeMessages: subscribeConversationMessages,
    createConversation: createConversationWithUserMessage,
    appendMessage: appendMessageToConversation,
    replaceAssistantMessage,
    renameConversation,
    deleteConversation,
  },
} as const;

export type { ChatStreamDoneResult, GuestQuotaStatus };

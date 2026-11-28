import type { ConanAttachment, ConanModelId, ConanModelOption } from '../types/conan';
import { auth } from './firebaseClient';

export const DEFAULT_MODEL_OPTIONS: ConanModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Conan Core',
    tagline: 'Balanced reasoning for step-by-step Maths, Science & NCERT clarity',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Conan Swift',
    tagline: 'Low-latency answers for quick doubts and rapid revision',
  },
];

export async function fetchAvailableModels(): Promise<{
  models: ConanModelOption[];
  defaultModel: ConanModelId;
}> {
  try {
    const res = await fetch('/api/conan/models');
    if (!res.ok) {
      return { models: DEFAULT_MODEL_OPTIONS, defaultModel: 'gemini-4-hydrogen' };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      models?: ConanModelOption[];
      defaultModel?: ConanModelId;
    };
    if (data.ok && Array.isArray(data.models) && data.models.length > 0) {
      return {
        models: data.models,
        defaultModel: data.defaultModel || 'gemini-4-hydrogen',
      };
    }
  } catch {
    // Keep defaults if offline
  }
  return { models: DEFAULT_MODEL_OPTIONS, defaultModel: 'gemini-4-hydrogen' };
}

export async function streamConanChatReply(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  selectedClass: string;
  board: string;
  model: ConanModelId;
  attachment?: ConanAttachment | null;
  signal?: AbortSignal;
  onDelta: (deltaText: string, accumulated: string) => void;
}): Promise<{ text: string; model: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to chat with CONAN AI.');
  }

  const idToken = await user.getIdToken();
  const response = await fetch('/api/conan/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      selectedClass: params.selectedClass,
      board: params.board,
      model: params.model,
      attachment: params.attachment
        ? {
            kind: params.attachment.kind,
            name: params.attachment.name,
            mimeType: params.attachment.mimeType,
            data: params.attachment.data,
          }
        : undefined,
    }),
  });

  if (!response.ok) {
    let errorMessage = `Unable to get a response from CONAN AI (HTTP ${response.status}).`;
    try {
      const text = await response.text();
      if (text) {
        try {
          const errJson = JSON.parse(text) as { error?: string };
          if (errJson.error) errorMessage = errJson.error;
        } catch {
          if (!text.trim().startsWith('<')) {
            errorMessage = text.trim().slice(0, 220);
          }
        }
      }
    } catch {
      // Ignore read failure
    }
    throw new Error(errorMessage);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Streaming is not supported by this browser response.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let resolvedModel: string = params.model;

  const processLines = (lines: string[]) => {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadRaw = line.slice(5).trim();
      if (!payloadRaw) continue;

      let parsed: { delta?: string; done?: boolean; model?: string; error?: string };
      try {
        parsed = JSON.parse(payloadRaw) as {
          delta?: string;
          done?: boolean;
          model?: string;
          error?: string;
        };
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (typeof parsed.delta === 'string' && parsed.delta.length > 0) {
        accumulated += parsed.delta;
        params.onDelta(parsed.delta, accumulated);
      }
      if (parsed.done && parsed.model) {
        resolvedModel = parsed.model;
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        processLines(buffer.split('\n'));
      }
      break;
    }
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    processLines(lines);
  }

  if (!accumulated.trim()) {
    throw new Error('CONAN AI did not return any text. Please try again.');
  }

  return { text: accumulated, model: resolvedModel };
}

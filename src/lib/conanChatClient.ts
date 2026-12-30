import type {
  ConanAttachment,
  ConanCoreMode,
  ConanIntelligenceMeta,
  ConanMemoryCategory,
  ConanModelId,
  ConanModelOption,
  ConanResponseDepth,
  ConanSourceCitation,
} from '../types/conan';
import { auth } from './firebaseClient';

function sanitizeClientCitationUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
}

export const DEFAULT_MODEL_OPTIONS: ConanModelOption[] = [
  {
    id: 'conan-auto',
    label: 'CONAN Auto',
    tagline: 'Smart router: picks Flash, Smart, Pro, Research, Vision, Neuro, or Creative automatically',
    quotaTier: 'auto',
  },
  {
    id: 'conan-flash',
    label: 'CONAN Flash',
    tagline: 'Instant, crisp answers for quick doubts & rapid revision',
    quotaTier: 'swift',
  },
  {
    id: 'conan-smart',
    label: 'CONAN Smart',
    tagline: 'Balanced everyday reasoning, homework help & NCERT explanations',
    quotaTier: 'swift',
  },
  {
    id: 'conan-pro',
    label: 'CONAN Pro',
    tagline: 'Deep multi-step reasoning for hard Maths, Physics, coding & proofs',
    quotaTier: 'core',
  },
  {
    id: 'conan-research',
    label: 'CONAN Research',
    tagline: 'Live web research & fact verification with strict grounded citations',
    quotaTier: 'core',
  },
  {
    id: 'conan-vision',
    label: 'CONAN Vision',
    tagline: 'Textbook photos, handwritten work, diagrams & full PDF understanding',
    quotaTier: 'core',
  },
  {
    id: 'conan-neuro',
    label: 'CONAN Neuro',
    tagline: 'Interactive Socratic teaching tutor (open-weight engine when configured)',
    quotaTier: 'swift',
  },
  {
    id: 'conan-creative',
    label: 'CONAN Creative',
    tagline: 'Video scripts, reels, story hooks, essays & memorable analogies',
    quotaTier: 'swift',
  },
];

export async function fetchAvailableModels(): Promise<{
  models: ConanModelOption[];
  defaultModel: ConanModelId;
}> {
  try {
    const res = await fetch('/api/conan/models');
    if (!res.ok) {
      return { models: DEFAULT_MODEL_OPTIONS, defaultModel: 'conan-auto' };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      models?: ConanModelOption[];
      defaultModel?: ConanModelId;
    };
    if (data.ok && Array.isArray(data.models) && data.models.length > 0) {
      return {
        models: data.models,
        defaultModel: data.defaultModel || 'conan-auto',
      };
    }
  } catch {
    // Keep defaults if offline
  }
  return { models: DEFAULT_MODEL_OPTIONS, defaultModel: 'conan-auto' };
}

export interface ChatStreamDoneResult {
  text: string;
  model: string;
  requestId?: string;
  task?: string;
  complexity?: 'low' | 'medium' | 'high';
  finishReason?: string;
  cacheHit?: boolean;
  planId?: string;
  dailyTurnsUsed?: number;
  dailyTurnLimit?: number;
  dailyTurnsRemaining?: number;
  usage?: {
    promptTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    thoughtsTokens: number;
    totalTokens: number;
  };
  estimatedCostUsd?: number;
  estimatedCostInr?: number;
  sources?: ConanSourceCitation[];
  intelligence?: ConanIntelligenceMeta;
}

export interface GuestQuotaStatus {
  chatTurnsUsed: number;
  chatTurnLimit: number;
  chatTurnsRemaining: number;
  imageGensUsed: number;
  imageGenLimit: number;
  imageGensRemaining: number;
}

export async function fetchGuestQuotaStatus(): Promise<GuestQuotaStatus> {
  try {
    const res = await fetch('/api/conan/guest-status', {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as Partial<GuestQuotaStatus> & { ok?: boolean };
      if (data.ok) {
        return {
          chatTurnsUsed: Number(data.chatTurnsUsed ?? 0),
          chatTurnLimit: Number(data.chatTurnLimit ?? 5),
          chatTurnsRemaining: Number(data.chatTurnsRemaining ?? 5),
          imageGensUsed: Number(data.imageGensUsed ?? 0),
          imageGenLimit: Number(data.imageGenLimit ?? 3),
          imageGensRemaining: Number(data.imageGensRemaining ?? 3),
        };
      }
    }
  } catch {
    // Keep safe defaults
  }
  return {
    chatTurnsUsed: 0,
    chatTurnLimit: 5,
    chatTurnsRemaining: 5,
    imageGensUsed: 0,
    imageGenLimit: 3,
    imageGensRemaining: 3,
  };
}

export async function streamConanChatReply(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  selectedClass: string;
  board: string;
  model: ConanModelId;
  entitlementToken?: string;
  persistedTurnsUsed?: number;
  attachment?: ConanAttachment | null;
  regenerate?: boolean;
  isGuest?: boolean;
  mode?: ConanCoreMode;
  depth?: ConanResponseDepth;
  memories?: Array<{ category: ConanMemoryCategory; content: string; pinned: boolean }>;
  priorContext?: Array<{ title: string; snippet: string }>;
  voiceMode?: boolean;
  signal?: AbortSignal;
  onDelta: (deltaText: string, accumulated: string) => void;
}): Promise<ChatStreamDoneResult> {
  const user = auth.currentUser;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!params.isGuest) {
    if (!user) {
      throw new Error('Please sign in to chat with CONAN AI.');
    }
    const idToken = await user.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }

  const response = await fetch('/api/conan/chat', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      selectedClass: params.selectedClass,
      board: params.board,
      model: params.isGuest ? 'gemini-3.1-flash-lite' : params.model,
      entitlementToken: params.isGuest ? undefined : params.entitlementToken || undefined,
      persistedTurnsUsed:
        !params.isGuest && typeof params.persistedTurnsUsed === 'number'
          ? params.persistedTurnsUsed
          : undefined,
      regenerate: params.regenerate ? true : undefined,
      mode: params.isGuest ? 'auto' : params.mode || 'auto',
      depth: params.depth || 'balanced',
      voiceMode: params.voiceMode ? true : undefined,
      memories:
        !params.isGuest && params.memories && params.memories.length > 0
          ? params.memories
          : undefined,
      priorContext:
        !params.isGuest && params.priorContext && params.priorContext.length > 0
          ? params.priorContext
          : undefined,
      attachment:
        !params.isGuest && params.attachment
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
    let errorMessage =
      response.status === 413
        ? 'That photo is too large to send. Please crop closer to the question or pick a smaller photo.'
        : `Unable to get a response from CONAN AI (HTTP ${response.status}).`;
    try {
      const text = await response.text();
      if (text) {
        try {
          const errJson = JSON.parse(text) as { error?: string };
          if (errJson.error) errorMessage = errJson.error;
        } catch {
          const cleaned = text.trim();
          if (/FUNCTION_INVOCATION_FAILED|FUNCTION_INVOCATION_TIMEOUT/i.test(cleaned)) {
            errorMessage =
              'CONAN AI server encountered a temporary error. Please retry your question in a moment.';
          } else if (cleaned && !cleaned.startsWith('<')) {
            errorMessage = cleaned.slice(0, 220);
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
  let doneMeta: Partial<ChatStreamDoneResult> = {};

  const processLines = (lines: string[]) => {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadRaw = line.slice(5).trim();
      if (!payloadRaw) continue;

      let parsed: {
        delta?: string;
        done?: boolean;
        model?: string;
        error?: string;
        requestId?: string;
        task?: string;
        complexity?: 'low' | 'medium' | 'high';
        finishReason?: string;
        cacheHit?: boolean;
        planId?: string;
        dailyTurnsUsed?: number;
        dailyTurnLimit?: number;
        dailyTurnsRemaining?: number;
        usage?: ChatStreamDoneResult['usage'];
        estimatedCostUsd?: number;
        estimatedCostInr?: number;
        sources?: Array<{ title?: unknown; url?: unknown }>;
        intelligence?: ConanIntelligenceMeta;
      };
      try {
        parsed = JSON.parse(payloadRaw);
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
      if (parsed.done) {
        if (parsed.model) resolvedModel = parsed.model;
        const verifiedSources: ConanSourceCitation[] = [];
        if (Array.isArray(parsed.sources)) {
          for (const rawSrc of parsed.sources) {
            const safeUrl = sanitizeClientCitationUrl(rawSrc?.url);
            if (!safeUrl) continue;
            const title =
              typeof rawSrc?.title === 'string' && rawSrc.title.trim()
                ? rawSrc.title.trim().slice(0, 140)
                : safeUrl;
            verifiedSources.push({ title, url: safeUrl });
          }
        }
        doneMeta = {
          requestId: parsed.requestId,
          task: parsed.task,
          complexity: parsed.complexity,
          finishReason: parsed.finishReason,
          cacheHit: parsed.cacheHit,
          planId: parsed.planId,
          dailyTurnsUsed: parsed.dailyTurnsUsed,
          dailyTurnLimit: parsed.dailyTurnLimit,
          dailyTurnsRemaining: parsed.dailyTurnsRemaining,
          usage: parsed.usage,
          estimatedCostUsd: parsed.estimatedCostUsd,
          estimatedCostInr: parsed.estimatedCostInr,
          sources: verifiedSources,
          intelligence: parsed.intelligence,
        };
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

  return { text: accumulated, model: resolvedModel, ...doneMeta };
}

function cleanFallbackTranscript(raw: string): string {
  const compact = raw.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  return compact.charAt(0).toUpperCase() + compact.slice(1);
}

export async function refineVoiceTranscript(params: {
  transcript: string;
  selectedClass: string;
  board?: string;
  language?: 'en-IN' | 'hi-IN';
}): Promise<{ refinedText: string; correctionsMade: boolean }> {
  const raw = params.transcript.replace(/\s+/g, ' ').trim();
  if (!raw) {
    return { refinedText: '', correctionsMade: false };
  }

  const user = auth.currentUser;
  if (!user) {
    const fallback = cleanFallbackTranscript(raw);
    return { refinedText: fallback, correctionsMade: fallback !== raw };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4800);
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/conan/refine-voice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        transcript: raw,
        selectedClass: params.selectedClass,
        board: params.board || 'CBSE',
        language: params.language || 'en-IN',
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        refinedText?: string;
        correctionsMade?: boolean;
      };
      if (data.ok && typeof data.refinedText === 'string' && data.refinedText.trim()) {
        return {
          refinedText: data.refinedText.trim(),
          correctionsMade: Boolean(data.correctionsMade),
        };
      }
    }
  } catch {
    // Graceful fallback if offline or timed out
  } finally {
    window.clearTimeout(timer);
  }

  const fallback = cleanFallbackTranscript(raw);
  return { refinedText: fallback, correctionsMade: fallback !== raw };
}

import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  calculateGeminiRequestCost,
  MODEL_RATE_CARD,
  type ConanSelectableModelId,
  type ConanThinkingTier,
  type GeminiExecutionModelId,
  type UsageCostBreakdown,
} from './pricingAndModels.ts';
import { estimateTokens } from './contextOptimizer.ts';

export type TaskCategory =
  | 'SIMPLE_QUESTION'
  | 'MATH_PROBLEM'
  | 'COMPLEX_REASONING'
  | 'SCIENCE_EXPLANATION'
  | 'CODING_ASSISTANCE'
  | 'WRITING_AND_LANGUAGE'
  | 'LONG_FORM_ANSWER'
  | 'EXAM_PREPARATION'
  | 'GENERAL_CONVERSATION';

export type TaskComplexity = 'low' | 'medium' | 'high';

export interface ConanSystemConfig {
  activeProvider: 'gemini';
  defaultModel: ConanSelectableModelId;
  taskModelMapping: Record<TaskCategory, GeminiExecutionModelId>;
  dailyRequestLimit: number;
  maxInputChars: number;
  retryAttempts: number;
  upstreamTimeoutMs: number;
  chunkIdleTimeoutMs: number;
}

export const DEFAULT_CONFIG: ConanSystemConfig = {
  activeProvider: 'gemini',
  defaultModel: 'conan-auto',
  taskModelMapping: {
    SIMPLE_QUESTION: 'gemini-3.1-flash-lite',
    GENERAL_CONVERSATION: 'gemini-3.1-flash-lite',
    WRITING_AND_LANGUAGE: 'gemini-3.1-flash-lite',
    SCIENCE_EXPLANATION: 'gemini-4-hydrogen',
    MATH_PROBLEM: 'gemini-4-hydrogen',
    COMPLEX_REASONING: 'gemini-4-hydrogen',
    CODING_ASSISTANCE: 'gemini-4-hydrogen',
    LONG_FORM_ANSWER: 'gemini-4-hydrogen',
    EXAM_PREPARATION: 'gemini-4-hydrogen',
  },
  dailyRequestLimit: 150,
  maxInputChars: 14000,
  retryAttempts: 2,
  upstreamTimeoutMs: 45_000,
  chunkIdleTimeoutMs: 22_000,
};

export interface TaskClassificationResult {
  taskCategory: TaskCategory;
  complexity: TaskComplexity;
}

export interface RoutingPlan {
  requestedMode: ConanSelectableModelId;
  targetModel: GeminiExecutionModelId;
  thinkingTier: ConanThinkingTier;
  taskCategory: TaskCategory;
  complexity: TaskComplexity;
  enableSearch: boolean;
}

export interface AiTelemetryRecord {
  requestId: string;
  userId: string;
  requestedMode: ConanSelectableModelId;
  modelUsed: GeminiExecutionModelId;
  taskCategory: TaskCategory;
  complexity: TaskComplexity;
  thinkingTier: ConanThinkingTier;
  finishReason: string;
  usage: UsageCostBreakdown;
  latencyMs: number;
  timestampIso: string;
  status: 'success' | 'rate_limited' | 'error';
  errorCode?: string;
}

const MAX_TELEMETRY_BUFFER = 250;
const telemetryRingBuffer: AiTelemetryRecord[] = [];

export function recordAiTelemetry(entry: AiTelemetryRecord): void {
  telemetryRingBuffer.push(entry);
  if (telemetryRingBuffer.length > MAX_TELEMETRY_BUFFER) {
    telemetryRingBuffer.shift();
  }
}

export function getRecentAiTelemetry(limit = 50): AiTelemetryRecord[] {
  const safeLimit = Math.max(1, Math.min(MAX_TELEMETRY_BUFFER, limit));
  return telemetryRingBuffer.slice(-safeLimit).reverse();
}

export function classifyTaskAndComplexity(
  prompt: string,
  options?: { hasAttachment?: boolean; turnsCount?: number },
): TaskClassificationResult {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();
  const hasAttachment = Boolean(options?.hasAttachment);
  const turnsCount = options?.turnsCount ?? 1;

  const isComplexMath =
    /\b(integral|derivative|differentiate|integrate|quadratic|polynomial|trigonometry|trig|matrix|determinant|probability|permutation|combination|theorem|proof|prove that|locus|vector|calculus|equation|simultaneous|mensuration)\b/.test(
      lower,
    ) || /[\^=+\-*/]{2,}|\\frac|\\int|\\sqrt/.test(trimmed);

  const isSimpleMath =
    /\b(solve|calculate|find value|math|maths|algebra|geometry|lcm|hcf|percentage|ratio)\b/.test(
      lower,
    );

  if (isComplexMath || isSimpleMath) {
    const complexity: TaskComplexity =
      isComplexMath || hasAttachment || trimmed.length > 260 ? 'high' : 'medium';
    return { taskCategory: 'MATH_PROBLEM', complexity };
  }

  if (
    /\b(exam|board|cbse|icse|ncert|sample paper|marks|1 mark|2 mark|3 mark|5 mark|marking scheme|revision notes|question paper|syllabus|pyq|blueprint|mock test)\b/.test(
      lower,
    )
  ) {
    const complexity: TaskComplexity =
      /\b(5 mark|sample paper|question paper|mock test|revision notes|blueprint)\b/.test(lower) ||
      trimmed.length > 240
        ? 'high'
        : 'medium';
    return { taskCategory: 'EXAM_PREPARATION', complexity };
  }

  if (
    /\b(code|python|javascript|typescript|java|c\+\+|html|css|sql|algorithm|debug|function|program|bug|computer science|recursion|binary search|loop)\b/.test(
      lower,
    )
  ) {
    const complexity: TaskComplexity =
      /\b(debug|algorithm|recursion|optimize|full program|sql|c\+\+)\b/.test(lower) ||
      trimmed.length > 220
        ? 'high'
        : 'medium';
    return { taskCategory: 'CODING_ASSISTANCE', complexity };
  }

  if (
    /\b(prove|analyze|analyse|evaluate|compare|contrast|difference between|deduce|derive|derivation|quantum|thermodynamics|electromagnetism|organic chemistry|stoichiometry|genetics)\b/.test(
      lower,
    ) ||
    trimmed.length > 480
  ) {
    return { taskCategory: 'COMPLEX_REASONING', complexity: 'high' };
  }

  if (
    /\b(explain|why|how|samjhao|physics|chemistry|biology|history|geography|political science|civics|economics|photosynthesis|circuit|atom|molecule|gravity|force|constitution|gdp|respiration|refraction)\b/.test(
      lower,
    )
  ) {
    const complexity: TaskComplexity =
      hasAttachment ||
      trimmed.length > 220 ||
      /\b(step by step|in detail|mechanism|diagram|derivation|numerical)\b/.test(lower)
        ? 'high'
        : /\b(define|short note|1 line|brief|what is)\b/.test(lower) && trimmed.length < 110
          ? 'low'
          : 'medium';
    return { taskCategory: 'SCIENCE_EXPLANATION', complexity };
  }

  if (
    /\b(essay|letter|paragraph|summary|summarize|summarise|translate|translation|grammar|poem|story|rewrite|draft|notice|email|article)\b/.test(
      lower,
    )
  ) {
    const complexity: TaskComplexity =
      trimmed.length > 250 || /\b(essay|article|story|speech)\b/.test(lower)
        ? 'medium'
        : 'low';
    return { taskCategory: 'WRITING_AND_LANGUAGE', complexity };
  }

  if (hasAttachment || trimmed.length > 300) {
    return { taskCategory: 'LONG_FORM_ANSWER', complexity: hasAttachment ? 'high' : 'medium' };
  }

  if (
    trimmed.length <= 120 &&
    turnsCount <= 4 &&
    (/\b(what is|who is|when was|where is|define|definition of|full form|meaning of|formula of|unit of|si unit|capital of|kya hai)\b/.test(
      lower,
    ) ||
      trimmed.split(/\s+/).length <= 10)
  ) {
    return { taskCategory: 'SIMPLE_QUESTION', complexity: 'low' };
  }

  return {
    taskCategory: 'GENERAL_CONVERSATION',
    complexity: trimmed.length > 180 ? 'medium' : 'low',
  };
}

export function classifyTask(prompt: string): TaskCategory {
  return classifyTaskAndComplexity(prompt).taskCategory;
}

export function needsWebSearch(prompt: string): boolean {
  return /\b(latest|recent|current|currently|today|yesterday|news|2025|2026|live|score|weather|price|update|updates|announced|who is the prime minister|who is the president)\b/i.test(
    prompt,
  );
}

function coerceThinkingTierForModel(
  modelId: GeminiExecutionModelId,
  desired: ConanThinkingTier,
): ConanThinkingTier {
  const supported = MODEL_RATE_CARD[modelId].supportedThinkingLevels;
  if (supported.includes(desired)) return desired;
  // gemini-4-hydrogen does not allow MINIMAL -> bump to LOW
  if (modelId === 'gemini-4-hydrogen' && desired === 'MINIMAL') {
    return 'LOW';
  }
  return supported[0];
}

function toSdkThinkingLevel(tier: ConanThinkingTier): ThinkingLevel {
  switch (tier) {
    case 'MINIMAL':
      return ThinkingLevel.MINIMAL;
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'HIGH':
      return ThinkingLevel.HIGH;
  }
}

export function normalizeRequestedMode(requestedModel?: string): ConanSelectableModelId {
  if (requestedModel === 'gemini-3.1-flash-lite') return 'gemini-3.1-flash-lite';
  if (requestedModel === 'gemini-4-hydrogen') return 'gemini-4-hydrogen';
  if (requestedModel === 'gemini-4-carbon' || requestedModel === 'gemini-4-neon') {
    return 'gemini-4-hydrogen';
  }
  return 'conan-auto';
}

export function resolveRoutingPlan(params: {
  prompt: string;
  requestedModel?: string;
  hasAttachment?: boolean;
  turnsCount?: number;
  preferEconomy?: boolean;
}): RoutingPlan {
  const requestedMode = normalizeRequestedMode(params.requestedModel);
  const { taskCategory, complexity } = classifyTaskAndComplexity(params.prompt, {
    hasAttachment: params.hasAttachment,
    turnsCount: params.turnsCount,
  });
  const enableSearch = needsWebSearch(params.prompt);

  let targetModel: GeminiExecutionModelId;
  if (requestedMode === 'gemini-3.1-flash-lite' || requestedMode === 'gemini-4-hydrogen') {
    targetModel = requestedMode;
  } else {
    // conan-auto: dynamic cost + intelligence routing
    if (params.hasAttachment) {
      targetModel = 'gemini-4-hydrogen';
    } else if (complexity === 'low' && (taskCategory === 'SIMPLE_QUESTION' || taskCategory === 'GENERAL_CONVERSATION' || taskCategory === 'WRITING_AND_LANGUAGE' || taskCategory === 'SCIENCE_EXPLANATION')) {
      targetModel = 'gemini-3.1-flash-lite';
    } else if (params.preferEconomy && complexity !== 'high' && taskCategory !== 'MATH_PROBLEM' && taskCategory !== 'CODING_ASSISTANCE') {
      targetModel = 'gemini-3.1-flash-lite';
    } else {
      targetModel = DEFAULT_CONFIG.taskModelMapping[taskCategory] || 'gemini-4-hydrogen';
    }
  }

  let desiredThinking: ConanThinkingTier = 'MEDIUM';
  if (targetModel === 'gemini-3.1-flash-lite') {
    desiredThinking = complexity === 'low' ? 'MINIMAL' : 'LOW';
  } else {
    desiredThinking =
      complexity === 'high' ? 'HIGH' : complexity === 'low' ? 'LOW' : 'MEDIUM';
  }

  const thinkingTier = coerceThinkingTierForModel(targetModel, desiredThinking);

  return {
    requestedMode,
    targetModel,
    thinkingTier,
    taskCategory,
    complexity,
    enableSearch,
  };
}

const userDailyUsage = new Map<string, { count: number; resetDate: string }>();

export function checkAndIncrementUsage(userId: string): { allowed: boolean; error?: string } {
  const today = new Date().toISOString().slice(0, 10);
  if (userDailyUsage.size > 2000) {
    for (const [k, rec] of userDailyUsage.entries()) {
      if (rec.resetDate !== today) {
        userDailyUsage.delete(k);
      }
    }
  }
  let record = userDailyUsage.get(userId);
  if (!record || record.resetDate !== today) {
    record = { count: 0, resetDate: today };
    userDailyUsage.set(userId, record);
  }

  if (record.count >= DEFAULT_CONFIG.dailyRequestLimit) {
    return {
      allowed: false,
      error: 'You have reached your daily AI study limit. Please resume tomorrow.',
    };
  }

  record.count += 1;
  return { allowed: true };
}

export interface StreamGenerationResult {
  fullText: string;
  modelUsed: GeminiExecutionModelId;
  thinkingTierUsed: ConanThinkingTier;
  finishReason: string;
  promptTokens: number;
  cachedInputTokens: number;
  candidatesTokens: number;
  thoughtsTokens: number;
}

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
]);

function getServerGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
}

export class GeminiProviderAdapter {
  public readonly providerName = 'gemini';

  public isAvailable(): boolean {
    return Boolean(getServerGeminiApiKey());
  }

  private async runSingleAttempt(params: {
    ai: GoogleGenAI;
    modelId: GeminiExecutionModelId;
    thinkingTier: ConanThinkingTier;
    systemInstruction: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
    enableSearch: boolean;
    disableThinking?: boolean;
    externalSignal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<StreamGenerationResult> {
    const attemptAbort = new AbortController();
    let timeoutReason: 'overall_timeout' | 'idle_timeout' | 'client_abort' | null = null;

    const onExternalAbort = () => {
      timeoutReason = 'client_abort';
      attemptAbort.abort();
    };
    if (params.externalSignal) {
      if (params.externalSignal.aborted) {
        throw new Error('Request cancelled by student.');
      }
      params.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const overallTimer = setTimeout(() => {
      timeoutReason = 'overall_timeout';
      attemptAbort.abort();
    }, DEFAULT_CONFIG.upstreamTimeoutMs);

    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timeoutReason = 'idle_timeout';
        attemptAbort.abort();
      }, DEFAULT_CONFIG.chunkIdleTimeoutMs);
    };
    resetIdleTimer();

    const compatibleTier = coerceThinkingTierForModel(params.modelId, params.thinkingTier);
    const maxOutputTokens = MODEL_RATE_CARD[params.modelId].defaultMaxOutputTokens;

    let fullText = '';
    let finishReason = 'FINISH_REASON_UNSPECIFIED';
    let promptTokens = 0;
    let cachedInputTokens = 0;
    let candidatesTokens = 0;
    let thoughtsTokens = 0;

    try {
      const stream = await params.ai.models.generateContentStream({
        model: params.modelId,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          maxOutputTokens,
          abortSignal: attemptAbort.signal,
          ...(!params.disableThinking
            ? {
                thinkingConfig: {
                  thinkingLevel: toSdkThinkingLevel(compatibleTier),
                },
              }
            : {}),
          ...(params.enableSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      for await (const chunk of stream) {
        resetIdleTimer();
        if (attemptAbort.signal.aborted) break;

        const candidate = chunk.candidates?.[0];
        if (candidate?.finishReason) {
          finishReason = String(candidate.finishReason);
        }

        if (chunk.usageMetadata) {
          if (typeof chunk.usageMetadata.promptTokenCount === 'number') {
            promptTokens = chunk.usageMetadata.promptTokenCount;
          }
          if (typeof chunk.usageMetadata.cachedContentTokenCount === 'number') {
            cachedInputTokens = chunk.usageMetadata.cachedContentTokenCount;
          }
          if (typeof chunk.usageMetadata.candidatesTokenCount === 'number') {
            candidatesTokens = chunk.usageMetadata.candidatesTokenCount;
          }
          if (typeof chunk.usageMetadata.thoughtsTokenCount === 'number') {
            thoughtsTokens = chunk.usageMetadata.thoughtsTokenCount;
          }
        }

        let delta = '';
        try {
          delta = chunk.text || '';
        } catch {
          delta = '';
        }
        if (delta) {
          fullText += delta;
          params.onDelta(delta);
        }
      }

      if (timeoutReason === 'overall_timeout' || timeoutReason === 'idle_timeout') {
        if (fullText.length === 0) {
          throw new Error(
            'CONAN AI took too long to respond. Please retry with a shorter question.',
          );
        }
        finishReason = 'TIMEOUT_PARTIAL';
      }

      if (fullText.length === 0) {
        if (BLOCKED_FINISH_REASONS.has(finishReason)) {
          throw new Error(
            'This question could not be answered due to safety guidelines. Please rephrase your academic query.',
          );
        }
        if (finishReason === 'RECITATION') {
          throw new Error(
            'Response paused to avoid verbatim copyrighted material. Try asking for an explanation in your own words.',
          );
        }
        throw new Error('Model returned an empty response.');
      }

      // Fallback estimate only if upstream omitted usageMetadata
      if (promptTokens === 0) {
        const totalChars = params.systemInstruction.length + JSON.stringify(params.contents).length;
        promptTokens = estimateTokens('x'.repeat(totalChars));
      }
      if (candidatesTokens === 0) {
        candidatesTokens = estimateTokens(fullText);
      }

      return {
        fullText,
        modelUsed: params.modelId,
        thinkingTierUsed: compatibleTier,
        finishReason,
        promptTokens,
        cachedInputTokens,
        candidatesTokens,
        thoughtsTokens,
      };
    } finally {
      clearTimeout(overallTimer);
      if (idleTimer) clearTimeout(idleTimer);
      if (params.externalSignal) {
        params.externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  public async generateStream(params: {
    model: GeminiExecutionModelId;
    thinkingTier: ConanThinkingTier;
    systemInstruction: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
    enableSearch?: boolean;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<StreamGenerationResult> {
    const apiKey = getServerGeminiApiKey();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const candidateModels: GeminiExecutionModelId[] = Array.from(
      new Set<GeminiExecutionModelId>([
        params.model,
        params.model === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen',
      ]),
    );

    let lastError: unknown = null;

    for (const candidateModel of candidateModels) {
      const startMs = Date.now();
      let emittedForAttempt = false;
      const useTools = Boolean(params.enableSearch);

      try {
        const result = await this.runSingleAttempt({
          ai,
          modelId: candidateModel,
          thinkingTier: params.thinkingTier,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          enableSearch: useTools,
          externalSignal: params.signal,
          onDelta: (delta) => {
            emittedForAttempt = true;
            params.onDelta(delta);
          },
        });

        console.log(
          `[CONAN AI] model=${result.modelUsed} tier=${result.thinkingTierUsed} finish=${result.finishReason} tokens=${result.promptTokens}+${result.candidatesTokens} (${Date.now() - startMs}ms)`,
        );
        return result;
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg);
        const isQuota = /RESOURCE_EXHAUSTED|429/i.test(msg);
        const isClientAbort = Boolean(params.signal?.aborted);

        console.warn(
          `[CONAN AI WARN] model=${candidateModel} failed (${Date.now() - startMs}ms): ${msg.slice(0, 180)}`,
        );

        if (emittedForAttempt || isAuth || isClientAbort) {
          throw err;
        }

        // Retry same model without search tool or thinkingConfig if unsupported by model/tier
        const isThinkingErr = /thinking|thinking_config|thinkingLevel/i.test(msg);
        if (
          (useTools && (isQuota || /INVALID_ARGUMENT|tool|google_search|search/i.test(msg))) ||
          isThinkingErr
        ) {
          try {
            const withoutToolResult = await this.runSingleAttempt({
              ai,
              modelId: candidateModel,
              thinkingTier: params.thinkingTier,
              systemInstruction: params.systemInstruction,
              contents: params.contents,
              enableSearch: false,
              disableThinking: isThinkingErr,
              externalSignal: params.signal,
              onDelta: (delta) => {
                emittedForAttempt = true;
                params.onDelta(delta);
              },
            });
            return withoutToolResult;
          } catch (toolRetryErr) {
            lastError = toolRetryErr;
          }
        }
      }
    }

    const raw = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(raw || 'Unable to get response from CONAN AI.');
  }
}

export class MultiModelRouter {
  private readonly geminiAdapter = new GeminiProviderAdapter();

  public getAdapter(): GeminiProviderAdapter {
    if (!this.geminiAdapter.isAvailable()) {
      throw new Error('GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.');
    }
    return this.geminiAdapter;
  }

  public resolveModelForTask(task: TaskCategory, requestedModel?: string): GeminiExecutionModelId {
    const mode = normalizeRequestedMode(requestedModel);
    if (mode === 'gemini-4-hydrogen' || mode === 'gemini-3.1-flash-lite') {
      return mode;
    }
    return DEFAULT_CONFIG.taskModelMapping[task] || 'gemini-4-hydrogen';
  }

  public async routeAndGenerate(params: {
    requestId?: string;
    userId: string;
    prompt: string;
    selectedClass: string;
    board: string;
    requestedModel?: string;
    hasAttachment?: boolean;
    turnsCount?: number;
    preferEconomy?: boolean;
    contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
    systemInstruction: string;
    skipUsageIncrement?: boolean;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<{
    requestId: string;
    fullText: string;
    modelUsed: GeminiExecutionModelId;
    requestedMode: ConanSelectableModelId;
    taskCategory: TaskCategory;
    complexity: TaskComplexity;
    thinkingTier: ConanThinkingTier;
    finishReason: string;
    usage: UsageCostBreakdown;
    latencyMs: number;
  }> {
    const requestId = params.requestId || `req_${crypto.randomUUID().slice(0, 12)}`;
    const startMs = Date.now();

    if (!params.skipUsageIncrement) {
      const usageCheck = checkAndIncrementUsage(params.userId);
      if (!usageCheck.allowed) {
        throw new Error(usageCheck.error || 'Rate limit exceeded.');
      }
    }

    const plan = resolveRoutingPlan({
      prompt: params.prompt,
      requestedModel: params.requestedModel,
      hasAttachment: params.hasAttachment,
      turnsCount: params.turnsCount,
      preferEconomy: params.preferEconomy,
    });

    const adapter = this.getAdapter();
    let attempts = 0;
    let lastError: unknown = null;

    while (attempts < DEFAULT_CONFIG.retryAttempts) {
      let hasEmittedDelta = false;
      try {
        attempts++;
        const streamRes = await adapter.generateStream({
          model: plan.targetModel,
          thinkingTier: plan.thinkingTier,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          enableSearch: plan.enableSearch,
          signal: params.signal,
          onDelta: (delta) => {
            hasEmittedDelta = true;
            params.onDelta(delta);
          },
        });

        const usage = calculateGeminiRequestCost({
          modelId: streamRes.modelUsed,
          promptTokens: streamRes.promptTokens,
          cachedInputTokens: streamRes.cachedInputTokens,
          candidatesTokens: streamRes.candidatesTokens,
          thoughtsTokens: streamRes.thoughtsTokens,
          cacheHit: false,
        });

        const latencyMs = Date.now() - startMs;
        recordAiTelemetry({
          requestId,
          userId: params.userId,
          requestedMode: plan.requestedMode,
          modelUsed: streamRes.modelUsed,
          taskCategory: plan.taskCategory,
          complexity: plan.complexity,
          thinkingTier: streamRes.thinkingTierUsed,
          finishReason: streamRes.finishReason,
          usage,
          latencyMs,
          timestampIso: new Date().toISOString(),
          status: 'success',
        });

        return {
          requestId,
          fullText: streamRes.fullText,
          modelUsed: streamRes.modelUsed,
          requestedMode: plan.requestedMode,
          taskCategory: plan.taskCategory,
          complexity: plan.complexity,
          thinkingTier: streamRes.thinkingTierUsed,
          finishReason: streamRes.finishReason,
          usage,
          latencyMs,
        };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const elapsedMs = Date.now() - startMs;
        if (
          hasEmittedDelta ||
          params.signal?.aborted ||
          attempts >= DEFAULT_CONFIG.retryAttempts ||
          elapsedMs > 25_000 ||
          /API_KEY_INVALID|PERMISSION_DENIED|RESOURCE_EXHAUSTED|safety|copyrighted|400|401|403|404|429/i.test(
            msg,
          )
        ) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, Math.pow(2, attempts) * 300));
      }
    }

    const rawMessage = lastError instanceof Error ? lastError.message : String(lastError);
    const isQuota = /RESOURCE_EXHAUSTED|429/i.test(rawMessage);
    const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|403|401|not configured/i.test(rawMessage);

    recordAiTelemetry({
      requestId,
      userId: params.userId,
      requestedMode: plan.requestedMode,
      modelUsed: plan.targetModel,
      taskCategory: plan.taskCategory,
      complexity: plan.complexity,
      thinkingTier: plan.thinkingTier,
      finishReason: 'ERROR',
      usage: calculateGeminiRequestCost({
        modelId: plan.targetModel,
        promptTokens: 0,
        candidatesTokens: 0,
      }),
      latencyMs: Date.now() - startMs,
      timestampIso: new Date().toISOString(),
      status: isQuota ? 'rate_limited' : 'error',
      errorCode: isQuota ? '429_QUOTA' : isAuth ? 'AUTH_KEY' : 'UPSTREAM_ERROR',
    });

    if (isAuth) {
      throw new Error('GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.');
    }
    if (isQuota) {
      throw new Error(
        'Gemini API quota exceeded for the current key. Please wait a moment or select a billing-enabled key in Settings > Secrets.',
      );
    }
    throw new Error(rawMessage || 'Unable to get response from CONAN AI.');
  }
}

export const globalRouter = new MultiModelRouter();

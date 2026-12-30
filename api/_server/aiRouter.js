import crypto from 'node:crypto';
import { calculateGeminiRequestCost, MODEL_RATE_CARD } from './pricingAndModels.js';
import { estimateTokens } from './contextOptimizer.js';
import {
  buildConciseReasoningSummary,
  buildInteractionTools,
  coerceThinkingLevelLower,
  executeConanFunctionTool,
  extractGroundedSources,
  extractSafeUrlsFromPrompt,
  getCandidateModelsForVariant,
  getVariantSpec,
  resolveVariantId,
  selectAutoVariant,
  shouldRunResearch,
  verifyAssistantResponse,
} from './conanCore/index.js';
import {
  ConanNeuroProviderAdapter,
  getConanNeuroConfig,
  shouldRouteToConanNeuro,
} from './conanNeuroAdapter.js';

let cachedGenAiModule = undefined;
let genAiLoadPromise = null;
let cachedClientApiKey = '';
let cachedGenAiClient = null;

export async function loadGenAiSdk() {
  if (cachedGenAiModule !== undefined) {
    return cachedGenAiModule;
  }
  if (!genAiLoadPromise) {
    genAiLoadPromise = import('@google/genai')
      .then((mod) => {
        cachedGenAiModule = mod;
        return mod;
      })
      .catch((err) => {
        console.warn(
          '[CONAN AI] @google/genai SDK unavailable in serverless bundle, using native Gemini REST SSE:',
          err instanceof Error ? err.message : String(err),
        );
        cachedGenAiModule = null;
        return null;
      });
  }
  return genAiLoadPromise;
}

export async function getSharedGenAiClient(apiKey) {
  const sdk = await loadGenAiSdk();
  if (!sdk?.GoogleGenAI || !apiKey) {
    return { sdk, ai: null };
  }
  if (cachedGenAiClient && cachedClientApiKey === apiKey) {
    return { sdk, ai: cachedGenAiClient };
  }
  cachedClientApiKey = apiKey;
  cachedGenAiClient = new sdk.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return { sdk, ai: cachedGenAiClient };
}

// Non-blocking warm-up at module load so the first user message pays zero import overhead
void loadGenAiSdk();

export const DEFAULT_CONFIG = {
  activeProvider: 'gemini',
  defaultModel: 'conan-auto',
  taskModelMapping: {
    SIMPLE_QUESTION: 'gemini-3.5-flash-lite',
    GENERAL_CONVERSATION: 'gemini-3.5-flash-lite',
    WRITING_AND_LANGUAGE: 'gemini-helium',
    SCIENCE_EXPLANATION: 'gemini-helium',
    MATH_PROBLEM: 'gemini-4-hydrogen',
    COMPLEX_REASONING: 'gemini-4-hydrogen',
    CODING_ASSISTANCE: 'gemini-4-hydrogen',
    LONG_FORM_ANSWER: 'gemini-4-hydrogen',
    EXAM_PREPARATION: 'gemini-helium',
  },
  dailyRequestLimit: 150,
  maxInputChars: 14000,
  retryAttempts: 1,
  upstreamTimeoutMs: 24_000,
  chunkIdleTimeoutMs: 12_000,
  overloadCooldownMs: 180_000,
  searchCooldownMs: 300_000,
};

let googleSearchCooldownUntil = 0;

export function markSearchUnavailable(cooldownMs = DEFAULT_CONFIG.searchCooldownMs) {
  googleSearchCooldownUntil = Date.now() + cooldownMs;
}

export function isSearchCoolingDown(nowMs = Date.now()) {
  if (!googleSearchCooldownUntil) return false;
  if (nowMs >= googleSearchCooldownUntil) {
    googleSearchCooldownUntil = 0;
    return false;
  }
  return true;
}

const modelCooldownUntil = new Map();

export function isTransientOverloadError(message) {
  return /\b(503|502|504|500)\b|UNAVAILABLE|high demand|overloaded|temporarily unavailable|INTERNAL|ECONNRESET|ETIMEDOUT|fetch failed|timed out|TimeoutError|took too long/i.test(
    String(message || ''),
  );
}

export function markModelOverloaded(modelId, cooldownMs = DEFAULT_CONFIG.overloadCooldownMs) {
  if (!modelId) return;
  modelCooldownUntil.set(modelId, Date.now() + cooldownMs);
}

export function isModelCoolingDown(modelId, nowMs = Date.now()) {
  const until = modelCooldownUntil.get(modelId);
  if (!until) return false;
  if (nowMs >= until) {
    modelCooldownUntil.delete(modelId);
    return false;
  }
  return true;
}

export function clearModelCooldown(modelId) {
  if (modelId) {
    modelCooldownUntil.delete(modelId);
  }
}

export function orderCandidateModels(primaryModel, variantId) {
  const baseCandidates = variantId
    ? getCandidateModelsForVariant(variantId)
    : Array.from(
        new Set([
          primaryModel,
          primaryModel === 'gemini-4-hydrogen' ? 'gemini-helium' : 'gemini-4-hydrogen',
          'gemini-3.5-flash-lite',
        ]),
      );
  const healthy = [];
  const cooling = [];
  for (const m of baseCandidates) {
    if (isModelCoolingDown(m)) cooling.push(m);
    else healthy.push(m);
  }
  return [...healthy, ...cooling];
}

const MAX_TELEMETRY_BUFFER = 250;
const telemetryRingBuffer = [];

export function recordAiTelemetry(entry) {
  telemetryRingBuffer.push(entry);
  if (telemetryRingBuffer.length > MAX_TELEMETRY_BUFFER) {
    telemetryRingBuffer.shift();
  }
}

export function getRecentAiTelemetry(limit = 50) {
  const safeLimit = Math.max(1, Math.min(MAX_TELEMETRY_BUFFER, limit));
  return telemetryRingBuffer.slice(-safeLimit).reverse();
}

export function classifyTaskAndComplexity(prompt, options) {
  const trimmed = String(prompt || '').trim();
  const withoutUrls = trimmed.replace(/https?:\/\/\S+/gi, ' ');
  const lower = withoutUrls.toLowerCase();
  const hasAttachment = Boolean(options?.hasAttachment);
  const turnsCount = options?.turnsCount ?? 1;

  const hasAlgebraicEquation =
    /(?:[a-z]\s*\^\s*\d+|\b\d*[a-z]\s*[+\-*/]\s*\d+[a-z]?\s*=|=\s*[-+]?\d+|\b(?:sin|cos|tan|cot|sec|cosec|log|ln)\s*\(|\bdy\/dx\b|\\frac|\\int|\\sqrt|\\sum)/i.test(
      withoutUrls,
    );

  const isToughAcademic =
    /\b(jee|neet|cuet|olympiad|ntse|ncert exemplar|exemplar|hots|assertion[\s-]*reason|case[\s-]*study|case[\s-]*based|tricky|tough|hardest|challenge me|test me hard|advanced|derive|derivation|prove|proof|prove that|show that|verify that|first principles|sn1|sn2|nernst|kirchhoff|gauss|biot[\s-]*savart|lensmaker|ydse|lcr|lac operon|bayes|king.?s property|van.?t hoff|arrhenius|kohlrausch)\b/.test(
      lower,
    );

  const isComplexMath =
    /\b(integral|integration|derivative|differentiate|differentiation|quadratic|polynomial|trigonometry|trig|matrix|matrices|determinant|probability|permutation|combination|theorem|proof|prove that|locus|vector|calculus|equation|simultaneous|mensuration|arithmetic progression|geometric progression|differential equation|conic|parabola|ellipse|hyperbola|complex number|binomial|maxima|minima)\b/.test(
      lower,
    ) || hasAlgebraicEquation;

  const isSimpleMath =
    /\b(solve|calculate|find value|find the value|math|maths|algebra|geometry|lcm|hcf|percentage|ratio|factorise|factorize|simplify)\b/.test(
      lower,
    );

  if (isComplexMath || isSimpleMath) {
    const complexity =
      isComplexMath || isToughAcademic || hasAttachment || trimmed.length > 220 ? 'high' : 'medium';
    return { taskCategory: 'MATH_PROBLEM', complexity };
  }

  if (
    /\b(exam|board|cbse|icse|ncert|sample paper|marks|1 mark|2 mark|3 mark|5 mark|marking scheme|revision notes|question paper|syllabus|pyq|blueprint|mock test|important questions?|imp questions?|vvi|expected questions?|previous year|jee|neet|cuet|olympiad|assertion[\s-]*reason|case[\s-]*study)\b/.test(
      lower,
    )
  ) {
    const complexity =
      isToughAcademic ||
      /\b(5 mark|sample paper|question paper|mock test|revision notes|blueprint|important questions?|imp questions?|previous year|pyq)\b/.test(
        lower,
      ) ||
      trimmed.length > 200
        ? 'high'
        : 'medium';
    return { taskCategory: 'EXAM_PREPARATION', complexity };
  }

  if (
    /\b(code|python|javascript|typescript|java|c\+\+|html|css|sql|mysql|algorithm|debug|function|program|bug|computer science|recursion|binary search|loop|dry run|output of|stack|queue|pickle|file handling)\b/.test(
      lower,
    )
  ) {
    const complexity =
      isToughAcademic ||
      /\b(debug|algorithm|recursion|optimize|full program|sql|mysql|c\+\+|dry run|time complexity)\b/.test(
        lower,
      ) ||
      trimmed.length > 200
        ? 'high'
        : 'medium';
    return { taskCategory: 'CODING_ASSISTANCE', complexity };
  }

  if (
    isToughAcademic ||
    /\b(prove|analyze|analyse|evaluate|compare|contrast|difference between|deduce|derive|derivation|quantum|thermodynamics|electromagnetism|organic chemistry|stoichiometry|genetics|electrochemistry|chemical kinetics|coordination compounds|rotational|optics|photoelectric|semiconductor)\b/.test(
      lower,
    ) ||
    trimmed.length > 420
  ) {
    return { taskCategory: 'COMPLEX_REASONING', complexity: 'high' };
  }

  if (
    /\b(explain|why|how|samjhao|samjha|batao|science|physics|chemistry|biology|history|geography|political science|civics|economics|photosynthesis|circuit|atom|molecule|gravity|force|newton|constitution|gdp|respiration|refraction|reflection|electricity|magnetism|chemical reaction|periodic table|ohm|numericals?)\b/.test(
      lower,
    )
  ) {
    const complexity =
      hasAttachment ||
      trimmed.length > 220 ||
      /\b(step by step|in detail|mechanism|diagram|derivation|numericals?|laws? of)\b/.test(lower)
        ? 'high'
        : /\b(define|short note|1 line|brief|what is|kya hai|kya hota hai)\b/.test(lower) &&
            trimmed.length < 110
          ? 'low'
          : 'medium';
    return { taskCategory: 'SCIENCE_EXPLANATION', complexity };
  }

  if (
    /\b(essay|letter|paragraph|summary|summarize|summarise|translate|translation|grammar|poem|story|rewrite|draft|notice|email|article)\b/.test(
      lower,
    )
  ) {
    const complexity =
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

export function classifyTask(prompt) {
  return classifyTaskAndComplexity(prompt).taskCategory;
}

export function needsWebSearch(prompt, coreMode = 'auto') {
  return shouldRunResearch(prompt, coreMode);
}

function coerceThinkingTierForModel(modelId, desired) {
  return coerceThinkingLevelLower(modelId, desired);
}

export function normalizeRequestedMode(requestedModel) {
  return resolveVariantId(requestedModel);
}

export function resolveRoutingPlan(params) {
  const requestedMode = normalizeRequestedMode(params.requestedModel);
  const { taskCategory, complexity } = classifyTaskAndComplexity(params.prompt, {
    hasAttachment: params.hasAttachment,
    turnsCount: params.turnsCount,
  });
  const coreMode =
    params.coreMode === 'reason' ||
    params.coreMode === 'research' ||
    params.coreMode === 'vision'
      ? params.coreMode
      : 'auto';

  const detectedUrls = extractSafeUrlsFromPrompt(params.prompt);
  const autoSearch = needsWebSearch(params.prompt, coreMode);

  const variantId =
    requestedMode === 'conan-auto'
      ? selectAutoVariant({
          prompt: params.prompt,
          hasAttachment: Boolean(params.hasAttachment),
          attachmentKind: params.attachmentKind,
          coreMode,
          taskCategory,
          complexity,
          enableSearch: autoSearch,
          preferEconomy: Boolean(params.preferEconomy),
        })
      : requestedMode;

  const spec = getVariantSpec(variantId);
  const targetModel = spec.primaryModel;
  const enableSearch =
    Boolean(spec.enableSearchByDefault) || autoSearch || coreMode === 'research';
  const enableUrlContext =
    (Boolean(spec.enableUrlContext) || enableSearch) && detectedUrls.length > 0;

  // Allow complexity bumps within the chosen variant's safe capabilities
  let desiredThinking = spec.thinkingLevel;
  if (variantId === 'conan-pro' || coreMode === 'reason') {
    desiredThinking = complexity === 'low' ? 'medium' : 'high';
  } else if (variantId === 'conan-smart' && complexity === 'high') {
    desiredThinking = 'high';
  } else if (variantId === 'conan-flash' && params.hasAttachment) {
    desiredThinking = 'low';
  }

  const thinkingTier = coerceThinkingTierForModel(targetModel, desiredThinking);
  const needsMathTool =
    taskCategory === 'MATH_PROBLEM' ||
    /\d\s*[+\-*/^×÷]\s*\d|\b(sqrt|cbrt|sin|cos|tan|log|ln|calculate|evaluate|solve)\b/i.test(
      String(params.prompt || ''),
    );
  const needsCurriculumTool =
    /\b(ncert|cbse|icse|syllabus|chapter|definition|formula|marking scheme|board exam)\b/i.test(
      String(params.prompt || ''),
    );
  const allowedTools = spec.tools.filter((toolName) => {
    if (toolName === 'calculate_expression') return needsMathTool;
    if (toolName === 'lookup_curriculum') return needsCurriculumTool;
    return true;
  });

  return {
    requestedMode,
    variantId: spec.id,
    variantLabel: spec.label,
    variantDirective: spec.directive,
    targetModel,
    fallbackModels: [...spec.fallbackModels],
    thinkingTier,
    maxOutputTokens: spec.maxOutputTokens,
    maxContextTurns: spec.maxContextTurns,
    temperature: spec.temperature,
    allowedTools,
    enableSearch,
    enableUrlContext,
    detectedUrls,
    preferNeuro: Boolean(spec.preferNeuro),
    quotaTier: spec.quotaTier,
    legacyQuotaModel: spec.legacyQuotaModel,
    taskCategory,
    complexity,
  };
}

const userDailyUsage = new Map();

export function checkAndIncrementUsage(userId) {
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

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
]);

export function getServerGeminiApiKey() {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
}

export class GeminiProviderAdapter {
  constructor() {
    this.providerName = 'gemini';
  }

  isAvailable() {
    return Boolean(getServerGeminiApiKey());
  }

  async runSingleAttempt(params) {
    const attemptAbort = new AbortController();
    let timeoutReason = null;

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

    let idleTimer = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timeoutReason = 'idle_timeout';
        attemptAbort.abort();
      }, DEFAULT_CONFIG.chunkIdleTimeoutMs);
    };
    resetIdleTimer();

    const compatibleTier = coerceThinkingTierForModel(params.modelId, params.thinkingTier);
    const maxOutputTokens =
      params.maxOutputTokens ||
      (MODEL_RATE_CARD[params.modelId] || MODEL_RATE_CARD['gemini-4-hydrogen'])
        .defaultMaxOutputTokens;

    let fullText = '';
    let finishReason = 'FINISH_REASON_UNSPECIFIED';
    let promptTokens = 0;
    let cachedInputTokens = 0;
    let candidatesTokens = 0;
    let thoughtsTokens = 0;
    const seenSourceUrls = new Set();
    const sources = [];
    const toolsUsed = [];

    const buildInteractionInput = (contentsList) => {
      const blocks = [];
      const arr = Array.isArray(contentsList) ? contentsList : [];
      for (const msg of arr) {
        const roleLabel = msg?.role === 'model' ? 'Assistant' : 'Student';
        const parts = Array.isArray(msg?.parts) ? msg.parts : [];
        const textChunks = [];
        for (const p of parts) {
          if (typeof p?.text === 'string' && p.text.trim()) {
            textChunks.push(p.text);
          } else if (p?.inlineData?.data && p?.inlineData?.mimeType) {
            if (p.inlineData.mimeType === 'application/pdf') {
              blocks.push({
                type: 'document',
                data: p.inlineData.data,
                mime_type: 'application/pdf',
              });
            } else {
              blocks.push({
                type: 'image',
                data: p.inlineData.data,
                mime_type: p.inlineData.mimeType,
              });
            }
          }
        }
        if (textChunks.length > 0) {
          const joined = textChunks.join('\n');
          blocks.push({
            type: 'text',
            text: arr.length > 1 ? `${roleLabel}: ${joined}` : joined,
          });
        }
      }
      if (blocks.length === 1 && blocks[0].type === 'text') {
        return blocks[0].text;
      }
      return blocks;
    };

    const collectSourcesFromObject = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      if (obj.groundingMetadata) {
        const extracted = extractGroundedSources(obj.groundingMetadata, seenSourceUrls);
        for (const s of extracted) {
          if (sources.length < 10) sources.push(s);
        }
      }
      if (Array.isArray(obj.annotations)) {
        for (const ann of obj.annotations) {
          const url = typeof ann?.url === 'string' ? ann.url : '';
          if (url && /^https?:\/\//i.test(url) && !seenSourceUrls.has(url) && sources.length < 10) {
            seenSourceUrls.add(url);
            sources.push({ title: String(ann?.title || url).slice(0, 120), url });
          }
        }
      }
    };

    const applyUsageObj = (u) => {
      if (!u || typeof u !== 'object') return;
      if (typeof u.total_input_tokens === 'number') promptTokens = u.total_input_tokens;
      if (typeof u.total_cached_tokens === 'number') cachedInputTokens = u.total_cached_tokens;
      if (typeof u.total_output_tokens === 'number') candidatesTokens = u.total_output_tokens;
      if (typeof u.total_thought_tokens === 'number') thoughtsTokens = u.total_thought_tokens;
      if (typeof u.promptTokenCount === 'number') promptTokens = u.promptTokenCount;
      if (typeof u.cachedContentTokenCount === 'number') cachedInputTokens = u.cachedContentTokenCount;
      if (typeof u.candidatesTokenCount === 'number') candidatesTokens = u.candidatesTokenCount;
      if (typeof u.thoughtsTokenCount === 'number') thoughtsTokens = u.thoughtsTokenCount;
    };

    try {
      try {
        const useInteractionsApi = Boolean(
          params.ai?.interactions && typeof params.ai.interactions.create === 'function',
        );

        if (useInteractionsApi) {
          const enabledFunctionTools = params.disableTools ? [] : params.allowedTools || [];
          const interactionTools = buildInteractionTools({
            allowedFunctionTools: enabledFunctionTools,
            enableSearch: !params.disableTools && Boolean(params.enableSearch),
            enableUrlContext: !params.disableTools && Boolean(params.enableUrlContext),
          });

          const interactionInput = buildInteractionInput(params.contents);
          const generationConfig = {
            max_output_tokens: maxOutputTokens,
            ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
            ...(!params.disableThinking ? { thinking_level: compatibleTier } : {}),
          };

          const hasCustomFunctions = enabledFunctionTools.length > 0;
          let previousInteractionId = null;
          let currentInput = interactionInput;
          const statelessHistory = [];

          // Up to 2 tool-calling round trips so the model can verify math / curriculum deterministically
          for (let toolRound = 0; toolRound < 3; toolRound += 1) {
            const pendingCallsByIndex = new Map();
            const pendingCalls = [];
            const turnSteps = [];

            const reqPayload = {
              model: params.modelId,
              input: currentInput,
              system_instruction: params.systemInstruction,
              generation_config: generationConfig,
              stream: true,
              store: hasCustomFunctions ? true : false,
              ...(hasCustomFunctions && previousInteractionId
                ? { previous_interaction_id: previousInteractionId }
                : {}),
              ...(interactionTools.length > 0 ? { tools: interactionTools } : {}),
            };

            const stream = await params.ai.interactions.create(reqPayload, {
              retries: { strategy: 'none' },
              timeout_ms: DEFAULT_CONFIG.chunkIdleTimeoutMs,
              fetch_options: { signal: attemptAbort.signal },
            });

            for await (const event of stream) {
              resetIdleTimer();
              if (attemptAbort.signal.aborted) break;

              const evType = event?.event_type || '';

              if (event?.interaction?.id) {
                previousInteractionId = event.interaction.id;
              }
              if (event?.interaction?.usage) {
                applyUsageObj(event.interaction.usage);
              }

              // Track streamed steps (v3.6+ Interactions API emits step.start / step.delta / step.stop)
              if (evType === 'step.start' && event?.step) {
                const idx = typeof event.index === 'number' ? event.index : turnSteps.length;
                const st = event.step;
                turnSteps.push(st);
                if (st.type === 'function_call' && st.name) {
                  pendingCallsByIndex.set(idx, {
                    id: st.id || `call_${idx}`,
                    name: st.name,
                    argsJson: '',
                    argsObj:
                      st.arguments && typeof st.arguments === 'object' ? st.arguments : null,
                  });
                } else if (st.type === 'google_search_result' && Array.isArray(st.result)) {
                  for (const item of st.result) {
                    const url = typeof item?.url === 'string' ? item.url : '';
                    if (url && /^https?:\/\//i.test(url) && !seenSourceUrls.has(url) && sources.length < 10) {
                      seenSourceUrls.add(url);
                      sources.push({ title: String(item?.title || url).slice(0, 120), url });
                    }
                  }
                }
                collectSourcesFromObject(st);
              } else if (evType === 'step.delta' || evType === 'content.delta') {
                const d = event.delta;
                const idx = typeof event.index === 'number' ? event.index : -1;
                if (d?.type === 'text' && typeof d.text === 'string' && d.text) {
                  fullText += d.text;
                  params.onDelta(d.text);
                } else if (d?.type === 'arguments_delta' && typeof d.arguments === 'string') {
                  const callEntry = pendingCallsByIndex.get(idx);
                  if (callEntry) {
                    callEntry.argsJson += d.arguments;
                  }
                } else if (d?.type === 'function_call' && d.name) {
                  pendingCalls.push({
                    id: d.id || `call_${pendingCalls.length}`,
                    name: d.name,
                    arguments: d.arguments && typeof d.arguments === 'object' ? d.arguments : {},
                  });
                } else if (d?.type === 'google_search_result' && Array.isArray(d.result)) {
                  for (const item of d.result) {
                    const url = typeof item?.url === 'string' ? item.url : '';
                    if (url && /^https?:\/\//i.test(url) && !seenSourceUrls.has(url) && sources.length < 10) {
                      seenSourceUrls.add(url);
                      sources.push({ title: String(item?.title || url).slice(0, 120), url });
                    }
                  }
                }
                collectSourcesFromObject(d);
              } else if (
                evType === 'interaction.completed' ||
                evType === 'interaction.complete'
              ) {
                const status = event.interaction?.status;
                if (status === 'completed') {
                  finishReason = 'STOP';
                }
                const completedItems = [
                  ...(Array.isArray(event.interaction?.steps) ? event.interaction.steps : []),
                  ...(Array.isArray(event.interaction?.outputs) ? event.interaction.outputs : []),
                ];
                for (const out of completedItems) {
                  if (out?.type === 'function_call' && out.name) {
                    if (!pendingCalls.some((c) => c.id === out.id && c.name === out.name)) {
                      let parsedArgs = {};
                      if (typeof out.arguments === 'string') {
                        try {
                          parsedArgs = JSON.parse(out.arguments);
                        } catch {
                          parsedArgs = {};
                        }
                      } else if (out.arguments && typeof out.arguments === 'object') {
                        parsedArgs = out.arguments;
                      }
                      pendingCalls.push({
                        id: out.id || `call_${pendingCalls.length}`,
                        name: out.name,
                        arguments: parsedArgs,
                      });
                    }
                  } else if (out?.type === 'google_search_result' && Array.isArray(out.result)) {
                    for (const item of out.result) {
                      const url = typeof item?.url === 'string' ? item.url : '';
                      if (url && /^https?:\/\//i.test(url) && !seenSourceUrls.has(url) && sources.length < 10) {
                        seenSourceUrls.add(url);
                        sources.push({ title: String(item?.title || url).slice(0, 120), url });
                      }
                    }
                  }
                  collectSourcesFromObject(out);
                }
              }
            }

            // Merge streamed function_call entries built from step.start + step.delta(arguments_delta)
            for (const entry of pendingCallsByIndex.values()) {
              let parsedArgs = entry.argsObj && Object.keys(entry.argsObj).length > 0 ? entry.argsObj : {};
              if (entry.argsJson.trim()) {
                try {
                  parsedArgs = JSON.parse(entry.argsJson);
                } catch {
                  // Keep fallback object
                }
              }
              if (!pendingCalls.some((c) => c.id === entry.id && c.name === entry.name)) {
                pendingCalls.push({
                  id: entry.id,
                  name: entry.name,
                  arguments: parsedArgs,
                });
              }
            }

            if (pendingCalls.length === 0 || attemptAbort.signal.aborted || toolRound === 2) {
              break;
            }

            const functionResults = [];
            for (const call of pendingCalls) {
              if (!toolsUsed.includes(call.name)) toolsUsed.push(call.name);
              const out = executeConanFunctionTool(call.name, call.arguments, {
                selectedClass: params.selectedClass,
                board: params.board,
                taskCategory: params.taskCategory,
              });
              functionResults.push({
                type: 'function_result',
                name: call.name,
                call_id: call.id,
                result: JSON.stringify(out),
              });
            }

            if (previousInteractionId) {
              currentInput = functionResults;
            } else {
              if (toolRound === 0) {
                statelessHistory.push(
                  typeof interactionInput === 'string'
                    ? { type: 'user_input', content: [{ type: 'text', text: interactionInput }] }
                    : { type: 'user_input', content: interactionInput },
                );
              }
              statelessHistory.push(...turnSteps, ...functionResults);
              currentInput = statelessHistory;
            }
          }
        } else {
          // Legacy REST SSE fallback (only when SDK interactions client is unavailable)
          const restUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.modelId)}:streamGenerateContent?alt=sse`;
          const restBody = {
            contents: params.contents,
            systemInstruction: {
              parts: [{ text: params.systemInstruction }],
            },
            generationConfig: {
              maxOutputTokens,
              ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
              ...(!params.disableThinking
                ? {
                    thinkingConfig: {
                      thinkingLevel: compatibleTier.toUpperCase(),
                    },
                  }
                : {}),
            },
            ...(params.enableSearch ? { tools: [{ google_search: {} }] } : {}),
          };

          const restRes = await fetch(restUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': params.apiKey,
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify(restBody),
            signal: attemptAbort.signal,
          });

          if (!restRes.ok) {
            const errText = await restRes.text().catch(() => '');
            throw new Error(`Gemini API HTTP ${restRes.status}: ${errText.slice(0, 240)}`);
          }

          const reader = restRes.body?.getReader();
          if (!reader) {
            throw new Error('Gemini streaming body unavailable.');
          }

          const decoder = new TextDecoder();
          let sseBuffer = '';

          const handleSseLine = (rawLine) => {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) return;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') return;

            let parsed;
            try {
              parsed = JSON.parse(jsonStr);
            } catch {
              return;
            }

            const candidate = parsed.candidates?.[0];
            if (candidate?.finishReason) {
              finishReason = String(candidate.finishReason);
            }
            if (candidate?.groundingMetadata) {
              const extracted = extractGroundedSources(candidate.groundingMetadata, seenSourceUrls);
              for (const s of extracted) {
                if (sources.length < 10) sources.push(s);
              }
            }
            applyUsageObj(parsed.usageMetadata);

            const parts = candidate?.content?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (part && typeof part.text === 'string' && part.text && !part.thought) {
                  fullText += part.text;
                  params.onDelta(part.text);
                }
              }
            }
          };

          while (true) {
            const { done, value } = await reader.read();
            resetIdleTimer();
            if (done || attemptAbort.signal.aborted) {
              sseBuffer += decoder.decode();
              if (sseBuffer.trim()) {
                for (const l of sseBuffer.split('\n')) handleSseLine(l);
              }
              break;
            }
            sseBuffer += decoder.decode(value, { stream: true });
            const lines = sseBuffer.split('\n');
            sseBuffer = lines.pop() || '';
            for (const l of lines) handleSseLine(l);
          }
        }
      } catch (streamErr) {
        if (timeoutReason !== 'overall_timeout' && timeoutReason !== 'idle_timeout') {
          throw streamErr;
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
        finishReason: finishReason === 'FINISH_REASON_UNSPECIFIED' ? 'STOP' : finishReason,
        promptTokens,
        cachedInputTokens,
        candidatesTokens,
        thoughtsTokens,
        sources,
        toolsUsed,
        searchFallback: false,
      };
    } finally {
      clearTimeout(overallTimer);
      if (idleTimer) clearTimeout(idleTimer);
      if (params.externalSignal) {
        params.externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async generateStream(params) {
    const apiKey = getServerGeminiApiKey();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const { sdk, ai } = await getSharedGenAiClient(apiKey);

    const candidateModels = orderCandidateModels(params.model, params.variantId);
    let lastError = null;

    for (let idx = 0; idx < candidateModels.length; idx++) {
      const candidateModel = candidateModels[idx];
      const hasNextFallback = idx < candidateModels.length - 1;
      const startMs = Date.now();
      let emittedForAttempt = false;
      const effectiveEnableSearch = Boolean(params.enableSearch) && !isSearchCoolingDown();
      const effectiveEnableUrlContext =
        Boolean(params.enableUrlContext) && !isSearchCoolingDown();
      const useTools = Boolean(
        effectiveEnableSearch ||
          effectiveEnableUrlContext ||
          (params.allowedTools && params.allowedTools.length > 0),
      );
      const skippedSearchDueToCooldown = Boolean(params.enableSearch) && !effectiveEnableSearch;

      try {
        const result = await this.runSingleAttempt({
          ai,
          apiKey,
          sdkThinkingLevel: sdk?.ThinkingLevel,
          modelId: candidateModel,
          thinkingTier: params.thinkingTier,
          maxOutputTokens: params.maxOutputTokens,
          temperature: params.temperature,
          allowedTools: params.allowedTools,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          enableSearch: effectiveEnableSearch,
          enableUrlContext: effectiveEnableUrlContext,
          selectedClass: params.selectedClass,
          board: params.board,
          taskCategory: params.taskCategory,
          externalSignal: params.signal,
          onDelta: (delta) => {
            emittedForAttempt = true;
            params.onDelta(delta);
          },
        });

        clearModelCooldown(candidateModel);
        console.log(
          `[CONAN AI] variant=${params.variantId || 'auto'} model=${result.modelUsed} tier=${result.thinkingTierUsed} tools=${(result.toolsUsed || []).join(',') || 'none'} tokens=${result.promptTokens}+${result.candidatesTokens} (${Date.now() - startMs}ms)`,
        );
        return {
          ...result,
          searchFallback: skippedSearchDueToCooldown || Boolean(result.searchFallback),
          fallbackUsed: idx > 0,
        };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg);
        const isQuota = /RESOURCE_EXHAUSTED|429/i.test(msg);
        const isOverloaded = isTransientOverloadError(msg);
        const isClientAbort = Boolean(params.signal?.aborted);

        if (isOverloaded) {
          markModelOverloaded(candidateModel);
        }

        if (emittedForAttempt || isAuth || isClientAbort) {
          if (!isClientAbort) {
            console.warn(
              `[CONAN AI WARN] model=${candidateModel} aborted/auth failure (${Date.now() - startMs}ms): ${msg.slice(0, 180)}`,
            );
          }
          throw err;
        }

        const isThinkingErr = /thinking|thinking_config|thinkingLevel|thinking_level/i.test(msg);
        if (
          !isOverloaded &&
          ((useTools && (isQuota || /INVALID_ARGUMENT|tool|google_search|url_context|function/i.test(msg))) ||
            isThinkingErr)
        ) {
          if (effectiveEnableSearch && (isQuota || /google_search|search|grounding/i.test(msg))) {
            markSearchUnavailable();
            console.log(
              `[CONAN AI] google_search quota/unavailable on ${candidateModel} (${Date.now() - startMs}ms); enabling 5m circuit breaker and answering directly`,
            );
          }
          try {
            const withoutToolResult = await this.runSingleAttempt({
              ai,
              apiKey,
              sdkThinkingLevel: sdk?.ThinkingLevel,
              modelId: candidateModel,
              thinkingTier: params.thinkingTier,
              maxOutputTokens: params.maxOutputTokens,
              temperature: params.temperature,
              allowedTools: [],
              systemInstruction: params.systemInstruction,
              contents: params.contents,
              enableSearch: false,
              enableUrlContext: false,
              disableTools: true,
              disableThinking: isThinkingErr,
              externalSignal: params.signal,
              onDelta: (delta) => {
                emittedForAttempt = true;
                params.onDelta(delta);
              },
            });
            clearModelCooldown(candidateModel);
            return {
              ...withoutToolResult,
              sources: [],
              toolsUsed: [],
              searchFallback: Boolean(params.enableSearch),
              fallbackUsed: idx > 0,
            };
          } catch (toolRetryErr) {
            lastError = toolRetryErr;
          }
        }

        if (hasNextFallback) {
          console.log(
            `[CONAN AI] model=${candidateModel} busy/unavailable (${Date.now() - startMs}ms), failing over to ${candidateModels[idx + 1]}`,
          );
        } else {
          console.warn(
            `[CONAN AI WARN] all candidate models failed; last=${candidateModel} (${Date.now() - startMs}ms): ${msg.slice(0, 180)}`,
          );
        }
      }
    }

    const raw = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(raw || 'Unable to get response from CONAN AI.');
  }
}

export class MultiModelRouter {
  constructor() {
    this.geminiAdapter = new GeminiProviderAdapter();
    this.neuroAdapter = new ConanNeuroProviderAdapter();
  }

  isConfigured() {
    return this.geminiAdapter.isAvailable() || this.neuroAdapter.isAvailable();
  }

  getAdapter() {
    if (!this.geminiAdapter.isAvailable()) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in server environment variables.',
      );
    }
    return this.geminiAdapter;
  }

  resolveModelForTask(task, requestedModel) {
    const mode = normalizeRequestedMode(requestedModel);
    if (mode !== 'conan-auto') {
      return getVariantSpec(mode).primaryModel;
    }
    return DEFAULT_CONFIG.taskModelMapping[task] || 'gemini-4-hydrogen';
  }

  async routeAndGenerate(params) {
    const startMs = Date.now();
    const requestId = params.requestId || `req_${crypto.randomUUID().slice(0, 12)}`;

    if (!params.skipUsageIncrement) {
      const usageCheck = checkAndIncrementUsage(params.userId);
      if (!usageCheck.allowed) {
        throw new Error(usageCheck.error || 'Daily study request limit reached.');
      }
    }

    const plan =
      params.precomputedPlan ||
      resolveRoutingPlan({
        prompt: params.prompt,
        requestedModel: params.requestedModel,
        hasAttachment: params.hasAttachment,
        turnsCount: params.turnsCount,
        preferEconomy: params.preferEconomy,
      });

    const neuroConfig = getConanNeuroConfig();
    const tryNeuroFirst =
      !plan.enableSearch &&
      this.neuroAdapter.isAvailable() &&
      (plan.preferNeuro || shouldRouteToConanNeuro(requestId, Boolean(params.hasAttachment)));

    let neuroFallbackUsed = false;
    let fallbackFromProvider = null;

    if (tryNeuroFirst) {
      let emittedFromNeuro = false;
      try {
        const neuroRes = await this.neuroAdapter.generateStream({
          thinkingTier: plan.thinkingTier,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          externalSignal: params.signal,
          onDelta: (delta) => {
            emittedFromNeuro = true;
            params.onDelta(delta);
          },
        });
        const latencyMs = Date.now() - startMs;
        const zeroCostUsage = {
          modelId: neuroRes.modelUsed,
          promptTokens: neuroRes.promptTokens,
          cachedInputTokens: 0,
          candidatesTokens: neuroRes.candidatesTokens,
          thoughtsTokens: 0,
          totalTokens: neuroRes.promptTokens + neuroRes.candidatesTokens,
          cacheHit: false,
          estimatedCostUsd: 0,
          estimatedCostInr: 0,
        };
        const verification = verifyAssistantResponse({
          text: neuroRes.fullText,
          sources: [],
          expectedSearch: false,
        });
        const reasoningSummary = buildConciseReasoningSummary({
          variantLabel: plan.variantLabel,
          thinkingTier: neuroRes.thinkingTierUsed,
          providerUsed: 'conan-neuro',
        });
        recordAiTelemetry({
          requestId,
          userId: params.userId,
          providerUsed: 'conan-neuro',
          variantId: plan.variantId,
          modelVersion: neuroRes.modelVersion,
          fallbackUsed: false,
          requestedMode: plan.requestedMode,
          modelUsed: neuroRes.modelUsed,
          taskCategory: plan.taskCategory,
          complexity: plan.complexity,
          thinkingTier: neuroRes.thinkingTierUsed,
          finishReason: neuroRes.finishReason,
          usage: zeroCostUsage,
          latencyMs,
          timestampIso: new Date().toISOString(),
          status: 'success',
        });
        return {
          requestId,
          fullText: neuroRes.fullText,
          providerUsed: 'conan-neuro',
          variantId: plan.variantId,
          variantLabel: plan.variantLabel,
          modelUsed: neuroRes.modelUsed,
          modelVersion: neuroRes.modelVersion,
          fallbackUsed: false,
          fallbackFromProvider: null,
          requestedMode: plan.requestedMode,
          taskCategory: plan.taskCategory,
          complexity: plan.complexity,
          thinkingTier: neuroRes.thinkingTierUsed,
          finishReason: neuroRes.finishReason,
          usage: zeroCostUsage,
          latencyMs,
          sources: [],
          toolsUsed: [],
          reasoningSummary,
          verification,
          searchFallback: false,
        };
      } catch (neuroErr) {
        if (
          emittedFromNeuro ||
          params.signal?.aborted ||
          !neuroConfig.allowGeminiFallback ||
          !this.geminiAdapter.isAvailable()
        ) {
          throw neuroErr;
        }
        neuroFallbackUsed = true;
        fallbackFromProvider = 'conan-neuro';
        console.warn(
          `[CONAN NEURO FALLBACK] Falling back honestly to Gemini: ${neuroErr instanceof Error ? neuroErr.message.slice(0, 180) : String(neuroErr)}`,
        );
      }
    }

    const adapter = this.getAdapter();
    let attempts = 0;
    let lastError = null;

    while (attempts < DEFAULT_CONFIG.retryAttempts) {
      let hasEmittedDelta = false;
      try {
        attempts++;
        const streamRes = await adapter.generateStream({
          variantId: plan.variantId,
          model: plan.targetModel,
          thinkingTier: plan.thinkingTier,
          maxOutputTokens: plan.maxOutputTokens,
          temperature: plan.temperature,
          allowedTools: plan.allowedTools,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          enableSearch: plan.enableSearch,
          enableUrlContext: plan.enableUrlContext,
          selectedClass: params.selectedClass,
          board: params.board,
          taskCategory: plan.taskCategory,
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
        const verifiedSources = Array.isArray(streamRes.sources) ? streamRes.sources : [];
        const toolsUsed = Array.isArray(streamRes.toolsUsed) ? streamRes.toolsUsed : [];
        const anyFallback = neuroFallbackUsed || Boolean(streamRes.fallbackUsed);
        const verification = verifyAssistantResponse({
          text: streamRes.fullText,
          sources: verifiedSources,
          expectedSearch: Boolean(plan.enableSearch),
        });
        const reasoningSummary = buildConciseReasoningSummary({
          variantLabel: plan.variantLabel,
          thinkingTier: streamRes.thinkingTierUsed,
          toolsUsed,
          sourcesCount: verifiedSources.length,
          searchFallback: Boolean(streamRes.searchFallback),
          fallbackUsed: anyFallback,
          providerUsed: 'gemini',
        });

        recordAiTelemetry({
          requestId,
          userId: params.userId,
          providerUsed: 'gemini',
          variantId: plan.variantId,
          modelVersion: streamRes.modelUsed,
          fallbackUsed: anyFallback,
          fallbackFromProvider,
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
          providerUsed: 'gemini',
          variantId: plan.variantId,
          variantLabel: plan.variantLabel,
          modelUsed: streamRes.modelUsed,
          modelVersion: streamRes.modelUsed,
          fallbackUsed: anyFallback,
          fallbackFromProvider,
          requestedMode: plan.requestedMode,
          taskCategory: plan.taskCategory,
          complexity: plan.complexity,
          thinkingTier: streamRes.thinkingTierUsed,
          finishReason: streamRes.finishReason,
          usage,
          latencyMs,
          sources: verifiedSources,
          toolsUsed,
          reasoningSummary,
          verification,
          searchFallback: Boolean(streamRes.searchFallback),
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
        const backoffMs = Math.min(1200, Math.pow(2, attempts) * 180 + Math.floor(Math.random() * 120));
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }

    const rawMessage = lastError instanceof Error ? lastError.message : String(lastError);
    const isQuota = /RESOURCE_EXHAUSTED|429/i.test(rawMessage);
    const isOverloaded = isTransientOverloadError(rawMessage);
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
      errorCode: isQuota
        ? '429_QUOTA'
        : isOverloaded
          ? '503_OVERLOADED'
          : isAuth
            ? 'AUTH_KEY'
            : 'UPSTREAM_ERROR',
    });

    if (isAuth) {
      throw new Error(
        'GEMINI_API_KEY is missing or invalid on the server. Verify GEMINI_API_KEY in Vercel Production Environment Variables.',
      );
    }
    if (isQuota) {
      throw new Error(
        'Gemini API quota exceeded for the current key. Please wait a moment and retry.',
      );
    }
    if (isOverloaded) {
      throw new Error(
        '503 UNAVAILABLE: CONAN AI models are experiencing temporary high demand. Please retry in a few seconds.',
      );
    }
    throw new Error(rawMessage || 'Unable to get response from CONAN AI.');
  }
}

export const globalRouter = new MultiModelRouter();

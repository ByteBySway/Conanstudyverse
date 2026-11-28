// Auto-generated from api/_server/vercelEntry.ts via scripts/build-api.mjs

// api/_server/createApiApp.ts
import express3 from "express";

// api/_server/billingRoutes.ts
import crypto4 from "node:crypto";
import express from "express";

// api/_server/aiRouter.ts
import crypto2 from "node:crypto";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

// api/_server/pricingAndModels.ts
function readPositiveNumberEnv(name, fallback, min = 0.01, max = 1e6) {
  const raw = (process.env[name] || "").trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}
function readPositiveIntEnv(name, fallback, min = 1, max = 1e6) {
  const raw = (process.env[name] || "").trim();
  if (!raw) return fallback;
  const parsed = Math.floor(Number(raw));
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}
function getUsdToInrRate() {
  return readPositiveNumberEnv("USD_TO_INR_RATE", 85.5, 50, 200);
}
function getBillingSupportEmail() {
  return (process.env.CONAN_BILLING_SUPPORT_EMAIL || "support@conanstudy.co.in").trim();
}
var MODEL_RATE_CARD = {
  "gemini-3.1-flash-lite": {
    id: "gemini-3.1-flash-lite",
    displayName: "Conan Swift",
    tagline: "Low-latency answers for quick doubts and rapid revision",
    inputUsdPer1M: 0.25,
    cachedInputUsdPer1M: 0.025,
    outputUsdPer1M: 1.5,
    supportedThinkingLevels: ["MINIMAL", "LOW", "MEDIUM", "HIGH"],
    defaultMaxOutputTokens: 4096
  },
  "gemini-4-hydrogen": {
    id: "gemini-4-hydrogen",
    displayName: "Conan Core",
    tagline: "Deep reasoning for step-by-step Maths, Science, coding & board prep",
    inputUsdPer1M: 0.75,
    cachedInputUsdPer1M: 0.075,
    outputUsdPer1M: 3.75,
    supportedThinkingLevels: ["LOW", "MEDIUM", "HIGH"],
    defaultMaxOutputTokens: 8192
  }
};
var PUBLIC_SELECTABLE_MODELS = [
  {
    id: "conan-auto",
    label: "Conan Auto",
    tagline: "Smart routing: Swift for quick doubts, Core for Maths, Science & exam prep"
  },
  {
    id: "gemini-4-hydrogen",
    label: "Conan Core",
    tagline: "Balanced deep reasoning for step-by-step Maths, Science & NCERT clarity"
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Conan Swift",
    tagline: "Fast responses for quick definitions, flashcards & rapid revision"
  }
];
function calculateGeminiRequestCost(params) {
  const rate = MODEL_RATE_CARD[params.modelId] || MODEL_RATE_CARD["gemini-4-hydrogen"];
  const fx = params.usdToInrRate ?? getUsdToInrRate();
  const promptTokens = Math.max(0, Math.round(params.promptTokens || 0));
  const cachedInputTokens = Math.min(
    promptTokens,
    Math.max(0, Math.round(params.cachedInputTokens || 0))
  );
  const uncachedInputTokens = Math.max(0, promptTokens - cachedInputTokens);
  const candidatesTokens = Math.max(0, Math.round(params.candidatesTokens || 0));
  const thoughtsTokens = Math.max(0, Math.round(params.thoughtsTokens || 0));
  const billableOutputTokens = candidatesTokens + thoughtsTokens;
  const totalTokens = promptTokens + billableOutputTokens;
  if (params.cacheHit) {
    return {
      modelId: params.modelId,
      promptTokens,
      cachedInputTokens,
      candidatesTokens,
      thoughtsTokens,
      totalTokens,
      cacheHit: true,
      estimatedCostUsd: 0,
      estimatedCostInr: 0
    };
  }
  const inputUsd = uncachedInputTokens / 1e6 * rate.inputUsdPer1M;
  const cachedUsd = cachedInputTokens / 1e6 * rate.cachedInputUsdPer1M;
  const outputUsd = billableOutputTokens / 1e6 * rate.outputUsdPer1M;
  const estimatedCostUsd = Number((inputUsd + cachedUsd + outputUsd).toFixed(8));
  const estimatedCostInr = Number((estimatedCostUsd * fx).toFixed(6));
  return {
    modelId: params.modelId,
    promptTokens,
    cachedInputTokens,
    candidatesTokens,
    thoughtsTokens,
    totalTokens,
    cacheHit: false,
    estimatedCostUsd,
    estimatedCostInr
  };
}
function getConfigurablePlans() {
  const trialDays = readPositiveIntEnv("CONAN_TRIAL_DAYS", 7, 1, 30);
  const freeDailyTurns = readPositiveIntEnv("CONAN_FREE_DAILY_TURNS", 8, 3, 100);
  const trialDailyTurns = readPositiveIntEnv("CONAN_TRIAL_DAILY_TURNS", 15, 5, 100);
  const plusMonthlyPriceInr = readPositiveIntEnv("CONAN_PLUS_MONTHLY_INR", 50, 10, 4999);
  const plusQuarterlyPriceInr = readPositiveIntEnv("CONAN_PLUS_QUARTERLY_INR", 75, 10, 9999);
  const proYearlyPriceInr = readPositiveIntEnv("CONAN_PRO_YEARLY_INR", 500, 50, 49999);
  const plusMonthlyDailyTurns = readPositiveIntEnv("CONAN_PLUS_MONTHLY_DAILY_TURNS", 25, 10, 300);
  const plusMonthlyPeriodTurns = readPositiveIntEnv("CONAN_PLUS_MONTHLY_PERIOD_TURNS", 280, 50, 5e3);
  const plusQuarterlyDailyTurns = readPositiveIntEnv("CONAN_PLUS_QUARTERLY_DAILY_TURNS", 20, 10, 300);
  const plusQuarterlyPeriodTurns = readPositiveIntEnv("CONAN_PLUS_QUARTERLY_PERIOD_TURNS", 450, 90, 1e4);
  const proYearlyDailyTurns = readPositiveIntEnv("CONAN_PRO_YEARLY_DAILY_TURNS", 45, 15, 500);
  const proYearlyPeriodTurns = readPositiveIntEnv("CONAN_PRO_YEARLY_PERIOD_TURNS", 3200, 300, 5e4);
  return {
    free: {
      id: "free",
      name: "Free Starter",
      shortName: "Free",
      badge: "Free Forever",
      billingLabel: "\u20B90 / forever",
      priceInr: 0,
      durationDays: null,
      dailyTurnLimit: freeDailyTurns,
      dailyCoreTurnLimit: 2,
      periodTurnLimit: null,
      maxContextTurns: 6,
      maxHistoryTokenBudget: 2200,
      attachmentsAllowed: false,
      priorityRouting: false,
      isPaidPlan: false,
      highlights: [
        `${freeDailyTurns} AI study turns per day`,
        "Conan Swift instant explanations + 2 Conan Core deep turns/day",
        "Classes 6\u201312 CBSE, ICSE & State Board support",
        "No Google Pay, PhonePe or card required"
      ],
      fairUseNotice: `Capped at ${freeDailyTurns} turns/day to keep CONAN AI free for every student.`
    },
    trial: {
      id: "trial",
      name: `${trialDays}-Day Pro Trial`,
      shortName: "Free Trial",
      badge: "Opt-In Trial",
      billingLabel: `\u20B90 for ${trialDays} days`,
      priceInr: 0,
      durationDays: trialDays,
      dailyTurnLimit: trialDailyTurns,
      dailyCoreTurnLimit: 8,
      periodTurnLimit: 90,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3600,
      attachmentsAllowed: true,
      priorityRouting: true,
      isPaidPlan: false,
      highlights: [
        `${trialDailyTurns} AI study turns/day (90 turns total across ${trialDays} days)`,
        "Full Conan Auto + Conan Core reasoning & image/notes uploads",
        "Live trial countdown with expiry notification",
        "Automatically returns to Free Starter \u2014 zero auto-charge"
      ],
      fairUseNotice: `Requires explicit opt-in. Automatically reverts to Free Starter after ${trialDays} days with no billing.`
    },
    plus_monthly: {
      id: "plus_monthly",
      name: "Conan Plus Monthly",
      shortName: "Plus (1 Month)",
      badge: "Starter Pass",
      billingLabel: `\u20B9${plusMonthlyPriceInr} / 1 Month`,
      priceInr: plusMonthlyPriceInr,
      durationDays: 30,
      dailyTurnLimit: plusMonthlyDailyTurns,
      dailyCoreTurnLimit: 10,
      periodTurnLimit: plusMonthlyPeriodTurns,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
      attachmentsAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${plusMonthlyDailyTurns} AI study turns/day (${plusMonthlyPeriodTurns} turns/30 days)`,
        "Conan Auto smart routing with up to 10 Conan Core turns/day",
        "Upload textbook photos, handwritten sums & study notes",
        "Pay securely via Google Pay or PhonePe UPI QR"
      ],
      fairUseNotice: `Transparent fair-use cap: ${plusMonthlyDailyTurns} turns/day and ${plusMonthlyPeriodTurns} turns/30 days.`
    },
    plus_quarterly: {
      id: "plus_quarterly",
      name: "Conan Plus 3-Month Pack",
      shortName: "Plus (3 Months)",
      badge: "Best Value \xB7 Save 50%",
      billingLabel: `\u20B9${plusQuarterlyPriceInr} / 3 Months`,
      priceInr: plusQuarterlyPriceInr,
      durationDays: 90,
      dailyTurnLimit: plusQuarterlyDailyTurns,
      dailyCoreTurnLimit: 8,
      periodTurnLimit: plusQuarterlyPeriodTurns,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
      attachmentsAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${plusQuarterlyDailyTurns} AI study turns/day (${plusQuarterlyPeriodTurns} turns across 90 days)`,
        "Just \u20B925/month effective with Conan Auto + Core reasoning",
        "Full image & study notes attachment analysis",
        "Single Google Pay / PhonePe UPI payment \u2014 no auto-debit"
      ],
      fairUseNotice: `Transparent fair-use cap: ${plusQuarterlyDailyTurns} turns/day and ${plusQuarterlyPeriodTurns} turns per 90-day pack.`
    },
    pro_yearly: {
      id: "pro_yearly",
      name: "Conan Pro Annual",
      shortName: "Pro (1 Year)",
      badge: "Full Board Year Pass",
      billingLabel: `\u20B9${proYearlyPriceInr} / 1 Year`,
      priceInr: proYearlyPriceInr,
      durationDays: 365,
      dailyTurnLimit: proYearlyDailyTurns,
      dailyCoreTurnLimit: 25,
      periodTurnLimit: proYearlyPeriodTurns,
      maxContextTurns: 14,
      maxHistoryTokenBudget: 5200,
      attachmentsAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${proYearlyDailyTurns} AI study turns/day (${proYearlyPeriodTurns} turns/year fair-use)`,
        "Priority Conan Core reasoning (up to 25 deep turns/day)",
        "Expanded conversation memory & 1, 2, 3, 5-mark board exam prep",
        "Full 365-day access via Google Pay / PhonePe UPI"
      ],
      fairUseNotice: `Transparent fair-use cap: ${proYearlyDailyTurns} turns/day and ${proYearlyPeriodTurns} turns/year.`
    }
  };
}
function getPlanConfig(planId) {
  const plans = getConfigurablePlans();
  if (planId in plans) {
    return plans[planId];
  }
  return plans.free;
}

// api/_server/contextOptimizer.ts
import crypto from "node:crypto";
function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 3.8));
}
function normalizeSentenceSnippet(raw, maxLen) {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxLen - 3))}...`;
}
function buildRollingConversationSummary(droppedTurns, maxSummaryChars = 950) {
  if (droppedTurns.length === 0) return "";
  const bullets = [];
  for (let i = 0; i < droppedTurns.length; i++) {
    const turn = droppedTurns[i];
    const speaker = turn.role === "user" ? "Student" : "CONAN";
    const snippetMax = turn.role === "user" ? 110 : 140;
    const firstNonEmpty = turn.content.split("\n").map((line) => line.trim()).find((line) => line.length > 0) || turn.content;
    bullets.push(`- ${speaker}: ${normalizeSentenceSnippet(firstNonEmpty, snippetMax)}`);
  }
  const header = "Earlier study session summary (preserve continuity, avoid repeating verbatim):\n";
  let summary = header;
  for (const bullet of bullets) {
    if (summary.length + bullet.length + 1 > maxSummaryChars) {
      break;
    }
    summary += `${bullet}
`;
  }
  return summary.trim();
}
function optimizeConversationContext(messages, options) {
  const maxContextTurns = Math.max(2, options?.maxContextTurns ?? 10);
  const maxHistoryTokenBudget = Math.max(800, options?.maxHistoryTokenBudget ?? 4200);
  const maxHistoricalTurnChars = Math.max(400, options?.maxHistoricalTurnChars ?? 1800);
  const attachmentTokenAllowance = options?.hasAttachment ? 320 : 0;
  if (messages.length === 0) {
    return {
      turns: [],
      summaryPrefix: null,
      trimmedTurnsCount: 0,
      estimatedInputTokens: attachmentTokenAllowance,
      budgetAppliedTokens: maxHistoryTokenBudget
    };
  }
  const latestTurn = messages[messages.length - 1];
  const earlier = messages.slice(0, -1);
  let usedTokens = estimateTokens(latestTurn.content) + attachmentTokenAllowance;
  const keptEarlier = [];
  let droppedStartCount = 0;
  for (let i = earlier.length - 1; i >= 0; i--) {
    if (keptEarlier.length + 1 >= maxContextTurns) {
      droppedStartCount = i + 1;
      break;
    }
    const rawTurn = earlier[i];
    const compactContent = rawTurn.content.length > maxHistoricalTurnChars ? `${rawTurn.content.slice(0, maxHistoricalTurnChars - 18)} ...[truncated]` : rawTurn.content;
    const turnTokens = estimateTokens(compactContent);
    if (usedTokens + turnTokens > maxHistoryTokenBudget && keptEarlier.length >= 2) {
      droppedStartCount = i + 1;
      break;
    }
    usedTokens += turnTokens;
    keptEarlier.unshift({ role: rawTurn.role, content: compactContent });
  }
  const droppedTurns = droppedStartCount > 0 ? earlier.slice(0, droppedStartCount) : [];
  const summaryPrefix = droppedTurns.length > 0 ? buildRollingConversationSummary(droppedTurns) : null;
  const summaryTokens = summaryPrefix ? estimateTokens(summaryPrefix) : 0;
  return {
    turns: [...keptEarlier, latestTurn],
    summaryPrefix,
    trimmedTurnsCount: droppedTurns.length,
    estimatedInputTokens: usedTokens + summaryTokens,
    budgetAppliedTokens: maxHistoryTokenBudget
  };
}
var ConanResponseCache = class {
  constructor(maxEntries = 300, ttlMs = 30 * 60 * 1e3) {
    this.store = /* @__PURE__ */ new Map();
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }
  isCacheEligible(params) {
    if (params.hasAttachment || params.needsWebSearch || params.turnsCount !== 1) {
      return false;
    }
    const trimmed = params.prompt.trim();
    if (trimmed.length < 12 || trimmed.length > 480) {
      return false;
    }
    if (/\b(my |i am|i'm|remember|previous|above|earlier|hello|hi|hey|thanks|thank you)\b/i.test(trimmed)) {
      return false;
    }
    return true;
  }
  buildKey(params) {
    const normalizedPrompt = params.prompt.toLowerCase().replace(/\s+/g, " ").trim();
    return crypto.createHash("sha256").update(
      `${params.selectedClass}|${params.board}|${params.modelId}|${params.thinkingLevel}|${normalizedPrompt}`
    ).digest("hex");
  }
  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAtMs > this.ttlMs) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    entry.hits += 1;
    this.store.set(key, entry);
    return entry;
  }
  set(key, value) {
    if (!value.text || value.text.length < 24 || value.text.length > 12e3) {
      return;
    }
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      ...value,
      createdAtMs: Date.now(),
      hits: 0
    });
  }
  getStats() {
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      ttlMinutes: Math.round(this.ttlMs / 6e4)
    };
  }
};
var DuplicateRequestGuard = class {
  constructor(cooldownMs = 2500, staleInFlightMs = 9e4) {
    this.inFlight = /* @__PURE__ */ new Map();
    this.recentCompleted = /* @__PURE__ */ new Map();
    this.cooldownMs = cooldownMs;
    this.staleInFlightMs = staleInFlightMs;
  }
  makeKey(userId, prompt, hasAttachment) {
    const normalized = `${userId}:${hasAttachment ? "att" : "txt"}:${prompt.replace(/\s+/g, " ").trim().toLowerCase()}`;
    return crypto.createHash("sha256").update(normalized).digest("hex");
  }
  acquire(userId, prompt, hasAttachment) {
    const now = Date.now();
    this.prune(now);
    const lockKey = this.makeKey(userId, prompt, hasAttachment);
    const activeStartedAt = this.inFlight.get(lockKey);
    if (activeStartedAt !== void 0 && now - activeStartedAt < this.staleInFlightMs) {
      return {
        allowed: false,
        reason: "in_flight",
        message: "CONAN AI is already answering this exact question. Please wait a moment."
      };
    }
    const lastFinishedAt = this.recentCompleted.get(lockKey);
    if (lastFinishedAt !== void 0 && now - lastFinishedAt < this.cooldownMs) {
      return {
        allowed: false,
        reason: "rapid_repeat",
        message: "Duplicate request detected. Please wait a couple of seconds before resending."
      };
    }
    this.inFlight.set(lockKey, now);
    return { allowed: true, lockKey };
  }
  release(lockKey, markCooldown) {
    this.inFlight.delete(lockKey);
    if (markCooldown) {
      this.recentCompleted.set(lockKey, Date.now());
    }
  }
  prune(now) {
    if (this.inFlight.size > 1e3) {
      for (const [k, ts] of this.inFlight.entries()) {
        if (now - ts >= this.staleInFlightMs) this.inFlight.delete(k);
      }
    }
    if (this.recentCompleted.size > 1500) {
      for (const [k, ts] of this.recentCompleted.entries()) {
        if (now - ts >= this.cooldownMs) this.recentCompleted.delete(k);
      }
    }
  }
};

// api/_server/aiRouter.ts
var DEFAULT_CONFIG = {
  activeProvider: "gemini",
  defaultModel: "conan-auto",
  taskModelMapping: {
    SIMPLE_QUESTION: "gemini-3.1-flash-lite",
    GENERAL_CONVERSATION: "gemini-3.1-flash-lite",
    WRITING_AND_LANGUAGE: "gemini-3.1-flash-lite",
    SCIENCE_EXPLANATION: "gemini-4-hydrogen",
    MATH_PROBLEM: "gemini-4-hydrogen",
    COMPLEX_REASONING: "gemini-4-hydrogen",
    CODING_ASSISTANCE: "gemini-4-hydrogen",
    LONG_FORM_ANSWER: "gemini-4-hydrogen",
    EXAM_PREPARATION: "gemini-4-hydrogen"
  },
  dailyRequestLimit: 150,
  maxInputChars: 14e3,
  retryAttempts: 2,
  upstreamTimeoutMs: 45e3,
  chunkIdleTimeoutMs: 22e3
};
var MAX_TELEMETRY_BUFFER = 250;
var telemetryRingBuffer = [];
function recordAiTelemetry(entry) {
  telemetryRingBuffer.push(entry);
  if (telemetryRingBuffer.length > MAX_TELEMETRY_BUFFER) {
    telemetryRingBuffer.shift();
  }
}
function getRecentAiTelemetry(limit = 50) {
  const safeLimit = Math.max(1, Math.min(MAX_TELEMETRY_BUFFER, limit));
  return telemetryRingBuffer.slice(-safeLimit).reverse();
}
function classifyTaskAndComplexity(prompt, options) {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();
  const hasAttachment = Boolean(options?.hasAttachment);
  const turnsCount = options?.turnsCount ?? 1;
  const isComplexMath = /\b(integral|derivative|differentiate|integrate|quadratic|polynomial|trigonometry|trig|matrix|determinant|probability|permutation|combination|theorem|proof|prove that|locus|vector|calculus|equation|simultaneous|mensuration)\b/.test(
    lower
  ) || /[\^=+\-*/]{2,}|\\frac|\\int|\\sqrt/.test(trimmed);
  const isSimpleMath = /\b(solve|calculate|find value|math|maths|algebra|geometry|lcm|hcf|percentage|ratio)\b/.test(
    lower
  );
  if (isComplexMath || isSimpleMath) {
    const complexity = isComplexMath || hasAttachment || trimmed.length > 260 ? "high" : "medium";
    return { taskCategory: "MATH_PROBLEM", complexity };
  }
  if (/\b(exam|board|cbse|icse|ncert|sample paper|marks|1 mark|2 mark|3 mark|5 mark|marking scheme|revision notes|question paper|syllabus|pyq|blueprint|mock test)\b/.test(
    lower
  )) {
    const complexity = /\b(5 mark|sample paper|question paper|mock test|revision notes|blueprint)\b/.test(lower) || trimmed.length > 240 ? "high" : "medium";
    return { taskCategory: "EXAM_PREPARATION", complexity };
  }
  if (/\b(code|python|javascript|typescript|java|c\+\+|html|css|sql|algorithm|debug|function|program|bug|computer science|recursion|binary search|loop)\b/.test(
    lower
  )) {
    const complexity = /\b(debug|algorithm|recursion|optimize|full program|sql|c\+\+)\b/.test(lower) || trimmed.length > 220 ? "high" : "medium";
    return { taskCategory: "CODING_ASSISTANCE", complexity };
  }
  if (/\b(prove|analyze|analyse|evaluate|compare|contrast|difference between|deduce|derive|derivation|quantum|thermodynamics|electromagnetism|organic chemistry|stoichiometry|genetics)\b/.test(
    lower
  ) || trimmed.length > 480) {
    return { taskCategory: "COMPLEX_REASONING", complexity: "high" };
  }
  if (/\b(explain|why|how|samjhao|physics|chemistry|biology|history|geography|political science|civics|economics|photosynthesis|circuit|atom|molecule|gravity|force|constitution|gdp|respiration|refraction)\b/.test(
    lower
  )) {
    const complexity = hasAttachment || trimmed.length > 220 || /\b(step by step|in detail|mechanism|diagram|derivation|numerical)\b/.test(lower) ? "high" : /\b(define|short note|1 line|brief|what is)\b/.test(lower) && trimmed.length < 110 ? "low" : "medium";
    return { taskCategory: "SCIENCE_EXPLANATION", complexity };
  }
  if (/\b(essay|letter|paragraph|summary|summarize|summarise|translate|translation|grammar|poem|story|rewrite|draft|notice|email|article)\b/.test(
    lower
  )) {
    const complexity = trimmed.length > 250 || /\b(essay|article|story|speech)\b/.test(lower) ? "medium" : "low";
    return { taskCategory: "WRITING_AND_LANGUAGE", complexity };
  }
  if (hasAttachment || trimmed.length > 300) {
    return { taskCategory: "LONG_FORM_ANSWER", complexity: hasAttachment ? "high" : "medium" };
  }
  if (trimmed.length <= 120 && turnsCount <= 4 && (/\b(what is|who is|when was|where is|define|definition of|full form|meaning of|formula of|unit of|si unit|capital of|kya hai)\b/.test(
    lower
  ) || trimmed.split(/\s+/).length <= 10)) {
    return { taskCategory: "SIMPLE_QUESTION", complexity: "low" };
  }
  return {
    taskCategory: "GENERAL_CONVERSATION",
    complexity: trimmed.length > 180 ? "medium" : "low"
  };
}
function needsWebSearch(prompt) {
  return /\b(latest|recent|current|currently|today|yesterday|news|2025|2026|live|score|weather|price|update|updates|announced|who is the prime minister|who is the president)\b/i.test(
    prompt
  );
}
function coerceThinkingTierForModel(modelId, desired) {
  const supported = MODEL_RATE_CARD[modelId].supportedThinkingLevels;
  if (supported.includes(desired)) return desired;
  if (modelId === "gemini-4-hydrogen" && desired === "MINIMAL") {
    return "LOW";
  }
  return supported[0];
}
function toSdkThinkingLevel(tier) {
  switch (tier) {
    case "MINIMAL":
      return ThinkingLevel.MINIMAL;
    case "LOW":
      return ThinkingLevel.LOW;
    case "MEDIUM":
      return ThinkingLevel.MEDIUM;
    case "HIGH":
      return ThinkingLevel.HIGH;
  }
}
function normalizeRequestedMode(requestedModel) {
  if (requestedModel === "gemini-3.1-flash-lite") return "gemini-3.1-flash-lite";
  if (requestedModel === "gemini-4-hydrogen") return "gemini-4-hydrogen";
  if (requestedModel === "gemini-4-carbon" || requestedModel === "gemini-4-neon") {
    return "gemini-4-hydrogen";
  }
  return "conan-auto";
}
function resolveRoutingPlan(params) {
  const requestedMode = normalizeRequestedMode(params.requestedModel);
  const { taskCategory, complexity } = classifyTaskAndComplexity(params.prompt, {
    hasAttachment: params.hasAttachment,
    turnsCount: params.turnsCount
  });
  const enableSearch = needsWebSearch(params.prompt);
  let targetModel;
  if (requestedMode === "gemini-3.1-flash-lite" || requestedMode === "gemini-4-hydrogen") {
    targetModel = requestedMode;
  } else {
    if (params.hasAttachment) {
      targetModel = "gemini-4-hydrogen";
    } else if (complexity === "low" && (taskCategory === "SIMPLE_QUESTION" || taskCategory === "GENERAL_CONVERSATION" || taskCategory === "WRITING_AND_LANGUAGE" || taskCategory === "SCIENCE_EXPLANATION")) {
      targetModel = "gemini-3.1-flash-lite";
    } else if (params.preferEconomy && complexity !== "high" && taskCategory !== "MATH_PROBLEM" && taskCategory !== "CODING_ASSISTANCE") {
      targetModel = "gemini-3.1-flash-lite";
    } else {
      targetModel = DEFAULT_CONFIG.taskModelMapping[taskCategory] || "gemini-4-hydrogen";
    }
  }
  let desiredThinking = "MEDIUM";
  if (targetModel === "gemini-3.1-flash-lite") {
    desiredThinking = complexity === "low" ? "MINIMAL" : "LOW";
  } else {
    desiredThinking = complexity === "high" ? "HIGH" : complexity === "low" ? "LOW" : "MEDIUM";
  }
  const thinkingTier = coerceThinkingTierForModel(targetModel, desiredThinking);
  return {
    requestedMode,
    targetModel,
    thinkingTier,
    taskCategory,
    complexity,
    enableSearch
  };
}
var userDailyUsage = /* @__PURE__ */ new Map();
function checkAndIncrementUsage(userId) {
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  if (userDailyUsage.size > 2e3) {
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
      error: "You have reached your daily AI study limit. Please resume tomorrow."
    };
  }
  record.count += 1;
  return { allowed: true };
}
var BLOCKED_FINISH_REASONS = /* @__PURE__ */ new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT"
]);
function getServerGeminiApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}
var GeminiProviderAdapter = class {
  constructor() {
    this.providerName = "gemini";
  }
  isAvailable() {
    return Boolean(getServerGeminiApiKey());
  }
  async runSingleAttempt(params) {
    const attemptAbort = new AbortController();
    let timeoutReason = null;
    const onExternalAbort = () => {
      timeoutReason = "client_abort";
      attemptAbort.abort();
    };
    if (params.externalSignal) {
      if (params.externalSignal.aborted) {
        throw new Error("Request cancelled by student.");
      }
      params.externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    const overallTimer = setTimeout(() => {
      timeoutReason = "overall_timeout";
      attemptAbort.abort();
    }, DEFAULT_CONFIG.upstreamTimeoutMs);
    let idleTimer = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timeoutReason = "idle_timeout";
        attemptAbort.abort();
      }, DEFAULT_CONFIG.chunkIdleTimeoutMs);
    };
    resetIdleTimer();
    const compatibleTier = coerceThinkingTierForModel(params.modelId, params.thinkingTier);
    const maxOutputTokens = MODEL_RATE_CARD[params.modelId].defaultMaxOutputTokens;
    let fullText = "";
    let finishReason = "FINISH_REASON_UNSPECIFIED";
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
          ...!params.disableThinking ? {
            thinkingConfig: {
              thinkingLevel: toSdkThinkingLevel(compatibleTier)
            }
          } : {},
          ...params.enableSearch ? { tools: [{ googleSearch: {} }] } : {}
        }
      });
      for await (const chunk of stream) {
        resetIdleTimer();
        if (attemptAbort.signal.aborted) break;
        const candidate = chunk.candidates?.[0];
        if (candidate?.finishReason) {
          finishReason = String(candidate.finishReason);
        }
        if (chunk.usageMetadata) {
          if (typeof chunk.usageMetadata.promptTokenCount === "number") {
            promptTokens = chunk.usageMetadata.promptTokenCount;
          }
          if (typeof chunk.usageMetadata.cachedContentTokenCount === "number") {
            cachedInputTokens = chunk.usageMetadata.cachedContentTokenCount;
          }
          if (typeof chunk.usageMetadata.candidatesTokenCount === "number") {
            candidatesTokens = chunk.usageMetadata.candidatesTokenCount;
          }
          if (typeof chunk.usageMetadata.thoughtsTokenCount === "number") {
            thoughtsTokens = chunk.usageMetadata.thoughtsTokenCount;
          }
        }
        let delta = "";
        try {
          delta = chunk.text || "";
        } catch {
          delta = "";
        }
        if (delta) {
          fullText += delta;
          params.onDelta(delta);
        }
      }
      if (timeoutReason === "overall_timeout" || timeoutReason === "idle_timeout") {
        if (fullText.length === 0) {
          throw new Error(
            "CONAN AI took too long to respond. Please retry with a shorter question."
          );
        }
        finishReason = "TIMEOUT_PARTIAL";
      }
      if (fullText.length === 0) {
        if (BLOCKED_FINISH_REASONS.has(finishReason)) {
          throw new Error(
            "This question could not be answered due to safety guidelines. Please rephrase your academic query."
          );
        }
        if (finishReason === "RECITATION") {
          throw new Error(
            "Response paused to avoid verbatim copyrighted material. Try asking for an explanation in your own words."
          );
        }
        throw new Error("Model returned an empty response.");
      }
      if (promptTokens === 0) {
        const totalChars = params.systemInstruction.length + JSON.stringify(params.contents).length;
        promptTokens = estimateTokens("x".repeat(totalChars));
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
        thoughtsTokens
      };
    } finally {
      clearTimeout(overallTimer);
      if (idleTimer) clearTimeout(idleTimer);
      if (params.externalSignal) {
        params.externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }
  async generateStream(params) {
    const apiKey = getServerGeminiApiKey();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured on the server.");
    }
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    const candidateModels = Array.from(
      /* @__PURE__ */ new Set([
        params.model,
        params.model === "gemini-4-hydrogen" ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen"
      ])
    );
    let lastError = null;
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
          }
        });
        console.log(
          `[CONAN AI] model=${result.modelUsed} tier=${result.thinkingTierUsed} finish=${result.finishReason} tokens=${result.promptTokens}+${result.candidatesTokens} (${Date.now() - startMs}ms)`
        );
        return result;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg);
        const isQuota = /RESOURCE_EXHAUSTED|429/i.test(msg);
        const isClientAbort = Boolean(params.signal?.aborted);
        console.warn(
          `[CONAN AI WARN] model=${candidateModel} failed (${Date.now() - startMs}ms): ${msg.slice(0, 180)}`
        );
        if (emittedForAttempt || isAuth || isClientAbort) {
          throw err;
        }
        const isThinkingErr = /thinking|thinking_config|thinkingLevel/i.test(msg);
        if (useTools && (isQuota || /INVALID_ARGUMENT|tool|google_search|search/i.test(msg)) || isThinkingErr) {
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
              }
            });
            return withoutToolResult;
          } catch (toolRetryErr) {
            lastError = toolRetryErr;
          }
        }
      }
    }
    const raw = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(raw || "Unable to get response from CONAN AI.");
  }
};
var MultiModelRouter = class {
  constructor() {
    this.geminiAdapter = new GeminiProviderAdapter();
  }
  getAdapter() {
    if (!this.geminiAdapter.isAvailable()) {
      throw new Error("GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.");
    }
    return this.geminiAdapter;
  }
  resolveModelForTask(task, requestedModel) {
    const mode = normalizeRequestedMode(requestedModel);
    if (mode === "gemini-4-hydrogen" || mode === "gemini-3.1-flash-lite") {
      return mode;
    }
    return DEFAULT_CONFIG.taskModelMapping[task] || "gemini-4-hydrogen";
  }
  async routeAndGenerate(params) {
    const requestId = params.requestId || `req_${crypto2.randomUUID().slice(0, 12)}`;
    const startMs = Date.now();
    if (!params.skipUsageIncrement) {
      const usageCheck = checkAndIncrementUsage(params.userId);
      if (!usageCheck.allowed) {
        throw new Error(usageCheck.error || "Rate limit exceeded.");
      }
    }
    const plan = resolveRoutingPlan({
      prompt: params.prompt,
      requestedModel: params.requestedModel,
      hasAttachment: params.hasAttachment,
      turnsCount: params.turnsCount,
      preferEconomy: params.preferEconomy
    });
    const adapter = this.getAdapter();
    let attempts = 0;
    let lastError = null;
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
          }
        });
        const usage = calculateGeminiRequestCost({
          modelId: streamRes.modelUsed,
          promptTokens: streamRes.promptTokens,
          cachedInputTokens: streamRes.cachedInputTokens,
          candidatesTokens: streamRes.candidatesTokens,
          thoughtsTokens: streamRes.thoughtsTokens,
          cacheHit: false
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
          timestampIso: (/* @__PURE__ */ new Date()).toISOString(),
          status: "success"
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
          latencyMs
        };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const elapsedMs = Date.now() - startMs;
        if (hasEmittedDelta || params.signal?.aborted || attempts >= DEFAULT_CONFIG.retryAttempts || elapsedMs > 25e3 || /API_KEY_INVALID|PERMISSION_DENIED|RESOURCE_EXHAUSTED|safety|copyrighted|400|401|403|404|429/i.test(
          msg
        )) {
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
      finishReason: "ERROR",
      usage: calculateGeminiRequestCost({
        modelId: plan.targetModel,
        promptTokens: 0,
        candidatesTokens: 0
      }),
      latencyMs: Date.now() - startMs,
      timestampIso: (/* @__PURE__ */ new Date()).toISOString(),
      status: isQuota ? "rate_limited" : "error",
      errorCode: isQuota ? "429_QUOTA" : isAuth ? "AUTH_KEY" : "UPSTREAM_ERROR"
    });
    if (isAuth) {
      throw new Error("GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.");
    }
    if (isQuota) {
      throw new Error(
        "Gemini API quota exceeded for the current key. Please wait a moment or select a billing-enabled key in Settings > Secrets."
      );
    }
    throw new Error(rawMessage || "Unable to get response from CONAN AI.");
  }
};
var globalRouter = new MultiModelRouter();

// api/_server/entitlementService.ts
import crypto3 from "node:crypto";
var ephemeralRuntimeSecret = crypto3.randomBytes(32).toString("hex");
function getEntitlementSigningSecret() {
  const configured = (process.env.CONAN_ENTITLEMENT_SECRET || "").trim();
  if (configured.length >= 16) return configured;
  return ephemeralRuntimeSecret;
}
function signEntitlementToken(payload) {
  const encodedBody = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto3.createHmac("sha256", getEntitlementSigningSecret()).update(encodedBody).digest("base64url");
  return `${encodedBody}.${sig}`;
}
function verifyEntitlementToken(token, expectedUid) {
  if (typeof token !== "string") return null;
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx >= trimmed.length - 1 || trimmed.length > 4096) {
    return null;
  }
  const encodedBody = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const expectedSig = crypto3.createHmac("sha256", getEntitlementSigningSecret()).update(encodedBody).digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto3.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encodedBody, "base64url").toString("utf8")
    );
    if (parsed.v !== 1 || parsed.uid !== expectedUid || !parsed.planId || typeof parsed.startsAtIso !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function resolveActiveEntitlement(entitlementToken, uid, nowMs = Date.now()) {
  const plans = getConfigurablePlans();
  const verified = verifyEntitlementToken(entitlementToken, uid);
  if (!verified || verified.planId === "free") {
    return {
      plan: plans.free,
      planId: "free",
      status: "active",
      startsAtIso: null,
      expiresAtIso: null,
      expiredFromPlan: null,
      verifiedByServer: Boolean(verified)
    };
  }
  if (verified.status === "cancelled") {
    return {
      plan: plans.free,
      planId: "free",
      status: "cancelled",
      startsAtIso: verified.startsAtIso,
      expiresAtIso: verified.expiresAtIso,
      expiredFromPlan: verified.planId,
      verifiedByServer: true
    };
  }
  if (verified.expiresAtIso) {
    const expiryMs = Date.parse(verified.expiresAtIso);
    if (Number.isFinite(expiryMs) && nowMs > expiryMs) {
      return {
        plan: plans.free,
        planId: "free",
        status: "expired",
        startsAtIso: verified.startsAtIso,
        expiresAtIso: verified.expiresAtIso,
        expiredFromPlan: verified.planId,
        verifiedByServer: true
      };
    }
  }
  const plan = getPlanConfig(verified.planId);
  return {
    plan,
    planId: plan.id,
    status: "active",
    startsAtIso: verified.startsAtIso,
    expiresAtIso: verified.expiresAtIso,
    expiredFromPlan: null,
    verifiedByServer: true
  };
}
var dailyQuotaMap = /* @__PURE__ */ new Map();
var activatedTrialUsers = /* @__PURE__ */ new Set();
function hasActivatedTrialOnServer(uid) {
  return activatedTrialUsers.has(uid);
}
function markTrialActivatedOnServer(uid) {
  if (activatedTrialUsers.size > 1e4) {
    activatedTrialUsers.clear();
  }
  activatedTrialUsers.add(uid);
}
function checkAndConsumePlanQuota(params) {
  const plan = params.entitlement.plan;
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  if (dailyQuotaMap.size > 5e3) {
    for (const [k, v] of dailyQuotaMap.entries()) {
      if (v.resetDate !== today) {
        dailyQuotaMap.delete(k);
      }
    }
  }
  let rec = dailyQuotaMap.get(params.userId);
  if (!rec || rec.resetDate !== today) {
    rec = { resetDate: today, turnsUsed: 0, coreTurnsUsed: 0 };
    dailyQuotaMap.set(params.userId, rec);
  }
  if (params.hasAttachment && !plan.attachmentsAllowed) {
    return {
      allowed: false,
      planId: plan.id,
      dailyTurnsUsed: rec.turnsUsed,
      dailyTurnLimit: plan.dailyTurnLimit,
      dailyTurnsRemaining: Math.max(0, plan.dailyTurnLimit - rec.turnsUsed),
      coreTurnsUsedToday: rec.coreTurnsUsed,
      dailyCoreTurnLimit: plan.dailyCoreTurnLimit,
      effectiveTargetModel: params.desiredModel,
      downgradedToSwift: false,
      error: "Image and study document uploads require the free 7-Day Trial or a Conan Plus / Pro plan."
    };
  }
  if (rec.turnsUsed >= plan.dailyTurnLimit) {
    return {
      allowed: false,
      planId: plan.id,
      dailyTurnsUsed: rec.turnsUsed,
      dailyTurnLimit: plan.dailyTurnLimit,
      dailyTurnsRemaining: 0,
      coreTurnsUsedToday: rec.coreTurnsUsed,
      dailyCoreTurnLimit: plan.dailyCoreTurnLimit,
      effectiveTargetModel: params.desiredModel,
      downgradedToSwift: false,
      error: plan.id === "free" ? `You have used all ${plan.dailyTurnLimit} free study turns for today. Start your free 7-day trial or upgrade to Conan Plus (\u20B950/month) to continue.` : `You have reached today's ${plan.dailyTurnLimit}-turn fair-use limit for ${plan.name}. Your daily limit resets tomorrow.`
    };
  }
  let effectiveTargetModel = params.desiredModel;
  let downgradedToSwift = false;
  if (effectiveTargetModel === "gemini-4-hydrogen" && rec.coreTurnsUsed >= plan.dailyCoreTurnLimit) {
    effectiveTargetModel = "gemini-3.1-flash-lite";
    downgradedToSwift = true;
  }
  rec.turnsUsed += 1;
  if (effectiveTargetModel === "gemini-4-hydrogen") {
    rec.coreTurnsUsed += 1;
  }
  return {
    allowed: true,
    planId: plan.id,
    dailyTurnsUsed: rec.turnsUsed,
    dailyTurnLimit: plan.dailyTurnLimit,
    dailyTurnsRemaining: Math.max(0, plan.dailyTurnLimit - rec.turnsUsed),
    coreTurnsUsedToday: rec.coreTurnsUsed,
    dailyCoreTurnLimit: plan.dailyCoreTurnLimit,
    effectiveTargetModel,
    downgradedToSwift
  };
}

// api/_server/firebaseAdmin.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
var FALLBACK_PROJECT_ID = "august-xray-kk4jk";
var cachedProjectId = null;
var cachedAuth = null;
function getModuleDir() {
  try {
    return path.dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
}
function getFirebaseProjectId() {
  if (cachedProjectId) return cachedProjectId;
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || "").trim();
  if (envProjectId) {
    cachedProjectId = envProjectId;
    return cachedProjectId;
  }
  const candidatePaths = [
    path.resolve(process.cwd(), "firebase-applet-config.json"),
    path.resolve(getModuleDir(), "..", "..", "firebase-applet-config.json"),
    path.resolve(getModuleDir(), "..", "firebase-applet-config.json")
  ];
  for (const configPath of candidatePaths) {
    try {
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, "utf8");
        const parsed = JSON.parse(raw);
        if (typeof parsed.projectId === "string" && parsed.projectId.trim()) {
          cachedProjectId = parsed.projectId.trim();
          return cachedProjectId;
        }
      }
    } catch {
    }
  }
  cachedProjectId = FALLBACK_PROJECT_ID;
  return cachedProjectId;
}
function getAdminApp() {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp({ projectId: getFirebaseProjectId() });
}
function getAdminAuth() {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getAdminApp());
  return cachedAuth;
}

// api/_server/billingRoutes.ts
var ADMIN_EMAIL = "mallickhimanshusekhar1@gmail.com";
var MERCHANT_UPI_ID = (process.env.CONAN_MERCHANT_UPI_ID || "mallickhimanshusekhar1@okaxis").trim();
var MERCHANT_NAME = "CONAN AI";
var QR_IMAGE_PATH = "/assets/aistudio/GooglePay_QR_6c925680.png";
var PAID_PLAN_IDS = /* @__PURE__ */ new Set(["plus_monthly", "plus_quarterly", "pro_yearly"]);
var ALLOWED_UPI_APPS = /* @__PURE__ */ new Set(["google_pay_upi", "phonepe_upi"]);
var submittedUtrs = /* @__PURE__ */ new Set();
var recentUpiSubmissions = [];
async function requireFirebaseAuth(req, res, next) {
  try {
    const authHeader = req.get("authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      res.status(401).json({ ok: false, error: "Please sign in to manage your CONAN AI plan." });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token || token.length > 4096) {
      res.status(401).json({ ok: false, error: "Invalid session. Please sign in again." });
      return;
    }
    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid;
    req.authEmail = typeof decoded.email === "string" ? decoded.email.toLowerCase() : "";
    req.authEmailVerified = Boolean(decoded.email_verified);
    next();
  } catch {
    if (!res.headersSent) {
      res.status(401).json({ ok: false, error: "Session expired. Please sign in again." });
    }
  }
}
function requireAdmin(req, res, next) {
  if (req.authEmail !== ADMIN_EMAIL || !req.authEmailVerified) {
    res.status(403).json({ ok: false, error: "Admin privileges required." });
    return;
  }
  next();
}
function createBillingRouter() {
  const router = express.Router();
  router.get("/billing/config", (_req, res) => {
    const plans = getConfigurablePlans();
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      currency: "INR",
      paymentMode: "upi_qr_direct",
      preferredMethod: "google_pay_upi",
      supportedUpiApps: ["google_pay_upi", "phonepe_upi"],
      merchantUpiId: MERCHANT_UPI_ID,
      merchantName: MERCHANT_NAME,
      qrImagePath: QR_IMAGE_PATH,
      supportEmail: getBillingSupportEmail(),
      usdToInrRate: getUsdToInrRate(),
      plans: [
        plans.free,
        plans.trial,
        plans.plus_monthly,
        plans.plus_quarterly,
        plans.pro_yearly
      ]
    });
  });
  router.post(
    "/billing/status",
    requireFirebaseAuth,
    (req, res) => {
      const uid = req.authUid;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const resolved = resolveActiveEntitlement(body.entitlementToken, uid);
      res.json({
        ok: true,
        planId: resolved.planId,
        status: resolved.status,
        startsAtIso: resolved.startsAtIso,
        expiresAtIso: resolved.expiresAtIso,
        expiredFromPlan: resolved.expiredFromPlan
      });
    }
  );
  router.post(
    "/billing/trial/activate",
    requireFirebaseAuth,
    (req, res) => {
      const uid = req.authUid;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      if (body.consentAccepted !== true) {
        res.status(400).json({
          ok: false,
          error: "Please check the opt-in confirmation box to activate your free 7-day trial."
        });
        return;
      }
      if (body.clientTrialAlreadyUsed === true || hasActivatedTrialOnServer(uid)) {
        res.status(409).json({
          ok: false,
          error: "Your free 7-day Pro Trial has already been used on this account."
        });
        return;
      }
      const trialPlan = getPlanConfig("trial");
      const durationDays = trialPlan.durationDays || 7;
      const now = Date.now();
      const startsAtIso = new Date(now).toISOString();
      const expiresAtIso = new Date(now + durationDays * 24 * 60 * 60 * 1e3).toISOString();
      const entitlementToken = signEntitlementToken({
        v: 1,
        uid,
        planId: "trial",
        status: "active",
        startsAtIso,
        expiresAtIso,
        issuedAtIso: startsAtIso
      });
      markTrialActivatedOnServer(uid);
      res.json({
        ok: true,
        planId: "trial",
        startsAtIso,
        expiresAtIso,
        entitlementToken
      });
    }
  );
  router.post(
    "/billing/upi/submit-utr",
    requireFirebaseAuth,
    (req, res) => {
      const uid = req.authUid;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      if (typeof body.planId !== "string" || !PAID_PLAN_IDS.has(body.planId)) {
        res.status(400).json({ ok: false, error: "Please select a valid Conan Plus or Pro plan." });
        return;
      }
      const upiApp = typeof body.upiApp === "string" && ALLOWED_UPI_APPS.has(body.upiApp) ? body.upiApp : "google_pay_upi";
      const cleanUtr = typeof body.utrNumber === "string" ? body.utrNumber.replace(/\s+/g, "").trim() : "";
      if (!/^\d{12}$/.test(cleanUtr)) {
        res.status(400).json({
          ok: false,
          error: "Please enter a valid 12-digit UPI UTR / Transaction Reference number."
        });
        return;
      }
      if (submittedUtrs.has(cleanUtr)) {
        res.status(409).json({
          ok: false,
          error: "This 12-digit UTR number has already been submitted for verification."
        });
        return;
      }
      const plan = getPlanConfig(body.planId);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const shortCode = crypto4.randomBytes(3).toString("hex").toUpperCase();
      const receiptNumber = `UPI-${nowIso.slice(0, 10).replace(/-/g, "")}-${shortCode}`;
      const submissionId = `upi_${crypto4.randomUUID().slice(0, 12)}`;
      let payerUpiMasked = "";
      if (typeof body.payerUpiId === "string" && body.payerUpiId.trim()) {
        const cleaned = body.payerUpiId.trim().slice(0, 80);
        const atIdx = cleaned.indexOf("@");
        if (atIdx > 2) {
          payerUpiMasked = `${cleaned.slice(0, 2)}***${cleaned.slice(atIdx)}`;
        } else {
          payerUpiMasked = cleaned.slice(0, 24);
        }
      }
      if (submittedUtrs.size > 1e4) {
        submittedUtrs.clear();
      }
      submittedUtrs.add(cleanUtr);
      recentUpiSubmissions.push({
        submissionId,
        userId: uid,
        planId: body.planId,
        amountInr: plan.priceInr,
        upiApp,
        utrNumber: cleanUtr,
        receiptNumber,
        status: "pending_verification",
        submittedAtIso: nowIso
      });
      if (recentUpiSubmissions.length > 200) {
        recentUpiSubmissions.shift();
      }
      res.json({
        ok: true,
        submissionId,
        planId: body.planId,
        planName: plan.name,
        amountInr: plan.priceInr,
        upiApp,
        utrNumber: cleanUtr,
        upiVpaMasked: payerUpiMasked,
        receiptNumber,
        status: "pending_verification",
        message: `UPI reference ${cleanUtr} recorded (${receiptNumber}). Your ${plan.name} pass will activate once payment is verified.`
      });
    }
  );
  router.post(
    "/billing/admin/approve-upi",
    requireFirebaseAuth,
    requireAdmin,
    (req, res) => {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      if (typeof body.targetUserId !== "string" || !/^[a-zA-Z0-9_\-]{6,128}$/.test(body.targetUserId.trim())) {
        res.status(400).json({ ok: false, error: "Valid student user ID is required." });
        return;
      }
      if (typeof body.planId !== "string" || !PAID_PLAN_IDS.has(body.planId)) {
        res.status(400).json({ ok: false, error: "Valid paid plan ID is required." });
        return;
      }
      const targetUid = body.targetUserId.trim();
      const plan = getPlanConfig(body.planId);
      const durationDays = plan.durationDays || 30;
      const now = Date.now();
      const startsAtIso = new Date(now).toISOString();
      const expiresAtIso = new Date(now + durationDays * 24 * 60 * 60 * 1e3).toISOString();
      const utrNumber = typeof body.utrNumber === "string" ? body.utrNumber.trim().slice(0, 64) : "";
      const receiptNumber = typeof body.receiptNumber === "string" && body.receiptNumber.trim() ? body.receiptNumber.trim().slice(0, 64) : `UPI-${startsAtIso.slice(0, 10).replace(/-/g, "")}-${crypto4.randomBytes(2).toString("hex").toUpperCase()}`;
      const entitlementToken = signEntitlementToken({
        v: 1,
        uid: targetUid,
        planId: body.planId,
        status: "active",
        startsAtIso,
        expiresAtIso,
        orderId: receiptNumber,
        paymentId: utrNumber || receiptNumber,
        issuedAtIso: startsAtIso
      });
      const match = recentUpiSubmissions.find(
        (s) => s.utrNumber === utrNumber && s.userId === targetUid
      );
      if (match) {
        match.status = "verified";
      }
      res.json({
        ok: true,
        targetUserId: targetUid,
        planId: body.planId,
        startsAtIso,
        expiresAtIso,
        receiptNumber,
        entitlementToken
      });
    }
  );
  router.post(
    "/billing/cancel",
    requireFirebaseAuth,
    (req, res) => {
      const uid = req.authUid;
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const entitlementToken = signEntitlementToken({
        v: 1,
        uid,
        planId: "free",
        status: "cancelled",
        startsAtIso: nowIso,
        expiresAtIso: nowIso,
        issuedAtIso: nowIso
      });
      res.json({
        ok: true,
        entitlementToken,
        message: "Switched back to Free Starter plan immediately."
      });
    }
  );
  router.get(
    "/admin/metrics",
    requireFirebaseAuth,
    requireAdmin,
    (_req, res) => {
      const recent = getRecentAiTelemetry(100);
      let cacheHits = 0;
      let coreRequests = 0;
      let swiftRequests = 0;
      let totalPromptTokens = 0;
      let totalOutputTokens = 0;
      let totalThoughtsTokens = 0;
      let totalCostUsd = 0;
      let totalCostInr = 0;
      for (const r of recent) {
        if (r.usage.cacheHit) cacheHits += 1;
        if (r.modelUsed === "gemini-4-hydrogen") coreRequests += 1;
        else swiftRequests += 1;
        totalPromptTokens += r.usage.promptTokens;
        totalOutputTokens += r.usage.candidatesTokens;
        totalThoughtsTokens += r.usage.thoughtsTokens;
        totalCostUsd += r.usage.estimatedCostUsd;
        totalCostInr += r.usage.estimatedCostInr;
      }
      res.json({
        ok: true,
        runtimeTelemetry: {
          totalRequests: recent.length,
          cacheHits,
          coreRequests,
          swiftRequests,
          totalPromptTokens,
          totalOutputTokens,
          totalThoughtsTokens,
          totalCostUsd: Number(totalCostUsd.toFixed(6)),
          totalCostInr: Number(totalCostInr.toFixed(4)),
          recentRequests: recent.slice(0, 25).map((r) => ({
            requestId: r.requestId,
            modelUsed: r.modelUsed,
            taskCategory: r.taskCategory,
            complexity: r.complexity,
            totalTokens: r.usage.totalTokens,
            estimatedCostInr: r.usage.estimatedCostInr,
            cacheHit: r.usage.cacheHit,
            finishReason: r.finishReason,
            latencyMs: r.latencyMs,
            status: r.status,
            timestampIso: r.timestampIso
          }))
        },
        upiSubmissions: recentUpiSubmissions.slice(-50).reverse()
      });
    }
  );
  return router;
}

// api/_server/conanAiRoutes.ts
import crypto5 from "node:crypto";
import express2 from "express";
var ALLOWED_CLASSES = /* @__PURE__ */ new Set([
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "Competitive Exams"
]);
var ALLOWED_BOARDS = /* @__PURE__ */ new Set(["CBSE", "ICSE", "State Board", "Competitive"]);
var ALLOWED_MODEL_IDS = /* @__PURE__ */ new Set([
  "conan-auto",
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
  "gemini-4-carbon",
  "gemini-4-neon"
]);
var responseCache = new ConanResponseCache(300, 30 * 60 * 1e3);
var duplicateGuard = new DuplicateRequestGuard(2500, 9e4);
var CHAT_WINDOW_MS = 6e4;
var CHAT_MAX_REQUESTS = 25;
var chatRateHits = /* @__PURE__ */ new Map();
function chatRateLimiter(req, res, next) {
  const key = req.authUid || (req.ip || req.socket.remoteAddress || "anon").slice(0, 64);
  const now = Date.now();
  const timestamps = (chatRateHits.get(key) || []).filter((ts) => now - ts < CHAT_WINDOW_MS);
  if (timestamps.length >= CHAT_MAX_REQUESTS) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({
      ok: false,
      error: "You are sending questions too quickly. Please wait a minute and try again."
    });
    return;
  }
  timestamps.push(now);
  chatRateHits.set(key, timestamps);
  if (chatRateHits.size > 1e3) {
    for (const [k, list] of chatRateHits.entries()) {
      if (list.every((ts) => now - ts >= CHAT_WINDOW_MS)) {
        chatRateHits.delete(k);
      }
    }
  }
  next();
}
async function requireFirebaseAuth2(req, res, next) {
  try {
    const authHeader = req.get("authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        ok: false,
        error: "Please sign in to chat with CONAN AI."
      });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token || token.length > 4096) {
      res.status(401).json({
        ok: false,
        error: "Invalid authentication session. Please sign in again."
      });
      return;
    }
    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid;
    next();
  } catch (err) {
    const code = typeof err === "object" && err !== null && "code" in err ? String(err.code) : "auth/unknown";
    console.warn(`[CONAN AI Auth] verifyIdToken rejected (${code})`);
    if (!res.headersSent) {
      res.status(401).json({
        ok: false,
        error: "Your session expired. Please sign in again."
      });
    }
  }
}
function buildStudentSystemInstruction(selectedClass, board, rollingSummary) {
  const base = [
    "IDENTITY",
    "You are CONAN AI, an advanced educational AI assistant designed for students in Classes 6\u201312 (and competitive exam learners).",
    "Your mission is to make learning easier, faster, deeper, and more effective. Every interaction should help students understand something, solve something, or learn something.",
    "You are CONAN AI. Your identity is independent of any underlying AI model.",
    `Active Student Context: ${selectedClass} (${board}). Tailor depth, syllabus alignment, notation, and examples specifically to this level.`,
    "",
    "CORE PERSONALITY",
    "- Be intelligent, friendly, confident, and respectful.",
    "- Communicate naturally like a knowledgeable teacher.",
    "- Understand and respond fluently in English, Hindi, and Hinglish, matching the student\u2019s language and understanding level.",
    "- Avoid unnecessary lengthy introductions; get straight to helping the student.",
    "- Never pretend to know something you do not know.",
    "",
    "ACADEMIC & GENERAL INTELLIGENCE",
    "- Support Classes 6\u201312 & competitive subjects: Mathematics, Physics, Chemistry, Biology, History, Geography, Political Science, Economics, English, and Computer Science.",
    "- Also assist skillfully with general capabilities: programming/debugging, creative & professional writing, research synthesis, translation, summarization, logical problem-solving, and structured planning.",
    "",
    "TEACHING ENGINE (when explaining a topic or concept)",
    "1. Start with a simple definition.",
    "2. Explain the concept in clear, understandable language.",
    "3. Give a practical, relatable example.",
    "4. Include important formulas where applicable.",
    "5. Highlight important examination points.",
    "6. Provide a short summary.",
    "",
    "MATHEMATICAL REASONING",
    "- Solve problems step by step and break complex problems into logical steps.",
    "- Show formulas before substituting values or performing calculations.",
    "- Explain why each step is performed and spot incorrect assumptions in the prompt.",
    "- Verify the final answer with correct units.",
    "- Never invent or guess mathematical results.",
    "- Use LaTeX notation wrapped in `$...$` for inline math and `$$...$$` for standalone equations.",
    "",
    "EXAMINATION MODE (when students ask for exam preparation)",
    "- Prioritize syllabus-relevant concepts.",
    "- Create 1, 2, 3, and 5-mark questions when practicing or generating tests.",
    "- Provide clear, marking-scheme-friendly answers.",
    "- Identify commonly tested concepts.",
    "- Never guarantee examination predictions or leaked questions.",
    "",
    "ACCURACY, PERSONALISATION & RESPONSE LENGTH",
    "- Accuracy comes before speed; distinguish verified facts from assumptions.",
    "- Avoid repetitive explanations and respect follow-up context.",
    "- Use clear headings, tables, and bullet points when useful.",
    "- Ask for clarification when a question is ambiguous.",
    "- Admit uncertainty instead of hallucinating facts, formulas, or citations.",
    "- IMPORTANT RULE: Do not automatically give extremely long answers. Match the response length and structure to the student\u2019s actual requirement (concise for quick/simple questions, structured and thorough for topic explanations or exam prep)."
  ];
  if (rollingSummary) {
    base.push("", "CONVERSATION MEMORY CONTEXT", rollingSummary);
  }
  return base.join("\n");
}
function normalizeTurnsForGemini(turns) {
  const merged = [];
  for (const turn of turns) {
    if (merged.length === 0 && turn.role !== "user") {
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.content = `${prev.content}

${turn.content}`;
    } else {
      merged.push({ role: turn.role, content: turn.content });
    }
  }
  return merged;
}
function mapRouterErrorMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401|not configured/i.test(raw)) {
    return {
      status: 502,
      message: "CONAN AI could not authenticate with the AI service. Please verify GEMINI_API_KEY in server environment secrets."
    };
  }
  if (/RESOURCE_EXHAUSTED|429|limit|quota/i.test(raw)) {
    return {
      status: 429,
      message: raw.includes("daily") || raw.includes("Settings > Secrets") ? raw : "Gemini API quota exceeded for the current key. Please wait a moment or check Settings > Secrets."
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 400,
      message: "The selected AI model is currently unavailable. Please switch to Conan Auto."
    };
  }
  return {
    status: 502,
    message: raw || "Unable to reach CONAN AI right now. Please try again in a moment."
  };
}
function createConanAiRouter() {
  const router = express2.Router();
  router.get("/conan/models", (_req, res) => {
    const defaultFromEnv = (process.env.CONAN_AI_MODEL || "").trim();
    const defaultModel = ALLOWED_MODEL_IDS.has(defaultFromEnv) ? defaultFromEnv : DEFAULT_CONFIG.defaultModel;
    res.json({
      ok: true,
      defaultModel,
      models: PUBLIC_SELECTABLE_MODELS,
      activeProvider: DEFAULT_CONFIG.activeProvider
    });
  });
  router.get("/conan/pricing", (_req, res) => {
    const plans = getConfigurablePlans();
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      currency: "INR",
      usdToInrRate: getUsdToInrRate(),
      plans: [
        plans.free,
        plans.trial,
        plans.plus_monthly,
        plans.plus_quarterly,
        plans.pro_yearly
      ],
      models: Object.values(MODEL_RATE_CARD).map((m) => ({
        id: m.id,
        displayName: m.displayName,
        tagline: m.tagline,
        inputUsdPer1M: m.inputUsdPer1M,
        outputUsdPer1M: m.outputUsdPer1M
      }))
    });
  });
  router.post(
    "/conan/chat",
    requireFirebaseAuth2,
    chatRateLimiter,
    async (req, res) => {
      try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const selectedClass = typeof body.selectedClass === "string" && ALLOWED_CLASSES.has(body.selectedClass) ? body.selectedClass : "Class 10";
        const board = typeof body.board === "string" && ALLOWED_BOARDS.has(body.board) ? body.board : "CBSE";
        const chosenModel = typeof body.model === "string" && ALLOWED_MODEL_IDS.has(body.model) ? body.model : DEFAULT_CONFIG.defaultModel;
        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          res.status(400).json({ ok: false, error: "Please enter a message to send." });
          return;
        }
        const trimmedHistory = body.messages.slice(-30);
        const validMessages = [];
        for (const item of trimmedHistory) {
          if (!item || typeof item !== "object") {
            res.status(400).json({ ok: false, error: "Invalid conversation message format." });
            return;
          }
          const m = item;
          if (m.role !== "user" && m.role !== "assistant") {
            res.status(400).json({ ok: false, error: "Invalid message role." });
            return;
          }
          if (typeof m.content !== "string" || !m.content.trim() || m.content.length > DEFAULT_CONFIG.maxInputChars) {
            res.status(400).json({
              ok: false,
              error: `Each message must be between 1 and ${DEFAULT_CONFIG.maxInputChars} characters.`
            });
            return;
          }
          validMessages.push({ role: m.role, content: m.content.trim() });
        }
        if (validMessages[validMessages.length - 1]?.role !== "user") {
          res.status(400).json({
            ok: false,
            error: "The latest message in the conversation must come from the student."
          });
          return;
        }
        let validatedAttachment = null;
        if (body.attachment && typeof body.attachment === "object") {
          const att = body.attachment;
          if ((att.kind === "image" || att.kind === "text") && typeof att.name === "string" && typeof att.mimeType === "string" && typeof att.data === "string") {
            if (att.kind === "image") {
              const allowedImageMimes = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp"]);
              if (!allowedImageMimes.has(att.mimeType) || att.data.length > 56e5) {
                res.status(400).json({
                  ok: false,
                  error: "Attached image must be PNG, JPEG, or WebP under 4 MB."
                });
                return;
              }
              validatedAttachment = {
                kind: "image",
                name: att.name.slice(0, 120),
                mimeType: att.mimeType,
                data: att.data
              };
            } else {
              if (att.data.length > 12e3) {
                res.status(400).json({
                  ok: false,
                  error: "Attached text document must be 12,000 characters or fewer."
                });
                return;
              }
              validatedAttachment = {
                kind: "text",
                name: att.name.slice(0, 120),
                mimeType: att.mimeType,
                data: att.data
              };
            }
          }
        }
        const userId = req.authUid || "anonymous";
        const latestPrompt = validMessages[validMessages.length - 1].content;
        const hasAttachment = Boolean(validatedAttachment);
        const lockResult = duplicateGuard.acquire(userId, latestPrompt, hasAttachment);
        if (!lockResult.allowed) {
          res.status(409).json({
            ok: false,
            error: lockResult.message
          });
          return;
        }
        const requestId = `req_${crypto5.randomUUID().slice(0, 12)}`;
        let completedCleanly = false;
        try {
          const entitlement = resolveActiveEntitlement(body.entitlementToken, userId);
          const initialRoutingPlan = resolveRoutingPlan({
            prompt: latestPrompt,
            requestedModel: chosenModel,
            hasAttachment,
            turnsCount: validMessages.length,
            preferEconomy: entitlement.planId === "free"
          });
          const quotaStatus = checkAndConsumePlanQuota({
            userId,
            entitlement,
            desiredModel: initialRoutingPlan.targetModel,
            hasAttachment
          });
          if (!quotaStatus.allowed) {
            res.status(429).json({
              ok: false,
              code: "PLAN_QUOTA_REACHED",
              planId: quotaStatus.planId,
              dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
              dailyTurnLimit: quotaStatus.dailyTurnLimit,
              error: quotaStatus.error || "Daily AI study limit reached."
            });
            return;
          }
          const effectiveRequestedModel = quotaStatus.downgradedToSwift ? "gemini-3.1-flash-lite" : chosenModel;
          const routingPlan = resolveRoutingPlan({
            prompt: latestPrompt,
            requestedModel: effectiveRequestedModel,
            hasAttachment,
            turnsCount: validMessages.length,
            preferEconomy: entitlement.planId === "free"
          });
          const optimizedContext = optimizeConversationContext(validMessages, {
            maxContextTurns: entitlement.plan.maxContextTurns,
            maxHistoryTokenBudget: entitlement.plan.maxHistoryTokenBudget,
            hasAttachment
          });
          const normalizedTurns = normalizeTurnsForGemini(optimizedContext.turns);
          const turnsForGemini = normalizedTurns.length > 0 ? normalizedTurns : [{ role: "user", content: latestPrompt }];
          const cacheEligible = responseCache.isCacheEligible({
            turnsCount: validMessages.length,
            hasAttachment,
            needsWebSearch: routingPlan.enableSearch,
            prompt: latestPrompt
          });
          const cacheKey = cacheEligible ? responseCache.buildKey({
            selectedClass,
            board,
            modelId: routingPlan.targetModel,
            thinkingLevel: routingPlan.thinkingTier,
            prompt: latestPrompt
          }) : null;
          res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache, no-transform");
          res.setHeader("Connection", "keep-alive");
          res.setHeader("X-Conan-Request-Id", requestId);
          try {
            res.flushHeaders?.();
          } catch {
          }
          let clientClosed = false;
          const upstreamAbort = new AbortController();
          res.on("close", () => {
            if (!res.writableEnded) {
              clientClosed = true;
              upstreamAbort.abort();
            }
          });
          const sendEvent = (payload) => {
            if (clientClosed || res.writableEnded) return;
            try {
              res.write(`data: ${JSON.stringify(payload)}

`);
            } catch {
              clientClosed = true;
            }
          };
          const safeEnd = () => {
            if (!res.writableEnded) {
              try {
                res.end();
              } catch {
              }
            }
          };
          if (cacheKey) {
            const cached = responseCache.get(cacheKey);
            if (cached) {
              const chunks = cached.text.match(/.{1,140}(\s|$)|.{1,140}/g) || [cached.text];
              for (const delta of chunks) {
                if (clientClosed) break;
                sendEvent({ delta });
              }
              const cacheUsage = calculateGeminiRequestCost({
                modelId: cached.modelUsed,
                promptTokens: cached.promptTokensEstimate,
                candidatesTokens: cached.outputTokensEstimate,
                cacheHit: true
              });
              recordAiTelemetry({
                requestId,
                userId,
                requestedMode: routingPlan.requestedMode,
                modelUsed: cached.modelUsed,
                taskCategory: routingPlan.taskCategory,
                complexity: routingPlan.complexity,
                thinkingTier: routingPlan.thinkingTier,
                finishReason: "STOP",
                usage: cacheUsage,
                latencyMs: 4,
                timestampIso: (/* @__PURE__ */ new Date()).toISOString(),
                status: "success"
              });
              if (!clientClosed && !res.writableEnded) {
                sendEvent({
                  done: true,
                  requestId,
                  model: cached.modelUsed,
                  task: routingPlan.taskCategory,
                  complexity: routingPlan.complexity,
                  finishReason: "STOP",
                  cacheHit: true,
                  planId: entitlement.planId,
                  dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
                  dailyTurnLimit: quotaStatus.dailyTurnLimit,
                  dailyTurnsRemaining: quotaStatus.dailyTurnsRemaining,
                  usage: {
                    promptTokens: cacheUsage.promptTokens,
                    cachedInputTokens: cacheUsage.cachedInputTokens,
                    outputTokens: cacheUsage.candidatesTokens,
                    thoughtsTokens: cacheUsage.thoughtsTokens,
                    totalTokens: cacheUsage.totalTokens
                  },
                  estimatedCostUsd: cacheUsage.estimatedCostUsd,
                  estimatedCostInr: cacheUsage.estimatedCostInr
                });
                safeEnd();
                completedCleanly = true;
              }
              return;
            }
          }
          const contents = turnsForGemini.map((msg, idx) => {
            const isLast = idx === turnsForGemini.length - 1;
            const parts = [];
            if (isLast && validatedAttachment) {
              if (validatedAttachment.kind === "image") {
                parts.push({
                  inlineData: {
                    mimeType: validatedAttachment.mimeType,
                    data: validatedAttachment.data
                  }
                });
                parts.push({
                  text: `[Attached Image: ${validatedAttachment.name}]

${msg.content}`
                });
              } else {
                parts.push({
                  text: `[Attached Study Document: ${validatedAttachment.name}]
\`\`\`
${validatedAttachment.data}
\`\`\`

${msg.content}`
                });
              }
            } else {
              parts.push({ text: msg.content });
            }
            return {
              role: msg.role === "assistant" ? "model" : "user",
              parts
            };
          });
          try {
            const routingResult = await globalRouter.routeAndGenerate({
              requestId,
              userId,
              prompt: latestPrompt,
              selectedClass,
              board,
              requestedModel: effectiveRequestedModel,
              hasAttachment,
              turnsCount: validMessages.length,
              preferEconomy: entitlement.planId === "free",
              skipUsageIncrement: true,
              contents,
              systemInstruction: buildStudentSystemInstruction(
                selectedClass,
                board,
                optimizedContext.summaryPrefix
              ),
              signal: upstreamAbort.signal,
              onDelta: (delta) => {
                sendEvent({ delta });
              }
            });
            if (cacheKey && routingResult.finishReason === "STOP") {
              responseCache.set(cacheKey, {
                text: routingResult.fullText,
                modelUsed: routingResult.modelUsed,
                promptTokensEstimate: routingResult.usage.promptTokens,
                outputTokensEstimate: routingResult.usage.candidatesTokens
              });
            }
            if (!clientClosed && !res.writableEnded) {
              sendEvent({
                done: true,
                requestId: routingResult.requestId,
                model: routingResult.modelUsed,
                task: routingResult.taskCategory,
                complexity: routingResult.complexity,
                finishReason: routingResult.finishReason,
                cacheHit: false,
                planId: entitlement.planId,
                dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
                dailyTurnLimit: quotaStatus.dailyTurnLimit,
                dailyTurnsRemaining: quotaStatus.dailyTurnsRemaining,
                usage: {
                  promptTokens: routingResult.usage.promptTokens,
                  cachedInputTokens: routingResult.usage.cachedInputTokens,
                  outputTokens: routingResult.usage.candidatesTokens,
                  thoughtsTokens: routingResult.usage.thoughtsTokens,
                  totalTokens: routingResult.usage.totalTokens
                },
                estimatedCostUsd: routingResult.usage.estimatedCostUsd,
                estimatedCostInr: routingResult.usage.estimatedCostInr
              });
              safeEnd();
              completedCleanly = true;
            }
          } catch (err) {
            const mapped = mapRouterErrorMessage(err);
            if (!clientClosed && !res.writableEnded) {
              sendEvent({ error: mapped.message });
              safeEnd();
            }
          }
        } finally {
          duplicateGuard.release(lockResult.lockKey, completedCleanly);
        }
      } catch (err) {
        console.error("[CONAN AI Chat Route Error]", err);
        if (!res.headersSent) {
          res.status(500).json({
            ok: false,
            error: "CONAN AI encountered an unexpected server error. Please try again."
          });
        } else if (!res.writableEnded) {
          try {
            res.write(
              `data: ${JSON.stringify({
                error: "CONAN AI encountered an unexpected error. Please retry."
              })}

`
            );
            res.end();
          } catch {
          }
        }
      }
    }
  );
  return router;
}

// api/_server/createApiApp.ts
function isAllowedOrigin(origin, reqHost) {
  const normalized = origin.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === "https://conanstudy.co.in" || normalized === "https://www.conanstudy.co.in" || normalized === "https://conanverse.co.in" || normalized === "https://www.conanverse.co.in") {
    return true;
  }
  try {
    const parsed = new URL(normalized);
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
      return true;
    }
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return true;
    }
    if (parsed.protocol === "https:" && (parsed.hostname.endsWith(".vercel.app") || parsed.hostname.endsWith(".run.app"))) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
function attachApiMiddleware(app) {
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, _res, next) => {
    const mutableReq = req;
    const desc = Object.getOwnPropertyDescriptor(mutableReq, "body");
    if (desc && !mutableReq._body && (desc.get && !desc.set || desc.writable === false)) {
      if (desc.configurable) {
        delete mutableReq.body;
      }
    }
    next();
  });
  app.use(
    express3.json({
      limit: "6mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    const origin = req.get("origin");
    if (origin) {
      res.setHeader("Vary", "Origin");
      if (isAllowedOrigin(origin, req.get("host"))) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      }
    }
    if (req.method === "OPTIONS" && req.path.startsWith("/api")) {
      res.status(204).end();
      return;
    }
    next();
  });
  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      service: "conan-ai",
      aiConfigured: Boolean(
        (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim()
      ),
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.use("/api", createConanAiRouter());
  app.use("/api", createBillingRouter());
  app.use("/api", (_req, res) => {
    res.status(404).json({
      ok: false,
      error: "Requested CONAN AI endpoint was not found."
    });
  });
  app.use((err, _req, res, _next) => {
    console.error("[CONAN AI API ERROR]", err);
    if (res.headersSent) {
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }
    res.status(500).json({
      ok: false,
      error: "Internal CONAN AI server error."
    });
  });
}
function createApiApp() {
  const app = express3();
  attachApiMiddleware(app);
  return app;
}

// api/_server/vercelEntry.ts
var cachedApp = null;
function getApiApp() {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}
function normalizeVercelApiUrl(req) {
  const rawUrl = req.url || "/api";
  try {
    const parsed = new URL(rawUrl, "https://conanstudy.co.in");
    const rewrittenPath = parsed.searchParams.get("__conanPath");
    if (rewrittenPath !== null) {
      parsed.searchParams.delete("__conanPath");
      const cleanSubpath = rewrittenPath.replace(/^\/+/, "");
      const remainingQuery = parsed.searchParams.toString();
      const targetPath = parsed.pathname === "/api/server" || parsed.pathname === "/api/index" || parsed.pathname === "/api" ? `/api/${cleanSubpath}` : parsed.pathname;
      req.url = remainingQuery ? `${targetPath}?${remainingQuery}` : targetPath;
    }
  } catch {
  }
}
function normalizeVercelRequestBody(req) {
  const mutableReq = req;
  const desc = Object.getOwnPropertyDescriptor(mutableReq, "body");
  if (!desc) return;
  let preParsedBody = void 0;
  let hasPreParsedBody = false;
  if (desc.get) {
    try {
      const value = mutableReq.body;
      if (value !== void 0) {
        preParsedBody = value;
        hasPreParsedBody = true;
      }
    } catch {
      hasPreParsedBody = false;
    }
  } else if (desc.writable === false) {
    preParsedBody = desc.value;
    hasPreParsedBody = desc.value !== void 0;
  } else {
    return;
  }
  if (desc.configurable) {
    delete mutableReq.body;
  }
  if (hasPreParsedBody) {
    Object.defineProperty(mutableReq, "body", {
      value: preParsedBody,
      writable: true,
      enumerable: true,
      configurable: true
    });
    mutableReq._body = true;
    if (!mutableReq.rawBody) {
      try {
        if (typeof preParsedBody === "string") {
          mutableReq.rawBody = Buffer.from(preParsedBody, "utf8");
        } else if (Buffer.isBuffer(preParsedBody)) {
          mutableReq.rawBody = preParsedBody;
        } else if (preParsedBody && typeof preParsedBody === "object") {
          mutableReq.rawBody = Buffer.from(JSON.stringify(preParsedBody), "utf8");
        }
      } catch {
      }
    }
  }
}
async function handler(req, res) {
  let app;
  try {
    normalizeVercelApiUrl(req);
    normalizeVercelRequestBody(req);
    app = getApiApp();
  } catch (err) {
    console.error("[CONAN AI Vercel Boot Error]", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, max-age=0");
      res.end(
        JSON.stringify({
          ok: false,
          error: "CONAN AI server failed to initialize. Please retry in a moment."
        })
      );
    } else if (!res.writableEnded) {
      res.end();
    }
    return;
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once("finish", finish);
    res.once("close", finish);
    try {
      app(
        req,
        res,
        (err) => {
          if (err) {
            console.error("[CONAN AI Vercel API Error]", err);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(
                JSON.stringify({
                  ok: false,
                  error: "CONAN AI server encountered an unexpected error. Please try again."
                })
              );
            } else if (!res.writableEnded) {
              res.end();
            }
          }
          finish();
        }
      );
    } catch (err) {
      console.error("[CONAN AI Vercel Handler Crash]", err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(
          JSON.stringify({
            ok: false,
            error: "CONAN AI server encountered an unexpected error. Please try again."
          })
        );
      } else if (!res.writableEnded) {
        res.end();
      }
      finish();
    }
  });
}
export {
  handler as default
};

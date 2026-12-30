import { SUBSCRIPTION_CATALOG } from './subscriptionConfig.js';

function readPositiveNumberEnv(name, fallback, min = 0.01, max = 1_000_000) {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function readPositiveIntEnv(name, fallback, min = 1, max = 1_000_000) {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const parsed = Math.floor(Number(raw));
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

export function getUsdToInrRate() {
  return readPositiveNumberEnv('USD_TO_INR_RATE', 85.5, 50, 200);
}

export function getBillingSupportEmail() {
  return (process.env.CONAN_BILLING_SUPPORT_EMAIL || 'support@conanstudy.co.in').trim();
}

export const MODEL_RATE_CARD = {
  'gemini-3.5-flash-lite': {
    id: 'gemini-3.5-flash-lite',
    displayName: 'CONAN Flash',
    tagline: 'Instant, crisp answers for quick questions, drafts & rapid revision',
    inputUsdPer1M: 0.0,
    cachedInputUsdPer1M: 0.0,
    outputUsdPer1M: 0.0,
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultMaxOutputTokens: 2048,
  },
  'gemini-3.1-flash-lite': {
    id: 'gemini-3.1-flash-lite',
    displayName: 'CONAN Flash (Legacy Alias)',
    tagline: 'Legacy alias mapped to CONAN Flash',
    inputUsdPer1M: 0.25,
    cachedInputUsdPer1M: 0.025,
    outputUsdPer1M: 1.5,
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultMaxOutputTokens: 4096,
  },
  'gemini-helium': {
    id: 'gemini-helium',
    displayName: 'CONAN Smart',
    tagline: 'Balanced everyday reasoning, tutoring & creative scripting',
    inputUsdPer1M: 0.0,
    cachedInputUsdPer1M: 0.0,
    outputUsdPer1M: 0.0,
    supportedThinkingLevels: ['low', 'medium', 'high'],
    defaultMaxOutputTokens: 4096,
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    displayName: 'CONAN Pro',
    tagline: 'Deep professional reasoning for coding, Maths, Science, research & vision',
    inputUsdPer1M: 0.0,
    cachedInputUsdPer1M: 0.0,
    outputUsdPer1M: 0.0,
    supportedThinkingLevels: ['low', 'medium', 'high'],
    defaultMaxOutputTokens: 8192,
  },
};

export const PUBLIC_SELECTABLE_MODELS = [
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

export function calculateGeminiRequestCost(params) {
  const rate = MODEL_RATE_CARD[params.modelId] || MODEL_RATE_CARD['gemini-4-hydrogen'];
  const fx = params.usdToInrRate ?? getUsdToInrRate();

  const promptTokens = Math.max(0, Math.round(params.promptTokens || 0));
  const cachedInputTokens = Math.min(
    promptTokens,
    Math.max(0, Math.round(params.cachedInputTokens || 0)),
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
      estimatedCostInr: 0,
    };
  }

  const inputUsd = (uncachedInputTokens / 1_000_000) * rate.inputUsdPer1M;
  const cachedUsd = (cachedInputTokens / 1_000_000) * rate.cachedInputUsdPer1M;
  const outputUsd = (billableOutputTokens / 1_000_000) * rate.outputUsdPer1M;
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
    estimatedCostInr,
  };
}

export function getConfigurablePlans() {
  const trialDays = readPositiveIntEnv('CONAN_TRIAL_DAYS', 7, 1, 30);

  const freeDailyTurns = readPositiveIntEnv('CONAN_FREE_DAILY_TURNS', 8, 3, 100);
  const trialDailyTurns = readPositiveIntEnv('CONAN_TRIAL_DAILY_TURNS', 15, 5, 100);

  const sDaily = SUBSCRIPTION_CATALOG.daily_pass;
  const sWeekly = SUBSCRIPTION_CATALOG.weekly_pass;
  const sMonthly = SUBSCRIPTION_CATALOG.monthly_plus;
  const sQuarterly = SUBSCRIPTION_CATALOG.quarterly_pro;
  const sAnnual = SUBSCRIPTION_CATALOG.annual_unlimited;

  const plusMonthlyPriceInr = readPositiveIntEnv('CONAN_PLUS_MONTHLY_INR', 49, 10, 4999);
  const plusQuarterlyPriceInr = readPositiveIntEnv('CONAN_PLUS_QUARTERLY_INR', 149, 10, 9999);
  const proYearlyPriceInr = readPositiveIntEnv('CONAN_PRO_YEARLY_INR', 599, 50, 49999);

  const withVideoMeta = (spec, extra) => ({
    ...extra,
    pricePaise: spec.pricePaise,
    durationHours: spec.durationHours,
    durationDays: spec.durationDays,
    durationLabel: spec.durationLabel,
    highQualityVideosPerDay: spec.highQualityVideosPerDay,
    lowQualityVideosPerDay: spec.lowQualityVideosPerDay,
    lifetimeFreeVideos: spec.lifetimeFreeVideos,
    isVideoUnlimited: spec.isVideoUnlimited,
    dailyStars: spec.dailyStars,
    priorityRendering: spec.priorityRendering,
    premiumAiAccess: spec.premiumAiAccess,
    premiumExplainerAccess: spec.premiumExplainerAccess,
    recommended: Boolean(spec.recommended),
    isLegacy: Boolean(spec.isLegacy),
    videoSummaryLabel: spec.videoSummaryLabel,
  });

  return {
    free: withVideoMeta(SUBSCRIPTION_CATALOG.free, {
      id: 'free',
      name: 'Free Starter',
      shortName: 'Free',
      badge: 'Free Forever',
      billingLabel: '₹0 / forever',
      priceInr: 0,
      dailyTurnLimit: freeDailyTurns,
      dailyCoreTurnLimit: 2,
      periodTurnLimit: null,
      maxContextTurns: 6,
      maxHistoryTokenBudget: 2200,
      attachmentsAllowed: true,
      visualNotesImageAllowed: false,
      priorityRouting: false,
      isPaidPlan: false,
      highlights: [
        `${freeDailyTurns} AI study turns per day`,
        '3 lifetime free Explainer Studio MP4 videos',
        'Upload textbook & homework photos within daily turns',
        'Classes 6–12 CBSE, ICSE & State Board support',
      ],
      fairUseNotice: `Capped at ${freeDailyTurns} turns/day and 3 lifetime free videos.`,
    }),
    trial: withVideoMeta(SUBSCRIPTION_CATALOG.trial, {
      id: 'trial',
      name: `${trialDays}-Day Pro Trial`,
      shortName: 'Free Trial',
      badge: 'Opt-In Trial',
      billingLabel: `₹0 for ${trialDays} days`,
      priceInr: 0,
      dailyTurnLimit: trialDailyTurns,
      dailyCoreTurnLimit: 8,
      periodTurnLimit: 90,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3600,
      attachmentsAllowed: true,
      visualNotesImageAllowed: false,
      priorityRouting: true,
      isPaidPlan: false,
      highlights: [
        `${trialDailyTurns} AI study turns/day (90 turns across ${trialDays} days)`,
        'Full Conan Auto + Conan Core reasoning & image uploads',
        'Automatically returns to Free Starter — zero auto-charge',
      ],
      fairUseNotice: `Requires explicit opt-in. Automatically reverts to Free Starter after ${trialDays} days with no billing.`,
    }),

    // --- 5 OFFICIAL MONETIZATION PLANS (Single Source of Truth) ---
    daily_pass: withVideoMeta(sDaily, {
      id: sDaily.id,
      name: sDaily.name,
      shortName: sDaily.shortName,
      badge: sDaily.badge,
      billingLabel: sDaily.billingLabel,
      priceInr: sDaily.priceInr,
      dailyTurnLimit: 20,
      dailyCoreTurnLimit: 6,
      periodTurnLimit: 20,
      maxContextTurns: 8,
      maxHistoryTokenBudget: 3000,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: false,
      isPaidPlan: true,
      highlights: [
        '3 High-Quality (1080p) videos / 24h window',
        '2 Low-Quality (480p Fast) videos / 24h window',
        '5 total videos per 24-hour entitlement day',
        'Standard AI access & premium explainer features',
        'No daily login star reward · Zero auto-debit',
      ],
      fairUseNotice: sDaily.fairUseNotice,
    }),
    weekly_pass: withVideoMeta(sWeekly, {
      id: sWeekly.id,
      name: sWeekly.name,
      shortName: sWeekly.shortName,
      badge: sWeekly.badge,
      billingLabel: sWeekly.billingLabel,
      priceInr: sWeekly.priceInr,
      dailyTurnLimit: 30,
      dailyCoreTurnLimit: 10,
      periodTurnLimit: 210,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3600,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        '5 High-Quality (1080p) videos per entitlement day',
        '2 Low-Quality (480p Fast) videos per entitlement day',
        '7 total videos/day (resets every 24h from activation)',
        'Standard premium AI access for 7 days (168 hours)',
        'No daily login star reward · Zero auto-debit',
      ],
      fairUseNotice: sWeekly.fairUseNotice,
    }),
    monthly_plus: withVideoMeta(sMonthly, {
      id: sMonthly.id,
      name: sMonthly.name,
      shortName: sMonthly.shortName,
      badge: sMonthly.badge,
      billingLabel: sMonthly.billingLabel,
      priceInr: sMonthly.priceInr,
      dailyTurnLimit: 45,
      dailyCoreTurnLimit: 18,
      periodTurnLimit: 1350,
      maxContextTurns: 12,
      maxHistoryTokenBudget: 4400,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        '7 High-Quality (1080p) videos per entitlement day',
        '5 Low-Quality (480p Fast) videos per entitlement day',
        '12 total videos/day + Premium Explainer Studio access',
        '5 free stars every eligible daily login (IST)',
        'Premium AI access for 30 days · Zero auto-debit',
      ],
      fairUseNotice: sMonthly.fairUseNotice,
    }),
    quarterly_pro: withVideoMeta(sQuarterly, {
      id: sQuarterly.id,
      name: sQuarterly.name,
      shortName: sQuarterly.shortName,
      badge: sQuarterly.badge,
      billingLabel: sQuarterly.billingLabel,
      priceInr: sQuarterly.priceInr,
      dailyTurnLimit: 80,
      dailyCoreTurnLimit: 35,
      periodTurnLimit: 7200,
      maxContextTurns: 14,
      maxHistoryTokenBudget: 5200,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        'UNLIMITED videos — Fair-Use Safeguards Apply',
        'Premium animation engines & priority rendering',
        '5 free stars every eligible daily login (IST)',
        'Premium AI access for 90 days',
        'Concurrent limit (2) + queue pacing · Zero auto-debit',
      ],
      fairUseNotice: sQuarterly.fairUseNotice,
    }),
    annual_unlimited: withVideoMeta(sAnnual, {
      id: sAnnual.id,
      name: sAnnual.name,
      shortName: sAnnual.shortName,
      badge: sAnnual.badge,
      billingLabel: sAnnual.billingLabel,
      priceInr: sAnnual.priceInr,
      dailyTurnLimit: 120,
      dailyCoreTurnLimit: 60,
      periodTurnLimit: 43800,
      maxContextTurns: 16,
      maxHistoryTokenBudget: 6000,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        'UNLIMITED videos — Fair-Use Safeguards Apply',
        'All premium animation engines & priority rendering',
        '5 free stars every eligible daily login (IST)',
        'Highest-tier Premium AI access for 365 days',
        'Concurrent limit (2) + queue pacing · Zero auto-debit',
      ],
      fairUseNotice: sAnnual.fairUseNotice,
    }),

    // --- LEGACY PLANS (Preserved for existing paying users) ---
    plus_monthly: withVideoMeta(SUBSCRIPTION_CATALOG.plus_monthly, {
      id: 'plus_monthly',
      name: 'Conan Plus (Legacy 28 Days)',
      shortName: 'Plus (Legacy)',
      badge: 'Legacy Pass',
      billingLabel: `₹${plusMonthlyPriceInr} / 28 Days`,
      priceInr: plusMonthlyPriceInr,
      dailyTurnLimit: readPositiveIntEnv('CONAN_PLUS_MONTHLY_DAILY_TURNS', 25, 10, 300),
      dailyCoreTurnLimit: 10,
      periodTurnLimit: readPositiveIntEnv('CONAN_PLUS_MONTHLY_PERIOD_TURNS', 280, 50, 5000),
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: ['Legacy 28-day pass preserved in full until expiry.'],
      fairUseNotice: SUBSCRIPTION_CATALOG.plus_monthly.fairUseNotice,
    }),
    plus_quarterly: withVideoMeta(SUBSCRIPTION_CATALOG.plus_quarterly, {
      id: 'plus_quarterly',
      name: 'Conan Plus 3-Month (Legacy)',
      shortName: 'Plus 3M (Legacy)',
      badge: 'Legacy Pass',
      billingLabel: `₹${plusQuarterlyPriceInr} / 3 Months`,
      priceInr: plusQuarterlyPriceInr,
      dailyTurnLimit: readPositiveIntEnv('CONAN_PLUS_QUARTERLY_DAILY_TURNS', 20, 10, 300),
      dailyCoreTurnLimit: 8,
      periodTurnLimit: readPositiveIntEnv('CONAN_PLUS_QUARTERLY_PERIOD_TURNS', 450, 90, 10000),
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: ['Legacy 90-day pass preserved in full until expiry.'],
      fairUseNotice: SUBSCRIPTION_CATALOG.plus_quarterly.fairUseNotice,
    }),
    pro_yearly: withVideoMeta(SUBSCRIPTION_CATALOG.pro_yearly, {
      id: 'pro_yearly',
      name: 'Conan Pro Annual (Legacy)',
      shortName: 'Pro Annual (Legacy)',
      badge: 'Legacy Pro',
      billingLabel: `₹${proYearlyPriceInr} / 1 Year`,
      priceInr: proYearlyPriceInr,
      dailyTurnLimit: readPositiveIntEnv('CONAN_PRO_YEARLY_DAILY_TURNS', 45, 15, 500),
      dailyCoreTurnLimit: 25,
      periodTurnLimit: readPositiveIntEnv('CONAN_PRO_YEARLY_PERIOD_TURNS', 3200, 300, 50000),
      maxContextTurns: 14,
      maxHistoryTokenBudget: 5200,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: ['Legacy Pro Annual pass preserved in full until expiry.'],
      fairUseNotice: SUBSCRIPTION_CATALOG.pro_yearly.fairUseNotice,
    }),
  };
}

export function getPlanConfig(planId) {
  const plans = getConfigurablePlans();
  if (planId in plans) {
    return plans[planId];
  }
  return plans.free;
}

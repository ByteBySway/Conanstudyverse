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
  'gemini-3.1-flash-lite': {
    id: 'gemini-3.1-flash-lite',
    displayName: 'CONAN Swift',
    tagline: 'Instant, crisp answers for quick questions, drafts & rapid revision',
    inputUsdPer1M: 0.25,
    cachedInputUsdPer1M: 0.025,
    outputUsdPer1M: 1.5,
    supportedThinkingLevels: ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'],
    defaultMaxOutputTokens: 4096,
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    displayName: 'CONAN Core',
    tagline: 'Deep professional reasoning for coding, Maths, Science, strategy & architecture',
    inputUsdPer1M: 0.75,
    cachedInputUsdPer1M: 0.075,
    outputUsdPer1M: 3.75,
    supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
    defaultMaxOutputTokens: 8192,
  },
};

export const PUBLIC_SELECTABLE_MODELS = [
  {
    id: 'conan-auto',
    label: 'CONAN Auto',
    tagline: 'Best balance: automatically picks fast Swift or deep Core for every prompt',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'CONAN Core',
    tagline: 'Deep reasoning for coding, complex Maths, Science, strategy & board prep',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'CONAN Swift',
    tagline: 'Fast everyday answers, sharp writing, summaries & quick revision',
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

  const plusMonthlyPriceInr = readPositiveIntEnv('CONAN_PLUS_MONTHLY_INR', 49, 10, 4999);
  const plusQuarterlyPriceInr = readPositiveIntEnv('CONAN_PLUS_QUARTERLY_INR', 149, 10, 9999);
  const proYearlyPriceInr = readPositiveIntEnv('CONAN_PRO_YEARLY_INR', 599, 50, 49999);

  const plusMonthlyDailyTurns = readPositiveIntEnv('CONAN_PLUS_MONTHLY_DAILY_TURNS', 25, 10, 300);
  const plusMonthlyPeriodTurns = readPositiveIntEnv('CONAN_PLUS_MONTHLY_PERIOD_TURNS', 280, 50, 5000);

  const plusQuarterlyDailyTurns = readPositiveIntEnv('CONAN_PLUS_QUARTERLY_DAILY_TURNS', 20, 10, 300);
  const plusQuarterlyPeriodTurns = readPositiveIntEnv('CONAN_PLUS_QUARTERLY_PERIOD_TURNS', 450, 90, 10000);

  const proYearlyDailyTurns = readPositiveIntEnv('CONAN_PRO_YEARLY_DAILY_TURNS', 45, 15, 500);
  const proYearlyPeriodTurns = readPositiveIntEnv('CONAN_PRO_YEARLY_PERIOD_TURNS', 3200, 300, 50000);

  return {
    free: {
      id: 'free',
      name: 'Free Starter',
      shortName: 'Free',
      badge: 'Free Forever',
      billingLabel: '₹0 / forever',
      priceInr: 0,
      durationDays: null,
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
        'Conan Swift instant explanations + 2 Conan Core deep turns/day',
        'Upload textbook & homework photos within your daily turns',
        'Classes 6–12 CBSE, ICSE & State Board support',
        'No Google Pay, PhonePe or card required',
      ],
      fairUseNotice: `Capped at ${freeDailyTurns} turns/day to keep CONAN AI free for every student.`,
    },
    trial: {
      id: 'trial',
      name: `${trialDays}-Day Pro Trial`,
      shortName: 'Free Trial',
      badge: 'Opt-In Trial',
      billingLabel: `₹0 for ${trialDays} days`,
      priceInr: 0,
      durationDays: trialDays,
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
        `${trialDailyTurns} AI study turns/day (90 turns total across ${trialDays} days)`,
        'Full Conan Auto + Conan Core reasoning & image/notes uploads',
        'Live trial countdown with expiry notification',
        'Automatically returns to Free Starter — zero auto-charge',
      ],
      fairUseNotice: `Requires explicit opt-in. Automatically reverts to Free Starter after ${trialDays} days with no billing.`,
    },
    plus_monthly: {
      id: 'plus_monthly',
      name: 'Conan Plus (28 Days)',
      shortName: 'Plus (28 Days)',
      badge: 'Starter Pass',
      billingLabel: `₹${plusMonthlyPriceInr} / 28 Days`,
      priceInr: plusMonthlyPriceInr,
      durationDays: 28,
      dailyTurnLimit: plusMonthlyDailyTurns,
      dailyCoreTurnLimit: 10,
      periodTurnLimit: plusMonthlyPeriodTurns,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${plusMonthlyDailyTurns} AI study turns/day (${plusMonthlyPeriodTurns} turns across 28 days)`,
        'Premium HD Visual Notes-on-Image (Notebook, Mind-Map & Cheat-Sheet PNGs)',
        'Conan Auto smart routing with up to 10 Conan Core turns/day',
        'Upload textbook photos, handwritten sums & study notes',
        'Direct Google Pay or PhonePe UPI payment — zero auto-debit',
      ],
      fairUseNotice: `Transparent fair-use cap: ${plusMonthlyDailyTurns} turns/day and ${plusMonthlyPeriodTurns} turns across 28 days.`,
    },
    plus_quarterly: {
      id: 'plus_quarterly',
      name: 'Conan Plus 3-Month Pack',
      shortName: 'Plus (3 Months)',
      badge: '3-Month Term Pack',
      billingLabel: `₹${plusQuarterlyPriceInr} / 3 Months`,
      priceInr: plusQuarterlyPriceInr,
      durationDays: 90,
      dailyTurnLimit: plusQuarterlyDailyTurns,
      dailyCoreTurnLimit: 8,
      periodTurnLimit: plusQuarterlyPeriodTurns,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${plusQuarterlyDailyTurns} AI study turns/day (${plusQuarterlyPeriodTurns} turns across 90 days)`,
        'Premium HD Visual Notes-on-Image (Notebook, Mind-Map & Cheat-Sheet PNGs)',
        'Full 90-day term coverage with Conan Auto + Core reasoning',
        'Full image & study notes attachment analysis',
        'Single Google Pay / PhonePe UPI payment — no auto-debit',
      ],
      fairUseNotice: `Transparent fair-use cap: ${plusQuarterlyDailyTurns} turns/day and ${plusQuarterlyPeriodTurns} turns per 90-day pack.`,
    },
    pro_yearly: {
      id: 'pro_yearly',
      name: 'Conan Pro Annual',
      shortName: 'Pro (1 Year)',
      badge: 'Full Board Year Pass',
      billingLabel: `₹${proYearlyPriceInr} / 1 Year`,
      priceInr: proYearlyPriceInr,
      durationDays: 365,
      dailyTurnLimit: proYearlyDailyTurns,
      dailyCoreTurnLimit: 25,
      periodTurnLimit: proYearlyPeriodTurns,
      maxContextTurns: 14,
      maxHistoryTokenBudget: 5200,
      attachmentsAllowed: true,
      visualNotesImageAllowed: true,
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${proYearlyDailyTurns} AI study turns/day (${proYearlyPeriodTurns} turns/year fair-use)`,
        'Premium HD Visual Notes-on-Image (Notebook, Mind-Map & Cheat-Sheet PNGs)',
        'Priority Conan Core reasoning (up to 25 deep turns/day)',
        'Expanded conversation memory & 1, 2, 3, 5-mark board exam prep',
        'Full 365-day access via Google Pay / PhonePe UPI',
      ],
      fairUseNotice: `Transparent fair-use cap: ${proYearlyDailyTurns} turns/day and ${proYearlyPeriodTurns} turns/year.`,
    },
  };
}

export function getPlanConfig(planId) {
  const plans = getConfigurablePlans();
  if (planId in plans) {
    return plans[planId];
  }
  return plans.free;
}

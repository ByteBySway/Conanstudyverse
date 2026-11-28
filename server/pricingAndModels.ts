export type ConanSelectableModelId =
  | 'conan-auto'
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite';

export type GeminiExecutionModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export type ConanThinkingTier = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';

export type PlanTierId =
  | 'free'
  | 'trial'
  | 'plus_monthly'
  | 'plus_quarterly'
  | 'pro_yearly';

export interface ModelRateCardEntry {
  id: GeminiExecutionModelId;
  displayName: string;
  tagline: string;
  inputUsdPer1M: number;
  cachedInputUsdPer1M: number;
  outputUsdPer1M: number;
  supportedThinkingLevels: ConanThinkingTier[];
  defaultMaxOutputTokens: number;
}

export interface ConanModelOptionDto {
  id: ConanSelectableModelId;
  label: string;
  tagline: string;
}

export interface SubscriptionPlanConfig {
  id: PlanTierId;
  name: string;
  shortName: string;
  badge: string;
  billingLabel: string;
  priceInr: number;
  durationDays: number | null;
  dailyTurnLimit: number;
  dailyCoreTurnLimit: number;
  periodTurnLimit: number | null;
  maxContextTurns: number;
  maxHistoryTokenBudget: number;
  attachmentsAllowed: boolean;
  priorityRouting: boolean;
  isPaidPlan: boolean;
  highlights: string[];
  fairUseNotice: string;
}

export interface UsageCostBreakdown {
  modelId: GeminiExecutionModelId;
  promptTokens: number;
  cachedInputTokens: number;
  candidatesTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  cacheHit: boolean;
  estimatedCostUsd: number;
  estimatedCostInr: number;
}

function readPositiveNumberEnv(name: string, fallback: number, min = 0.01, max = 1_000_000): number {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function readPositiveIntEnv(name: string, fallback: number, min = 1, max = 1_000_000): number {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const parsed = Math.floor(Number(raw));
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

export function getUsdToInrRate(): number {
  return readPositiveNumberEnv('USD_TO_INR_RATE', 85.5, 50, 200);
}

export function getBillingSupportEmail(): string {
  return (process.env.CONAN_BILLING_SUPPORT_EMAIL || 'support@conanstudy.co.in').trim();
}

export const MODEL_RATE_CARD: Record<GeminiExecutionModelId, ModelRateCardEntry> = {
  'gemini-3.1-flash-lite': {
    id: 'gemini-3.1-flash-lite',
    displayName: 'Conan Swift',
    tagline: 'Low-latency answers for quick doubts and rapid revision',
    inputUsdPer1M: 0.25,
    cachedInputUsdPer1M: 0.025,
    outputUsdPer1M: 1.5,
    supportedThinkingLevels: ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'],
    defaultMaxOutputTokens: 4096,
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    displayName: 'Conan Core',
    tagline: 'Deep reasoning for step-by-step Maths, Science, coding & board prep',
    inputUsdPer1M: 0.75,
    cachedInputUsdPer1M: 0.075,
    outputUsdPer1M: 3.75,
    supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
    defaultMaxOutputTokens: 8192,
  },
};

export const PUBLIC_SELECTABLE_MODELS: ConanModelOptionDto[] = [
  {
    id: 'conan-auto',
    label: 'Conan Auto',
    tagline: 'Smart routing: Swift for quick doubts, Core for Maths, Science & exam prep',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Conan Core',
    tagline: 'Balanced deep reasoning for step-by-step Maths, Science & NCERT clarity',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Conan Swift',
    tagline: 'Fast responses for quick definitions, flashcards & rapid revision',
  },
];

export function calculateGeminiRequestCost(params: {
  modelId: GeminiExecutionModelId;
  promptTokens: number;
  cachedInputTokens?: number;
  candidatesTokens: number;
  thoughtsTokens?: number;
  cacheHit?: boolean;
  usdToInrRate?: number;
}): UsageCostBreakdown {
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

export function getConfigurablePlans(): Record<PlanTierId, SubscriptionPlanConfig> {
  const trialDays = readPositiveIntEnv('CONAN_TRIAL_DAYS', 7, 1, 30);

  const freeDailyTurns = readPositiveIntEnv('CONAN_FREE_DAILY_TURNS', 8, 3, 100);
  const trialDailyTurns = readPositiveIntEnv('CONAN_TRIAL_DAILY_TURNS', 15, 5, 100);

  const plusMonthlyPriceInr = readPositiveIntEnv('CONAN_PLUS_MONTHLY_INR', 50, 10, 4999);
  const plusQuarterlyPriceInr = readPositiveIntEnv('CONAN_PLUS_QUARTERLY_INR', 75, 10, 9999);
  const proYearlyPriceInr = readPositiveIntEnv('CONAN_PRO_YEARLY_INR', 500, 50, 49999);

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
      attachmentsAllowed: false,
      priorityRouting: false,
      isPaidPlan: false,
      highlights: [
        `${freeDailyTurns} AI study turns per day`,
        'Conan Swift instant explanations + 2 Conan Core deep turns/day',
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
      name: 'Conan Plus Monthly',
      shortName: 'Plus (1 Month)',
      badge: 'Starter Pass',
      billingLabel: `₹${plusMonthlyPriceInr} / 1 Month`,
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
        'Conan Auto smart routing with up to 10 Conan Core turns/day',
        'Upload textbook photos, handwritten sums & study notes',
        'Pay securely via Google Pay or PhonePe UPI QR',
      ],
      fairUseNotice: `Transparent fair-use cap: ${plusMonthlyDailyTurns} turns/day and ${plusMonthlyPeriodTurns} turns/30 days.`,
    },
    plus_quarterly: {
      id: 'plus_quarterly',
      name: 'Conan Plus 3-Month Pack',
      shortName: 'Plus (3 Months)',
      badge: 'Best Value · Save 50%',
      billingLabel: `₹${plusQuarterlyPriceInr} / 3 Months`,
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
        'Just ₹25/month effective with Conan Auto + Core reasoning',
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
      priorityRouting: true,
      isPaidPlan: true,
      highlights: [
        `${proYearlyDailyTurns} AI study turns/day (${proYearlyPeriodTurns} turns/year fair-use)`,
        'Priority Conan Core reasoning (up to 25 deep turns/day)',
        'Expanded conversation memory & 1, 2, 3, 5-mark board exam prep',
        'Full 365-day access via Google Pay / PhonePe UPI',
      ],
      fairUseNotice: `Transparent fair-use cap: ${proYearlyDailyTurns} turns/day and ${proYearlyPeriodTurns} turns/year.`,
    },
  };
}

export function getPlanConfig(planId: string): SubscriptionPlanConfig {
  const plans = getConfigurablePlans();
  if (planId in plans) {
    return plans[planId as PlanTierId];
  }
  return plans.free;
}

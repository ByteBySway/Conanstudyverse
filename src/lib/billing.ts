import type { ConanPlanOption } from '../types/conan';

export const GOOGLE_PAY_QR_IMAGE_PATH = '/assets/aistudio/GooglePay_QR_6c925680.png';
export const MERCHANT_GOOGLE_PAY_UPI_ID = 'mallickhimanshusekhar1@okaxis';
export const MERCHANT_DISPLAY_NAME = 'CONAN AI';

export type SubscriptionTierFamily = 'Conan Plus' | 'Conan Pro' | 'Daily Pass' | 'Weekly Pass' | 'Unlimited';
export type ConanPaidPlanId =
  | 'daily_pass'
  | 'weekly_pass'
  | 'monthly_plus'
  | 'quarterly_pro'
  | 'annual_unlimited'
  | 'plus_monthly'
  | 'plus_quarterly'
  | 'pro_yearly';

export interface DailyUsageQuota {
  totalTurnsPerDay: number;
  deepReasoningTurnsPerDay: number;
  periodFairUseTurns: number;
  attachmentsAllowed: boolean;
  maxContextTurns: number;
  maxHistoryTokenBudget: number;
}

export interface SubscriptionDuration {
  days: number;
  label: string;
  billingCycle: 'monthly' | 'quarterly' | 'yearly';
}

export interface ConanBillingPlanBase {
  id: ConanPaidPlanId;
  tierFamily: SubscriptionTierFamily;
  name: string;
  shortName: string;
  badge: string;
  priceInr: number;
  currency: 'INR';
  duration: SubscriptionDuration;
  dailyQuota: DailyUsageQuota;
  priorityRouting: boolean;
  highlights: string[];
  fairUseNotice: string;
  merchantUpiId: string;
  googlePayQrImagePath: string;
}

export interface ConanPlusPlan extends ConanBillingPlanBase {
  tierFamily: 'Conan Plus';
  id: 'plus_monthly' | 'plus_quarterly';
  monthlyEffectiveInr: number;
}

export interface ConanProPlan extends ConanBillingPlanBase {
  tierFamily: 'Conan Pro';
  id: 'pro_yearly';
  includesBoardExamPrep: boolean;
}

export type ConanPaidPlan = ConanPlusPlan | ConanProPlan;

export interface SecureBillingPlansPayload {
  ok: true;
  source: 'secure-backend-simulation';
  fetchedAtIso: string;
  currency: 'INR';
  merchantUpiId: string;
  googlePayQrImagePath: string;
  plans: ConanPaidPlan[];
}

const SECURE_BACKEND_PLAN_CATALOG: readonly ConanPaidPlan[] = [
  {
    id: 'plus_monthly',
    tierFamily: 'Conan Plus',
    name: 'Conan Plus (28 Days)',
    shortName: 'Plus (28 Days)',
    badge: 'Starter Pass',
    priceInr: 49,
    monthlyEffectiveInr: 49,
    currency: 'INR',
    duration: {
      days: 28,
      label: '28 Days',
      billingCycle: 'monthly',
    },
    dailyQuota: {
      totalTurnsPerDay: 25,
      deepReasoningTurnsPerDay: 10,
      periodFairUseTurns: 280,
      attachmentsAllowed: true,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
    },
    priorityRouting: true,
    highlights: [
      '25 AI study turns/day (280 turns across 28 days)',
      'Conan Auto smart routing with up to 10 Conan Core turns/day',
      'Upload textbook photos, handwritten sums & study notes',
      'Direct Google Pay or PhonePe UPI payment — zero auto-debit',
    ],
    fairUseNotice: 'Transparent fair-use cap: 25 turns/day and 280 turns across 28 days.',
    merchantUpiId: MERCHANT_GOOGLE_PAY_UPI_ID,
    googlePayQrImagePath: GOOGLE_PAY_QR_IMAGE_PATH,
  },
  {
    id: 'plus_quarterly',
    tierFamily: 'Conan Plus',
    name: 'Conan Plus 3-Month Pack',
    shortName: 'Plus (3 Months)',
    badge: '3-Month Term Pack',
    priceInr: 149,
    monthlyEffectiveInr: 50,
    currency: 'INR',
    duration: {
      days: 90,
      label: '3 Months (90 Days)',
      billingCycle: 'quarterly',
    },
    dailyQuota: {
      totalTurnsPerDay: 20,
      deepReasoningTurnsPerDay: 8,
      periodFairUseTurns: 450,
      attachmentsAllowed: true,
      maxContextTurns: 10,
      maxHistoryTokenBudget: 3800,
    },
    priorityRouting: true,
    highlights: [
      '20 AI study turns/day (450 turns across 90 days)',
      'Full 90-day term coverage with Conan Auto + Core reasoning',
      'Full image & study notes attachment analysis',
      'Single Google Pay / UPI payment — zero auto-debit',
    ],
    fairUseNotice: 'Transparent fair-use cap: 20 turns/day and 450 turns per 90-day pack.',
    merchantUpiId: MERCHANT_GOOGLE_PAY_UPI_ID,
    googlePayQrImagePath: GOOGLE_PAY_QR_IMAGE_PATH,
  },
  {
    id: 'pro_yearly',
    tierFamily: 'Conan Pro',
    name: 'Conan Pro Annual',
    shortName: 'Pro (1 Year)',
    badge: 'Full Board Year Pass',
    priceInr: 599,
    currency: 'INR',
    duration: {
      days: 365,
      label: '1 Year (365 Days)',
      billingCycle: 'yearly',
    },
    dailyQuota: {
      totalTurnsPerDay: 45,
      deepReasoningTurnsPerDay: 25,
      periodFairUseTurns: 3200,
      attachmentsAllowed: true,
      maxContextTurns: 14,
      maxHistoryTokenBudget: 5200,
    },
    priorityRouting: true,
    includesBoardExamPrep: true,
    highlights: [
      '45 AI study turns/day (3,200 turns/year fair-use)',
      'Priority Conan Core reasoning (up to 25 deep turns/day)',
      'Expanded conversation memory & 1, 2, 3, 5-mark board exam prep',
      'Full 365-day access via one Google Pay / UPI checkout',
    ],
    fairUseNotice: 'Transparent fair-use cap: 45 turns/day and 3,200 turns/year.',
    merchantUpiId: MERCHANT_GOOGLE_PAY_UPI_ID,
    googlePayQrImagePath: GOOGLE_PAY_QR_IMAGE_PATH,
  },
];

function clonePaidPlan(plan: ConanPaidPlan): ConanPaidPlan {
  if (plan.tierFamily === 'Conan Plus') {
    return {
      ...plan,
      duration: { ...plan.duration },
      dailyQuota: { ...plan.dailyQuota },
      highlights: [...plan.highlights],
    };
  }
  return {
    ...plan,
    duration: { ...plan.duration },
    dailyQuota: { ...plan.dailyQuota },
    highlights: [...plan.highlights],
  };
}

export function toConanPlanOption(plan: ConanPaidPlan): ConanPlanOption {
  const billingLabel =
    plan.duration.billingCycle === 'yearly'
      ? `₹${plan.priceInr} / 1 Year`
      : plan.duration.billingCycle === 'quarterly'
        ? `₹${plan.priceInr} / 3 Months`
        : `₹${plan.priceInr} / ${plan.duration.days} Days`;

  return {
    id: plan.id,
    name: plan.name,
    shortName: plan.shortName,
    badge: plan.badge,
    billingLabel,
    priceInr: plan.priceInr,
    durationDays: plan.duration.days,
    dailyTurnLimit: plan.dailyQuota.totalTurnsPerDay,
    dailyCoreTurnLimit: plan.dailyQuota.deepReasoningTurnsPerDay,
    periodTurnLimit: plan.dailyQuota.periodFairUseTurns,
    maxContextTurns: plan.dailyQuota.maxContextTurns,
    maxHistoryTokenBudget: plan.dailyQuota.maxHistoryTokenBudget,
    attachmentsAllowed: plan.dailyQuota.attachmentsAllowed,
    priorityRouting: plan.priorityRouting,
    isPaidPlan: true,
    highlights: [...plan.highlights],
    fairUseNotice: plan.fairUseNotice,
  };
}

function buildUpiQueryParams(
  plan: { priceInr: number; shortName: string; merchantUpiId?: string },
  overrideUpiId?: string,
  orderRef?: string,
): string {
  const safeOrderRef = (orderRef || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const query: Record<string, string> = {
    pa: (overrideUpiId || plan.merchantUpiId || MERCHANT_GOOGLE_PAY_UPI_ID).trim(),
    pn: MERCHANT_DISPLAY_NAME,
    am: plan.priceInr.toFixed(2),
    cu: 'INR',
    tn: `CONAN AI ${plan.shortName}${safeOrderRef ? ` (${safeOrderRef})` : ''}`,
  };
  if (safeOrderRef) {
    query.tr = safeOrderRef;
  }
  return new URLSearchParams(query).toString();
}

export function buildGooglePayUpiUri(
  plan: { priceInr: number; shortName: string; merchantUpiId?: string },
  overrideUpiId?: string,
  orderRef?: string,
): string {
  return `upi://pay?${buildUpiQueryParams(plan, overrideUpiId, orderRef)}`;
}

export function buildGooglePayAppUri(
  plan: { priceInr: number; shortName: string; merchantUpiId?: string },
  overrideUpiId?: string,
  orderRef?: string,
): string {
  return `tez://upi/pay?${buildUpiQueryParams(plan, overrideUpiId, orderRef)}`;
}

export function buildPhonePeUpiUri(
  plan: { priceInr: number; shortName: string; merchantUpiId?: string },
  overrideUpiId?: string,
  orderRef?: string,
): string {
  return `phonepe://pay?${buildUpiQueryParams(plan, overrideUpiId, orderRef)}`;
}

export function getConanPaidPlanById(planId: ConanPaidPlanId): ConanPaidPlan | undefined {
  const found = SECURE_BACKEND_PLAN_CATALOG.find((plan) => plan.id === planId);
  return found ? clonePaidPlan(found) : undefined;
}

/**
 * Simulated secure backend service returning verified Conan Plus & Conan Pro plan
 * definitions (quotas, INR pricing, durations, and Google Pay UPI metadata) for the billing UI.
 */
export async function fetchSecureBillingPlans(options?: {
  signal?: AbortSignal;
  simulateLatencyMs?: number;
}): Promise<SecureBillingPlansPayload> {
  const delayMs = Math.max(0, Math.min(options?.simulateLatencyMs ?? 140, 2000));

  if (options?.signal?.aborted) {
    throw new DOMException('Billing plans request aborted.', 'AbortError');
  }

  if (delayMs > 0) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        options?.signal?.removeEventListener('abort', onAbort);
        resolve();
      }, delayMs);

      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Billing plans request aborted.', 'AbortError'));
      };

      options?.signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  return {
    ok: true,
    source: 'secure-backend-simulation',
    fetchedAtIso: new Date().toISOString(),
    currency: 'INR',
    merchantUpiId: MERCHANT_GOOGLE_PAY_UPI_ID,
    googlePayQrImagePath: GOOGLE_PAY_QR_IMAGE_PATH,
    plans: SECURE_BACKEND_PLAN_CATALOG.map(clonePaidPlan),
  };
}

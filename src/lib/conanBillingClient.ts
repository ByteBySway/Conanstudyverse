import type { ConanBillingConfig, ConanPlanOption, PlanTierId } from '../types/conan';
import { auth } from './firebaseClient';

export const FALLBACK_PLANS: ConanPlanOption[] = [
  {
    id: 'free',
    name: 'Free Starter',
    shortName: 'Free',
    badge: 'Free Forever',
    billingLabel: '₹0 / forever',
    priceInr: 0,
    durationDays: null,
    dailyTurnLimit: 8,
    dailyCoreTurnLimit: 2,
    periodTurnLimit: null,
    maxContextTurns: 6,
    maxHistoryTokenBudget: 2200,
    attachmentsAllowed: false,
    priorityRouting: false,
    isPaidPlan: false,
    highlights: [
      '8 AI study turns per day',
      'Conan Swift instant explanations + 2 Conan Core deep turns/day',
      'Classes 6–12 CBSE, ICSE & State Board support',
    ],
    fairUseNotice: 'Capped at 8 turns/day to keep CONAN AI free for every student.',
  },
  {
    id: 'trial',
    name: '7-Day Pro Trial',
    shortName: 'Free Trial',
    badge: 'Opt-In Trial',
    billingLabel: '₹0 for 7 days',
    priceInr: 0,
    durationDays: 7,
    dailyTurnLimit: 15,
    dailyCoreTurnLimit: 8,
    periodTurnLimit: 90,
    maxContextTurns: 10,
    maxHistoryTokenBudget: 3600,
    attachmentsAllowed: true,
    priorityRouting: true,
    isPaidPlan: false,
    highlights: [
      '15 AI study turns/day (90 turns total across 7 days)',
      'Full Conan Auto + Conan Core reasoning & image/notes uploads',
      'Automatically returns to Free Starter — zero auto-charge',
    ],
    fairUseNotice: 'Requires explicit opt-in. Never auto-charges when trial ends.',
  },
  {
    id: 'plus_monthly',
    name: 'Conan Plus Monthly',
    shortName: 'Plus (1 Month)',
    badge: 'Starter Pass',
    billingLabel: '₹50 / 1 Month',
    priceInr: 50,
    durationDays: 30,
    dailyTurnLimit: 25,
    dailyCoreTurnLimit: 10,
    periodTurnLimit: 280,
    maxContextTurns: 10,
    maxHistoryTokenBudget: 3800,
    attachmentsAllowed: true,
    priorityRouting: true,
    isPaidPlan: true,
    highlights: [
      '25 AI study turns/day (280 turns/30 days)',
      'Conan Auto smart routing with up to 10 Conan Core turns/day',
      'Upload textbook photos, handwritten sums & study notes',
      'Pay securely via Google Pay / UPI',
    ],
    fairUseNotice: 'Transparent fair-use cap: 25 turns/day and 280 turns/30 days.',
  },
  {
    id: 'plus_quarterly',
    name: 'Conan Plus 3-Month Pack',
    shortName: 'Plus (3 Months)',
    badge: 'Best Value · Save 50%',
    billingLabel: '₹75 / 3 Months',
    priceInr: 75,
    durationDays: 90,
    dailyTurnLimit: 20,
    dailyCoreTurnLimit: 8,
    periodTurnLimit: 450,
    maxContextTurns: 10,
    maxHistoryTokenBudget: 3800,
    attachmentsAllowed: true,
    priorityRouting: true,
    isPaidPlan: true,
    highlights: [
      '20 AI study turns/day (450 turns across 90 days)',
      'Just ₹25/month effective with Conan Auto + Core reasoning',
      'Full image & study notes attachment analysis',
      'Single Google Pay / UPI payment — no surprise auto-debit',
    ],
    fairUseNotice: 'Transparent fair-use cap: 20 turns/day and 450 turns per 90-day pack.',
  },
  {
    id: 'pro_yearly',
    name: 'Conan Pro Annual',
    shortName: 'Pro (1 Year)',
    badge: 'Full Board Year Pass',
    billingLabel: '₹500 / 1 Year',
    priceInr: 500,
    durationDays: 365,
    dailyTurnLimit: 45,
    dailyCoreTurnLimit: 25,
    periodTurnLimit: 3200,
    maxContextTurns: 14,
    maxHistoryTokenBudget: 5200,
    attachmentsAllowed: true,
    priorityRouting: true,
    isPaidPlan: true,
    highlights: [
      '45 AI study turns/day (3,200 turns/year fair-use)',
      'Priority Conan Core reasoning (up to 25 deep turns/day)',
      'Expanded conversation memory & 1, 2, 3, 5-mark board exam prep',
      'Full 365-day access via one Google Pay / UPI checkout',
    ],
    fairUseNotice: 'Transparent fair-use cap: 45 turns/day and 3,200 turns/year.',
  },
];

async function getIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  return user.getIdToken();
}

export async function fetchBillingConfig(): Promise<ConanBillingConfig> {
  try {
    const res = await fetch('/api/billing/config');
    if (!res.ok) throw new Error('Unable to load billing config.');
    const data = (await res.json()) as ConanBillingConfig & { ok?: boolean };
    if (data.ok && Array.isArray(data.plans)) {
      return {
        gatewayConfigured: Boolean(data.gatewayConfigured),
        keyId: data.keyId || '',
        isTestMode: Boolean(data.isTestMode),
        currency: 'INR',
        preferredMethod: data.preferredMethod || 'google_pay_upi',
        supportEmail: data.supportEmail || 'support@conanverse.co.in',
        usdToInrRate: data.usdToInrRate || 85.5,
        plans: data.plans,
      };
    }
  } catch {
    // Fallback below
  }
  return {
    gatewayConfigured: false,
    keyId: '',
    isTestMode: false,
    currency: 'INR',
    preferredMethod: 'google_pay_upi',
    supportEmail: 'support@conanverse.co.in',
    usdToInrRate: 85.5,
    plans: FALLBACK_PLANS,
  };
}

export async function syncServerBillingStatus(entitlementToken: string): Promise<{
  planId: PlanTierId;
  status: 'active' | 'expired' | 'cancelled';
  startsAtIso: string | null;
  expiresAtIso: string | null;
  expiredFromPlan: PlanTierId | null;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ entitlementToken }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    planId?: PlanTierId;
    status?: 'active' | 'expired' | 'cancelled';
    startsAtIso?: string | null;
    expiresAtIso?: string | null;
    expiredFromPlan?: PlanTierId | null;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not sync subscription status.');
  }
  return {
    planId: data.planId || 'free',
    status: data.status || 'active',
    startsAtIso: data.startsAtIso ?? null,
    expiresAtIso: data.expiresAtIso ?? null,
    expiredFromPlan: data.expiredFromPlan ?? null,
  };
}

export async function activateFreeTrialOnServer(params: {
  consentAccepted: boolean;
  clientTrialAlreadyUsed: boolean;
}): Promise<{
  planId: 'trial';
  startsAtIso: string;
  expiresAtIso: string;
  entitlementToken: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/trial/activate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    planId?: 'trial';
    startsAtIso?: string;
    expiresAtIso?: string;
    entitlementToken?: string;
  };
  if (!res.ok || !data.ok || !data.entitlementToken) {
    throw new Error(data.error || 'Unable to activate free trial.');
  }
  return {
    planId: 'trial',
    startsAtIso: data.startsAtIso!,
    expiresAtIso: data.expiresAtIso!,
    entitlementToken: data.entitlementToken,
  };
}

export async function createGooglePayOrder(
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly',
): Promise<{
  orderId: string;
  amountPaise: number;
  amountInr: number;
  currency: 'INR';
  receipt: string;
  keyId: string;
  planName: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/razorpay/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planId }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    orderId?: string;
    amountPaise?: number;
    amountInr?: number;
    currency?: 'INR';
    receipt?: string;
    keyId?: string;
    planName?: string;
  };
  if (!res.ok || !data.ok || !data.orderId) {
    throw new Error(data.error || 'Unable to create Google Pay / UPI checkout order.');
  }
  return {
    orderId: data.orderId,
    amountPaise: data.amountPaise!,
    amountInr: data.amountInr!,
    currency: 'INR',
    receipt: data.receipt!,
    keyId: data.keyId!,
    planName: data.planName || planId,
  };
}

export async function verifyGooglePayPayment(params: {
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  orderId: string;
  paymentId: string;
  amountInr: number;
  paymentMethod: string;
  upiVpaMasked: string;
  receiptNumber: string;
  startsAtIso: string;
  expiresAtIso: string;
  entitlementToken: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/razorpay/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    planId?: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
    orderId?: string;
    paymentId?: string;
    amountInr?: number;
    paymentMethod?: string;
    upiVpaMasked?: string;
    receiptNumber?: string;
    startsAtIso?: string;
    expiresAtIso?: string;
    entitlementToken?: string;
  };
  if (!res.ok || !data.ok || !data.entitlementToken) {
    throw new Error(data.error || 'Payment verification failed.');
  }
  return {
    planId: data.planId!,
    orderId: data.orderId!,
    paymentId: data.paymentId!,
    amountInr: data.amountInr!,
    paymentMethod: data.paymentMethod || 'google_pay_upi',
    upiVpaMasked: data.upiVpaMasked || '',
    receiptNumber: data.receiptNumber!,
    startsAtIso: data.startsAtIso!,
    expiresAtIso: data.expiresAtIso!,
    entitlementToken: data.entitlementToken,
  };
}

export async function cancelServerSubscription(): Promise<{
  entitlementToken: string;
  message: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/cancel', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    entitlementToken?: string;
    message?: string;
  };
  if (!res.ok || !data.ok || !data.entitlementToken) {
    throw new Error(data.error || 'Unable to cancel subscription.');
  }
  return {
    entitlementToken: data.entitlementToken,
    message: data.message || 'Subscription cancelled.',
  };
}

export interface AdminRuntimeMetricsResponse {
  runtimeTelemetry: {
    totalRequests: number;
    cacheHits: number;
    coreRequests: number;
    swiftRequests: number;
    totalPromptTokens: number;
    totalOutputTokens: number;
    totalThoughtsTokens: number;
    totalCostUsd: number;
    totalCostInr: number;
    recentRequests: Array<{
      requestId: string;
      modelUsed: string;
      taskCategory: string;
      complexity: string;
      totalTokens: number;
      estimatedCostInr: number;
      cacheHit: boolean;
      finishReason: string;
      latencyMs: number;
      status: string;
      timestampIso: string;
    }>;
  };
  webhookEvents: Array<{
    eventId: string;
    event: string;
    orderId: string;
    paymentId: string;
    amountInr: number;
    method: string;
    status: string;
    receivedAtIso: string;
  }>;
}

export async function fetchAdminRuntimeMetrics(): Promise<AdminRuntimeMetricsResponse> {
  const token = await getIdToken();
  const res = await fetch('/api/admin/metrics', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json()) as AdminRuntimeMetricsResponse & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Admin access required.');
  }
  return {
    runtimeTelemetry: data.runtimeTelemetry,
    webhookEvents: data.webhookEvents || [],
  };
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Checkout requires a browser window.'));
  }
  if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Could not load Razorpay Google Pay Checkout script.'));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

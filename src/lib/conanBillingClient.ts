import type {
  CanonicalSubscriptionState,
  ConanBillingConfig,
  ConanPlanOption,
  PlanTierId,
  UpiAppMethod,
} from '../types/conan';
import {
  GOOGLE_PAY_QR_IMAGE_PATH,
  MERCHANT_DISPLAY_NAME,
  MERCHANT_GOOGLE_PAY_UPI_ID,
} from './billing';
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
    attachmentsAllowed: true,
    visualNotesImageAllowed: false,
    priorityRouting: false,
    isPaidPlan: false,
    highlights: [
      '8 AI study turns per day',
      'Conan Swift instant explanations + 2 Conan Core deep turns/day',
      'Upload textbook & homework photos within your daily turns',
      'Classes 6–12 CBSE, ICSE & State Board support',
    ],
    fairUseNotice: 'Capped at 8 turns/day (resets 00:00 UTC) to keep CONAN AI free for every student.',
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
    visualNotesImageAllowed: false,
    priorityRouting: true,
    isPaidPlan: false,
    highlights: [
      '15 AI study turns/day (90 turns total across 7 days)',
      'Full Conan Auto + Conan Core reasoning & image/notes uploads',
      'Automatically returns to Free Starter — zero auto-charge',
    ],
    fairUseNotice: 'Requires explicit opt-in. One trial per account. Never auto-charges.',
  },
  {
    id: 'plus_monthly',
    name: 'Conan Plus (28 Days)',
    shortName: 'Plus (28 Days)',
    badge: 'Starter Pass',
    billingLabel: '₹49 / 28 Days',
    priceInr: 49,
    durationDays: 28,
    dailyTurnLimit: 25,
    dailyCoreTurnLimit: 10,
    periodTurnLimit: 280,
    maxContextTurns: 10,
    maxHistoryTokenBudget: 3800,
    attachmentsAllowed: true,
    visualNotesImageAllowed: true,
    priorityRouting: true,
    isPaidPlan: true,
    highlights: [
      '25 AI study turns/day (280 turns across 28 days)',
      'Premium HD Visual Notes-on-Image (Notebook, Mind-Map & Cheat-Sheet PNGs)',
      'Conan Auto smart routing with up to 10 Conan Core turns/day',
      'Upload textbook photos, handwritten sums & study notes',
      'Direct Google Pay or PhonePe UPI payment — zero auto-debit',
    ],
    fairUseNotice: 'Transparent fair-use cap: 25 turns/day and 280 turns across 28 days.',
  },
  {
    id: 'plus_quarterly',
    name: 'Conan Plus 3-Month Pack',
    shortName: 'Plus (3 Months)',
    badge: '3-Month Term Pack',
    billingLabel: '₹149 / 3 Months',
    priceInr: 149,
    durationDays: 90,
    dailyTurnLimit: 20,
    dailyCoreTurnLimit: 8,
    periodTurnLimit: 450,
    maxContextTurns: 10,
    maxHistoryTokenBudget: 3800,
    attachmentsAllowed: true,
    visualNotesImageAllowed: true,
    priorityRouting: true,
    isPaidPlan: true,
    highlights: [
      '20 AI study turns/day (450 turns across 90 days)',
      'Premium HD Visual Notes-on-Image (Notebook, Mind-Map & Cheat-Sheet PNGs)',
      'Full 90-day term coverage with Conan Auto + Core reasoning',
      'Full image & study notes attachment analysis',
      'Single Google Pay / PhonePe UPI payment — no auto-debit',
    ],
    fairUseNotice: 'Transparent fair-use cap: 20 turns/day and 450 turns per 90-day pack.',
  },
  {
    id: 'pro_yearly',
    name: 'Conan Pro Annual',
    shortName: 'Pro (1 Year)',
    badge: 'Full Board Year Pass',
    billingLabel: '₹599 / 1 Year',
    priceInr: 599,
    durationDays: 365,
    dailyTurnLimit: 45,
    dailyCoreTurnLimit: 25,
    periodTurnLimit: 3200,
    maxContextTurns: 14,
    maxHistoryTokenBudget: 5200,
    attachmentsAllowed: true,
    visualNotesImageAllowed: true,
    priorityRouting: true,
    isPaidPlan: true,
    highlights: [
      '45 AI study turns/day (3,200 turns/year fair-use)',
      'Premium HD Visual Notes-on-Image (Notebook, Mind-Map & Cheat-Sheet PNGs)',
      'Priority Conan Core reasoning (up to 25 deep turns/day)',
      'Expanded conversation memory & 1, 2, 3, 5-mark board exam prep',
      'Full 365-day access via Google Pay / PhonePe UPI',
    ],
    fairUseNotice: 'Transparent fair-use cap: 45 turns/day and 3,200 turns/year.',
  },
];

async function getIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  return user.getIdToken();
}

export interface BillingHealthResponse {
  entitlementSecretConfigured: boolean;
  rotationActive: boolean;
  recommendedLengthMet: boolean;
  mode: string;
  merchantUpiConfigured: boolean;
  dailyResetTimezone: string;
  warning: string | null;
}

export async function fetchBillingHealth(): Promise<BillingHealthResponse | null> {
  try {
    const res = await fetch('/api/billing/health');
    if (!res.ok) return null;
    const data = (await res.json()) as BillingHealthResponse & { ok?: boolean };
    if (!data.ok) return null;
    return data;
  } catch {
    return null;
  }
}

export async function fetchBillingConfig(): Promise<ConanBillingConfig> {
  try {
    const res = await fetch('/api/billing/config');
    if (!res.ok) throw new Error('Unable to load billing config.');
    const data = (await res.json()) as Partial<ConanBillingConfig> & { ok?: boolean };
    if (data.ok && Array.isArray(data.plans)) {
      return {
        currency: 'INR',
        paymentMode: 'upi_qr_direct',
        preferredMethod: data.preferredMethod || 'google_pay_upi',
        supportedUpiApps:
          Array.isArray(data.supportedUpiApps) && data.supportedUpiApps.length > 0
            ? data.supportedUpiApps
            : ['google_pay_upi', 'phonepe_upi'],
        merchantUpiId: data.merchantUpiId || MERCHANT_GOOGLE_PAY_UPI_ID,
        merchantName: data.merchantName || MERCHANT_DISPLAY_NAME,
        qrImagePath: data.qrImagePath || GOOGLE_PAY_QR_IMAGE_PATH,
        supportEmail: data.supportEmail || 'support@conanstudy.co.in',
        usdToInrRate: data.usdToInrRate || 85.5,
        dailyResetTimezone: data.dailyResetTimezone || 'UTC',
        entitlementSecretConfigured: Boolean(data.entitlementSecretConfigured),
        plans: data.plans,
      };
    }
  } catch {
    // Fallback below
  }
  return {
    currency: 'INR',
    paymentMode: 'upi_qr_direct',
    preferredMethod: 'google_pay_upi',
    supportedUpiApps: ['google_pay_upi', 'phonepe_upi'],
    merchantUpiId: MERCHANT_GOOGLE_PAY_UPI_ID,
    merchantName: MERCHANT_DISPLAY_NAME,
    qrImagePath: GOOGLE_PAY_QR_IMAGE_PATH,
    supportEmail: 'support@conanstudy.co.in',
    usdToInrRate: 85.5,
    dailyResetTimezone: 'UTC',
    plans: FALLBACK_PLANS,
  };
}

export async function syncServerBillingStatus(
  entitlementToken: string,
  badgeSignature = '',
  hasPendingPayment = false,
): Promise<{
  state: CanonicalSubscriptionState;
  planId: PlanTierId;
  status: 'active' | 'expired' | 'cancelled' | 'config_error';
  startsAtIso: string | null;
  expiresAtIso: string | null;
  daysRemaining: number;
  expiredFromPlan: PlanTierId | null;
  secretConfigured: boolean;
  refreshedEntitlementToken: string | null;
  badgeTier: 'silver' | 'gold' | 'platinum';
  badgeLabel: string;
  badgeSource: string;
  badgeSignature: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      entitlementToken,
      hasPendingPayment,
      badgeSignature: typeof badgeSignature === 'string' ? badgeSignature : '',
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    code?: string;
    error?: string;
    state?: CanonicalSubscriptionState;
    planId?: PlanTierId;
    status?: 'active' | 'expired' | 'cancelled' | 'config_error';
    startsAtIso?: string | null;
    expiresAtIso?: string | null;
    daysRemaining?: number;
    expiredFromPlan?: PlanTierId | null;
    secretConfigured?: boolean;
    refreshedEntitlementToken?: string | null;
    badgeTier?: 'silver' | 'gold' | 'platinum';
    badgeLabel?: string;
    badgeSource?: string;
    badgeSignature?: string;
  };
  if (res.status === 503 && data.code === 'ENTITLEMENT_SECRET_MISSING') {
    return {
      state: 'CONFIG_ERROR',
      planId: 'free',
      status: 'config_error',
      startsAtIso: null,
      expiresAtIso: null,
      daysRemaining: 0,
      expiredFromPlan: null,
      secretConfigured: false,
      refreshedEntitlementToken: null,
      badgeTier: 'silver',
      badgeLabel: 'Silver',
      badgeSource: 'config_error',
      badgeSignature: '',
    };
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not sync subscription status.');
  }
  return {
    state: data.state || 'FREE',
    planId: data.planId || 'free',
    status: data.status || 'active',
    startsAtIso: data.startsAtIso ?? null,
    expiresAtIso: data.expiresAtIso ?? null,
    daysRemaining: typeof data.daysRemaining === 'number' ? data.daysRemaining : 0,
    expiredFromPlan: data.expiredFromPlan ?? null,
    secretConfigured: Boolean(data.secretConfigured),
    refreshedEntitlementToken: data.refreshedEntitlementToken ?? null,
    badgeTier: data.badgeTier || 'silver',
    badgeLabel: data.badgeLabel || 'Silver',
    badgeSource: data.badgeSource || 'default',
    badgeSignature: data.badgeSignature || '',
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

export async function submitUpiUtrPayment(params: {
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  amountInr: number;
  upiApp: UpiAppMethod;
  utrNumber: string;
  payerUpiId?: string;
}): Promise<{
  submissionId: string;
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  planName: string;
  durationDays: number;
  amountInr: number;
  upiApp: UpiAppMethod;
  utrNumber: string;
  upiVpaMasked: string;
  receiptNumber: string;
  submittedAtIso: string;
  status: 'pending';
  message: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/upi/submit-utr', {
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
    submissionId?: string;
    planId?: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
    planName?: string;
    durationDays?: number;
    amountInr?: number;
    upiApp?: UpiAppMethod;
    utrNumber?: string;
    upiVpaMasked?: string;
    receiptNumber?: string;
    submittedAtIso?: string;
    message?: string;
  };
  if (!res.ok || !data.ok || !data.receiptNumber) {
    throw new Error(data.error || 'Could not submit UPI UTR reference.');
  }
  return {
    submissionId: data.submissionId || data.receiptNumber,
    planId: data.planId || params.planId,
    planName: data.planName || params.planId,
    durationDays:
      data.durationDays ||
      (params.planId === 'pro_yearly' ? 365 : params.planId === 'plus_quarterly' ? 90 : 28),
    amountInr: data.amountInr || 0,
    upiApp: data.upiApp || params.upiApp,
    utrNumber: data.utrNumber || params.utrNumber,
    upiVpaMasked: data.upiVpaMasked || '',
    receiptNumber: data.receiptNumber,
    submittedAtIso: data.submittedAtIso || new Date().toISOString(),
    status: 'pending',
    message: data.message || 'Payment submitted — awaiting verification.',
  };
}

export async function approveUpiPaymentAsAdmin(params: {
  targetUserId: string;
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  submissionId?: string;
  utrNumber?: string;
  receiptNumber?: string;
  existingExpiresAtIso?: string;
}): Promise<{
  targetUserId: string;
  submissionId: string;
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  planName: string;
  amountInr: number;
  durationDays: number;
  extendedFromExisting: boolean;
  startsAtIso: string;
  expiresAtIso: string;
  reviewedAtIso: string;
  reviewedBy: string;
  receiptNumber: string;
  entitlementToken: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/admin/approve-upi', {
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
    targetUserId?: string;
    submissionId?: string;
    planId?: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
    planName?: string;
    amountInr?: number;
    durationDays?: number;
    extendedFromExisting?: boolean;
    startsAtIso?: string;
    expiresAtIso?: string;
    reviewedAtIso?: string;
    reviewedBy?: string;
    receiptNumber?: string;
    entitlementToken?: string;
  };
  if (!res.ok || !data.ok || !data.entitlementToken) {
    throw new Error(data.error || 'Could not approve UPI payment.');
  }
  return {
    targetUserId: data.targetUserId!,
    submissionId: data.submissionId || params.submissionId || data.receiptNumber!,
    planId: data.planId!,
    planName: data.planName || data.planId!,
    amountInr: data.amountInr || 0,
    durationDays:
      data.durationDays ||
      (data.planId === 'pro_yearly' ? 365 : data.planId === 'plus_quarterly' ? 90 : 28),
    extendedFromExisting: Boolean(data.extendedFromExisting),
    startsAtIso: data.startsAtIso!,
    expiresAtIso: data.expiresAtIso!,
    reviewedAtIso: data.reviewedAtIso || data.startsAtIso!,
    reviewedBy: data.reviewedBy || '',
    receiptNumber: data.receiptNumber!,
    entitlementToken: data.entitlementToken,
  };
}

export async function rejectUpiPaymentAsAdmin(params: {
  targetUserId: string;
  submissionId: string;
  rejectionReason: string;
}): Promise<{
  targetUserId: string;
  submissionId: string;
  status: 'rejected';
  rejectionReason: string;
  reviewedAtIso: string;
  reviewedBy: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/admin/reject-upi', {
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
    targetUserId?: string;
    submissionId?: string;
    rejectionReason?: string;
    reviewedAtIso?: string;
    reviewedBy?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not reject UPI payment.');
  }
  return {
    targetUserId: data.targetUserId || params.targetUserId,
    submissionId: data.submissionId || params.submissionId,
    status: 'rejected',
    rejectionReason: data.rejectionReason || params.rejectionReason,
    reviewedAtIso: data.reviewedAtIso || new Date().toISOString(),
    reviewedBy: data.reviewedBy || '',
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
  upiSubmissions: Array<{
    submissionId: string;
    userId: string;
    planId: string;
    amountInr: number;
    upiApp: string;
    utrNumber: string;
    receiptNumber: string;
    status: string;
    submittedAtIso: string;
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
    upiSubmissions: data.upiSubmissions || [],
  };
}

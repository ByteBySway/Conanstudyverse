import type {
  AnyPaidPlanId,
  CanonicalSubscriptionState,
  ConanBillingConfig,
  ConanPlanOption,
  DailyStarRewardStatus,
  EntitlementWindowInfo,
  PlanTierId,
  UpiAppMethod,
  VideoAllowanceSnapshot,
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
    pricePaise: 0,
    priceInr: 0,
    durationHours: null,
    durationDays: null,
    durationLabel: 'Forever',
    highQualityVideosPerDay: 0,
    lowQualityVideosPerDay: 0,
    lifetimeFreeVideos: 3,
    isVideoUnlimited: false,
    dailyStars: 0,
    videoSummaryLabel: '3 lifetime free videos',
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
      '3 lifetime free Explainer Studio MP4 videos',
      'Upload textbook & homework photos within daily turns',
    ],
    fairUseNotice: 'Capped at 8 turns/day and 3 lifetime free videos.',
  },
  {
    id: 'daily_pass',
    name: 'Daily Pass',
    shortName: 'Daily Pass',
    badge: '24-Hour Pass',
    billingLabel: '₹4 / 24 hours',
    pricePaise: 400,
    priceInr: 4,
    durationHours: 24,
    durationDays: 1,
    durationLabel: '24 Hours',
    highQualityVideosPerDay: 3,
    lowQualityVideosPerDay: 2,
    isVideoUnlimited: false,
    dailyStars: 0,
    videoSummaryLabel: '3 High + 2 Low / 24h (5 total)',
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
      '5 total videos · Standard AI access',
      'No daily login star reward · Zero auto-debit',
    ],
    fairUseNotice: '5 total videos per 24-hour entitlement window. No auto-renewal.',
  },
  {
    id: 'weekly_pass',
    name: 'Weekly Pass',
    shortName: 'Weekly Pass',
    badge: '7-Day Sprint',
    billingLabel: '₹29 / 7 days',
    pricePaise: 2900,
    priceInr: 29,
    durationHours: 168,
    durationDays: 7,
    durationLabel: '7 Days (168 Hours)',
    highQualityVideosPerDay: 5,
    lowQualityVideosPerDay: 2,
    isVideoUnlimited: false,
    dailyStars: 0,
    videoSummaryLabel: '5 High + 2 Low / day (7 total)',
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
      'Resets every 24h from activation · 7 days (168h)',
      'No daily login star reward · Zero auto-debit',
    ],
    fairUseNotice: '7 videos/day (5 High + 2 Low), resetting every 24h from activation.',
  },
  {
    id: 'monthly_plus',
    name: 'Monthly Plus',
    shortName: 'Monthly Plus',
    badge: 'Recommended Student Plan',
    billingLabel: '₹119 / 30 days',
    pricePaise: 11900,
    priceInr: 119,
    durationHours: 720,
    durationDays: 30,
    durationLabel: '30 Days',
    highQualityVideosPerDay: 7,
    lowQualityVideosPerDay: 5,
    isVideoUnlimited: false,
    dailyStars: 5,
    recommended: true,
    videoSummaryLabel: '7 High + 5 Low / day (12 total)',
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
      '5 free stars every eligible daily login (IST)',
      'Premium AI & Explainer Studio access · Zero auto-debit',
    ],
    fairUseNotice: '12 videos/day (7 High + 5 Low) + 5 daily login stars (IST). No auto-debit.',
  },
  {
    id: 'quarterly_pro',
    name: 'Quarterly Pro',
    shortName: 'Quarterly Pro',
    badge: 'Unlimited Fair-Use',
    billingLabel: '₹400 / 90 days',
    pricePaise: 40000,
    priceInr: 400,
    durationHours: 2160,
    durationDays: 90,
    durationLabel: '90 Days',
    highQualityVideosPerDay: null,
    lowQualityVideosPerDay: null,
    isVideoUnlimited: true,
    dailyStars: 5,
    priorityRendering: true,
    videoSummaryLabel: 'Unlimited (Fair Use)',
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
      'Premium AI access for 90 days · Zero auto-debit',
    ],
    fairUseNotice: 'UNLIMITED — FAIR USE APPLIES (concurrency & abuse safeguards).',
  },
  {
    id: 'annual_unlimited',
    name: 'Annual Unlimited',
    shortName: 'Annual Unlimited',
    badge: 'Flagship Membership',
    billingLabel: '₹1,449 / 365 days',
    pricePaise: 144900,
    priceInr: 1449,
    durationHours: 8760,
    durationDays: 365,
    durationLabel: '365 Days',
    highQualityVideosPerDay: null,
    lowQualityVideosPerDay: null,
    isVideoUnlimited: true,
    dailyStars: 5,
    priorityRendering: true,
    videoSummaryLabel: 'Unlimited (Fair Use)',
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
    ],
    fairUseNotice: 'UNLIMITED — FAIR USE APPLIES (concurrency & abuse safeguards).',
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
  razorpayEnabled?: boolean;
  razorpayWebhookEnabled?: boolean;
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
        razorpayEnabled: Boolean(data.razorpayEnabled),
        razorpayKeyId: data.razorpayKeyId || '',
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
  planName?: string;
  status: 'active' | 'expired' | 'cancelled' | 'config_error';
  amountPaise?: number;
  amountInr?: number;
  startsAtIso: string | null;
  expiresAtIso: string | null;
  daysRemaining: number;
  remainingHours?: number;
  expiredFromPlan: PlanTierId | null;
  secretConfigured: boolean;
  entitlementWindow?: EntitlementWindowInfo | null;
  videoAllowance?: VideoAllowanceSnapshot | null;
  dailyStarReward?: DailyStarRewardStatus | null;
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
    planName?: string;
    status?: 'active' | 'expired' | 'cancelled' | 'config_error';
    amountPaise?: number;
    amountInr?: number;
    startsAtIso?: string | null;
    expiresAtIso?: string | null;
    daysRemaining?: number;
    remainingHours?: number;
    expiredFromPlan?: PlanTierId | null;
    secretConfigured?: boolean;
    entitlementWindow?: EntitlementWindowInfo | null;
    videoAllowance?: VideoAllowanceSnapshot | null;
    dailyStarReward?: DailyStarRewardStatus | null;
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
    planName: data.planName,
    status: data.status || 'active',
    amountPaise: data.amountPaise,
    amountInr: data.amountInr,
    startsAtIso: data.startsAtIso ?? null,
    expiresAtIso: data.expiresAtIso ?? null,
    daysRemaining: typeof data.daysRemaining === 'number' ? data.daysRemaining : 0,
    remainingHours: typeof data.remainingHours === 'number' ? data.remainingHours : 0,
    expiredFromPlan: data.expiredFromPlan ?? null,
    secretConfigured: Boolean(data.secretConfigured),
    entitlementWindow: data.entitlementWindow ?? null,
    videoAllowance: data.videoAllowance ?? null,
    dailyStarReward: data.dailyStarReward ?? null,
    refreshedEntitlementToken: data.refreshedEntitlementToken ?? null,
    badgeTier: data.badgeTier || 'silver',
    badgeLabel: data.badgeLabel || 'Silver',
    badgeSource: data.badgeSource || 'default',
    badgeSignature: data.badgeSignature || '',
  };
}

export async function claimDailyLoginStarsOnServer(entitlementToken: string): Promise<{
  ok: boolean;
  ledgerId?: string;
  istDateKey?: string;
  starsDelta?: number;
  rewardSignature?: string;
  claimedAtIso?: string;
  status?: DailyStarRewardStatus;
  error?: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/rewards/claim-daily-stars', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ entitlementToken }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    return { ok: false, error: data?.error || 'Could not claim daily login stars.', status: data?.status };
  }
  return data;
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
  planId: AnyPaidPlanId;
  amountPaise?: number;
  amountInr: number;
  upiApp: UpiAppMethod;
  utrNumber: string;
  payerUpiId?: string;
}): Promise<{
  submissionId: string;
  planId: AnyPaidPlanId;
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
    body: JSON.stringify({
      ...params,
      amountPaise: params.amountPaise ?? Math.round(params.amountInr * 100),
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    submissionId?: string;
    planId?: AnyPaidPlanId;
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
    durationDays: data.durationDays || 1,
    amountInr: data.amountInr || params.amountInr,
    upiApp: data.upiApp || params.upiApp,
    utrNumber: data.utrNumber || params.utrNumber,
    upiVpaMasked: data.upiVpaMasked || '',
    receiptNumber: data.receiptNumber,
    submittedAtIso: data.submittedAtIso || new Date().toISOString(),
    status: 'pending',
    message: data.message || 'Payment submitted — awaiting manual verification.',
  };
}

export async function approveUpiPaymentAsAdmin(params: {
  targetUserId: string;
  planId: AnyPaidPlanId;
  submissionId?: string;
  utrNumber?: string;
  receiptNumber?: string;
  existingPlanId?: PlanTierId;
  existingExpiresAtIso?: string;
}): Promise<{
  targetUserId: string;
  submissionId: string;
  planId: AnyPaidPlanId;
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
    planId?: AnyPaidPlanId;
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
    durationDays: data.durationDays || 1,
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

export async function createRazorpayOrderOnServer(planId: AnyPaidPlanId): Promise<{
  keyId: string;
  orderId: string;
  amountPaise: number;
  amountInr: number;
  currency: 'INR';
  planId: AnyPaidPlanId;
  planName: string;
  durationHours: number | null;
  durationDays: number | null;
  receipt: string;
  merchantName: string;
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
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.orderId) {
    throw new Error(data?.error || 'Could not start secure instant checkout.');
  }
  return data;
}

export async function verifyRazorpayPaymentOnServer(params: {
  planId: AnyPaidPlanId;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  existingEntitlementToken?: string;
}): Promise<{
  autoActivated: boolean;
  planId: AnyPaidPlanId;
  planName: string;
  amountInr: number;
  durationHours: number | null;
  durationDays: number | null;
  startsAtIso: string;
  expiresAtIso: string;
  orderId: string;
  paymentId: string;
  receiptNumber: string;
  entitlementToken: string;
  message: string;
}> {
  const token = await getIdToken();
  const res = await fetch('/api/billing/razorpay/verify-and-activate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.entitlementToken) {
    throw new Error(data?.error || 'Could not verify payment automatically.');
  }
  return data;
}


import crypto from 'node:crypto';
import { getConfigurablePlans, getPlanConfig } from './pricingAndModels.js';
import {
  ALL_PAID_PLAN_IDS,
  computeEntitlementWindow,
  getSubscriptionSpec,
} from './subscriptionConfig.js';

export const SUBSCRIPTION_STATES = Object.freeze({
  FREE: 'FREE',
  TRIAL: 'TRIAL',
  PRO_ACTIVE: 'PRO_ACTIVE',
  PRO_EXPIRED: 'PRO_EXPIRED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  CONFIG_ERROR: 'CONFIG_ERROR',
});

export const DAILY_RESET_TIMEZONE = 'UTC';
const PAID_PLAN_IDS = ALL_PAID_PLAN_IDS;
const MIN_SECRET_LENGTH = 16;

// Local development fallback ONLY (never used in production or on Vercel).
const devOnlyFallbackSecret = (() => {
  if (isProductionRuntime()) return '';
  return crypto.createHash('sha256').update(`conan-local-dev:${process.cwd()}`).digest('hex');
})();

export function isProductionRuntime() {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

export function getEntitlementSecretStatus() {
  const primary = (process.env.CONAN_ENTITLEMENT_SECRET || '').trim();
  const previous = (process.env.CONAN_ENTITLEMENT_SECRET_PREVIOUS || '').trim();
  const prod = isProductionRuntime();

  if (primary.length >= MIN_SECRET_LENGTH) {
    return {
      configured: true,
      mode: prod ? 'production' : 'development',
      rotationActive: previous.length >= MIN_SECRET_LENGTH,
      recommendedLengthMet: primary.length >= 32,
      error: null,
    };
  }

  if (prod) {
    return {
      configured: false,
      mode: 'production',
      rotationActive: false,
      recommendedLengthMet: false,
      error:
        'CONAN_ENTITLEMENT_SECRET is missing or shorter than 16 characters. Set a stable 32+ character secret in Vercel Environment Variables to verify or issue subscriptions safely.',
    };
  }

  return {
    configured: false,
    mode: 'development',
    rotationActive: previous.length >= MIN_SECRET_LENGTH,
    recommendedLengthMet: false,
    error:
      'CONAN_ENTITLEMENT_SECRET is not set. Using a deterministic local development key only; production requires a stable environment secret.',
  };
}

function getSigningSecret() {
  const primary = (process.env.CONAN_ENTITLEMENT_SECRET || '').trim();
  if (primary.length >= MIN_SECRET_LENGTH) {
    return { secret: primary, error: null };
  }
  if (isProductionRuntime()) {
    return {
      secret: null,
      error:
        'Subscription signing secret (CONAN_ENTITLEMENT_SECRET) is not configured on the server. Existing paid plans are preserved and not downgraded.',
    };
  }
  return { secret: devOnlyFallbackSecret, error: null };
}

function getVerificationSecrets() {
  const secrets = [];
  const primary = (process.env.CONAN_ENTITLEMENT_SECRET || '').trim();
  const previous = (process.env.CONAN_ENTITLEMENT_SECRET_PREVIOUS || '').trim();

  if (primary.length >= MIN_SECRET_LENGTH) secrets.push(primary);
  if (previous.length >= MIN_SECRET_LENGTH && previous !== primary) secrets.push(previous);

  if (secrets.length === 0 && !isProductionRuntime()) {
    secrets.push(devOnlyFallbackSecret);
  }
  return secrets;
}

export function validateProductionEntitlementConfig() {
  const status = getEntitlementSecretStatus();
  if (status.mode === 'production' && !status.configured) {
    console.error(`[CONAN BILLING CONFIG ERROR] ${status.error}`);
  } else if (status.mode === 'development' && !status.configured) {
    console.warn(`[CONAN BILLING DEV NOTICE] ${status.error}`);
  }
  return status;
}

export function getUtcDateKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function computeDaysRemaining(expiresAtIso, nowMs = Date.now()) {
  if (!expiresAtIso) return 0;
  const expiryMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiryMs) || expiryMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((expiryMs - nowMs) / (24 * 60 * 60 * 1000)));
}

/**
 * Safe renewal period calculation: never erases remaining validity when renewing
 * an active paid subscription before expiry.
 */
export function computeRenewedSubscriptionPeriod({ existingExpiresAtIso, durationDays, nowMs = Date.now() }) {
  const safeDays = Math.max(1, Math.floor(Number(durationDays) || 28));
  const existingMs = existingExpiresAtIso ? Date.parse(existingExpiresAtIso) : NaN;
  const baseMs = Number.isFinite(existingMs) && existingMs > nowMs ? existingMs : nowMs;
  const startedAtIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(baseMs + safeDays * 24 * 60 * 60 * 1000).toISOString();
  const extendedFromExisting = Number.isFinite(existingMs) && existingMs > nowMs;
  return {
    startedAtIso,
    expiresAtIso,
    durationDays: safeDays,
    extendedFromExisting,
  };
}

export function signEntitlementToken(payload) {
  const { secret, error } = getSigningSecret();
  if (!secret) {
    const err = new Error(error || 'CONAN_ENTITLEMENT_SECRET is missing.');
    err.code = 'ENTITLEMENT_SECRET_MISSING';
    err.statusCode = 503;
    throw err;
  }
  const encodedBody = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encodedBody)
    .digest('base64url');
  return `${encodedBody}.${sig}`;
}

export function verifyEntitlementTokenDetailed(token, expectedUid) {
  const verificationSecrets = getVerificationSecrets();
  if (verificationSecrets.length === 0) {
    return { ok: false, reason: 'secret_missing', payload: null };
  }

  if (typeof token !== 'string') {
    return { ok: false, reason: 'empty', payload: null };
  }
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty', payload: null };
  }
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= trimmed.length - 1 || trimmed.length > 4096) {
    return { ok: false, reason: 'malformed', payload: null };
  }

  const encodedBody = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const providedBuf = Buffer.from(providedSig, 'utf8');

  let signatureMatched = false;
  let usedPreviousSecret = false;

  for (let i = 0; i < verificationSecrets.length; i += 1) {
    const expectedSig = crypto
      .createHmac('sha256', verificationSecrets[i])
      .update(encodedBody)
      .digest('base64url');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      signatureMatched = true;
      usedPreviousSecret = i > 0;
      break;
    }
  }

  if (!signatureMatched) {
    return { ok: false, reason: 'invalid_signature', payload: null };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedBody, 'base64url').toString('utf8'));
    if (
      parsed.v !== 1 ||
      parsed.uid !== expectedUid ||
      !parsed.planId ||
      typeof parsed.startsAtIso !== 'string'
    ) {
      return { ok: false, reason: 'invalid_claims', payload: null };
    }
    return { ok: true, reason: 'valid', payload: parsed, usedPreviousSecret };
  } catch {
    return { ok: false, reason: 'invalid_json', payload: null };
  }
}

export function verifyEntitlementToken(token, expectedUid) {
  const result = verifyEntitlementTokenDetailed(token, expectedUid);
  return result.ok ? result.payload : null;
}

function buildFeatureFlags(plan) {
  const spec = getSubscriptionSpec(plan.id);
  return {
    dailyTurnLimit: plan.dailyTurnLimit,
    dailyCoreTurnLimit: plan.dailyCoreTurnLimit,
    periodTurnLimit: plan.periodTurnLimit,
    attachmentsAllowed: Boolean(plan.attachmentsAllowed),
    visualNotesImageAllowed: Boolean(plan.visualNotesImageAllowed),
    priorityRouting: Boolean(plan.priorityRouting),
    maxContextTurns: plan.maxContextTurns,
    highQualityVideosPerDay: spec.highQualityVideosPerDay,
    lowQualityVideosPerDay: spec.lowQualityVideosPerDay,
    isVideoUnlimited: Boolean(spec.isVideoUnlimited),
    dailyStars: spec.dailyStars || 0,
    priorityRendering: Boolean(spec.priorityRendering),
    premiumAiAccess: Boolean(spec.premiumAiAccess),
    premiumExplainerAccess: Boolean(spec.premiumExplainerAccess),
  };
}

/**
 * Single centralized server-side entitlement resolver used by billing status
 * and every premium AI / Visual Notes endpoint.
 * Never trusts a client-supplied planId or role, and never silently downgrades
 * paid users when CONAN_ENTITLEMENT_SECRET is missing in production.
 */
export function resolveSubscriptionEntitlement({
  entitlementToken,
  uid,
  hasPendingPayment = false,
  nowMs = Date.now(),
}) {
  const plans = getConfigurablePlans();
  const secretStatus = getEntitlementSecretStatus();

  if (secretStatus.mode === 'production' && !secretStatus.configured) {
    const hasToken = typeof entitlementToken === 'string' && entitlementToken.trim().length > 0;
    return {
      plan: plans.free,
      planId: 'free',
      state: hasToken ? SUBSCRIPTION_STATES.CONFIG_ERROR : SUBSCRIPTION_STATES.FREE,
      status: hasToken ? 'config_error' : 'active',
      startsAtIso: null,
      expiresAtIso: null,
      daysRemaining: 0,
      expiredFromPlan: null,
      verifiedByServer: false,
      secretConfigured: false,
      needsTokenRefresh: false,
      features: buildFeatureFlags(plans.free),
      error: hasToken ? secretStatus.error : null,
    };
  }

  const verifiedResult = verifyEntitlementTokenDetailed(entitlementToken, uid);
  const verified = verifiedResult.ok ? verifiedResult.payload : null;

  if (!verified || verified.planId === 'free') {
    const state = hasPendingPayment ? SUBSCRIPTION_STATES.PAYMENT_PENDING : SUBSCRIPTION_STATES.FREE;
    return {
      plan: plans.free,
      planId: 'free',
      state,
      status: verified?.status === 'cancelled' ? 'cancelled' : 'active',
      startsAtIso: verified?.startsAtIso || null,
      expiresAtIso: verified?.expiresAtIso || null,
      daysRemaining: 0,
      expiredFromPlan: null,
      verifiedByServer: Boolean(verified),
      secretConfigured: secretStatus.configured,
      needsTokenRefresh: false,
      features: buildFeatureFlags(plans.free),
    };
  }

  if (verified.status === 'cancelled') {
    const state = hasPendingPayment ? SUBSCRIPTION_STATES.PAYMENT_PENDING : SUBSCRIPTION_STATES.FREE;
    return {
      plan: plans.free,
      planId: 'free',
      state,
      status: 'cancelled',
      startsAtIso: verified.startsAtIso,
      expiresAtIso: verified.expiresAtIso || null,
      daysRemaining: 0,
      expiredFromPlan: verified.planId,
      verifiedByServer: true,
      secretConfigured: secretStatus.configured,
      needsTokenRefresh: false,
      features: buildFeatureFlags(plans.free),
    };
  }

  if (verified.expiresAtIso) {
    const expiryMs = Date.parse(verified.expiresAtIso);
    if (Number.isFinite(expiryMs) && nowMs > expiryMs) {
      const state = hasPendingPayment
        ? SUBSCRIPTION_STATES.PAYMENT_PENDING
        : PAID_PLAN_IDS.has(verified.planId)
          ? SUBSCRIPTION_STATES.PRO_EXPIRED
          : SUBSCRIPTION_STATES.FREE;
      return {
        plan: plans.free,
        planId: 'free',
        state,
        status: 'expired',
        startsAtIso: verified.startsAtIso,
        expiresAtIso: verified.expiresAtIso,
        daysRemaining: 0,
        expiredFromPlan: verified.planId,
        verifiedByServer: true,
        secretConfigured: secretStatus.configured,
        needsTokenRefresh: false,
        features: buildFeatureFlags(plans.free),
      };
    }
  }

  const plan = getPlanConfig(verified.planId);
  const spec = getSubscriptionSpec(plan.id);
  const state =
    plan.id === 'trial' ? SUBSCRIPTION_STATES.TRIAL : SUBSCRIPTION_STATES.PRO_ACTIVE;
  const entitlementWindow = computeEntitlementWindow({
    planId: plan.id,
    startsAtIso: verified.startsAtIso,
    expiresAtIso: verified.expiresAtIso || null,
    nowMs,
  });
  return {
    plan,
    planId: plan.id,
    state,
    status: 'active',
    startsAtIso: verified.startsAtIso,
    expiresAtIso: verified.expiresAtIso || null,
    daysRemaining: computeDaysRemaining(verified.expiresAtIso, nowMs),
    remainingHours: entitlementWindow.remainingHours,
    amountPaise: typeof verified.amountPaise === 'number' ? verified.amountPaise : spec.pricePaise,
    amountInr: typeof verified.amountInr === 'number' ? verified.amountInr : spec.priceInr,
    expiredFromPlan: null,
    verifiedByServer: true,
    secretConfigured: secretStatus.configured,
    needsTokenRefresh: Boolean(verifiedResult.usedPreviousSecret),
    entitlementWindow,
    features: buildFeatureFlags(plan),
  };
}

export function resolveActiveEntitlement(entitlementToken, uid, nowMs = Date.now()) {
  return resolveSubscriptionEntitlement({ entitlementToken, uid, nowMs });
}

const dailyQuotaMap = new Map();
const activatedTrialUsers = new Set();

export function hasActivatedTrialOnServer(uid) {
  return activatedTrialUsers.has(uid);
}

export function markTrialActivatedOnServer(uid) {
  while (activatedTrialUsers.size >= 10_000) {
    const oldest = activatedTrialUsers.values().next().value;
    if (oldest === undefined) break;
    activatedTrialUsers.delete(oldest);
  }
  activatedTrialUsers.add(uid);
}

export function checkAndConsumePlanQuota(params) {
  const plan = params.entitlement.plan;
  const today = getUtcDateKey(params.nowMs);

  if (dailyQuotaMap.size > 5000) {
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

  // Sync floor upward from Firestore-backed usage count if supplied (never lowers server count)
  if (typeof params.persistedTurnsUsed === 'number' && Number.isFinite(params.persistedTurnsUsed)) {
    const persistedFloor = Math.max(0, Math.floor(params.persistedTurnsUsed));
    if (persistedFloor > rec.turnsUsed) {
      rec.turnsUsed = persistedFloor;
    }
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
      resetDate: today,
      error:
        'Image and study document uploads require the free 7-Day Trial or a Conan Plus / Pro plan.',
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
      resetDate: today,
      error:
        plan.id === 'free'
          ? `You have used all ${plan.dailyTurnLimit} free study turns for today. Start your free 7-day trial or upgrade to Daily Pass (₹4) or Monthly Plus (₹119) to continue.`
          : `You have reached today's ${plan.dailyTurnLimit}-turn fair-use limit for ${plan.name}. Your daily limit resets at 00:00 UTC.`,
    };
  }

  let effectiveTargetModel = params.desiredModel;
  let downgradedToSwift = false;

  if (
    effectiveTargetModel === 'gemini-4-hydrogen' &&
    rec.coreTurnsUsed >= plan.dailyCoreTurnLimit
  ) {
    effectiveTargetModel = 'gemini-3.1-flash-lite';
    downgradedToSwift = true;
  }

  rec.turnsUsed += 1;
  if (effectiveTargetModel === 'gemini-4-hydrogen') {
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
    downgradedToSwift,
    resetDate: today,
  };
}

export function refundPlanQuota(params) {
  const today = getUtcDateKey(params.nowMs);
  const rec = dailyQuotaMap.get(params.userId);
  if (!rec || rec.resetDate !== today) return;
  rec.turnsUsed = Math.max(0, rec.turnsUsed - 1);
  if (params.usedCore) {
    rec.coreTurnsUsed = Math.max(0, rec.coreTurnsUsed - 1);
  }
}

// ---------------------------------------------------------------------------
// SERVER-ENFORCED GUEST RESOURCE LIMITS (Very limited trial, max 3 images)
// ---------------------------------------------------------------------------
export const GUEST_DAILY_CHAT_LIMIT = 5;
export const GUEST_MAX_IMAGE_GENERATIONS = 3;

const guestChatQuotaMap = new Map();
const guestImageQuotaMap = new Map();

function normalizeGuestKey(rawKey) {
  const clean = String(rawKey || 'anon').trim().slice(0, 80) || 'anon';
  return `guest:${clean}`;
}

export function getGuestQuotaSnapshot(rawKey) {
  const key = normalizeGuestKey(rawKey);
  const today = getUtcDateKey();
  const chatRec = guestChatQuotaMap.get(key);
  const chatTurnsUsed = chatRec && chatRec.resetDate === today ? chatRec.turnsUsed : 0;
  const imgRec = guestImageQuotaMap.get(key);
  const imageGensUsed = imgRec ? imgRec.count : 0;

  return {
    chatTurnsUsed,
    chatTurnLimit: GUEST_DAILY_CHAT_LIMIT,
    chatTurnsRemaining: Math.max(0, GUEST_DAILY_CHAT_LIMIT - chatTurnsUsed),
    imageGensUsed,
    imageGenLimit: GUEST_MAX_IMAGE_GENERATIONS,
    imageGensRemaining: Math.max(0, GUEST_MAX_IMAGE_GENERATIONS - imageGensUsed),
  };
}

export function checkAndConsumeGuestChatQuota(rawKey) {
  const key = normalizeGuestKey(rawKey);
  const today = getUtcDateKey();

  if (guestChatQuotaMap.size > 5000) {
    for (const [k, v] of guestChatQuotaMap.entries()) {
      if (v.resetDate !== today) {
        guestChatQuotaMap.delete(k);
      }
    }
  }

  let rec = guestChatQuotaMap.get(key);
  if (!rec || rec.resetDate !== today) {
    rec = { resetDate: today, turnsUsed: 0 };
    guestChatQuotaMap.set(key, rec);
  }

  if (rec.turnsUsed >= GUEST_DAILY_CHAT_LIMIT) {
    return {
      allowed: false,
      planId: 'guest',
      dailyTurnsUsed: rec.turnsUsed,
      dailyTurnLimit: GUEST_DAILY_CHAT_LIMIT,
      dailyTurnsRemaining: 0,
      error: `You have reached the Guest limit (${GUEST_DAILY_CHAT_LIMIT} chat turns). Sign in free to continue with higher limits and saved chat history.`,
    };
  }

  rec.turnsUsed += 1;
  return {
    allowed: true,
    planId: 'guest',
    dailyTurnsUsed: rec.turnsUsed,
    dailyTurnLimit: GUEST_DAILY_CHAT_LIMIT,
    dailyTurnsRemaining: Math.max(0, GUEST_DAILY_CHAT_LIMIT - rec.turnsUsed),
  };
}

export function refundGuestChatQuota(rawKey) {
  const key = normalizeGuestKey(rawKey);
  const today = getUtcDateKey();
  const rec = guestChatQuotaMap.get(key);
  if (!rec || rec.resetDate !== today) return;
  rec.turnsUsed = Math.max(0, rec.turnsUsed - 1);
}

export function checkAndConsumeGuestImageQuota(rawKey) {
  const key = normalizeGuestKey(rawKey);

  if (guestImageQuotaMap.size > 5000) {
    const oldestKey = guestImageQuotaMap.keys().next().value;
    if (oldestKey) guestImageQuotaMap.delete(oldestKey);
  }

  let rec = guestImageQuotaMap.get(key);
  if (!rec) {
    rec = { count: 0 };
    guestImageQuotaMap.set(key, rec);
  }

  if (rec.count >= GUEST_MAX_IMAGE_GENERATIONS) {
    return {
      allowed: false,
      imageGensUsed: rec.count,
      imageGenLimit: GUEST_MAX_IMAGE_GENERATIONS,
      imageGensRemaining: 0,
      error: `Guest accounts are limited to ${GUEST_MAX_IMAGE_GENERATIONS} image generations. Sign in free to unlock more features.`,
    };
  }

  rec.count += 1;
  return {
    allowed: true,
    imageGensUsed: rec.count,
    imageGenLimit: GUEST_MAX_IMAGE_GENERATIONS,
    imageGensRemaining: Math.max(0, GUEST_MAX_IMAGE_GENERATIONS - rec.count),
  };
}

export function refundGuestImageQuota(rawKey) {
  const key = normalizeGuestKey(rawKey);
  const rec = guestImageQuotaMap.get(key);
  if (!rec) return;
  rec.count = Math.max(0, rec.count - 1);
}

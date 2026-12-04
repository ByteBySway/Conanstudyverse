import crypto from 'node:crypto';
import { getConfigurablePlans, getPlanConfig } from './pricingAndModels.js';

const ephemeralRuntimeSecret = crypto.randomBytes(32).toString('hex');

function getEntitlementSigningSecret() {
  const configured = (process.env.CONAN_ENTITLEMENT_SECRET || '').trim();
  if (configured.length >= 16) return configured;
  return ephemeralRuntimeSecret;
}

export function signEntitlementToken(payload) {
  const encodedBody = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEntitlementSigningSecret())
    .update(encodedBody)
    .digest('base64url');
  return `${encodedBody}.${sig}`;
}

export function verifyEntitlementToken(token, expectedUid) {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= trimmed.length - 1 || trimmed.length > 4096) {
    return null;
  }

  const encodedBody = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getEntitlementSigningSecret())
    .update(encodedBody)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedBody, 'base64url').toString('utf8'));
    if (
      parsed.v !== 1 ||
      parsed.uid !== expectedUid ||
      !parsed.planId ||
      typeof parsed.startsAtIso !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveActiveEntitlement(entitlementToken, uid, nowMs = Date.now()) {
  const plans = getConfigurablePlans();
  const verified = verifyEntitlementToken(entitlementToken, uid);

  if (!verified || verified.planId === 'free') {
    return {
      plan: plans.free,
      planId: 'free',
      status: 'active',
      startsAtIso: null,
      expiresAtIso: null,
      expiredFromPlan: null,
      verifiedByServer: Boolean(verified),
    };
  }

  if (verified.status === 'cancelled') {
    return {
      plan: plans.free,
      planId: 'free',
      status: 'cancelled',
      startsAtIso: verified.startsAtIso,
      expiresAtIso: verified.expiresAtIso,
      expiredFromPlan: verified.planId,
      verifiedByServer: true,
    };
  }

  if (verified.expiresAtIso) {
    const expiryMs = Date.parse(verified.expiresAtIso);
    if (Number.isFinite(expiryMs) && nowMs > expiryMs) {
      return {
        plan: plans.free,
        planId: 'free',
        status: 'expired',
        startsAtIso: verified.startsAtIso,
        expiresAtIso: verified.expiresAtIso,
        expiredFromPlan: verified.planId,
        verifiedByServer: true,
      };
    }
  }

  const plan = getPlanConfig(verified.planId);
  return {
    plan,
    planId: plan.id,
    status: 'active',
    startsAtIso: verified.startsAtIso,
    expiresAtIso: verified.expiresAtIso,
    expiredFromPlan: null,
    verifiedByServer: true,
  };
}

const dailyQuotaMap = new Map();
const activatedTrialUsers = new Set();

export function hasActivatedTrialOnServer(uid) {
  return activatedTrialUsers.has(uid);
}

export function markTrialActivatedOnServer(uid) {
  if (activatedTrialUsers.size > 10_000) {
    activatedTrialUsers.clear();
  }
  activatedTrialUsers.add(uid);
}

export function checkAndConsumePlanQuota(params) {
  const plan = params.entitlement.plan;
  const today = new Date().toISOString().slice(0, 10);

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
      error:
        plan.id === 'free'
          ? `You have used all ${plan.dailyTurnLimit} free study turns for today. Start your free 7-day trial or upgrade to Conan Plus (₹49/28 days) to continue.`
          : `You have reached today's ${plan.dailyTurnLimit}-turn fair-use limit for ${plan.name}. Your daily limit resets tomorrow.`,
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
  };
}

export function refundPlanQuota(params) {
  const today = new Date().toISOString().slice(0, 10);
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
  const today = new Date().toISOString().slice(0, 10);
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
  const today = new Date().toISOString().slice(0, 10);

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
  const today = new Date().toISOString().slice(0, 10);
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


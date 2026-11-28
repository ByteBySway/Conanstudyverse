import crypto from 'node:crypto';
import {
  getConfigurablePlans,
  getPlanConfig,
  type GeminiExecutionModelId,
  type PlanTierId,
  type SubscriptionPlanConfig,
} from './pricingAndModels.ts';

export interface SignedEntitlementPayload {
  v: 1;
  uid: string;
  planId: PlanTierId;
  status: 'active' | 'cancelled';
  startsAtIso: string;
  expiresAtIso: string | null;
  orderId?: string;
  paymentId?: string;
  issuedAtIso: string;
}

export interface ResolvedEntitlement {
  plan: SubscriptionPlanConfig;
  planId: PlanTierId;
  status: 'active' | 'expired' | 'cancelled';
  startsAtIso: string | null;
  expiresAtIso: string | null;
  expiredFromPlan: PlanTierId | null;
  verifiedByServer: boolean;
}

export interface PlanQuotaStatus {
  allowed: boolean;
  planId: PlanTierId;
  dailyTurnsUsed: number;
  dailyTurnLimit: number;
  dailyTurnsRemaining: number;
  coreTurnsUsedToday: number;
  dailyCoreTurnLimit: number;
  effectiveTargetModel: GeminiExecutionModelId;
  downgradedToSwift: boolean;
  error?: string;
}

const ephemeralRuntimeSecret = crypto.randomBytes(32).toString('hex');

function getEntitlementSigningSecret(): string {
  const configured = (process.env.CONAN_ENTITLEMENT_SECRET || '').trim();
  if (configured.length >= 16) return configured;

  const rzpSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (rzpSecret.length >= 12) {
    return crypto.createHash('sha256').update(`conan_entitlement:${rzpSecret}`).digest('hex');
  }

  return ephemeralRuntimeSecret;
}

export function signEntitlementToken(payload: SignedEntitlementPayload): string {
  const encodedBody = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEntitlementSigningSecret())
    .update(encodedBody)
    .digest('base64url');
  return `${encodedBody}.${sig}`;
}

export function verifyEntitlementToken(
  token: unknown,
  expectedUid: string,
): SignedEntitlementPayload | null {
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
    const parsed = JSON.parse(
      Buffer.from(encodedBody, 'base64url').toString('utf8'),
    ) as SignedEntitlementPayload;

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

export function resolveActiveEntitlement(
  entitlementToken: unknown,
  uid: string,
  nowMs = Date.now(),
): ResolvedEntitlement {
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

interface DailyPlanCounter {
  resetDate: string;
  turnsUsed: number;
  coreTurnsUsed: number;
}

const dailyQuotaMap = new Map<string, DailyPlanCounter>();
const activatedTrialUsers = new Set<string>();

export function hasActivatedTrialOnServer(uid: string): boolean {
  return activatedTrialUsers.has(uid);
}

export function markTrialActivatedOnServer(uid: string): void {
  if (activatedTrialUsers.size > 10_000) {
    activatedTrialUsers.clear();
  }
  activatedTrialUsers.add(uid);
}

export function checkAndConsumePlanQuota(params: {
  userId: string;
  entitlement: ResolvedEntitlement;
  desiredModel: GeminiExecutionModelId;
  hasAttachment: boolean;
}): PlanQuotaStatus {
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
          ? `You have used all ${plan.dailyTurnLimit} free study turns for today. Start your free 7-day trial or upgrade to Conan Plus (₹50/month) to continue.`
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

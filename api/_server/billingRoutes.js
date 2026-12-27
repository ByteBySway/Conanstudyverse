import crypto from 'node:crypto';
import express from 'express';
import { getRecentAiTelemetry } from './aiRouter.js';
import {
  DAILY_RESET_TIMEZONE,
  SUBSCRIPTION_STATES,
  getEntitlementSecretStatus,
  hasActivatedTrialOnServer,
  markTrialActivatedOnServer,
  resolveSubscriptionEntitlement,
  signEntitlementToken,
  validateProductionEntitlementConfig,
} from './entitlementService.js';
import { getAdminAuth } from './firebaseAdmin.js';
import {
  getBillingSupportEmail,
  getConfigurablePlans,
  getPlanConfig,
  getUsdToInrRate,
} from './pricingAndModels.js';
import {
  deriveSubscriptionBadge,
  globalStudentHubStore,
  verifyBadgeAttestation,
} from './studentHubService.js';

import {
  ALL_PAID_PLAN_IDS,
  computePlanActivationPeriod,
  getSubscriptionSpec,
  validatePlanAmountPaise,
} from './subscriptionConfig.js';
import { getVideoAllowanceSnapshot } from './videoCreditService.js';
import { claimDailyLoginStars, getDailyLoginStarStatus } from './starRewardService.js';

const ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';
const MERCHANT_UPI_ID = (process.env.CONAN_MERCHANT_UPI_ID || 'mallickhimanshusekhar1@okaxis').trim();
const MERCHANT_NAME = 'CONAN AI';
const QR_IMAGE_PATH = '/assets/aistudio/GooglePay_QR_6c925680.png';

const PAID_PLAN_IDS = ALL_PAID_PLAN_IDS;
const ALLOWED_UPI_APPS = new Set(['google_pay_upi', 'phonepe_upi']);

// Lightweight in-process duplicate guard complementing atomic Firestore utr_locks/{utr}.
const submittedUtrs = new Set();
const recentUpiSubmissions = [];
const pendingRazorpayOrders = new Map();
const usedRazorpayPaymentIds = new Set();

function getRazorpayCredentials() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    enabled: Boolean(keyId && keySecret),
    webhookEnabled: Boolean(webhookSecret),
  };
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createSlidingWindowLimiter({ windowMs, maxRequests, label }) {
  const buckets = new Map();
  return function rateLimitMiddleware(req, res, next) {
    const key = req.authUid ? `uid:${req.authUid}` : `ip:${req.ip || 'unknown'}`;
    const now = Date.now();
    const existing = buckets.get(key) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        ok: false,
        error: `Too many ${label} requests. Please wait a moment and try again.`,
      });
      return;
    }
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > 10_000) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
    next();
  };
}

const billingReadLimiter = createSlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  label: 'billing',
});

const billingSensitiveLimiter = createSlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 8,
  label: 'payment submission',
});

const billingAdminLimiter = createSlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  label: 'admin billing',
});

async function requireFirebaseAuth(req, res, next) {
  try {
    const authHeader = req.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ ok: false, error: 'Please sign in to manage your CONAN AI plan.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token || token.length > 4096) {
      res.status(401).json({ ok: false, error: 'Invalid session. Please sign in again.' });
      return;
    }

    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid;
    req.authEmail = typeof decoded.email === 'string' ? decoded.email.toLowerCase() : '';
    req.authEmailVerified = Boolean(decoded.email_verified);
    next();
  } catch {
    if (!res.headersSent) {
      res.status(401).json({ ok: false, error: 'Session expired. Please sign in again.' });
    }
  }
}

function requireAdmin(req, res, next) {
  if (req.authEmail !== ADMIN_EMAIL || !req.authEmailVerified) {
    res.status(403).json({ ok: false, error: 'Admin privileges required.' });
    return;
  }
  next();
}

function handleEntitlementSignError(res, err) {
  if (err && err.code === 'ENTITLEMENT_SECRET_MISSING') {
    res.status(503).json({
      ok: false,
      code: 'ENTITLEMENT_SECRET_MISSING',
      error: err.message,
    });
    return true;
  }
  return false;
}

export function createBillingRouter() {
  validateProductionEntitlementConfig();

  const router = express.Router();

  router.get('/billing/health', (_req, res) => {
    const secretStatus = getEntitlementSecretStatus();
    const rzp = getRazorpayCredentials();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      entitlementSecretConfigured: secretStatus.configured,
      rotationActive: secretStatus.rotationActive,
      recommendedLengthMet: secretStatus.recommendedLengthMet,
      mode: secretStatus.mode,
      merchantUpiConfigured: Boolean(process.env.CONAN_MERCHANT_UPI_ID?.trim()),
      razorpayEnabled: rzp.enabled,
      razorpayWebhookEnabled: rzp.webhookEnabled,
      dailyResetTimezone: DAILY_RESET_TIMEZONE,
      warning: secretStatus.configured ? null : secretStatus.error,
    });
  });

  router.get('/billing/config', (_req, res) => {
    const plans = getConfigurablePlans();
    const secretStatus = getEntitlementSecretStatus();
    const rzp = getRazorpayCredentials();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      currency: 'INR',
      paymentMode: 'upi_qr_direct',
      preferredMethod: 'google_pay_upi',
      supportedUpiApps: ['google_pay_upi', 'phonepe_upi'],
      merchantUpiId: MERCHANT_UPI_ID,
      merchantName: MERCHANT_NAME,
      qrImagePath: QR_IMAGE_PATH,
      supportEmail: getBillingSupportEmail(),
      usdToInrRate: getUsdToInrRate(),
      dailyResetTimezone: DAILY_RESET_TIMEZONE,
      entitlementSecretConfigured: secretStatus.configured,
      razorpayEnabled: rzp.enabled,
      razorpayKeyId: rzp.enabled ? rzp.keyId : '',
      plans: [
        plans.free,
        plans.trial,
        plans.daily_pass,
        plans.weekly_pass,
        plans.monthly_plus,
        plans.quarterly_pro,
        plans.annual_unlimited,
      ],
      legacyPlans: [plans.plus_monthly, plans.plus_quarterly, plans.pro_yearly],
      dailyStarTimezone: 'Asia/Kolkata',
    });
  });

  router.post('/billing/status', requireFirebaseAuth, billingReadLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const hasPendingPayment = body.hasPendingPayment === true;
    const resolved = resolveSubscriptionEntitlement({
      entitlementToken: body.entitlementToken,
      uid,
      hasPendingPayment,
    });

    if (resolved.state === SUBSCRIPTION_STATES.CONFIG_ERROR) {
      res.status(503).json({
        ok: false,
        code: 'ENTITLEMENT_SECRET_MISSING',
        state: SUBSCRIPTION_STATES.CONFIG_ERROR,
        secretConfigured: false,
        error:
          resolved.error ||
          'CONAN_ENTITLEMENT_SECRET is missing on the server. Existing paid access is preserved and not downgraded.',
      });
      return;
    }

    const verifiedBadge =
      typeof body.badgeSignature === 'string' && body.badgeSignature
        ? verifyBadgeAttestation(body.badgeSignature, uid)
        : { hmacAuthentic: false, verifiedLifetimeStars: 0, verifiedWeeklyStars: 0 };
    const storedStudent = globalStudentHubStore.students.get(uid);
    const knownStars = Math.max(
      storedStudent?.lifetimeStars || 0,
      verifiedBadge.hmacAuthentic ? verifiedBadge.verifiedLifetimeStars : 0,
    );
    const knownWeeklyStars = Math.max(
      storedStudent?.weeklyStars || 0,
      verifiedBadge.hmacAuthentic ? verifiedBadge.verifiedWeeklyStars : 0,
    );
    const badge = deriveSubscriptionBadge(
      body.entitlementToken,
      uid,
      Date.now(),
      knownStars,
      knownWeeklyStars,
    );

    let refreshedEntitlementToken = null;
    if (resolved.needsTokenRefresh && resolved.planId !== 'free' && resolved.startsAtIso) {
      try {
        refreshedEntitlementToken = signEntitlementToken({
          v: 1,
          uid,
          planId: resolved.planId,
          status: 'active',
          startsAtIso: resolved.startsAtIso,
          expiresAtIso: resolved.expiresAtIso,
          issuedAtIso: new Date().toISOString(),
        });
      } catch {
        refreshedEntitlementToken = null;
      }
    }

    const firestoreUsed = Number.isFinite(Number(body.firestoreUsed))
      ? Math.max(0, Math.floor(Number(body.firestoreUsed)))
      : 0;
    const videoAllowance = getVideoAllowanceSnapshot({
      uid,
      entitlement: resolved,
      firestoreUsed,
    });
    const dailyStarReward = getDailyLoginStarStatus({ uid, entitlement: resolved });

    res.json({
      ok: true,
      state: resolved.state,
      planId: resolved.planId,
      planName: resolved.plan?.name || 'Free Starter',
      status: resolved.status,
      amountPaise: resolved.amountPaise ?? 0,
      amountInr: resolved.amountInr ?? 0,
      startsAtIso: resolved.startsAtIso,
      expiresAtIso: resolved.expiresAtIso,
      daysRemaining: resolved.daysRemaining,
      remainingHours: resolved.remainingHours ?? 0,
      expiredFromPlan: resolved.expiredFromPlan,
      secretConfigured: resolved.secretConfigured,
      entitlementWindow: resolved.entitlementWindow || null,
      videoAllowance,
      dailyStarReward,
      features: resolved.features,
      refreshedEntitlementToken,
      badgeTier: badge.badgeTier,
      badgeLabel: badge.badgeLabel,
      badgeSource: badge.badgeSource,
      badgeSignature: badge.badgeSignature,
    });
  });

  router.post('/billing/video-allowance', requireFirebaseAuth, billingReadLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const resolved = resolveSubscriptionEntitlement({
      entitlementToken: body.entitlementToken,
      uid,
    });
    const firestoreUsed = Number.isFinite(Number(body.firestoreUsed))
      ? Math.max(0, Math.floor(Number(body.firestoreUsed)))
      : 0;
    res.json({
      ok: true,
      videoAllowance: getVideoAllowanceSnapshot({ uid, entitlement: resolved, firestoreUsed }),
    });
  });

  router.post('/billing/rewards/status', requireFirebaseAuth, billingReadLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const resolved = resolveSubscriptionEntitlement({
      entitlementToken: body.entitlementToken,
      uid,
    });
    res.json({
      ok: true,
      dailyStarReward: getDailyLoginStarStatus({ uid, entitlement: resolved }),
    });
  });

  router.post('/billing/rewards/claim-daily-stars', requireFirebaseAuth, billingSensitiveLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const resolved = resolveSubscriptionEntitlement({
      entitlementToken: body.entitlementToken,
      uid,
    });
    if (resolved.state === SUBSCRIPTION_STATES.CONFIG_ERROR) {
      res.status(503).json({
        ok: false,
        code: 'ENTITLEMENT_SECRET_MISSING',
        error: resolved.error || 'Server configuration unavailable.',
      });
      return;
    }
    const result = claimDailyLoginStars({ uid, entitlement: resolved });
    if (!result.ok) {
      res.status(result.code === 'ALREADY_CLAIMED' ? 409 : 403).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/billing/trial/activate', requireFirebaseAuth, billingSensitiveLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    if (body.consentAccepted !== true) {
      res.status(400).json({
        ok: false,
        error: 'Please check the opt-in confirmation box to activate your free 7-day trial.',
      });
      return;
    }

    if (body.clientTrialAlreadyUsed === true || hasActivatedTrialOnServer(uid)) {
      res.status(409).json({
        ok: false,
        error: 'Your free 7-day Pro Trial has already been used on this account.',
      });
      return;
    }

    const trialPlan = getPlanConfig('trial');
    const durationDays = trialPlan.durationDays || 7;
    const now = Date.now();
    const startsAtIso = new Date(now).toISOString();
    const expiresAtIso = new Date(now + durationDays * 24 * 60 * 60 * 1000).toISOString();

    let entitlementToken;
    try {
      entitlementToken = signEntitlementToken({
        v: 1,
        uid,
        planId: 'trial',
        status: 'active',
        startsAtIso,
        expiresAtIso,
        issuedAtIso: startsAtIso,
      });
    } catch (err) {
      if (handleEntitlementSignError(res, err)) return;
      throw err;
    }

    markTrialActivatedOnServer(uid);

    res.json({
      ok: true,
      state: SUBSCRIPTION_STATES.TRIAL,
      planId: 'trial',
      startsAtIso,
      expiresAtIso,
      entitlementToken,
    });
  });

  router.post('/billing/upi/submit-utr', requireFirebaseAuth, billingSensitiveLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    if (typeof body.planId !== 'string' || !PAID_PLAN_IDS.has(body.planId)) {
      res.status(400).json({ ok: false, error: 'Please select a valid Conan Plus or Pro plan.' });
      return;
    }

    const plan = getPlanConfig(body.planId);
    const spec = getSubscriptionSpec(body.planId);

    // Enforce exact amount validation in integer paise (prevents client price tampering)
    if (body.amountPaise !== undefined && body.amountPaise !== null) {
      const check = validatePlanAmountPaise(body.planId, body.amountPaise);
      if (!check.ok) {
        res.status(400).json({ ok: false, code: 'AMOUNT_MISMATCH', error: check.error });
        return;
      }
    } else if (body.amountInr !== undefined && body.amountInr !== null) {
      const numericInr = Number(body.amountInr);
      if (!Number.isFinite(numericInr) || numericInr <= 0) {
        res.status(400).json({ ok: false, code: 'AMOUNT_MISMATCH', error: 'Invalid payment amount.' });
        return;
      }
      const submittedPaise = Math.round(numericInr * 100);
      const check = validatePlanAmountPaise(body.planId, submittedPaise);
      if (!check.ok) {
        res.status(400).json({ ok: false, code: 'AMOUNT_MISMATCH', error: check.error });
        return;
      }
    }

    const upiApp =
      typeof body.upiApp === 'string' && ALLOWED_UPI_APPS.has(body.upiApp)
        ? body.upiApp
        : 'google_pay_upi';

    const cleanUtr =
      typeof body.utrNumber === 'string' ? body.utrNumber.replace(/\s+/g, '').trim() : '';

    if (!/^\d{12}$/.test(cleanUtr)) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid 12-digit UPI UTR / Transaction Reference number.',
      });
      return;
    }

    if (submittedUtrs.has(cleanUtr)) {
      res.status(409).json({
        ok: false,
        code: 'DUPLICATE_UTR',
        error: 'This 12-digit UTR number has already been submitted for verification.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const shortCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const receiptNumber = `UPI-${nowIso.slice(0, 10).replace(/-/g, '')}-${shortCode}`;
    const submissionId = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

    let payerUpiMasked = '';
    if (typeof body.payerUpiId === 'string' && body.payerUpiId.trim()) {
      const cleaned = body.payerUpiId.trim().slice(0, 80);
      const atIdx = cleaned.indexOf('@');
      if (atIdx > 2) {
        payerUpiMasked = `${cleaned.slice(0, 2)}***${cleaned.slice(atIdx)}`;
      } else {
        payerUpiMasked = cleaned.slice(0, 24);
      }
    }

    while (submittedUtrs.size >= 10_000) {
      const oldest = submittedUtrs.values().next().value;
      if (oldest === undefined) break;
      submittedUtrs.delete(oldest);
    }
    submittedUtrs.add(cleanUtr);

    recentUpiSubmissions.push({
      submissionId,
      userId: uid,
      planId: body.planId,
      amountInr: plan.priceInr,
      upiApp,
      utrNumber: cleanUtr,
      receiptNumber,
      status: 'pending',
      submittedAtIso: nowIso,
    });
    if (recentUpiSubmissions.length > 200) {
      recentUpiSubmissions.shift();
    }

    res.json({
      ok: true,
      submissionId,
      planId: body.planId,
      planName: plan.name,
      durationHours: spec.durationHours,
      durationDays: plan.durationDays,
      amountPaise: spec.pricePaise,
      amountInr: spec.priceInr,
      upiApp,
      utrNumber: cleanUtr,
      upiVpaMasked: payerUpiMasked,
      receiptNumber,
      status: 'pending',
      submittedAtIso: nowIso,
      message: `Payment submitted — awaiting manual verification. Ref: ${receiptNumber} (UTR: ${cleanUtr}).`,
    });
  });

  router.post(
    '/billing/admin/approve-upi',
    requireFirebaseAuth,
    requireAdmin,
    billingAdminLimiter,
    (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    if (
      typeof body.targetUserId !== 'string' ||
      !/^[a-zA-Z0-9_\-]{6,128}$/.test(body.targetUserId.trim())
    ) {
      res.status(400).json({ ok: false, error: 'Valid student user ID is required.' });
      return;
    }

    if (typeof body.planId !== 'string' || !PAID_PLAN_IDS.has(body.planId)) {
      res.status(400).json({ ok: false, error: 'Valid paid plan ID is required.' });
      return;
    }

    const targetUid = body.targetUserId.trim();
    const plan = getPlanConfig(body.planId);
    const spec = getSubscriptionSpec(body.planId);

    // Prefer cryptographically verified entitlement token when extending an active pass
    let existingPlanId =
      typeof body.existingPlanId === 'string' ? body.existingPlanId.trim() : 'free';
    let existingExpiresAtIso =
      typeof body.existingExpiresAtIso === 'string' ? body.existingExpiresAtIso.trim() : null;

    if (typeof body.existingEntitlementToken === 'string' && body.existingEntitlementToken.trim()) {
      const resolved = resolveSubscriptionEntitlement({
        entitlementToken: body.existingEntitlementToken.trim(),
        uid: targetUid,
      });
      if (resolved.state === SUBSCRIPTION_STATES.PRO_ACTIVE && resolved.expiresAtIso) {
        existingPlanId = resolved.planId;
        existingExpiresAtIso = resolved.expiresAtIso;
      } else {
        existingPlanId = 'free';
        existingExpiresAtIso = null;
      }
    } else if (existingExpiresAtIso) {
      const parsedMs = Date.parse(existingExpiresAtIso);
      const maxExtendMs = Date.now() + 400 * 24 * 60 * 60 * 1000;
      if (!Number.isFinite(parsedMs) || parsedMs > maxExtendMs) {
        res.status(400).json({
          ok: false,
          error: 'Existing expiry date is invalid or exceeds the maximum supported extension window.',
        });
        return;
      }
    }

    const {
      action,
      startedAtIso,
      expiresAtIso,
      durationHours,
      durationDays,
      extendedFromExisting,
    } = computePlanActivationPeriod({
      existingPlanId,
      existingExpiresAtIso,
      targetPlanId: body.planId,
    });

    const utrNumber = typeof body.utrNumber === 'string' ? body.utrNumber.replace(/\s+/g, '').trim() : '';
    if (utrNumber && !/^\d{12}$/.test(utrNumber)) {
      res.status(400).json({ ok: false, error: 'Invalid 12-digit UTR number.' });
      return;
    }

    const submissionId =
      typeof body.submissionId === 'string' && /^[a-zA-Z0-9_\-]{4,128}$/.test(body.submissionId.trim())
        ? body.submissionId.trim()
        : '';

    const receiptNumber =
      typeof body.receiptNumber === 'string' && body.receiptNumber.trim()
        ? body.receiptNumber.trim().slice(0, 64)
        : `UPI-${startedAtIso.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    let entitlementToken;
    try {
      entitlementToken = signEntitlementToken({
        v: 1,
        uid: targetUid,
        planId: body.planId,
        status: 'active',
        amountPaise: spec.pricePaise,
        amountInr: spec.priceInr,
        startsAtIso: startedAtIso,
        expiresAtIso,
        orderId: receiptNumber,
        paymentId: utrNumber || receiptNumber,
        submissionId: submissionId || receiptNumber,
        issuedAtIso: startedAtIso,
      });
    } catch (err) {
      if (handleEntitlementSignError(res, err)) return;
      throw err;
    }

    const match = recentUpiSubmissions.find(
      (s) =>
        (submissionId && s.submissionId === submissionId) ||
        (utrNumber && s.utrNumber === utrNumber && s.userId === targetUid),
    );
    if (match) {
      match.status = 'approved';
    }

    res.json({
      ok: true,
      state: SUBSCRIPTION_STATES.PRO_ACTIVE,
      action,
      targetUserId: targetUid,
      submissionId: submissionId || receiptNumber,
      planId: body.planId,
      planName: plan.name,
      amountPaise: spec.pricePaise,
      amountInr: spec.priceInr,
      durationHours,
      durationDays,
      extendedFromExisting,
      startsAtIso: startedAtIso,
      expiresAtIso,
      reviewedAtIso: startedAtIso,
      reviewedBy: req.authEmail,
      receiptNumber,
      entitlementToken,
    });
  });

  router.post(
    '/billing/admin/reject-upi',
    requireFirebaseAuth,
    requireAdmin,
    billingAdminLimiter,
    (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    if (
      typeof body.targetUserId !== 'string' ||
      !/^[a-zA-Z0-9_\-]{6,128}$/.test(body.targetUserId.trim())
    ) {
      res.status(400).json({ ok: false, error: 'Valid student user ID is required.' });
      return;
    }

    if (
      typeof body.submissionId !== 'string' ||
      !/^[a-zA-Z0-9_\-]{4,128}$/.test(body.submissionId.trim())
    ) {
      res.status(400).json({ ok: false, error: 'Valid payment submission ID is required.' });
      return;
    }

    const rejectionReason =
      typeof body.rejectionReason === 'string' ? body.rejectionReason.trim().slice(0, 300) : '';
    if (rejectionReason.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a clear rejection reason (at least 4 characters).',
      });
      return;
    }

    const targetUid = body.targetUserId.trim();
    const submissionId = body.submissionId.trim();
    const reviewedAtIso = new Date().toISOString();

    const match = recentUpiSubmissions.find(
      (s) => s.submissionId === submissionId && s.userId === targetUid,
    );
    if (match) {
      match.status = 'rejected';
    }

    res.json({
      ok: true,
      targetUserId: targetUid,
      submissionId,
      status: 'rejected',
      rejectionReason,
      reviewedAtIso,
      reviewedBy: req.authEmail,
    });
  });

  router.post('/billing/cancel', requireFirebaseAuth, billingSensitiveLimiter, (req, res) => {
    const uid = req.authUid;
    const nowIso = new Date().toISOString();
    let entitlementToken;
    try {
      entitlementToken = signEntitlementToken({
        v: 1,
        uid,
        planId: 'free',
        status: 'cancelled',
        startsAtIso: nowIso,
        expiresAtIso: nowIso,
        issuedAtIso: nowIso,
      });
    } catch (err) {
      if (handleEntitlementSignError(res, err)) return;
      throw err;
    }

    res.json({
      ok: true,
      state: SUBSCRIPTION_STATES.FREE,
      entitlementToken,
      message: 'Switched back to Free Starter plan immediately.',
    });
  });

  router.get('/admin/metrics', requireFirebaseAuth, requireAdmin, billingAdminLimiter, (_req, res) => {
    const recent = getRecentAiTelemetry(100);
    let cacheHits = 0;
    let coreRequests = 0;
    let swiftRequests = 0;
    let totalPromptTokens = 0;
    let totalOutputTokens = 0;
    let totalThoughtsTokens = 0;
    let totalCostUsd = 0;
    let totalCostInr = 0;

    for (const r of recent) {
      if (r.usage.cacheHit) cacheHits += 1;
      if (r.modelUsed === 'gemini-4-hydrogen') coreRequests += 1;
      else swiftRequests += 1;
      totalPromptTokens += r.usage.promptTokens;
      totalOutputTokens += r.usage.candidatesTokens;
      totalThoughtsTokens += r.usage.thoughtsTokens;
      totalCostUsd += r.usage.estimatedCostUsd;
      totalCostInr += r.usage.estimatedCostInr;
    }

    res.json({
      ok: true,
      runtimeTelemetry: {
        totalRequests: recent.length,
        cacheHits,
        coreRequests,
        swiftRequests,
        totalPromptTokens,
        totalOutputTokens,
        totalThoughtsTokens,
        totalCostUsd: Number(totalCostUsd.toFixed(6)),
        totalCostInr: Number(totalCostInr.toFixed(4)),
        recentRequests: recent.slice(0, 25).map((r) => ({
          requestId: r.requestId,
          modelUsed: r.modelUsed,
          taskCategory: r.taskCategory,
          complexity: r.complexity,
          totalTokens: r.usage.totalTokens,
          estimatedCostInr: r.usage.estimatedCostInr,
          cacheHit: r.usage.cacheHit,
          finishReason: r.finishReason,
          latencyMs: r.latencyMs,
          status: r.status,
          timestampIso: r.timestampIso,
        })),
      },
      upiSubmissions: [...recentUpiSubmissions].reverse(),
    });
  });

  // ---------------------------------------------------------------------------
  // AUTOMATIC SECURE PAYMENT ACTIVATION (RAZORPAY HMAC-SHA256 + WEBHOOK)
  // Never trusts client-supplied amounts, fake UTRs, or unverified expiry dates.
  // ---------------------------------------------------------------------------
  router.post('/billing/razorpay/create-order', requireFirebaseAuth, billingSensitiveLimiter, async (req, res) => {
    const uid = req.authUid;
    const rzp = getRazorpayCredentials();
    if (!rzp.enabled) {
      res.status(503).json({
        ok: false,
        code: 'RAZORPAY_NOT_CONFIGURED',
        error:
          'Instant automatic payment activation is not enabled yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof body.planId !== 'string' || !PAID_PLAN_IDS.has(body.planId)) {
      res.status(400).json({ ok: false, error: 'Please select a valid CONAN AI study pass.' });
      return;
    }

    const plan = getPlanConfig(body.planId);
    const spec = getSubscriptionSpec(body.planId);
    const receipt = `CONAN_${body.planId}_${Date.now().toString(36).toUpperCase()}`.slice(0, 40);

    try {
      const authBasic = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
      const apiRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authBasic}`,
        },
        body: JSON.stringify({
          amount: spec.pricePaise,
          currency: 'INR',
          receipt,
          notes: {
            uid,
            planId: body.planId,
            amountPaise: String(spec.pricePaise),
          },
        }),
        signal: AbortSignal.timeout(12_000),
      });

      const order = await apiRes.json().catch(() => null);
      if (!apiRes.ok || !order || typeof order.id !== 'string') {
        res.status(502).json({
          ok: false,
          error: 'Could not create secure payment order with Razorpay. Please try again.',
        });
        return;
      }

      if (pendingRazorpayOrders.size >= 10_000) {
        const oldest = pendingRazorpayOrders.keys().next().value;
        if (oldest !== undefined) pendingRazorpayOrders.delete(oldest);
      }
      pendingRazorpayOrders.set(order.id, {
        uid,
        planId: body.planId,
        amountPaise: spec.pricePaise,
        receipt,
        createdAtMs: Date.now(),
      });

      res.json({
        ok: true,
        keyId: rzp.keyId,
        orderId: order.id,
        amountPaise: spec.pricePaise,
        amountInr: spec.priceInr,
        currency: 'INR',
        planId: body.planId,
        planName: plan.name,
        durationHours: spec.durationHours,
        durationDays: plan.durationDays,
        receipt,
        merchantName: MERCHANT_NAME,
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Unable to reach Razorpay right now. Please try again in a moment.',
      });
    }
  });

  router.post(
    '/billing/razorpay/verify-and-activate',
    requireFirebaseAuth,
    billingSensitiveLimiter,
    async (req, res) => {
      const uid = req.authUid;
      const rzp = getRazorpayCredentials();
      if (!rzp.enabled) {
        res.status(503).json({
          ok: false,
          code: 'RAZORPAY_NOT_CONFIGURED',
          error:
            'Automatic payment verification is not configured on the server yet.',
        });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
      const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
      const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
      const planId = typeof body.planId === 'string' ? body.planId.trim() : '';

      if (
        !/^order_[a-zA-Z0-9]{6,64}$/.test(orderId) ||
        !/^pay_[a-zA-Z0-9]{6,64}$/.test(paymentId) ||
        !/^[a-fA-F0-9]{64}$/.test(signature) ||
        !PAID_PLAN_IDS.has(planId)
      ) {
        res.status(400).json({
          ok: false,
          error: 'Invalid payment verification details received.',
        });
        return;
      }

      if (usedRazorpayPaymentIds.has(paymentId)) {
        res.status(409).json({
          ok: false,
          code: 'DUPLICATE_PAYMENT',
          error: 'This payment has already been verified and activated.',
        });
        return;
      }

      const orderMeta = pendingRazorpayOrders.get(orderId);
      if (orderMeta && (orderMeta.uid !== uid || orderMeta.planId !== planId)) {
        res.status(403).json({
          ok: false,
          error: 'Payment order does not match this account or selected plan.',
        });
        return;
      }

      const expectedSig = crypto
        .createHmac('sha256', rzp.keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      if (!timingSafeEqualStr(expectedSig, signature.toLowerCase())) {
        res.status(400).json({
          ok: false,
          code: 'SIGNATURE_MISMATCH',
          error: 'Payment signature check failed. Your account was not changed.',
        });
        return;
      }

      const plan = getPlanConfig(planId);
      const spec = getSubscriptionSpec(planId);

      // Re-fetch authoritative payment record from Razorpay API to confirm capture, ownership & integer paise amount
      try {
        const authBasic = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
        const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
          headers: { Authorization: `Basic ${authBasic}` },
          signal: AbortSignal.timeout(12_000),
        });
        if (!payRes.ok) {
          res.status(502).json({
            ok: false,
            error: 'Could not confirm payment status with Razorpay. Please retry in a moment.',
          });
          return;
        }
        const paymentObj = await payRes.json().catch(() => null);
        if (!paymentObj) {
          res.status(502).json({
            ok: false,
            error: 'Unexpected response while confirming payment status. Please retry shortly.',
          });
          return;
        }

        // Verify ownership & plan binding against Razorpay order notes even after cold start / multi-instance deploy
        const notes = paymentObj.notes && typeof paymentObj.notes === 'object' ? paymentObj.notes : null;
        if (notes) {
          if (
            (typeof notes.uid === 'string' && notes.uid !== uid) ||
            (typeof notes.planId === 'string' && notes.planId !== planId) ||
            (notes.amountPaise !== undefined && Number(notes.amountPaise) !== spec.pricePaise)
          ) {
            res.status(403).json({
              ok: false,
              code: 'PAYMENT_OWNER_MISMATCH',
              error: 'Payment record does not match this account or selected study pass.',
            });
            return;
          }
        } else if (!orderMeta) {
          res.status(403).json({
            ok: false,
            code: 'PAYMENT_ORDER_UNVERIFIED',
            error: 'Could not verify order ownership for this payment. Please contact support.',
          });
          return;
        }

        if (
          paymentObj.order_id !== orderId ||
          Number(paymentObj.amount) !== spec.pricePaise ||
          paymentObj.currency !== 'INR' ||
          paymentObj.method !== 'upi'
        ) {
          res.status(400).json({
            ok: false,
            error: 'Only verified Google Pay / PhonePe UPI payments matching the exact plan amount are accepted.',
          });
          return;
        }

        if (paymentObj.status !== 'captured') {
          res.status(409).json({
            ok: false,
            code: 'PAYMENT_NOT_CAPTURED',
            error: 'Your payment is still being finalized by your bank/UPI app. Please retry verification in a few seconds.',
          });
          return;
        }
      } catch {
        res.status(502).json({
          ok: false,
          error: 'Unable to confirm payment with Razorpay right now. Please try again.',
        });
        return;
      }

      // Only extend from an existing plan if the existing entitlement token is cryptographically valid!
      let verifiedExistingPlanId = 'free';
      let verifiedExistingExpiresAtIso = null;
      if (typeof body.existingEntitlementToken === 'string' && body.existingEntitlementToken.trim()) {
        const existingResolved = resolveSubscriptionEntitlement({
          entitlementToken: body.existingEntitlementToken.trim(),
          uid,
        });
        if (
          existingResolved.state === SUBSCRIPTION_STATES.PRO_ACTIVE &&
          existingResolved.expiresAtIso
        ) {
          verifiedExistingPlanId = existingResolved.planId;
          verifiedExistingExpiresAtIso = existingResolved.expiresAtIso;
        }
      }

      const {
        action,
        startedAtIso,
        expiresAtIso,
        durationHours,
        durationDays,
        extendedFromExisting,
      } = computePlanActivationPeriod({
        existingPlanId: verifiedExistingPlanId,
        existingExpiresAtIso: verifiedExistingExpiresAtIso,
        targetPlanId: planId,
      });

      const receiptNumber =
        orderMeta?.receipt ||
        `RZP-${startedAtIso.slice(0, 10).replace(/-/g, '')}-${paymentId.slice(-6).toUpperCase()}`;

      let entitlementToken;
      try {
        entitlementToken = signEntitlementToken({
          v: 1,
          uid,
          planId,
          status: 'active',
          amountPaise: spec.pricePaise,
          amountInr: spec.priceInr,
          startsAtIso: startedAtIso,
          expiresAtIso,
          orderId,
          paymentId,
          submissionId: paymentId,
          issuedAtIso: startedAtIso,
        });
      } catch (err) {
        if (handleEntitlementSignError(res, err)) return;
        throw err;
      }

      while (usedRazorpayPaymentIds.size >= 20_000) {
        const oldest = usedRazorpayPaymentIds.values().next().value;
        if (oldest === undefined) break;
        usedRazorpayPaymentIds.delete(oldest);
      }
      usedRazorpayPaymentIds.add(paymentId);
      pendingRazorpayOrders.delete(orderId);

      res.json({
        ok: true,
        autoActivated: true,
        state: SUBSCRIPTION_STATES.PRO_ACTIVE,
        action,
        planId,
        planName: plan.name,
        amountPaise: spec.pricePaise,
        amountInr: spec.priceInr,
        durationHours,
        durationDays,
        extendedFromExisting,
        startsAtIso: startedAtIso,
        expiresAtIso,
        orderId,
        paymentId,
        receiptNumber,
        entitlementToken,
        message: `${plan.name} activated automatically — enjoy your study pass!`,
      });
    },
  );

  router.post('/billing/razorpay/webhook', (req, res) => {
    const rzp = getRazorpayCredentials();
    if (!rzp.webhookEnabled) {
      res.status(503).json({
        ok: false,
        code: 'WEBHOOK_SECRET_MISSING',
        error: 'Razorpay webhook secret is not configured on this server.',
      });
      return;
    }

    const receivedSig = (req.get('x-razorpay-signature') || '').trim().toLowerCase();
    const rawBody = req.rawBody;
    if (!receivedSig || !Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      res.status(400).json({ ok: false, error: 'Missing webhook signature or payload.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', rzp.webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!timingSafeEqualStr(expectedSig, receivedSig)) {
      res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }

    const event = req.body && typeof req.body === 'object' ? req.body : {};
    const eventType = typeof event.event === 'string' ? event.event : '';
    const paymentEntity = event?.payload?.payment?.entity;

    if (
      (eventType === 'payment.captured' || eventType === 'order.paid') &&
      paymentEntity &&
      typeof paymentEntity.id === 'string'
    ) {
      const paymentId = paymentEntity.id.trim();
      const notes = paymentEntity.notes && typeof paymentEntity.notes === 'object' ? paymentEntity.notes : {};
      const planId = typeof notes.planId === 'string' ? notes.planId : '';
      if (PAID_PLAN_IDS.has(planId)) {
        const spec = getSubscriptionSpec(planId);
        if (Number(paymentEntity.amount) === spec.pricePaise) {
          usedRazorpayPaymentIds.add(paymentId);
        }
      }
    }

    res.status(200).json({ ok: true, received: true });
  });

  return router;
}

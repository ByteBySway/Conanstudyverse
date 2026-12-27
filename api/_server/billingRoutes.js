import crypto from 'node:crypto';
import express from 'express';
import { getRecentAiTelemetry } from './aiRouter.js';
import {
  DAILY_RESET_TIMEZONE,
  SUBSCRIPTION_STATES,
  computeRenewedSubscriptionPeriod,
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

const ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';
const MERCHANT_UPI_ID = (process.env.CONAN_MERCHANT_UPI_ID || 'mallickhimanshusekhar1@okaxis').trim();
const MERCHANT_NAME = 'CONAN AI';
const QR_IMAGE_PATH = '/assets/aistudio/GooglePay_QR_6c925680.png';

const PAID_PLAN_IDS = new Set(['plus_monthly', 'plus_quarterly', 'pro_yearly']);
const ALLOWED_UPI_APPS = new Set(['google_pay_upi', 'phonepe_upi']);

// Lightweight in-process duplicate guard complementing atomic Firestore utr_locks/{utr}.
const submittedUtrs = new Set();
const recentUpiSubmissions = [];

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
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      entitlementSecretConfigured: secretStatus.configured,
      rotationActive: secretStatus.rotationActive,
      recommendedLengthMet: secretStatus.recommendedLengthMet,
      mode: secretStatus.mode,
      merchantUpiConfigured: Boolean(process.env.CONAN_MERCHANT_UPI_ID?.trim()),
      dailyResetTimezone: DAILY_RESET_TIMEZONE,
      warning: secretStatus.configured ? null : secretStatus.error,
    });
  });

  router.get('/billing/config', (_req, res) => {
    const plans = getConfigurablePlans();
    const secretStatus = getEntitlementSecretStatus();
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
      plans: [
        plans.free,
        plans.trial,
        plans.plus_monthly,
        plans.plus_quarterly,
        plans.pro_yearly,
      ],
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

    res.json({
      ok: true,
      state: resolved.state,
      planId: resolved.planId,
      status: resolved.status,
      startsAtIso: resolved.startsAtIso,
      expiresAtIso: resolved.expiresAtIso,
      daysRemaining: resolved.daysRemaining,
      expiredFromPlan: resolved.expiredFromPlan,
      secretConfigured: resolved.secretConfigured,
      features: resolved.features,
      refreshedEntitlementToken,
      badgeTier: badge.badgeTier,
      badgeLabel: badge.badgeLabel,
      badgeSource: badge.badgeSource,
      badgeSignature: badge.badgeSignature,
    });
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

    // Reject tampered amounts if client supplies an amount that does not match the selected plan
    if (body.amountInr !== undefined && body.amountInr !== null) {
      const submittedAmount = Number(body.amountInr);
      if (!Number.isFinite(submittedAmount) || Math.round(submittedAmount) !== plan.priceInr) {
        res.status(400).json({
          ok: false,
          code: 'AMOUNT_MISMATCH',
          error: `Submitted amount does not match ${plan.name} (expected ₹${plan.priceInr}).`,
        });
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
      durationDays: plan.durationDays,
      amountInr: plan.priceInr,
      upiApp,
      utrNumber: cleanUtr,
      upiVpaMasked: payerUpiMasked,
      receiptNumber,
      status: 'pending',
      submittedAtIso: nowIso,
      message: `Payment submitted — awaiting verification. Ref: ${receiptNumber} (UTR: ${cleanUtr}).`,
    });
  });

  router.post('/billing/admin/approve-upi', requireFirebaseAuth, requireAdmin, (req, res) => {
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
    const existingExpiresAtIso =
      typeof body.existingExpiresAtIso === 'string' ? body.existingExpiresAtIso.trim() : null;

    const { startedAtIso, expiresAtIso, durationDays, extendedFromExisting } =
      computeRenewedSubscriptionPeriod({
        existingExpiresAtIso,
        durationDays: plan.durationDays || 28,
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
      targetUserId: targetUid,
      submissionId: submissionId || receiptNumber,
      planId: body.planId,
      planName: plan.name,
      amountInr: plan.priceInr,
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

  router.post('/billing/admin/reject-upi', requireFirebaseAuth, requireAdmin, (req, res) => {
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

  router.get('/admin/metrics', requireFirebaseAuth, requireAdmin, (_req, res) => {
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

  return router;
}

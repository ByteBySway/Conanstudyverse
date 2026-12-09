import crypto from 'node:crypto';
import express from 'express';
import { getRecentAiTelemetry } from './aiRouter.js';
import {
  hasActivatedTrialOnServer,
  markTrialActivatedOnServer,
  resolveActiveEntitlement,
  signEntitlementToken,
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
      buckets.clear();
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

export function createBillingRouter() {
  const router = express.Router();

  router.get('/billing/config', (_req, res) => {
    const plans = getConfigurablePlans();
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
    const resolved = resolveActiveEntitlement(body.entitlementToken, uid);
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
    res.json({
      ok: true,
      planId: resolved.planId,
      status: resolved.status,
      startsAtIso: resolved.startsAtIso,
      expiresAtIso: resolved.expiresAtIso,
      expiredFromPlan: resolved.expiredFromPlan,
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

    const entitlementToken = signEntitlementToken({
      v: 1,
      uid,
      planId: 'trial',
      status: 'active',
      startsAtIso,
      expiresAtIso,
      issuedAtIso: startsAtIso,
    });

    markTrialActivatedOnServer(uid);

    res.json({
      ok: true,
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
        error: 'This 12-digit UTR number has already been submitted for verification.',
      });
      return;
    }

    const plan = getPlanConfig(body.planId);
    const nowIso = new Date().toISOString();
    const shortCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const receiptNumber = `UPI-${nowIso.slice(0, 10).replace(/-/g, '')}-${shortCode}`;
    const submissionId = `upi_${crypto.randomUUID().slice(0, 12)}`;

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

    if (submittedUtrs.size > 10_000) {
      submittedUtrs.clear();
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
      status: 'pending_verification',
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
      status: 'pending_verification',
      message: `UPI reference ${cleanUtr} recorded (${receiptNumber}). Your ${plan.name} (${plan.durationDays} days) pass is now in verification tracking and will activate automatically once verified.`,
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
    const durationDays = plan.durationDays || 28;
    const now = Date.now();
    const startsAtIso = new Date(now).toISOString();
    const expiresAtIso = new Date(now + durationDays * 24 * 60 * 60 * 1000).toISOString();
    const utrNumber = typeof body.utrNumber === 'string' ? body.utrNumber.trim().slice(0, 64) : '';
    const receiptNumber =
      typeof body.receiptNumber === 'string' && body.receiptNumber.trim()
        ? body.receiptNumber.trim().slice(0, 64)
        : `UPI-${startsAtIso.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const entitlementToken = signEntitlementToken({
      v: 1,
      uid: targetUid,
      planId: body.planId,
      status: 'active',
      startsAtIso,
      expiresAtIso,
      orderId: receiptNumber,
      paymentId: utrNumber || receiptNumber,
      issuedAtIso: startsAtIso,
    });

    const match = recentUpiSubmissions.find(
      (s) => s.utrNumber === utrNumber && s.userId === targetUid,
    );
    if (match) {
      match.status = 'verified';
    }

    res.json({
      ok: true,
      targetUserId: targetUid,
      planId: body.planId,
      planName: plan.name,
      durationDays,
      startsAtIso,
      expiresAtIso,
      receiptNumber,
      entitlementToken,
    });
  });

  router.post('/billing/cancel', requireFirebaseAuth, billingSensitiveLimiter, (req, res) => {
    const uid = req.authUid;
    const nowIso = new Date().toISOString();
    const entitlementToken = signEntitlementToken({
      v: 1,
      uid,
      planId: 'free',
      status: 'cancelled',
      startsAtIso: nowIso,
      expiresAtIso: nowIso,
      issuedAtIso: nowIso,
    });

    res.json({
      ok: true,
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
      upiSubmissions: recentUpiSubmissions.slice(-50).reverse(),
    });
  });

  return router;
}

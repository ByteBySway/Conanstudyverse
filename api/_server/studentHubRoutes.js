import express from 'express';
import { getAdminAuth } from './firebaseAdmin.js';
import {
  classLevelToSlug,
  deriveSubscriptionBadge,
  getIstWeekInfo,
  globalStudentHubStore,
  isLeaderboardClass,
  LEADERBOARD_CLASSES,
  PRESET_AVATAR_IDS,
  PROFILE_CHANGE_FEE_INR,
  sanitizePublicLeaderboardEntries,
  signCustomizationStateToken,
} from './studentHubService.js';

const ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';
const MERCHANT_UPI_ID = (process.env.CONAN_MERCHANT_UPI_ID || 'mallickhimanshusekhar1@okaxis').trim();
const MERCHANT_NAME = 'CONAN AI';
const QR_IMAGE_PATH = '/assets/aistudio/GooglePay_QR_6c925680.png';

function createHubRateLimiter({ windowMs, maxRequests, label }) {
  const buckets = new Map();
  return function hubRateLimitMiddleware(req, res, next) {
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

const hubSyncLimiter = createHubRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  label: 'Student Hub',
});

const hubStarLimiter = createHubRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  label: 'star reward',
});

const hubPaymentLimiter = createHubRateLimiter({
  windowMs: 60_000,
  maxRequests: 8,
  label: 'profile customization',
});

async function requireFirebaseAuth(req, res, next) {
  try {
    const authHeader = req.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ ok: false, error: 'Please sign in to access the CONAN Student Hub.' });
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

function buildProfileChangeUpiUris(orderRef, targetField) {
  const label = targetField === 'avatar' ? 'Profile Picture Change' : 'Profile Name Change';
  const params = new URLSearchParams({
    pa: MERCHANT_UPI_ID,
    pn: MERCHANT_NAME,
    am: PROFILE_CHANGE_FEE_INR.toFixed(2),
    cu: 'INR',
    tn: `CONAN AI ${label} (${orderRef})`,
    tr: orderRef,
  }).toString();

  return {
    upiUri: `upi://pay?${params}`,
    googlePayUri: `tez://upi/pay?${params}`,
    phonePeUri: `phonepe://pay?${params}`,
  };
}

export function createStudentHubRouter() {
  const router = express.Router();

  // Public IST weekly schedule metadata (no PII)
  router.get('/hub/week-info', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      weekInfo: getIstWeekInfo(),
      classes: LEADERBOARD_CLASSES,
      profileChangeFeeInr: PROFILE_CHANGE_FEE_INR,
      presetAvatars: PRESET_AVATAR_IDS,
    });
  });

  // Server-authoritative Student Hub sync: badge derivation + IST week reconciliation + customization quote
  router.post('/hub/sync', requireFirebaseAuth, hubSyncLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // Ignore any client-provided badgeTier or raw star totals — derive strictly from server state + verified HMAC attestations
    const student = globalStudentHubStore.getOrCreateStudent(uid, {
      displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      photoUrl: typeof body.photoUrl === 'string' ? body.photoUrl : undefined,
      classLevel: typeof body.classLevel === 'string' ? body.classLevel : undefined,
      badgeSignature: typeof body.badgeSignature === 'string' ? body.badgeSignature : '',
      nameChangeCount: body.nameChangeCount,
      avatarChangeCount: body.avatarChangeCount,
      customizationStateToken: body.customizationStateToken,
      quizHistory: body.quizHistory,
      referralHistory: body.referralHistory,
    });
    const badge = deriveSubscriptionBadge(
      body.entitlementToken,
      uid,
      Date.now(),
      student.lifetimeStars,
      student.weeklyStars,
    );

    const weekInfo = getIstWeekInfo();
    const customizationStateToken = signCustomizationStateToken({
      uid,
      nameChangeCount: student.nameChangeCount,
      avatarChangeCount: student.avatarChangeCount,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      weekInfo,
      badge: {
        tier: badge.badgeTier,
        label: badge.badgeLabel,
        source: badge.badgeSource,
        planId: badge.planId,
        subscriptionStatus: badge.subscriptionStatus,
        expiresAtIso: badge.expiresAtIso,
        signature: badge.badgeSignature,
      },
      stars: {
        weeklyStars: student.weeklyStars,
        lifetimeStars: student.lifetimeStars,
        currentWeekKey: student.currentWeekKey,
        dailyLimits: globalStudentHubStore.getDailyStarLimitsSnapshot(uid),
      },
      customization: {
        nameChangeCount: student.nameChangeCount,
        avatarChangeCount: student.avatarChangeCount,
        nextNameFeeInr: student.nameChangeCount === 0 ? 0 : PROFILE_CHANGE_FEE_INR,
        nextAvatarFeeInr: student.avatarChangeCount === 0 ? 0 : PROFILE_CHANGE_FEE_INR,
        customizationStateToken,
        merchantUpiId: MERCHANT_UPI_ID,
        merchantName: MERCHANT_NAME,
        qrImagePath: QR_IMAGE_PATH,
        razorpayEnabled: Boolean(
          (process.env.RAZORPAY_KEY_ID || '').trim() &&
            (process.env.RAZORPAY_KEY_SECRET || '').trim(),
        ),
      },
      leaderboardDocId: isLeaderboardClass(body.classLevel)
        ? `${weekInfo.weekKey}_${classLevelToSlug(body.classLevel)}_${uid}`
        : null,
    });
  });

  // Public all-time cumulative leaderboard verification & PII-stripping projection (Classes 6-12)
  router.post('/hub/leaderboard/verify', requireFirebaseAuth, hubSyncLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const classLevel = typeof body.classLevel === 'string' ? body.classLevel : 'Class 10';
    if (!isLeaderboardClass(classLevel)) {
      res.status(400).json({
        ok: false,
        error: 'Class leaderboards are available for Classes 6 to 12.',
      });
      return;
    }

    const weekInfo = getIstWeekInfo();
    const sanitized = sanitizePublicLeaderboardEntries(body.entries, {
      classLevel,
      weekKey: weekInfo.weekKey,
      viewerUid: req.authUid,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      weekInfo,
      classLevel,
      entries: sanitized,
    });
  });

  // Award verified study/quiz/referral stars (updates BOTH lifetimeStars and current IST week stars)
  router.post('/hub/stars/award', requireFirebaseAuth, hubStarLimiter, (req, res) => {
    const uid = req.authUid;
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const result = globalStudentHubStore.awardStars({
      uid,
      source: body.source,
      actionId: body.actionId,
      stars: body.stars,
      metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
      seed: {
        badgeSignature: typeof body.badgeSignature === 'string' ? body.badgeSignature : '',
      },
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({
        ok: false,
        code: result.code,
        error: result.error,
        dailyLimits: result.dailyLimits,
      });
      return;
    }

    const badge = deriveSubscriptionBadge(
      body.entitlementToken,
      uid,
      Date.now(),
      result.lifetimeStars,
      result.weeklyStars,
    );
    res.json({
      ok: true,
      duplicate: result.duplicate,
      starsAwarded: result.starsAwarded,
      weeklyStars: result.weeklyStars,
      lifetimeStars: result.lifetimeStars,
      currentWeekKey: result.currentWeekKey,
      dailyLimits: result.dailyLimits,
      badge: {
        tier: badge.badgeTier,
        label: badge.badgeLabel,
        source: badge.badgeSource,
        signature: badge.badgeSignature,
      },
      weekInfo: getIstWeekInfo(),
    });
  });

  // Get transparent ₹0 / ₹5 quote before user confirms a profile change
  router.post('/hub/profile/quote', requireFirebaseAuth, hubSyncLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const quote = globalStudentHubStore.getCustomizationQuote(
      req.authUid,
      body.targetField,
      body.customizationStateToken,
    );
    if (!quote.ok) {
      res.status(quote.statusCode || 400).json({ ok: false, error: quote.error });
      return;
    }
    res.json({
      ...quote,
      merchantUpiId: MERCHANT_UPI_ID,
      merchantName: MERCHANT_NAME,
      qrImagePath: QR_IMAGE_PATH,
    });
  });

  // Apply 1st free profile name OR 1st free profile picture change
  router.post('/hub/profile/apply-free', requireFirebaseAuth, hubPaymentLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = globalStudentHubStore.applyFreeFirstChange({
      uid: req.authUid,
      targetField: body.targetField,
      newValue: body.newValue,
      currentValue: body.currentValue,
      customizationStateToken: body.customizationStateToken,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({
        ok: false,
        requiresPayment: Boolean(result.requiresPayment),
        amountInr: result.amountInr,
        error: result.error,
      });
      return;
    }

    res.json(result);
  });

  // Create idempotent ₹5 order for 2nd+ name or picture change (after user confirms price)
  router.post('/hub/profile/create-order', requireFirebaseAuth, hubPaymentLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = globalStudentHubStore.createPaidCustomizationOrder({
      uid: req.authUid,
      targetField: body.targetField,
      newValue: body.newValue,
      currentValue: body.currentValue,
      confirmedPriceInr: body.confirmedPriceInr,
      idempotencyKey: body.idempotencyKey,
      customizationStateToken: body.customizationStateToken,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({ ok: false, error: result.error });
      return;
    }

    const uris = buildProfileChangeUpiUris(result.order.orderRef, result.order.targetField);
    res.json({
      ok: true,
      reusedExistingOrder: result.reusedExistingOrder,
      order: result.order,
      payment: {
        amountInr: PROFILE_CHANGE_FEE_INR,
        currency: 'INR',
        merchantUpiId: MERCHANT_UPI_ID,
        merchantName: MERCHANT_NAME,
        qrImagePath: QR_IMAGE_PATH,
        ...uris,
      },
    });
  });

  // Submit 12-digit UPI UTR for ₹5 customization order (never applies until verified!)
  router.post('/hub/profile/submit-utr', requireFirebaseAuth, hubPaymentLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = globalStudentHubStore.submitPaidOrderUtr({
      uid: req.authUid,
      orderId: body.orderId,
      upiApp: body.upiApp,
      utrNumber: body.utrNumber,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({ ok: false, error: result.error });
      return;
    }

    res.json(result);
  });

  // Cryptographic Razorpay signature verification (only when RAZORPAY_KEY_SECRET is configured)
  router.post('/hub/profile/verify-razorpay', requireFirebaseAuth, hubPaymentLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = globalStudentHubStore.verifyAndApplyPaidOrder({
      orderId: body.orderId,
      targetUserId: req.authUid,
      razorpayOrderId: body.razorpayOrderId,
      razorpayPaymentId: body.razorpayPaymentId,
      razorpaySignature: body.razorpaySignature,
      verificationSource: 'razorpay_hmac',
      customizationStateToken: body.customizationStateToken,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({ ok: false, error: result.error });
      return;
    }

    res.json(result);
  });

  // Cancel or mark failed without charging or mutating profile
  router.post('/hub/profile/cancel-order', requireFirebaseAuth, hubPaymentLimiter, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = globalStudentHubStore.cancelOrFailOrder({
      uid: req.authUid,
      orderId: body.orderId,
      reason: body.reason === 'failed' ? 'failed' : 'cancelled',
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({ ok: false, error: result.error });
      return;
    }

    res.json(result);
  });

  // Admin: verify ₹5 UPI customization payment & atomically authorize change
  router.post(
    '/hub/admin/verify-profile-payment',
    requireFirebaseAuth,
    requireAdmin,
    (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = globalStudentHubStore.verifyAndApplyPaidOrder({
        orderId: body.orderId,
        targetUserId: body.targetUserId,
        targetField: body.targetField,
        newValue: body.newValue,
        utrNumber: body.utrNumber,
        verificationSource: 'admin_upi_verified',
        customizationStateToken: body.customizationStateToken,
      });

      if (!result.ok) {
        res.status(result.statusCode || 400).json({ ok: false, error: result.error });
        return;
      }

      res.json(result);
    },
  );

  // Admin: reject invalid ₹5 UPI customization payment (no charge, no profile change)
  router.post(
    '/hub/admin/reject-profile-payment',
    requireFirebaseAuth,
    requireAdmin,
    (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = globalStudentHubStore.cancelOrFailOrder({
        uid: body.targetUserId || '',
        orderId: body.orderId,
        reason: 'failed',
        isAdmin: true,
      });

      if (!result.ok) {
        res.status(result.statusCode || 400).json({ ok: false, error: result.error });
        return;
      }

      res.json(result);
    },
  );

  return router;
}

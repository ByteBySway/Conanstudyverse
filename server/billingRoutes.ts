import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseAppletConfig from '../firebase-applet-config.json' with { type: 'json' };
import { getRecentAiTelemetry } from './aiRouter.ts';
import {
  hasActivatedTrialOnServer,
  markTrialActivatedOnServer,
  resolveActiveEntitlement,
  signEntitlementToken,
} from './entitlementService.ts';
import {
  getBillingSupportEmail,
  getConfigurablePlans,
  getPlanConfig,
  getUsdToInrRate,
  type PlanTierId,
} from './pricingAndModels.ts';

const firebaseConfig = {
  projectId: (process.env.FIREBASE_PROJECT_ID || '').trim() || firebaseAppletConfig.projectId,
};
const adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const PAID_PLAN_IDS = new Set<PlanTierId>(['plus_monthly', 'plus_quarterly', 'pro_yearly']);
const ADMIN_EMAIL = (
  process.env.CONAN_ADMIN_EMAIL || 'mallickhimanshusekhar1@gmail.com'
).toLowerCase();

interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  authEmailVerified?: boolean;
  rawBody?: Buffer;
}

export interface AuditedWebhookEvent {
  eventId: string;
  event: string;
  orderId: string;
  paymentId: string;
  amountInr: number;
  method: string;
  status: string;
  receivedAtIso: string;
}

const processedWebhookIds = new Set<string>();
const webhookAuditLog: AuditedWebhookEvent[] = [];
const verifiedPaymentIds = new Map<string, string>();

function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  isConfigured: boolean;
} {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    isConfigured: Boolean(keyId && keySecret),
  };
}

function constantTimeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex.trim().toLowerCase(), 'utf8');
  const b = Buffer.from(bHex.trim().toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const expected = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');
  return constantTimeHexEqual(params.signature, expected);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signatureHeader: string;
  webhookSecret: string;
}): boolean {
  if (!params.webhookSecret || !params.signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');
  return constantTimeHexEqual(params.signatureHeader, expected);
}

async function requireFirebaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Please sign in to manage billing.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ ok: false, error: 'Invalid authentication session.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUid = decoded.uid;
    req.authEmail = (decoded.email || '').toLowerCase();
    req.authEmailVerified = Boolean(decoded.email_verified);
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Session expired. Please sign in again.' });
  }
}

function requireAdminUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.authUid || !req.authEmailVerified || req.authEmail !== ADMIN_EMAIL) {
    res.status(403).json({
      ok: false,
      error: 'Administrator authorization required.',
    });
    return;
  }
  next();
}

function maskVpa(vpa?: string): string {
  if (!vpa || !vpa.includes('@')) return '';
  const [user, handle] = vpa.split('@');
  if (user.length <= 2) return `**@${handle}`;
  return `${user.slice(0, 2)}***@${handle}`;
}

export function createBillingRouter(): express.Router {
  const router = express.Router();

  router.get('/billing/config', (_req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    const plans = getConfigurablePlans();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      gatewayConfigured: creds.isConfigured,
      keyId: creds.isConfigured ? creds.keyId : '',
      isTestMode: creds.keyId.startsWith('rzp_test_'),
      currency: 'INR',
      preferredMethod: 'google_pay_upi',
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

  router.post(
    '/billing/status',
    requireFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUid!;
      const { entitlementToken } = (req.body || {}) as { entitlementToken?: unknown };
      const resolved = resolveActiveEntitlement(entitlementToken, uid);
      res.json({
        ok: true,
        planId: resolved.planId,
        plan: resolved.plan,
        status: resolved.status,
        startsAtIso: resolved.startsAtIso,
        expiresAtIso: resolved.expiresAtIso,
        expiredFromPlan: resolved.expiredFromPlan,
        trialAlreadyUsedOnServer: hasActivatedTrialOnServer(uid),
      });
    },
  );

  router.post(
    '/billing/trial/activate',
    requireFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUid!;
      const body = (req.body || {}) as {
        consentAccepted?: unknown;
        clientTrialAlreadyUsed?: unknown;
      };

      if (body.consentAccepted !== true) {
        res.status(400).json({
          ok: false,
          error: 'Please review and accept the transparent free trial terms first.',
        });
        return;
      }

      if (hasActivatedTrialOnServer(uid) || body.clientTrialAlreadyUsed === true) {
        res.status(409).json({
          ok: false,
          error: 'Your 7-day free trial has already been used on this account.',
        });
        return;
      }

      const trialPlan = getPlanConfig('trial');
      const startsAt = new Date();
      const expiresAt = new Date(
        startsAt.getTime() + (trialPlan.durationDays || 7) * 24 * 60 * 60 * 1000,
      );

      const entitlementToken = signEntitlementToken({
        v: 1,
        uid,
        planId: 'trial',
        status: 'active',
        startsAtIso: startsAt.toISOString(),
        expiresAtIso: expiresAt.toISOString(),
        issuedAtIso: startsAt.toISOString(),
      });

      markTrialActivatedOnServer(uid);

      res.json({
        ok: true,
        planId: 'trial',
        plan: trialPlan,
        startsAtIso: startsAt.toISOString(),
        expiresAtIso: expiresAt.toISOString(),
        entitlementToken,
      });
    },
  );

  router.post(
    '/billing/razorpay/create-order',
    requireFirebaseUser,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUid!;
      const { planId } = (req.body || {}) as { planId?: unknown };

      if (typeof planId !== 'string' || !PAID_PLAN_IDS.has(planId as PlanTierId)) {
        res.status(400).json({
          ok: false,
          error: 'Please choose a valid paid plan (Plus Monthly, Plus 3-Month, or Pro 1-Year).',
        });
        return;
      }

      const creds = getRazorpayCredentials();
      if (!creds.isConfigured) {
        res.status(503).json({
          ok: false,
          code: 'GATEWAY_NOT_CONFIGURED',
          error:
            'Google Pay / Razorpay merchant keys (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.',
        });
        return;
      }

      const plan = getPlanConfig(planId);
      const amountPaise = Math.round(plan.priceInr * 100);
      const receipt = `conan_${uid.slice(0, 10)}_${Date.now().toString(36)}`.slice(0, 40);

      try {
        const authBasic = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Basic ${authBasic}`,
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt,
            notes: {
              uid,
              planId: plan.id,
              planName: plan.name,
              preferredMethod: 'google_pay_upi',
            },
          }),
        });

        const rzpData = (await rzpRes.json()) as {
          id?: string;
          amount?: number;
          currency?: string;
          receipt?: string;
          error?: { description?: string };
        };

        if (!rzpRes.ok || !rzpData.id) {
          res.status(502).json({
            ok: false,
            error:
              rzpData.error?.description ||
              'Unable to initialize Google Pay / Razorpay order right now.',
          });
          return;
        }

        res.json({
          ok: true,
          orderId: rzpData.id,
          amountPaise: rzpData.amount ?? amountPaise,
          amountInr: plan.priceInr,
          currency: 'INR',
          receipt: rzpData.receipt || receipt,
          keyId: creds.keyId,
          planId: plan.id,
          planName: plan.name,
          preferredMethod: 'google_pay_upi',
        });
      } catch (err) {
        console.error('[CONAN Billing] Razorpay create-order error:', err);
        res.status(502).json({
          ok: false,
          error: 'Could not reach payment gateway. Please try again in a moment.',
        });
      }
    },
  );

  router.post(
    '/billing/razorpay/verify',
    requireFirebaseUser,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUid!;
      const body = (req.body || {}) as {
        planId?: unknown;
        razorpay_order_id?: unknown;
        razorpay_payment_id?: unknown;
        razorpay_signature?: unknown;
      };

      const planId = typeof body.planId === 'string' ? body.planId : '';
      const orderId =
        typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
      const paymentId =
        typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
      const signature =
        typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

      if (
        !PAID_PLAN_IDS.has(planId as PlanTierId) ||
        !orderId ||
        !paymentId ||
        !signature
      ) {
        res.status(400).json({
          ok: false,
          error: 'Missing payment verification parameters.',
        });
        return;
      }

      const creds = getRazorpayCredentials();
      if (!creds.isConfigured) {
        res.status(503).json({
          ok: false,
          error: 'Payment gateway is not configured on the server.',
        });
        return;
      }

      const sigValid = verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature,
        keySecret: creds.keySecret,
      });

      if (!sigValid) {
        res.status(400).json({
          ok: false,
          error: 'Payment signature verification failed. Please contact billing support if debited.',
        });
        return;
      }

      const existingOwner = verifiedPaymentIds.get(paymentId);
      if (existingOwner && existingOwner !== uid) {
        res.status(409).json({
          ok: false,
          error: 'This payment reference is already associated with another account.',
        });
        return;
      }

      const plan = getPlanConfig(planId);
      const expectedPaise = Math.round(plan.priceInr * 100);

      try {
        const authBasic = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
        const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
          headers: { Authorization: `Basic ${authBasic}` },
        });
        const payData = (await payRes.json()) as {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
          method?: string;
          vpa?: string;
          acquirer_data?: { upi_transaction_id?: string };
          error?: { description?: string };
        };

        if (!payRes.ok || !payData.id) {
          res.status(502).json({
            ok: false,
            error: payData.error?.description || 'Could not confirm payment status with Razorpay.',
          });
          return;
        }

        if (
          payData.order_id !== orderId ||
          payData.currency !== 'INR' ||
          Number(payData.amount) !== expectedPaise
        ) {
          res.status(400).json({
            ok: false,
            error: 'Payment amount or order mismatch detected.',
          });
          return;
        }

        if (payData.status !== 'captured' && payData.status !== 'authorized') {
          res.status(402).json({
            ok: false,
            error: `Payment was not completed (status: ${payData.status || 'unknown'}).`,
          });
          return;
        }

        const startsAt = new Date();
        const expiresAt = new Date(
          startsAt.getTime() + (plan.durationDays || 30) * 24 * 60 * 60 * 1000,
        );

        const entitlementToken = signEntitlementToken({
          v: 1,
          uid,
          planId: plan.id,
          status: 'active',
          startsAtIso: startsAt.toISOString(),
          expiresAtIso: expiresAt.toISOString(),
          orderId,
          paymentId,
          issuedAtIso: startsAt.toISOString(),
        });

        verifiedPaymentIds.set(paymentId, uid);
        const paymentMethod =
          payData.method === 'upi' ? 'google_pay_upi' : payData.method || 'upi';

        res.json({
          ok: true,
          verified: true,
          planId: plan.id,
          plan,
          orderId,
          paymentId,
          amountInr: plan.priceInr,
          paymentMethod,
          upiVpaMasked: maskVpa(payData.vpa),
          receiptNumber: `CN-${paymentId.slice(-8).toUpperCase()}`,
          startsAtIso: startsAt.toISOString(),
          expiresAtIso: expiresAt.toISOString(),
          entitlementToken,
        });
      } catch (err) {
        console.error('[CONAN Billing] Razorpay verify error:', err);
        res.status(502).json({
          ok: false,
          error: 'Could not verify payment with gateway. Please retry.',
        });
      }
    },
  );

  router.post(
    '/billing/razorpay/webhook',
    (req: AuthenticatedRequest, res: Response) => {
      const creds = getRazorpayCredentials();
      const webhookSecret = creds.webhookSecret;
      if (!webhookSecret) {
        res.status(503).json({
          ok: false,
          error: 'RAZORPAY_WEBHOOK_SECRET is not configured.',
        });
        return;
      }

      const signatureHeader = (req.get('x-razorpay-signature') || '').trim();
      const rawPayload = req.rawBody ?? JSON.stringify(req.body || {});
      const isValid = verifyRazorpayWebhookSignature({
        rawBody: rawPayload,
        signatureHeader,
        webhookSecret,
      });

      if (!isValid) {
        console.warn('[CONAN Billing Webhook] Rejected invalid x-razorpay-signature');
        res.status(400).json({ ok: false, error: 'Invalid webhook signature.' });
        return;
      }

      const eventPayload = (req.body || {}) as {
        event?: string;
        payload?: {
          payment?: {
            entity?: {
              id?: string;
              order_id?: string;
              amount?: number;
              method?: string;
              status?: string;
            };
          };
          refund?: {
            entity?: {
              id?: string;
              payment_id?: string;
              amount?: number;
              status?: string;
            };
          };
        };
      };

      const eventName = eventPayload.event || 'unknown';
      const paymentEntity = eventPayload.payload?.payment?.entity;
      const refundEntity = eventPayload.payload?.refund?.entity;
      const entityId = paymentEntity?.id || refundEntity?.id || 'none';
      const headerEventId = (req.get('x-razorpay-event-id') || '').trim();
      const idempotencyKey = headerEventId || `${eventName}:${entityId}`;

      if (processedWebhookIds.has(idempotencyKey)) {
        res.status(200).json({ ok: true, duplicate: true });
        return;
      }
      if (processedWebhookIds.size > 5000) {
        processedWebhookIds.clear();
      }
      processedWebhookIds.add(idempotencyKey);

      webhookAuditLog.push({
        eventId: idempotencyKey,
        event: eventName,
        orderId: paymentEntity?.order_id || '',
        paymentId: paymentEntity?.id || refundEntity?.payment_id || '',
        amountInr: Math.round(((paymentEntity?.amount || refundEntity?.amount || 0) / 100) * 100) / 100,
        method: paymentEntity?.method || 'upi',
        status: paymentEntity?.status || refundEntity?.status || eventName,
        receivedAtIso: new Date().toISOString(),
      });
      if (webhookAuditLog.length > 200) {
        webhookAuditLog.shift();
      }

      res.status(200).json({ ok: true, processed: eventName });
    },
  );

  router.post(
    '/billing/cancel',
    requireFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUid!;
      const nowIso = new Date().toISOString();
      const entitlementToken = signEntitlementToken({
        v: 1,
        uid,
        planId: 'free',
        status: 'cancelled',
        startsAtIso: nowIso,
        expiresAtIso: null,
        issuedAtIso: nowIso,
      });

      res.json({
        ok: true,
        planId: 'free',
        status: 'cancelled',
        entitlementToken,
        message: 'Your subscription was cancelled cleanly. You remain on Free Starter with zero future charges.',
      });
    },
  );

  router.get(
    '/admin/metrics',
    requireFirebaseUser,
    requireAdminUser,
    (_req: AuthenticatedRequest, res: Response) => {
      const records = getRecentAiTelemetry(250);
      let totalPromptTokens = 0;
      let totalOutputTokens = 0;
      let totalThoughtsTokens = 0;
      let totalCostUsd = 0;
      let totalCostInr = 0;
      let cacheHits = 0;
      let coreRequests = 0;
      let swiftRequests = 0;

      for (const r of records) {
        totalPromptTokens += r.usage.promptTokens;
        totalOutputTokens += r.usage.candidatesTokens;
        totalThoughtsTokens += r.usage.thoughtsTokens;
        totalCostUsd += r.usage.estimatedCostUsd;
        totalCostInr += r.usage.estimatedCostInr;
        if (r.usage.cacheHit) cacheHits += 1;
        if (r.modelUsed === 'gemini-4-hydrogen') coreRequests += 1;
        else swiftRequests += 1;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        runtimeTelemetry: {
          totalRequests: records.length,
          cacheHits,
          coreRequests,
          swiftRequests,
          totalPromptTokens,
          totalOutputTokens,
          totalThoughtsTokens,
          totalCostUsd: Number(totalCostUsd.toFixed(6)),
          totalCostInr: Number(totalCostInr.toFixed(4)),
          recentRequests: records.slice(0, 25).map((r) => ({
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
        webhookEvents: webhookAuditLog.slice(-20).reverse(),
      });
    },
  );

  return router;
}

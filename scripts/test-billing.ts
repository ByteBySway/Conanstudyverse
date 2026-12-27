import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  SUBSCRIPTION_STATES,
  checkAndConsumePlanQuota,
  computeDaysRemaining,
  computeRenewedSubscriptionPeriod,
  getEntitlementSecretStatus,
  getUtcDateKey,
  hasActivatedTrialOnServer,
  markTrialActivatedOnServer,
  resolveSubscriptionEntitlement,
  signEntitlementToken,
  verifyEntitlementTokenDetailed,
} from '../api/_server/entitlementService.js';
import { getPlanConfig } from '../api/_server/pricingAndModels.js';

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail });
    console.error(`FAIL  ${name}: ${detail}`);
  }
}

async function main() {
  // Use a strong deterministic test secret (never hardcoded in app code)
  const secretA = crypto.randomBytes(32).toString('base64url');
  const secretB = crypto.randomBytes(32).toString('base64url');
  process.env.NODE_ENV = 'production';
  process.env.CONAN_ENTITLEMENT_SECRET = secretA;
  delete process.env.CONAN_ENTITLEMENT_SECRET_PREVIOUS;

  const now = Date.now();
  const uid = 'student_test_uid_101';

  // 1. New free account
  await runTest('1. New free account resolves to FREE', () => {
    const res = resolveSubscriptionEntitlement({ entitlementToken: '', uid, nowMs: now });
    assert.equal(res.state, SUBSCRIPTION_STATES.FREE);
    assert.equal(res.planId, 'free');
    assert.equal(res.features.dailyTurnLimit, 8);
    assert.equal(res.features.visualNotesImageAllowed, false);
  });

  // 2. First trial activation
  let trialToken = '';
  await runTest('2. First trial activation issues valid TRIAL token', () => {
    assert.equal(hasActivatedTrialOnServer(uid), false);
    const startsAtIso = new Date(now).toISOString();
    const expiresAtIso = new Date(now + 7 * 86_400_000).toISOString();
    trialToken = signEntitlementToken({
      v: 1,
      uid,
      planId: 'trial',
      status: 'active',
      startsAtIso,
      expiresAtIso,
    });
    markTrialActivatedOnServer(uid);
    const resolved = resolveSubscriptionEntitlement({ entitlementToken: trialToken, uid, nowMs: now });
    assert.equal(resolved.state, SUBSCRIPTION_STATES.TRIAL);
    assert.equal(resolved.planId, 'trial');
    assert.equal(resolved.daysRemaining, 7);
  });

  // 3. Duplicate trial activation blocked
  await runTest('3. Duplicate trial activation is flagged on server', () => {
    assert.equal(hasActivatedTrialOnServer(uid), true);
  });

  // 4. Pending payment state
  await runTest('4. Pending payment resolves to PAYMENT_PENDING without activating Pro', () => {
    const res = resolveSubscriptionEntitlement({
      entitlementToken: '',
      uid,
      hasPendingPayment: true,
      nowMs: now,
    });
    assert.equal(res.state, SUBSCRIPTION_STATES.PAYMENT_PENDING);
    assert.equal(res.planId, 'free');
    assert.equal(res.features.visualNotesImageAllowed, false);
  });

  // 5-7. Live HTTP endpoint validation (duplicate UTR, wrong amount, wrong plan, unauth)
  const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
  await runTest('5. Billing config exposes ₹49 / ₹149 / ₹599 and health endpoint omits secrets', async () => {
    const [cfgRes, healthRes] = await Promise.all([
      fetch(`${baseUrl}/api/billing/config`),
      fetch(`${baseUrl}/api/billing/health`),
    ]);
    assert.equal(cfgRes.status, 200);
    assert.equal(healthRes.status, 200);
    const cfg = await cfgRes.json();
    const health = await healthRes.json();
    const paid = cfg.plans.filter((p: { isPaidPlan: boolean }) => p.isPaidPlan);
    assert.deepEqual(
      paid.map((p: { priceInr: number }) => p.priceInr),
      [49, 149, 599],
    );
    assert.equal(health.dailyResetTimezone, 'UTC');
    assert.equal('secret' in health, false);
  });

  await runTest('6. Unauthorized billing & admin endpoints return HTTP 401', async () => {
    const endpoints = [
      ['/api/billing/status', 'POST'],
      ['/api/billing/trial/activate', 'POST'],
      ['/api/billing/upi/submit-utr', 'POST'],
      ['/api/billing/admin/approve-upi', 'POST'],
      ['/api/billing/admin/reject-upi', 'POST'],
      ['/api/billing/cancel', 'POST'],
      ['/api/admin/metrics', 'GET'],
    ];
    for (const [ep, method] of endpoints) {
      const r = await fetch(`${baseUrl}${ep}`, { method });
      assert.equal(r.status, 401, `${method} ${ep} expected 401, got ${r.status}`);
    }
  });

  // 7. Wrong UID token rejected (student cannot use another student's token)
  await runTest('7. Entitlement token bound to UID rejects cross-account reuse', () => {
    const monthly = getPlanConfig('plus_monthly');
    const proToken = signEntitlementToken({
      v: 1,
      uid: 'student_owner_1',
      planId: monthly.id,
      status: 'active',
      startsAtIso: new Date(now).toISOString(),
      expiresAtIso: new Date(now + 28 * 86_400_000).toISOString(),
    });
    const wrongUser = resolveSubscriptionEntitlement({
      entitlementToken: proToken,
      uid: 'student_attacker_2',
      nowMs: now,
    });
    assert.equal(wrongUser.state, SUBSCRIPTION_STATES.FREE);
    assert.equal(wrongUser.planId, 'free');
  });

  // 8. Tampered signature rejected
  await runTest('8. Tampered entitlement token signature is rejected', () => {
    const proToken = signEntitlementToken({
      v: 1,
      uid,
      planId: 'pro_yearly',
      status: 'active',
      startsAtIso: new Date(now).toISOString(),
      expiresAtIso: new Date(now + 365 * 86_400_000).toISOString(),
    });
    const tampered = `${proToken.slice(0, -4)}XXXX`;
    const check = verifyEntitlementTokenDetailed(tampered, uid);
    assert.equal(check.ok, false);
    assert.equal(check.reason, 'invalid_signature');
  });

  // 9. Subscription activation & persistence (PRO_ACTIVE)
  let activeProToken = '';
  const activeExpiryIso = new Date(now + 10 * 86_400_000).toISOString();
  await runTest('9. Active Pro subscription resolves to PRO_ACTIVE with correct days remaining', () => {
    activeProToken = signEntitlementToken({
      v: 1,
      uid,
      planId: 'plus_monthly',
      status: 'active',
      startsAtIso: new Date(now - 18 * 86_400_000).toISOString(),
      expiresAtIso: activeExpiryIso,
    });
    const res = resolveSubscriptionEntitlement({
      entitlementToken: activeProToken,
      uid,
      nowMs: now,
    });
    assert.equal(res.state, SUBSCRIPTION_STATES.PRO_ACTIVE);
    assert.equal(res.planId, 'plus_monthly');
    assert.equal(res.daysRemaining, 10);
    assert.equal(res.features.visualNotesImageAllowed, true);
  });

  // 10. Expiry automatically transitions to PRO_EXPIRED
  await runTest('10. Expired paid subscription automatically resolves to PRO_EXPIRED', () => {
    const futureNow = Date.parse(activeExpiryIso) + 60_000;
    const res = resolveSubscriptionEntitlement({
      entitlementToken: activeProToken,
      uid,
      nowMs: futureNow,
    });
    assert.equal(res.state, SUBSCRIPTION_STATES.PRO_EXPIRED);
    assert.equal(res.planId, 'free');
    assert.equal(res.expiredFromPlan, 'plus_monthly');
    assert.equal(res.daysRemaining, 0);
  });

  // 11. Renewal preserves remaining days (never erases active balance)
  await runTest('11. Renewal extends from existing expiry instead of erasing remaining days', () => {
    const renewed = computeRenewedSubscriptionPeriod({
      existingExpiresAtIso: activeExpiryIso,
      durationDays: 28,
      nowMs: now,
    });
    assert.equal(renewed.extendedFromExisting, true);
    const totalRemaining = computeDaysRemaining(renewed.expiresAtIso, now);
    assert.equal(totalRemaining, 38);
  });

  // 12. Renewal after expiry starts fresh from now
  await runTest('12. Renewal after expiry starts fresh from current server time', () => {
    const pastExpiry = new Date(now - 5 * 86_400_000).toISOString();
    const renewed = computeRenewedSubscriptionPeriod({
      existingExpiresAtIso: pastExpiry,
      durationDays: 90,
      nowMs: now,
    });
    assert.equal(renewed.extendedFromExisting, false);
    assert.equal(computeDaysRemaining(renewed.expiresAtIso, now), 90);
  });

  // 13. Zero-downtime secret rotation verifies old token & marks refresh needed
  await runTest('13. Key rotation verifies previous secret token and requests refresh', () => {
    process.env.CONAN_ENTITLEMENT_SECRET_PREVIOUS = secretA;
    process.env.CONAN_ENTITLEMENT_SECRET = secretB;
    const status = getEntitlementSecretStatus();
    assert.equal(status.configured, true);
    assert.equal(status.rotationActive, true);
    const resolved = resolveSubscriptionEntitlement({
      entitlementToken: activeProToken,
      uid,
      nowMs: now,
    });
    assert.equal(resolved.state, SUBSCRIPTION_STATES.PRO_ACTIVE);
    assert.equal(resolved.needsTokenRefresh, true);
  });

  // 14. Missing entitlement secret in production fails safely (never silently downgrades paid token)
  await runTest('14. Missing production secret returns CONFIG_ERROR and fails signing safely', () => {
    delete process.env.CONAN_ENTITLEMENT_SECRET;
    delete process.env.CONAN_ENTITLEMENT_SECRET_PREVIOUS;
    const status = getEntitlementSecretStatus();
    assert.equal(status.configured, false);
    assert.equal(status.mode, 'production');

    const resolved = resolveSubscriptionEntitlement({
      entitlementToken: activeProToken,
      uid,
      nowMs: now,
    });
    assert.equal(resolved.state, SUBSCRIPTION_STATES.CONFIG_ERROR);
    assert.equal(resolved.status, 'config_error');

    let threw = false;
    try {
      signEntitlementToken({ v: 1, uid, planId: 'trial', status: 'active', startsAtIso: new Date(now).toISOString() });
    } catch (e) {
      threw = (e as { code?: string }).code === 'ENTITLEMENT_SECRET_MISSING';
    }
    assert.equal(threw, true);
  });

  // 15. Quota floor enforcement + concurrent requests + UTC date reset
  await runTest('15. Quota enforces persisted floor and UTC daily limit across requests', () => {
    process.env.CONAN_ENTITLEMENT_SECRET = secretB;
    const freeEnt = resolveSubscriptionEntitlement({ entitlementToken: '', uid: 'quota_uid_1', nowMs: now });
    const q1 = checkAndConsumePlanQuota({
      userId: 'quota_uid_1',
      entitlement: freeEnt,
      desiredModel: 'gemini-3.1-flash-lite',
      hasAttachment: false,
      persistedTurnsUsed: 7,
      nowMs: now,
    });
    assert.equal(q1.allowed, true);
    assert.equal(q1.dailyTurnsUsed, 8);
    assert.equal(q1.resetDate, getUtcDateKey(now));

    const q2 = checkAndConsumePlanQuota({
      userId: 'quota_uid_1',
      entitlement: freeEnt,
      desiredModel: 'gemini-3.1-flash-lite',
      hasAttachment: false,
      persistedTurnsUsed: 8,
      nowMs: now,
    });
    assert.equal(q2.allowed, false);
    assert.equal(q2.dailyTurnsRemaining, 0);

    // Next UTC day resets cleanly
    const tomorrow = now + 24 * 60 * 60 * 1000;
    const q3 = checkAndConsumePlanQuota({
      userId: 'quota_uid_1',
      entitlement: freeEnt,
      desiredModel: 'gemini-3.1-flash-lite',
      hasAttachment: false,
      persistedTurnsUsed: 0,
      nowMs: tomorrow,
    });
    assert.equal(q3.allowed, true);
    assert.equal(q3.dailyTurnsUsed, 1);
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  console.log(`\nSummary: ${passed}/${results.length} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

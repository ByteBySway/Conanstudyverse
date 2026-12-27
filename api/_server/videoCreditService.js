/**
 * CONAN AI — Server-Authoritative Video Credit & Unlimited Fair-Use Engine
 *
 * Enforces:
 *  - Free / Trial users: 3 LIFETIME total Explainer Studio videos (delegates floor to creditService.js)
 *  - Daily Pass (₹4 / 24h): 3 High + 2 Low per 24h entitlement window
 *  - Weekly Pass (₹29 / 7d): 5 High + 2 Low per 24h entitlement day
 *  - Monthly Plus (₹119 / 30d): 7 High + 5 Low per 24h entitlement day
 *  - Quarterly Pro (₹400 / 90d) & Annual Unlimited (₹1,449 / 365d):
 *      UNLIMITED videos with NO hidden hard daily cap!
 *      Protected by concurrent job limits, burst cooldown, queue pacing & abuse flags.
 *
 * Credits are ONLY deducted after final MP4 QA passes. Failed jobs release without charging.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FREE_LIFETIME_EXPLAINER_LIMIT,
  commitExplainerCredit as commitFreeLifetimeCredit,
  getCreditSnapshot as getFreeLifetimeSnapshot,
  releaseExplainerCredit as releaseFreeLifetimeCredit,
  reserveExplainerCredit as reserveFreeLifetimeCredit,
} from './explainer/creditService.js';
import {
  computeEntitlementWindow,
  getSubscriptionSpec,
  getVideoQualityProfile,
} from './subscriptionConfig.js';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const LEDGER_PATH = path.join(MODULE_DIR, '.video-usage-ledger.json');
const RESERVATION_STALE_MS = 6 * 60 * 1000;
const ABUSE_BURST_WINDOW_MS = 10 * 60 * 1000; // 10 min rolling window for abuse monitoring only
const ABUSE_BURST_THRESHOLD = 10; // Soft monitoring signal (flags rapid automated bursts)

let ledgerCache = null;

function getSecret() {
  return (
    process.env.CONAN_ENTITLEMENT_SECRET ||
    crypto.createHash('sha256').update(`conan-video-receipt:${process.cwd()}`).digest('hex')
  );
}

function loadLedger() {
  if (ledgerCache) return ledgerCache;
  try {
    if (fs.existsSync(LEDGER_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        ledgerCache = {
          windows: parsed.windows && typeof parsed.windows === 'object' ? parsed.windows : {},
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          requests: parsed.requests && typeof parsed.requests === 'object' ? parsed.requests : {},
          jobs: parsed.jobs && typeof parsed.jobs === 'object' ? parsed.jobs : {},
        };
        return ledgerCache;
      }
    }
  } catch (err) {
    console.warn('[VIDEO CREDITS] Could not read usage ledger, starting clean:', String(err?.message || err));
  }
  ledgerCache = { windows: {}, users: {}, requests: {}, jobs: {} };
  return ledgerCache;
}

function saveLedger() {
  if (!ledgerCache) return;
  try {
    const tmp = `${LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledgerCache, null, 2), 'utf8');
    fs.renameSync(tmp, LEDGER_PATH);
  } catch {
    // Ephemeral/read-only serverless hosts skip disk persist
  }
}

function ensureUserState(uid) {
  const ledger = loadLedger();
  if (!ledger.users[uid]) {
    ledger.users[uid] = {
      uid,
      totalSuccessfulGenerations: 0,
      activeReservations: {}, // jobId -> { quality, reservedAtMs, windowKey }
      recentStartTimestamps: [],
      abuseFlagCount: 0,
      lastStartedAtMs: 0,
    };
  }
  const u = ledger.users[uid];
  if (!u.activeReservations || typeof u.activeReservations !== 'object') {
    u.activeReservations = {};
  }
  const now = Date.now();
  for (const [jid, meta] of Object.entries(u.activeReservations)) {
    if (now - Number(meta?.reservedAtMs || 0) > RESERVATION_STALE_MS) {
      delete u.activeReservations[jid];
    }
  }
  return u;
}

function ensureWindowRec(uid, windowKey) {
  const ledger = loadLedger();
  const compositeKey = `${uid}::${windowKey}`;
  if (!ledger.windows[compositeKey]) {
    ledger.windows[compositeKey] = {
      uid,
      windowKey,
      highQualityUsed: 0,
      lowQualityUsed: 0,
      successfulGenerations: 0,
      completedJobIds: [],
      updatedAtIso: new Date().toISOString(),
    };
  }
  return ledger.windows[compositeKey];
}

function countActiveByQuality(userState, quality) {
  let n = 0;
  for (const meta of Object.values(userState.activeReservations || {})) {
    if (meta?.quality === quality) n += 1;
  }
  return n;
}

/**
 * Returns the complete, accurate server-derived video allowance snapshot for the user.
 */
export function getVideoAllowanceSnapshot({ uid, entitlement, firestoreUsed = 0, nowMs = Date.now() }) {
  if (!uid) {
    return {
      authenticated: false,
      planId: 'free',
      planName: 'Free Starter',
      isPaidPlan: false,
      isUnlimited: false,
      displayMode: 'lifetime_free',
      totalLifetimeLimit: FREE_LIFETIME_EXPLAINER_LIMIT,
      usedCount: 0,
      remainingCount: 0,
      highQualityLimit: 0,
      highQualityUsed: 0,
      highQualityRemaining: 0,
      lowQualityLimit: 0,
      lowQualityUsed: 0,
      lowQualityRemaining: 0,
      totalSuccessfulGenerations: 0,
      hasActiveReservation: false,
      activeJobsCount: 0,
      maxConcurrentJobs: 1,
      priorityRendering: false,
      nextResetAtIso: null,
      fairUseNotice: 'Sign in to claim your 3 lifetime free videos.',
      completedJobIds: [],
    };
  }

  const planId = entitlement?.planId || 'free';
  const spec = getSubscriptionSpec(planId);
  const window = computeEntitlementWindow({
    planId,
    startsAtIso: entitlement?.startsAtIso,
    expiresAtIso: entitlement?.expiresAtIso,
    nowMs,
  });
  const userState = ensureUserState(uid);
  const activeJobsCount = Object.keys(userState.activeReservations || {}).length;

  // Free / Trial: preserves exact 3-lifetime-free-video policy
  if (!window.isActivePaid) {
    const freeSnap = getFreeLifetimeSnapshot(uid, firestoreUsed);
    return {
      authenticated: true,
      planId: spec.id,
      planName: spec.name,
      isPaidPlan: false,
      isUnlimited: false,
      displayMode: 'lifetime_free',
      totalLifetimeLimit: freeSnap.totalLifetimeLimit,
      usedCount: freeSnap.usedCount,
      remainingCount: freeSnap.remainingCount,
      highQualityLimit: freeSnap.totalLifetimeLimit,
      highQualityUsed: freeSnap.usedCount,
      highQualityRemaining: freeSnap.remainingCount,
      lowQualityLimit: freeSnap.totalLifetimeLimit,
      lowQualityUsed: freeSnap.usedCount,
      lowQualityRemaining: freeSnap.remainingCount,
      totalSuccessfulGenerations: Math.max(userState.totalSuccessfulGenerations, freeSnap.usedCount),
      hasActiveReservation: freeSnap.hasActiveReservation || activeJobsCount > 0,
      activeJobsCount,
      maxConcurrentJobs: spec.maxConcurrentVideoJobs,
      priorityRendering: false,
      nextResetAtIso: null,
      entitlementDayKey: 'free:lifetime',
      fairUseNotice: spec.fairUseNotice,
      completedJobIds: freeSnap.completedJobIds,
    };
  }

  // Unlimited Paid Plans (Quarterly Pro, Annual Unlimited, Legacy Pro Annual)
  if (spec.isVideoUnlimited) {
    const winRec = ensureWindowRec(uid, window.entitlementDayKey);
    return {
      authenticated: true,
      planId: spec.id,
      planName: spec.name,
      isPaidPlan: true,
      isUnlimited: true,
      displayMode: 'unlimited_fair_use',
      totalLifetimeLimit: null,
      usedCount: winRec.successfulGenerations,
      remainingCount: null, // UNLIMITED — never a hidden hard cap
      highQualityLimit: null,
      highQualityUsed: winRec.highQualityUsed,
      highQualityRemaining: null,
      lowQualityLimit: null,
      lowQualityUsed: winRec.lowQualityUsed,
      lowQualityRemaining: null,
      totalSuccessfulGenerations: userState.totalSuccessfulGenerations,
      hasActiveReservation: activeJobsCount > 0,
      activeJobsCount,
      maxConcurrentJobs: spec.maxConcurrentVideoJobs,
      priorityRendering: Boolean(spec.priorityRendering),
      nextResetAtIso: window.nextResetAtIso,
      entitlementDayKey: window.entitlementDayKey,
      fairUseNotice: 'UNLIMITED — FAIR USE APPLIES',
      completedJobIds: [...winRec.completedJobIds],
    };
  }

  // Metered Paid Plans (Daily Pass, Weekly Pass, Monthly Plus, Legacy Plus)
  const winRec = ensureWindowRec(uid, window.entitlementDayKey);
  const hqLimit = spec.highQualityVideosPerDay || 0;
  const lqLimit = spec.lowQualityVideosPerDay || 0;
  const hqReserved = countActiveByQuality(userState, 'high');
  const lqReserved = countActiveByQuality(userState, 'low');

  return {
    authenticated: true,
    planId: spec.id,
    planName: spec.name,
    isPaidPlan: true,
    isUnlimited: false,
    displayMode: 'daily_metered',
    totalLifetimeLimit: null,
    usedCount: winRec.highQualityUsed + winRec.lowQualityUsed,
    remainingCount: Math.max(0, hqLimit - winRec.highQualityUsed) + Math.max(0, lqLimit - winRec.lowQualityUsed),
    highQualityLimit: hqLimit,
    highQualityUsed: winRec.highQualityUsed,
    highQualityRemaining: Math.max(0, hqLimit - winRec.highQualityUsed - hqReserved),
    lowQualityLimit: lqLimit,
    lowQualityUsed: winRec.lowQualityUsed,
    lowQualityRemaining: Math.max(0, lqLimit - winRec.lowQualityUsed - lqReserved),
    totalSuccessfulGenerations: userState.totalSuccessfulGenerations,
    hasActiveReservation: activeJobsCount > 0,
    activeJobsCount,
    maxConcurrentJobs: spec.maxConcurrentVideoJobs,
    priorityRendering: Boolean(spec.priorityRendering),
    nextResetAtIso: window.nextResetAtIso,
    entitlementDayKey: window.entitlementDayKey,
    fairUseNotice: spec.fairUseNotice,
    completedJobIds: [...winRec.completedJobIds],
  };
}

/**
 * Atomically reserves a video generation slot (or fair-use concurrency slot for Unlimited plans).
 * Never consumes a credit until commitVideoGeneration() runs after QA passes.
 */
export function reserveVideoGeneration({
  uid,
  jobId,
  entitlement,
  qualityTier = 'high',
  clientRequestId = '',
  firestoreFloor = 0,
  nowMs = Date.now(),
}) {
  const quality = qualityTier === 'low' ? 'low' : 'high';
  const qualityProfile = getVideoQualityProfile(quality);
  const ledger = loadLedger();

  // Duplicate request idempotency guard
  const cleanReqId = String(clientRequestId || '').trim().slice(0, 96);
  const reqKey = cleanReqId ? `${uid}:${cleanReqId}` : '';
  if (reqKey && ledger.requests[reqKey]) {
    return {
      allowed: false,
      duplicate: true,
      existingJobId: ledger.requests[reqKey],
      error: 'Duplicate generation request ignored to protect your allowance.',
      credits: getVideoAllowanceSnapshot({ uid, entitlement, firestoreUsed: firestoreFloor, nowMs }),
    };
  }

  const planId = entitlement?.planId || 'free';
  const spec = getSubscriptionSpec(planId);
  const window = computeEntitlementWindow({
    planId,
    startsAtIso: entitlement?.startsAtIso,
    expiresAtIso: entitlement?.expiresAtIso,
    nowMs,
  });

  // Free / Trial delegates to existing strict 3-lifetime-credit ledger
  if (!window.isActivePaid) {
    const freeRes = reserveFreeLifetimeCredit({
      uid,
      jobId,
      clientRequestId,
      firestoreFloor,
    });
    if (!freeRes.allowed) {
      return {
        ...freeRes,
        credits: getVideoAllowanceSnapshot({ uid, entitlement, firestoreUsed: firestoreFloor, nowMs }),
      };
    }
    ledger.jobs[jobId] = {
      uid,
      mode: 'lifetime_free',
      planId: spec.id,
      quality,
      windowKey: 'free:lifetime',
      status: 'reserved',
      createdAtMs: nowMs,
    };
    if (reqKey) ledger.requests[reqKey] = jobId;
    saveLedger();
    return {
      allowed: true,
      quality,
      qualityProfile,
      mode: 'lifetime_free',
      priorityRendering: false,
      credits: getVideoAllowanceSnapshot({ uid, entitlement, firestoreUsed: firestoreFloor, nowMs }),
    };
  }

  const userState = ensureUserState(uid);
  const activeCount = Object.keys(userState.activeReservations).length;

  // Concurrent rendering limit (protects server & unlimited fair-use)
  if (activeCount >= spec.maxConcurrentVideoJobs) {
    return {
      allowed: false,
      busy: true,
      error: `Maximum ${spec.maxConcurrentVideoJobs} active video render${spec.maxConcurrentVideoJobs > 1 ? 's' : ''} allowed at once on ${spec.name}. Please wait for your current render to finish.`,
      credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
    };
  }

  // Cooldown / automated burst abuse protection (fair-use safeguard for all plans)
  const cooldownMs = (spec.videoCooldownSec || 8) * 1000;
  if (userState.lastStartedAtMs > 0 && nowMs - userState.lastStartedAtMs < cooldownMs) {
    const waitSec = Math.ceil((cooldownMs - (nowMs - userState.lastStartedAtMs)) / 1000);
    return {
      allowed: false,
      rateLimited: true,
      error: `Fair-use cooldown active — please wait ${waitSec}s before starting another video generation.`,
      credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
    };
  }

  // Soft burst monitoring (records anomaly without adding a hidden daily cap to Unlimited plans)
  userState.recentStartTimestamps = (userState.recentStartTimestamps || []).filter(
    (ts) => nowMs - ts < ABUSE_BURST_WINDOW_MS,
  );
  if (userState.recentStartTimestamps.length >= ABUSE_BURST_THRESHOLD) {
    userState.abuseFlagCount = (userState.abuseFlagCount || 0) + 1;
    // Only apply brief automated anti-bot pacing pause on extreme bursts
    const oldest = userState.recentStartTimestamps[0];
    if (nowMs - oldest < 60_000) {
      return {
        allowed: false,
        rateLimited: true,
        error: 'Automated burst detected under fair-use safeguards. Please wait 60 seconds and retry.',
        credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
      };
    }
  }

  // Metered Paid Plan quality-specific daily allowance check
  if (!spec.isVideoUnlimited) {
    const winRec = ensureWindowRec(uid, window.entitlementDayKey);
    const limit = quality === 'high' ? spec.highQualityVideosPerDay : spec.lowQualityVideosPerDay;
    const used = quality === 'high' ? winRec.highQualityUsed : winRec.lowQualityUsed;
    const reserved = countActiveByQuality(userState, quality);

    if (used + reserved >= limit) {
      const altQuality = quality === 'high' ? 'low' : 'high';
      const altLimit = altQuality === 'high' ? spec.highQualityVideosPerDay : spec.lowQualityVideosPerDay;
      const altUsed = altQuality === 'high' ? winRec.highQualityUsed : winRec.lowQualityUsed;
      const altRem = Math.max(0, altLimit - altUsed);
      const hint =
        altRem > 0
          ? ` You still have ${altRem} ${altQuality}-quality video${altRem === 1 ? '' : 's'} left today.`
          : ' Upgrade to Quarterly Pro or Annual Unlimited for fair-use unlimited access.';
      return {
        allowed: false,
        exhausted: true,
        error: `You have used all ${limit} ${quality}-quality videos for today's ${spec.name} window.${hint}`,
        credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
      };
    }
  }

  // Reserve slot atomically
  userState.activeReservations[jobId] = {
    quality,
    reservedAtMs: nowMs,
    windowKey: window.entitlementDayKey,
  };
  userState.lastStartedAtMs = nowMs;
  userState.recentStartTimestamps.push(nowMs);

  ledger.jobs[jobId] = {
    uid,
    mode: spec.isVideoUnlimited ? 'unlimited_fair_use' : 'daily_metered',
    planId: spec.id,
    quality,
    windowKey: window.entitlementDayKey,
    status: 'reserved',
    createdAtMs: nowMs,
  };
  if (reqKey) {
    ledger.requests[reqKey] = jobId;
    const keys = Object.keys(ledger.requests);
    if (keys.length > 5000) {
      for (const k of keys.slice(0, 1000)) delete ledger.requests[k];
    }
  }
  saveLedger();

  return {
    allowed: true,
    quality,
    qualityProfile,
    mode: ledger.jobs[jobId].mode,
    priorityRendering: Boolean(spec.priorityRendering),
    credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
  };
}

/**
 * Commits video consumption ONLY after QA passes. Idempotent per jobId.
 */
export function commitVideoGeneration({ uid, jobId, entitlement, nowMs = Date.now() }) {
  const ledger = loadLedger();
  const jobMeta = ledger.jobs[jobId];
  const userState = ensureUserState(uid);

  if (jobMeta && jobMeta.uid && jobMeta.uid !== uid) {
    return {
      committed: false,
      alreadyCommitted: false,
      error: 'Job does not belong to this account.',
      credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
      receipt: null,
    };
  }

  if (jobMeta?.status === 'completed') {
    return {
      committed: false,
      alreadyCommitted: true,
      credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
      receipt: signReceipt({ uid, jobId, planId: jobMeta.planId, quality: jobMeta.quality }),
    };
  }

  if (!jobMeta || jobMeta.mode === 'lifetime_free') {
    const freeCommit = commitFreeLifetimeCredit({ uid, jobId });
    if (freeCommit.committed) {
      userState.totalSuccessfulGenerations += 1;
    }
    if (jobMeta) jobMeta.status = 'completed';
    delete userState.activeReservations[jobId];
    saveLedger();
    return {
      committed: freeCommit.committed,
      alreadyCommitted: freeCommit.alreadyCommitted,
      credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
      receipt: freeCommit.receipt,
    };
  }

  const winRec = ensureWindowRec(uid, jobMeta.windowKey);
  if (!winRec.completedJobIds.includes(jobId)) {
    if (jobMeta.quality === 'low') winRec.lowQualityUsed += 1;
    else winRec.highQualityUsed += 1;
    winRec.successfulGenerations += 1;
    winRec.completedJobIds.push(jobId);
    winRec.updatedAtIso = new Date(nowMs).toISOString();
    userState.totalSuccessfulGenerations += 1;
  }

  delete userState.activeReservations[jobId];
  jobMeta.status = 'completed';
  jobMeta.completedAtIso = new Date(nowMs).toISOString();
  saveLedger();

  return {
    committed: true,
    alreadyCommitted: false,
    credits: getVideoAllowanceSnapshot({ uid, entitlement, nowMs }),
    receipt: signReceipt({ uid, jobId, planId: jobMeta.planId, quality: jobMeta.quality }),
  };
}

/**
 * Releases a reserved slot on genuine failure WITHOUT deducting any credit.
 */
export function releaseVideoGeneration({ uid, jobId, entitlement, nowMs = Date.now() }) {
  const ledger = loadLedger();
  const jobMeta = ledger.jobs[jobId];
  const userState = ensureUserState(uid);

  if (jobMeta && jobMeta.uid && jobMeta.uid !== uid) {
    return getVideoAllowanceSnapshot({ uid, entitlement, nowMs });
  }

  if (jobMeta?.mode === 'lifetime_free') {
    releaseFreeLifetimeCredit({ uid, jobId });
  }
  delete userState.activeReservations[jobId];
  if (jobMeta && jobMeta.status === 'reserved') {
    jobMeta.status = 'failed_released';
    jobMeta.failedAtIso = new Date(nowMs).toISOString();
  }
  saveLedger();

  return getVideoAllowanceSnapshot({ uid, entitlement, nowMs });
}

function signReceipt({ uid, jobId, planId, quality }) {
  const body = Buffer.from(
    JSON.stringify({ uid, jobId, planId, quality, completedAtIso: new Date().toISOString() }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

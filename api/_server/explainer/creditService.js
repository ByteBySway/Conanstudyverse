/**
 * CONAN AI — Explainer Studio · Module K: Strict 3-Lifetime-Credit Manager
 *
 * Rules enforced on the backend:
 *  - FREE USERS = EXACTLY 3 TOTAL LIFETIME VIDEO GENERATIONS (NOT per day).
 *  - Only successfully COMPLETED & QA-verified videos consume 1 credit.
 *  - Failed or cancelled jobs release their reservation without consuming a credit.
 *  - Per-user active reservation lock prevents concurrent requests from overspending.
 *  - Client request idempotency key prevents duplicate requests from double-charging.
 *  - Persisted to disk JSON ledger (mirrored with Firestore explainer_credits/{uid}
 *    atomic transactions & strict security rules on the client).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FREE_LIFETIME_EXPLAINER_LIMIT = 3;

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const LEDGER_PATH = path.join(MODULE_DIR, '.credit-ledger.json');
const RESERVATION_STALE_MS = 5 * 60 * 1000;

let ledgerCache = null;

function getReceiptSecret() {
  return (
    process.env.CONAN_ENTITLEMENT_SECRET ||
    crypto.createHash('sha256').update(`conan-explainer-receipt:${process.cwd()}`).digest('hex')
  );
}

function loadLedger() {
  if (ledgerCache) return ledgerCache;
  try {
    if (fs.existsSync(LEDGER_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') {
        ledgerCache = {
          users: parsed.users,
          requests: parsed.requests && typeof parsed.requests === 'object' ? parsed.requests : {},
        };
        return ledgerCache;
      }
    }
  } catch (err) {
    console.warn('[EXPLAINER CREDITS] Could not read ledger, starting clean:', String(err?.message || err));
  }
  ledgerCache = { users: {}, requests: {} };
  return ledgerCache;
}

function saveLedger() {
  if (!ledgerCache) return;
  try {
    const tmpPath = `${LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(ledgerCache, null, 2), 'utf8');
    fs.renameSync(tmpPath, LEDGER_PATH);
  } catch (err) {
    // Ephemeral/read-only serverless filesystems may disallow writing inside module dir
    console.warn('[EXPLAINER CREDITS] Ledger disk persist skipped:', String(err?.message || err));
  }
}

function ensureUserRecord(uid) {
  const ledger = loadLedger();
  if (!ledger.users[uid]) {
    ledger.users[uid] = {
      uid,
      totalLifetimeLimit: FREE_LIFETIME_EXPLAINER_LIMIT,
      usedCount: 0,
      completedJobIds: [],
      reservedJobId: null,
      reservedAtMs: 0,
      updatedAtIso: new Date().toISOString(),
    };
  }
  const rec = ledger.users[uid];
  // Auto-release stale orphaned reservation (e.g., after server restart)
  if (rec.reservedJobId && Date.now() - Number(rec.reservedAtMs || 0) > RESERVATION_STALE_MS) {
    rec.reservedJobId = null;
    rec.reservedAtMs = 0;
  }
  return rec;
}

export function getCreditSnapshot(uid, firestoreFloor = 0) {
  if (!uid) {
    return {
      authenticated: false,
      totalLifetimeLimit: FREE_LIFETIME_EXPLAINER_LIMIT,
      usedCount: 0,
      remainingCount: 0,
      hasActiveReservation: false,
      completedJobIds: [],
    };
  }
  const rec = ensureUserRecord(uid);
  // Honor higher persisted Firestore floor (never allows lowering usage)
  const effectiveUsed = Math.min(
    FREE_LIFETIME_EXPLAINER_LIMIT,
    Math.max(Number(rec.usedCount || 0), Number(firestoreFloor || 0) || 0),
  );
  if (effectiveUsed > rec.usedCount) {
    rec.usedCount = effectiveUsed;
    rec.updatedAtIso = new Date().toISOString();
    saveLedger();
  }
  return {
    authenticated: true,
    totalLifetimeLimit: FREE_LIFETIME_EXPLAINER_LIMIT,
    usedCount: rec.usedCount,
    remainingCount: Math.max(0, FREE_LIFETIME_EXPLAINER_LIMIT - rec.usedCount),
    hasActiveReservation: Boolean(rec.reservedJobId),
    completedJobIds: [...rec.completedJobIds],
  };
}

/**
 * Checks idempotency, prevents concurrent overspend, and atomically reserves
 * 1 generation slot. Does NOT increment usedCount until render passes QA!
 */
export function reserveExplainerCredit({ uid, jobId, clientRequestId = '', firestoreFloor = 0 }) {
  const ledger = loadLedger();
  const cleanReqId = String(clientRequestId || '').trim().slice(0, 96);
  const reqKey = cleanReqId ? `${uid}:${cleanReqId}` : '';

  if (reqKey && ledger.requests[reqKey]) {
    const existingJobId = ledger.requests[reqKey];
    return {
      allowed: false,
      duplicate: true,
      existingJobId,
      error: 'Duplicate generation request ignored to protect your credits.',
      credits: getCreditSnapshot(uid, firestoreFloor),
    };
  }

  const rec = ensureUserRecord(uid);
  const effectiveUsed = Math.min(
    FREE_LIFETIME_EXPLAINER_LIMIT,
    Math.max(Number(rec.usedCount || 0), Number(firestoreFloor || 0) || 0),
  );
  if (effectiveUsed > rec.usedCount) {
    rec.usedCount = effectiveUsed;
  }

  if (rec.reservedJobId) {
    return {
      allowed: false,
      busy: true,
      error: 'You already have an Explainer Studio video rendering. Wait for it to finish before starting another.',
      credits: getCreditSnapshot(uid),
    };
  }

  if (rec.usedCount >= FREE_LIFETIME_EXPLAINER_LIMIT) {
    return {
      allowed: false,
      exhausted: true,
      error: `You have used all ${FREE_LIFETIME_EXPLAINER_LIMIT} lifetime free Explainer Studio video generations.`,
      credits: getCreditSnapshot(uid),
    };
  }

  rec.reservedJobId = jobId;
  rec.reservedAtMs = Date.now();
  rec.updatedAtIso = new Date().toISOString();
  if (reqKey) {
    ledger.requests[reqKey] = jobId;
    // Prune request map if huge
    const keys = Object.keys(ledger.requests);
    if (keys.length > 5000) {
      for (const k of keys.slice(0, 1000)) {
        delete ledger.requests[k];
      }
    }
  }
  saveLedger();

  return {
    allowed: true,
    credits: getCreditSnapshot(uid),
  };
}

/**
 * Commits 1 lifetime credit strictly once for a QA-verified completed job.
 */
export function commitExplainerCredit({ uid, jobId }) {
  const rec = ensureUserRecord(uid);

  if (rec.completedJobIds.includes(jobId)) {
    if (rec.reservedJobId === jobId) {
      rec.reservedJobId = null;
      rec.reservedAtMs = 0;
      saveLedger();
    }
    return {
      committed: false,
      alreadyCommitted: true,
      credits: getCreditSnapshot(uid),
      receipt: signCreditReceipt({ uid, jobId, usedCount: rec.usedCount }),
    };
  }

  rec.usedCount = Math.min(FREE_LIFETIME_EXPLAINER_LIMIT, rec.usedCount + 1);
  rec.completedJobIds.push(jobId);
  if (rec.reservedJobId === jobId) {
    rec.reservedJobId = null;
    rec.reservedAtMs = 0;
  }
  rec.updatedAtIso = new Date().toISOString();
  saveLedger();

  return {
    committed: true,
    alreadyCommitted: false,
    credits: getCreditSnapshot(uid),
    receipt: signCreditReceipt({ uid, jobId, usedCount: rec.usedCount }),
  };
}

/**
 * Releases reservation WITHOUT deducting any credit when a job fails or cancels.
 */
export function releaseExplainerCredit({ uid, jobId }) {
  const rec = ensureUserRecord(uid);
  if (rec.reservedJobId === jobId) {
    rec.reservedJobId = null;
    rec.reservedAtMs = 0;
    rec.updatedAtIso = new Date().toISOString();
    saveLedger();
  }
  return getCreditSnapshot(uid);
}

export function signCreditReceipt({ uid, jobId, usedCount }) {
  const payload = {
    uid,
    jobId,
    usedCount,
    limit: FREE_LIFETIME_EXPLAINER_LIMIT,
    completedAtIso: new Date().toISOString(),
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getReceiptSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

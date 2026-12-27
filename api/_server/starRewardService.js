/**
 * CONAN AI — Daily Login Star Reward Engine
 *
 * Rules:
 *  - Monthly Plus, Quarterly Pro, and Annual Unlimited users (plus preserved legacy
 *    3-month / annual paid tiers) receive EXACTLY 5 stars per eligible calendar day.
 *  - Daily Pass and Weekly Pass receive NO daily login star reward (0 stars).
 *  - Validated strictly against SERVER-SIDE India Standard Time (Asia/Kolkata, UTC+05:30).
 *  - One reward per user per IST calendar day; repeated logins or logouts never reset it.
 *  - Integrates into the existing `conan_star_ledger` wallet (no duplicate star wallet).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getIstDateKey, getSubscriptionSpec } from './subscriptionConfig.js';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const CLAIMS_PATH = path.join(MODULE_DIR, '.daily-star-claims.json');

let claimsCache = null;

function getRewardSecret() {
  return (
    process.env.CONAN_ENTITLEMENT_SECRET ||
    crypto.createHash('sha256').update(`conan-star-reward:${process.cwd()}`).digest('hex')
  );
}

function loadClaims() {
  if (claimsCache) return claimsCache;
  try {
    if (fs.existsSync(CLAIMS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CLAIMS_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        claimsCache = parsed;
        return claimsCache;
      }
    }
  } catch {
    // ignore corrupt/missing
  }
  claimsCache = {};
  return claimsCache;
}

function saveClaims() {
  if (!claimsCache) return;
  try {
    const tmp = `${CLAIMS_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(claimsCache, null, 2), 'utf8');
    fs.renameSync(tmp, CLAIMS_PATH);
  } catch {
    // ephemeral/read-only serverless hosts rely on Firestore atomic docId uniqueness
  }
}

export function getDailyLoginStarStatus({ uid, entitlement, nowMs = Date.now() }) {
  const istDateKey = getIstDateKey(nowMs);
  const spec = getSubscriptionSpec(entitlement?.planId || 'free');
  const rewardAmount = spec.isPaidPlan && spec.dailyStars > 0 ? spec.dailyStars : 0;
  const eligible = entitlement?.state === 'PRO_ACTIVE' && rewardAmount > 0;

  const claims = loadClaims();
  const claimKey = `${uid}__login__${istDateKey}`;
  const claimedToday = Boolean(claims[claimKey]);

  return {
    istDateKey,
    eligible,
    planId: spec.id,
    planName: spec.name,
    rewardAmount,
    claimedToday,
    canClaim: eligible && !claimedToday,
    ledgerId: claimKey,
    claimedAtIso: claims[claimKey]?.claimedAtIso || null,
    reason: eligible
      ? claimedToday
        ? `Already claimed +${rewardAmount} stars for ${istDateKey} (IST).`
        : `+${rewardAmount} daily login stars ready to claim.`
      : spec.isPaidPlan
        ? `${spec.name} does not include daily login star rewards.`
        : 'Upgrade to Monthly Plus, Quarterly Pro, or Annual Unlimited for +5 daily login stars.',
  };
}

export function claimDailyLoginStars({ uid, entitlement, nowMs = Date.now() }) {
  const status = getDailyLoginStarStatus({ uid, entitlement, nowMs });

  if (!status.eligible) {
    return {
      ok: false,
      code: 'NOT_ELIGIBLE',
      error: status.reason,
      status,
    };
  }

  if (status.claimedToday) {
    return {
      ok: false,
      code: 'ALREADY_CLAIMED',
      error: status.reason,
      status,
    };
  }

  const claimedAtIso = new Date(nowMs).toISOString();
  const ledgerId = status.ledgerId;
  const payload = `${uid}|${ledgerId}|daily_login_reward|${status.rewardAmount}|${status.istDateKey}`;
  const rewardSignature = crypto
    .createHmac('sha256', getRewardSecret())
    .update(payload)
    .digest('base64url');

  const claims = loadClaims();
  claims[ledgerId] = {
    uid,
    istDateKey: status.istDateKey,
    rewardAmount: status.rewardAmount,
    planId: status.planId,
    claimedAtIso,
  };

  // Prune claims older than 40 days to keep file compact
  const keys = Object.keys(claims);
  if (keys.length > 10000) {
    for (const k of keys.slice(0, 2000)) {
      if (nowMs - Date.parse(claims[k]?.claimedAtIso || '') > 40 * 86_400_000) {
        delete claims[k];
      }
    }
  }
  saveClaims();

  return {
    ok: true,
    ledgerId,
    uid,
    istDateKey: status.istDateKey,
    starsDelta: status.rewardAmount,
    rewardType: 'daily_login_reward',
    rewardSignature,
    claimedAtIso,
    status: {
      ...status,
      claimedToday: true,
      canClaim: false,
      claimedAtIso,
      reason: `Claimed +${status.rewardAmount} stars for ${status.istDateKey} (IST).`,
    },
  };
}

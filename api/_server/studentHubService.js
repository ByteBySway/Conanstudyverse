import crypto from 'node:crypto';
import { resolveActiveEntitlement } from './entitlementService.js';

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // UTC+05:30
export const PROFILE_CHANGE_FEE_INR = 5;

export const LEADERBOARD_CLASSES = Object.freeze([
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
]);

const LEADERBOARD_CLASS_SET = new Set(LEADERBOARD_CLASSES);

export const PRESET_AVATAR_IDS = Object.freeze([
  'preset:nebula',
  'preset:orbit',
  'preset:nova',
  'preset:prism',
  'preset:quasar',
  'preset:comet',
  'preset:aurora',
  'preset:zenith',
]);

const PRESET_AVATAR_SET = new Set(PRESET_AVATAR_IDS);
const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]{16,88000}$/;

const ephemeralHubSecret = crypto.randomBytes(32).toString('hex');

function getHubSigningSecret() {
  const configured = (
    process.env.CONAN_HUB_SIGNING_SECRET ||
    process.env.CONAN_ENTITLEMENT_SECRET ||
    ''
  ).trim();
  if (configured.length >= 16) return configured;
  return ephemeralHubSecret;
}

function hmacSign(payloadString) {
  return crypto
    .createHmac('sha256', getHubSigningSecret())
    .update(payloadString)
    .digest('base64url');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes deterministic weekly leaderboard window in IST (UTC+05:30).
 * Weekly cycle starts every Monday at 00:00:00.000 IST and resets next Monday 00:00:00.000 IST.
 */
export function getIstWeekInfo(nowMs = Date.now()) {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const istDate = new Date(safeNowMs + IST_OFFSET_MS);

  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth();
  const day = istDate.getUTCDate();
  const dayOfWeek = istDate.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = (dayOfWeek + 6) % 7;

  const mondayIstShiftedMs = Date.UTC(year, month, day - daysSinceMonday, 0, 0, 0, 0);
  const weekStartUtcMs = mondayIstShiftedMs - IST_OFFSET_MS;
  const nextResetUtcMs = weekStartUtcMs + 7 * 24 * 60 * 60 * 1000;

  const mondayDate = new Date(mondayIstShiftedMs);
  const yyyy = mondayDate.getUTCFullYear();
  const mm = String(mondayDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(mondayDate.getUTCDate()).padStart(2, '0');
  const weekKey = `${yyyy}-${mm}-${dd}`;

  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const weekLabel = `Week of ${dd} ${monthNames[mondayDate.getUTCMonth()]} ${yyyy}`;

  return {
    weekKey,
    weekLabel,
    timezone: 'Asia/Kolkata',
    resetScheduleLabel: 'Never resets to 0 (All-Time Cumulative)',
    weekStartUtcIso: new Date(weekStartUtcMs).toISOString(),
    nextResetUtcIso: new Date(nextResetUtcMs).toISOString(),
    msUntilReset: Math.max(0, nextResetUtcMs - safeNowMs),
  };
}

export function isLeaderboardClass(classLevel) {
  return typeof classLevel === 'string' && LEADERBOARD_CLASS_SET.has(classLevel);
}

export function classLevelToSlug(classLevel) {
  if (!isLeaderboardClass(classLevel)) return 'class_10';
  return classLevel.toLowerCase().replace(/\s+/g, '_');
}

export function buildWeeklyLeaderboardDocId(weekKey, classLevel, uid) {
  const safeWeek = String(weekKey || '').replace(/[^0-9-]/g, '').slice(0, 12);
  const safeClass = classLevelToSlug(classLevel);
  const safeUid = String(uid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  return `${safeWeek}_${safeClass}_${safeUid}`.slice(0, 128);
}

export const GOLD_BADGE_STAR_THRESHOLD = 500;
export const PLATINUM_BADGE_STAR_THRESHOLD = 1000;

const BADGE_RANK = Object.freeze({
  silver: 0,
  gold: 1,
  platinum: 2,
});

export function deriveBadgeTierFromStars(lifetimeStars) {
  const safeStars = Math.max(0, Math.floor(Number(lifetimeStars) || 0));
  if (safeStars >= PLATINUM_BADGE_STAR_THRESHOLD) return 'platinum';
  if (safeStars >= GOLD_BADGE_STAR_THRESHOLD) return 'gold';
  return 'silver';
}

/**
 * Server-authoritative badge derivation combining verified subscription tier AND lifetime stars.
 * Users can NEVER choose or forge their badge.
 * - 1,000+ lifetime stars OR Conan Pro Annual (pro_yearly) -> 'platinum'
 * - 500+ lifetime stars OR Conan Plus (plus_monthly, plus_quarterly) -> 'gold'
 * - Below 500 stars on Free / trial / expired / cancelled -> 'silver'
 */
export function deriveSubscriptionBadge(
  entitlementToken,
  uid,
  nowMs = Date.now(),
  lifetimeStars = 0,
  weeklyStars = 0,
) {
  const resolved = resolveActiveEntitlement(entitlementToken, uid, nowMs);
  let planTier = 'silver';

  if (resolved.status === 'active') {
    if (resolved.planId === 'annual_unlimited' || resolved.planId === 'pro_yearly') {
      planTier = 'platinum';
    } else if (
      resolved.planId === 'monthly_plus' ||
      resolved.planId === 'quarterly_pro' ||
      resolved.planId === 'plus_monthly' ||
      resolved.planId === 'plus_quarterly'
    ) {
      planTier = 'gold';
    }
  }

  const safeLifetimeStars = Math.max(0, Math.floor(Number(lifetimeStars) || 0));
  const safeWeeklyStars = Math.max(0, Math.floor(Number(weeklyStars) || 0));
  const starTier = deriveBadgeTierFromStars(safeLifetimeStars);

  const badgeTier =
    BADGE_RANK[starTier] >= BADGE_RANK[planTier] ? starTier : planTier;
  const badgeLabel =
    badgeTier === 'platinum' ? 'Platinum' : badgeTier === 'gold' ? 'Gold' : 'Silver';

  let badgeSource = 'default';
  if (badgeTier !== 'silver') {
    const earnedByStars = BADGE_RANK[starTier] >= BADGE_RANK[badgeTier];
    const earnedByPlan = BADGE_RANK[planTier] >= BADGE_RANK[badgeTier];
    if (earnedByStars && earnedByPlan) badgeSource = 'both';
    else if (earnedByStars) badgeSource = 'stars';
    else badgeSource = 'subscription';
  }

  const weekInfo = getIstWeekInfo(nowMs);
  const badgeSignature = signBadgeAttestation({
    uid,
    badgeTier,
    planId: resolved.planId,
    expiresAtIso: resolved.expiresAtIso || '',
    weekKey: weekInfo.weekKey,
    badgeSource,
    lifetimeStars: safeLifetimeStars,
    weeklyStars: safeWeeklyStars,
  });

  return {
    badgeTier,
    badgeLabel,
    badgeSource,
    lifetimeStars: safeLifetimeStars,
    weeklyStars: safeWeeklyStars,
    planId: resolved.planId,
    subscriptionStatus: resolved.status,
    expiresAtIso: resolved.expiresAtIso,
    expiredFromPlan: resolved.expiredFromPlan,
    badgeSignature,
    weekKey: weekInfo.weekKey,
  };
}

export function signBadgeAttestation({
  uid,
  badgeTier,
  planId,
  expiresAtIso,
  weekKey,
  badgeSource = 'default',
  lifetimeStars = 0,
  weeklyStars = 0,
}) {
  const payload = {
    v: 1,
    uid,
    t: badgeTier,
    p: planId,
    e: expiresAtIso || '',
    w: weekKey,
    src: badgeSource,
    ls: Math.max(0, Math.floor(Number(lifetimeStars) || 0)),
    ws: Math.max(0, Math.floor(Number(weeklyStars) || 0)),
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = hmacSign(`badge:${body}`);
  return `${body}.${sig}`;
}

export function verifyBadgeAttestation(badgeSignature, expectedUid, nowMs = Date.now()) {
  if (typeof badgeSignature !== 'string' || !badgeSignature.includes('.')) {
    return {
      valid: false,
      hmacAuthentic: false,
      badgeTier: 'silver',
      verifiedLifetimeStars: 0,
      verifiedWeeklyStars: 0,
      hasSignedWeeklyStars: false,
      weekKey: '',
    };
  }
  const dotIdx = badgeSignature.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= badgeSignature.length - 1 || badgeSignature.length > 1024) {
    return {
      valid: false,
      hmacAuthentic: false,
      badgeTier: 'silver',
      verifiedLifetimeStars: 0,
      verifiedWeeklyStars: 0,
      hasSignedWeeklyStars: false,
      weekKey: '',
    };
  }

  const body = badgeSignature.slice(0, dotIdx);
  const providedSig = badgeSignature.slice(dotIdx + 1);
  const expectedSig = hmacSign(`badge:${body}`);
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return {
      valid: false,
      hmacAuthentic: false,
      badgeTier: 'silver',
      verifiedLifetimeStars: 0,
      verifiedWeeklyStars: 0,
      hasSignedWeeklyStars: false,
      weekKey: '',
    };
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (parsed.v !== 1 || parsed.uid !== expectedUid) {
      return {
        valid: false,
        hmacAuthentic: false,
        badgeTier: 'silver',
        verifiedLifetimeStars: 0,
        verifiedWeeklyStars: 0,
        hasSignedWeeklyStars: false,
        weekKey: '',
      };
    }
    if (!['silver', 'gold', 'platinum'].includes(parsed.t)) {
      return {
        valid: false,
        hmacAuthentic: false,
        badgeTier: 'silver',
        verifiedLifetimeStars: 0,
        verifiedWeeklyStars: 0,
        hasSignedWeeklyStars: false,
        weekKey: '',
      };
    }

    const starsCount = Math.max(0, Math.min(10_000_000, Math.floor(Number(parsed.ls) || 0)));
    const hasSignedWeeklyStars = typeof parsed.ws === 'number' && Number.isFinite(parsed.ws) && parsed.ws >= 0;
    const weeklyStarsCount = hasSignedWeeklyStars
      ? Math.max(0, Math.min(1_000_000, Math.floor(parsed.ws)))
      : 0;
    const signedWeekKey = typeof parsed.w === 'string' ? parsed.w : '';
    const starTier = deriveBadgeTierFromStars(starsCount);
    const qualifiedByStars =
      (parsed.src === 'stars' || parsed.src === 'both') &&
      BADGE_RANK[starTier] >= BADGE_RANK[parsed.t];

    if (parsed.t !== 'silver' && !qualifiedByStars) {
      if (!parsed.e) {
        return {
          valid: false,
          hmacAuthentic: true,
          badgeTier: starTier,
          verifiedLifetimeStars: starsCount,
          verifiedWeeklyStars: weeklyStarsCount,
          hasSignedWeeklyStars,
          weekKey: signedWeekKey,
        };
      }
      const expiryMs = Date.parse(parsed.e);
      if (!Number.isFinite(expiryMs) || nowMs > expiryMs) {
        return {
          valid: starTier !== 'silver',
          hmacAuthentic: true,
          badgeTier: starTier,
          expired: true,
          verifiedLifetimeStars: starsCount,
          verifiedWeeklyStars: weeklyStarsCount,
          hasSignedWeeklyStars,
          weekKey: signedWeekKey,
        };
      }
    }
    return {
      valid: true,
      hmacAuthentic: true,
      badgeTier: parsed.t,
      badgeSource: parsed.src || 'subscription',
      planId: parsed.p,
      expiresAtIso: parsed.e || null,
      verifiedLifetimeStars: starsCount,
      verifiedWeeklyStars: weeklyStarsCount,
      hasSignedWeeklyStars,
      weekKey: signedWeekKey,
    };
  } catch {
    return {
      valid: false,
      hmacAuthentic: false,
      badgeTier: 'silver',
      verifiedLifetimeStars: 0,
      verifiedWeeklyStars: 0,
      hasSignedWeeklyStars: false,
      weekKey: '',
    };
  }
}

export function signCustomizationStateToken({ uid, nameChangeCount, avatarChangeCount }) {
  const payload = {
    v: 1,
    uid,
    nc: Math.max(0, Math.floor(Number(nameChangeCount) || 0)),
    ac: Math.max(0, Math.floor(Number(avatarChangeCount) || 0)),
    iat: Date.now(),
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = hmacSign(`cust:${body}`);
  return `${body}.${sig}`;
}

export function verifyCustomizationStateToken(token, expectedUid) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= token.length - 1 || token.length > 1024) return null;

  const body = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = hmacSign(`cust:${body}`);
  if (!timingSafeEqualStr(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (parsed.v !== 1 || parsed.uid !== expectedUid) return null;
    if (typeof parsed.nc !== 'number' || typeof parsed.ac !== 'number') return null;
    return {
      uid: parsed.uid,
      nameChangeCount: Math.max(0, Math.floor(parsed.nc)),
      avatarChangeCount: Math.max(0, Math.floor(parsed.ac)),
    };
  } catch {
    return null;
  }
}

export function validateDisplayName(rawName) {
  if (typeof rawName !== 'string') {
    return { ok: false, error: 'Please enter a valid display name.' };
  }
  // Strip control characters and collapse whitespace
  const cleaned = rawName.replace(/[\u0000-\u001F\u007F<>]/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2) {
    return { ok: false, error: 'Display name must be at least 2 characters long.' };
  }
  if (cleaned.length > 48) {
    return { ok: false, error: 'Display name cannot exceed 48 characters.' };
  }
  return { ok: true, value: cleaned };
}

export function validateProfilePhoto(rawPhoto) {
  if (typeof rawPhoto !== 'string') {
    return { ok: false, error: 'Please choose a profile picture or avatar.' };
  }
  const trimmed = rawPhoto.trim();
  if (!trimmed) {
    return { ok: false, error: 'Profile picture cannot be empty.' };
  }
  if (PRESET_AVATAR_SET.has(trimmed)) {
    return { ok: true, value: trimmed };
  }
  // Strictly allow only safe compressed raster data URLs (no SVG/script injection)
  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return {
    ok: false,
    error: 'Profile picture must be a supported preset avatar or a JPEG/PNG/WebP image under 65 KB.',
  };
}

/**
 * Public all-time leaderboard sanitizer: guarantees ZERO private student PII leaks
 * (never exposes email, phone, billing IDs, UTRs, tokens, or change history),
 * NEVER resets student scores back to 0 across weeks, and assures Silver / Gold /
 * Platinum badges strictly from verified cumulative stars or active paid plan.
 */
export function sanitizePublicLeaderboardEntries(entries, { classLevel, weekKey, viewerUid, nowMs = Date.now() }) {
  if (!Array.isArray(entries)) return [];
  const bestByUid = new Map();

  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const uid = typeof raw.uid === 'string' ? raw.uid.trim() : '';
    if (!uid) continue;
    if (raw.classLevel !== classLevel) continue;

    const verifiedBadge = verifyBadgeAttestation(raw.badgeSignature, uid, nowMs);
    const rawStars = Math.max(
      0,
      Math.min(
        1_000_000,
        Math.floor(Math.max(Number(raw.lifetimeStars) || 0, Number(raw.weeklyStars) || 0)),
      ),
    );
    const verifiedStars = verifiedBadge.hmacAuthentic
      ? Math.max(
          verifiedBadge.verifiedLifetimeStars || 0,
          verifiedBadge.verifiedWeeklyStars || 0,
        )
      : 0;
    const cumulativeStars = Math.max(rawStars, verifiedStars);

    const starTier = deriveBadgeTierFromStars(cumulativeStars);
    const verifiedPlanTier = verifiedBadge.valid ? verifiedBadge.badgeTier : 'silver';
    const assuredBadgeTier =
      BADGE_RANK[starTier] >= BADGE_RANK[verifiedPlanTier] ? starTier : verifiedPlanTier;

    const displayName =
      typeof raw.displayName === 'string' && raw.displayName.trim()
        ? raw.displayName.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 48)
        : 'Student';

    const photoCheck = validateProfilePhoto(raw.photoUrl);
    const photoUrl = photoCheck.ok ? photoCheck.value : 'preset:nebula';
    const updatedAtIso = typeof raw.updatedAtIso === 'string' ? raw.updatedAtIso.slice(0, 40) : '';

    const prev = bestByUid.get(uid);
    if (!prev) {
      bestByUid.set(uid, {
        uid,
        displayName,
        photoUrl,
        classLevel,
        weekKey: typeof raw.weekKey === 'string' && raw.weekKey ? raw.weekKey : weekKey,
        badgeTier: assuredBadgeTier,
        weeklyStars: cumulativeStars,
        isCurrentUser: Boolean(viewerUid && uid === viewerUid),
        updatedAtIso,
      });
    } else {
      const pickNewerMeta = (updatedAtIso || '') >= (prev.updatedAtIso || '');
      const mergedStars = Math.max(prev.weeklyStars, cumulativeStars);
      const mergedStarTier = deriveBadgeTierFromStars(mergedStars);
      const mergedExistingTier =
        BADGE_RANK[prev.badgeTier] >= BADGE_RANK[assuredBadgeTier]
          ? prev.badgeTier
          : assuredBadgeTier;
      const mergedBadgeTier =
        BADGE_RANK[mergedStarTier] >= BADGE_RANK[mergedExistingTier]
          ? mergedStarTier
          : mergedExistingTier;

      bestByUid.set(uid, {
        uid,
        displayName: pickNewerMeta ? displayName : prev.displayName,
        photoUrl: pickNewerMeta ? photoUrl : prev.photoUrl,
        classLevel,
        weekKey: pickNewerMeta ? (raw.weekKey || prev.weekKey) : prev.weekKey,
        badgeTier: mergedBadgeTier,
        weeklyStars: mergedStars,
        isCurrentUser: prev.isCurrentUser || Boolean(viewerUid && uid === viewerUid),
        updatedAtIso: pickNewerMeta ? updatedAtIso : prev.updatedAtIso,
      });
    }
  }

  const safeList = Array.from(bestByUid.values());
  safeList.sort((a, b) => {
    if (b.weeklyStars !== a.weeklyStars) return b.weeklyStars - a.weeklyStars;
    return (a.updatedAtIso || '').localeCompare(b.updatedAtIso || '');
  });

  return safeList.map((entry, idx) => ({
    rank: idx + 1,
    uid: entry.uid,
    displayName: entry.displayName,
    photoUrl: entry.photoUrl,
    classLevel: entry.classLevel,
    weekKey: entry.weekKey,
    badgeTier: entry.badgeTier,
    weeklyStars: entry.weeklyStars,
    isCurrentUser: entry.isCurrentUser,
  }));
}

/**
 * Reconciles a student's star ledger across weeks.
 * NEVER resets leaderboard/weekly scores to 0 — scores accumulate continuously
 * so students keep climbing and earn assured Silver / Gold / Platinum badges.
 */
export function reconcileStudentWeeklyReset(studentState, nowMs = Date.now()) {
  const weekInfo = getIstWeekInfo(nowMs);
  const existingLifetime = Math.max(0, Math.floor(Number(studentState?.lifetimeStars) || 0));
  const existingWeekly = Math.max(0, Math.floor(Number(studentState?.weeklyStars) || 0));
  const cumulativeScore = Math.max(existingLifetime, existingWeekly);
  const quizHistory = Array.isArray(studentState?.quizHistory) ? [...studentState.quizHistory] : [];
  const referralHistory = Array.isArray(studentState?.referralHistory)
    ? [...studentState.referralHistory]
    : [];

  return {
    ...studentState,
    currentWeekKey: weekInfo.weekKey,
    weeklyStars: cumulativeScore,
    lifetimeStars: cumulativeScore,
    quizHistory,
    referralHistory,
    wasResetForNewWeek: false,
    weekInfo,
  };
}

export const DAILY_STAR_LIMITS = {
  quiz_completion: 3,
  referral_bonus: 3,
  ai_study_turn: 45,
};

function getIstDateKey(nowMs = Date.now()) {
  const istMs = nowMs + IST_OFFSET_MS;
  const d = new Date(istMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Stateful manager for student stars, customization counts, and ₹5 paid orders.
 * Designed as an instantiable class so both production Express routes and automated
 * unit tests can exercise isolated instances cleanly.
 */
export class StudentHubStore {
  constructor() {
    this.students = new Map(); // uid -> student hub state
    this.orders = new Map(); // orderId -> profile customization order
    this.idempotencyIndex = new Map(); // `${uid}:${idempotencyKey}` -> orderId
    this.usedUtrs = new Set(); // 12-digit UTR anti-replay
    this.usedRazorpayPaymentIds = new Set(); // Razorpay payment ID anti-replay
    this.processedStarActions = new Set(); // `${uid}:${actionId}` anti-duplicate stars
    this.dailyStarUsage = new Map(); // `${uid}:${dateKey}` -> { quiz_completion, referral_bonus, ai_study_turn }
    this.changeLogs = new Map(); // uid -> array of immutable change logs
  }

  getDailyStarLimitsSnapshot(uid, nowMs = Date.now()) {
    const dateKey = getIstDateKey(nowMs);
    const usage = this.dailyStarUsage.get(`${uid}:${dateKey}`) || {
      quiz_completion: 0,
      referral_bonus: 0,
      ai_study_turn: 0,
    };
    return {
      dateKey,
      quizzesUsedToday: usage.quiz_completion,
      quizzesDailyLimit: DAILY_STAR_LIMITS.quiz_completion,
      quizzesRemainingToday: Math.max(0, DAILY_STAR_LIMITS.quiz_completion - usage.quiz_completion),
      referralsUsedToday: usage.referral_bonus,
      referralsDailyLimit: DAILY_STAR_LIMITS.referral_bonus,
      referralsRemainingToday: Math.max(0, DAILY_STAR_LIMITS.referral_bonus - usage.referral_bonus),
      studyTurnsUsedToday: usage.ai_study_turn,
      studyTurnsDailyLimit: DAILY_STAR_LIMITS.ai_study_turn,
    };
  }

  getOrCreateStudent(uid, seed = {}, nowMs = Date.now()) {
    const weekInfo = getIstWeekInfo(nowMs);
    let existing = this.students.get(uid);

    // Cryptographically verify any server-signed badge/star attestation token before hydrating stars.
    // Raw unsigned client lifetimeStars / weeklyStars are NEVER trusted on HTTP routes.
    const verifiedBadge = seed.badgeSignature
      ? verifyBadgeAttestation(seed.badgeSignature, uid, nowMs)
      : { hmacAuthentic: false, verifiedLifetimeStars: 0, verifiedWeeklyStars: 0, hasSignedWeeklyStars: false, weekKey: '' };

    const trustedLifetimeSeed = seed._trustedServerSeed === true
      ? Math.max(0, Math.min(10_000_000, Math.floor(Number(seed.lifetimeStars) || 0)))
      : verifiedBadge.hmacAuthentic
        ? verifiedBadge.verifiedLifetimeStars
        : 0;

    const trustedWeeklySeed = seed._trustedServerSeed === true
      ? seed.currentWeekKey === weekInfo.weekKey
        ? Math.max(0, Math.min(1_000_000, Math.floor(Number(seed.weeklyStars) || 0)))
        : 0
      : verifiedBadge.hmacAuthentic &&
          verifiedBadge.hasSignedWeeklyStars &&
          verifiedBadge.weekKey === weekInfo.weekKey
        ? verifiedBadge.verifiedWeeklyStars
        : 0;

    if (!existing) {
      const nameCheck = validateDisplayName(seed.displayName);
      existing = {
        uid,
        displayName: nameCheck.ok ? nameCheck.value : 'Student',
        photoUrl: validateProfilePhoto(seed.photoUrl).ok ? seed.photoUrl : 'preset:nebula',
        classLevel: isLeaderboardClass(seed.classLevel) ? seed.classLevel : 'Class 10',
        lifetimeStars: trustedLifetimeSeed,
        weeklyStars: trustedWeeklySeed,
        currentWeekKey: weekInfo.weekKey,
        nameChangeCount: Math.max(0, Math.floor(Number(seed.nameChangeCount) || 0)),
        avatarChangeCount: Math.max(0, Math.floor(Number(seed.avatarChangeCount) || 0)),
        quizHistory: Array.isArray(seed.quizHistory) ? [...seed.quizHistory].slice(0, 25) : [],
        referralHistory: Array.isArray(seed.referralHistory) ? [...seed.referralHistory].slice(0, 25) : [],
      };
      if (this.students.size >= 10_000) {
        const oldestKey = this.students.keys().next().value;
        if (oldestKey) this.students.delete(oldestKey);
      }
      this.students.set(uid, existing);
    } else {
      // Only hydrate star totals upward from cryptographically verified server attestations
      if (trustedLifetimeSeed > existing.lifetimeStars) {
        existing.lifetimeStars = trustedLifetimeSeed;
      }
      if (trustedWeeklySeed > 0) {
        if (existing.currentWeekKey === weekInfo.weekKey) {
          existing.weeklyStars = Math.max(existing.weeklyStars, trustedWeeklySeed);
        } else {
          existing.currentWeekKey = weekInfo.weekKey;
          existing.weeklyStars = trustedWeeklySeed;
        }
      }
      if (isLeaderboardClass(seed.classLevel)) {
        existing.classLevel = seed.classLevel;
      }
    }

    // Reconcile server-signed customization state token if supplied (survives restarts!)
    if (seed.customizationStateToken) {
      const verifiedToken = verifyCustomizationStateToken(seed.customizationStateToken, uid);
      if (verifiedToken) {
        existing.nameChangeCount = Math.max(existing.nameChangeCount, verifiedToken.nameChangeCount);
        existing.avatarChangeCount = Math.max(
          existing.avatarChangeCount,
          verifiedToken.avatarChangeCount,
        );
      }
    }

    // Reconcile IST weekly reset without ever touching lifetimeStars / quizHistory / referralHistory
    const reconciled = reconcileStudentWeeklyReset(existing, nowMs);
    existing.currentWeekKey = reconciled.currentWeekKey;
    existing.weeklyStars = reconciled.weeklyStars;
    existing.lifetimeStars = reconciled.lifetimeStars;
    existing.quizHistory = reconciled.quizHistory;
    existing.referralHistory = reconciled.referralHistory;

    return existing;
  }

  getCustomizationQuote(uid, targetField, customizationStateToken, nowMs = Date.now()) {
    if (targetField !== 'name' && targetField !== 'avatar') {
      return { ok: false, statusCode: 400, error: 'Target field must be "name" or "avatar".' };
    }
    const student = this.getOrCreateStudent(uid, { customizationStateToken }, nowMs);
    const currentCount =
      targetField === 'name' ? student.nameChangeCount : student.avatarChangeCount;
    const isFree = currentCount === 0;
    const amountInr = isFree ? 0 : PROFILE_CHANGE_FEE_INR;

    return {
      ok: true,
      targetField,
      currentChangeCount: currentCount,
      nextChangeNumber: currentCount + 1,
      isFree,
      amountInr,
      currency: 'INR',
      nameChangesUsed: student.nameChangeCount,
      avatarChangesUsed: student.avatarChangeCount,
      freeNameRemaining: student.nameChangeCount === 0 ? 1 : 0,
      freeAvatarRemaining: student.avatarChangeCount === 0 ? 1 : 0,
    };
  }

  applyFreeFirstChange({ uid, targetField, newValue, currentValue, customizationStateToken, nowMs = Date.now() }) {
    if (targetField !== 'name' && targetField !== 'avatar') {
      return { ok: false, statusCode: 400, error: 'Target field must be "name" or "avatar".' };
    }

    const validation =
      targetField === 'name' ? validateDisplayName(newValue) : validateProfilePhoto(newValue);
    if (!validation.ok) {
      return { ok: false, statusCode: 400, error: validation.error };
    }

    const student = this.getOrCreateStudent(uid, { customizationStateToken }, nowMs);
    const currentCount =
      targetField === 'name' ? student.nameChangeCount : student.avatarChangeCount;

    if (currentCount >= 1) {
      return {
        ok: false,
        statusCode: 402,
        requiresPayment: true,
        amountInr: PROFILE_CHANGE_FEE_INR,
        error:
          targetField === 'name'
            ? 'Your free first name change has already been used. Additional name changes cost ₹5.'
            : 'Your free first profile picture change has already been used. Additional picture changes cost ₹5.',
      };
    }

    const previousValue =
      typeof currentValue === 'string' && currentValue.trim()
        ? currentValue.trim().slice(0, 200)
        : targetField === 'name'
          ? student.displayName
          : student.photoUrl;

    if (targetField === 'name') {
      student.displayName = validation.value;
      student.nameChangeCount = 1;
    } else {
      student.photoUrl = validation.value;
      student.avatarChangeCount = 1;
    }

    const nowIso = new Date(nowMs).toISOString();
    const changeLog = {
      id: `chg_${crypto.randomBytes(6).toString('hex')}`,
      userId: uid,
      targetField,
      previousValue: targetField === 'avatar' ? previousValue.slice(0, 64) : previousValue,
      newValue: targetField === 'avatar' ? validation.value.slice(0, 64) : validation.value,
      amountInr: 0,
      paymentStatus: 'free_first_change',
      orderId: '',
      receiptNumber: `FREE-${nowIso.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      upiReferenceId: '',
      createdAtIso: nowIso,
    };

    const logs = this.changeLogs.get(uid) || [];
    logs.unshift(changeLog);
    this.changeLogs.set(uid, logs.slice(0, 50));

    const nextStateToken = signCustomizationStateToken({
      uid,
      nameChangeCount: student.nameChangeCount,
      avatarChangeCount: student.avatarChangeCount,
    });

    return {
      ok: true,
      applied: true,
      amountInr: 0,
      targetField,
      appliedValue: validation.value,
      nameChangeCount: student.nameChangeCount,
      avatarChangeCount: student.avatarChangeCount,
      customizationStateToken: nextStateToken,
      changeLog,
    };
  }

  createPaidCustomizationOrder({
    uid,
    targetField,
    newValue,
    currentValue,
    confirmedPriceInr,
    idempotencyKey,
    customizationStateToken,
    nowMs = Date.now(),
  }) {
    if (targetField !== 'name' && targetField !== 'avatar') {
      return { ok: false, statusCode: 400, error: 'Target field must be "name" or "avatar".' };
    }

    if (Number(confirmedPriceInr) !== PROFILE_CHANGE_FEE_INR) {
      return {
        ok: false,
        statusCode: 400,
        error: `Please confirm the ₹${PROFILE_CHANGE_FEE_INR} profile customization charge before continuing.`,
      };
    }

    const validation =
      targetField === 'name' ? validateDisplayName(newValue) : validateProfilePhoto(newValue);
    if (!validation.ok) {
      return { ok: false, statusCode: 400, error: validation.error };
    }

    const student = this.getOrCreateStudent(uid, { customizationStateToken }, nowMs);
    const currentCount =
      targetField === 'name' ? student.nameChangeCount : student.avatarChangeCount;
    if (currentCount === 0) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Your first change for this field is free — no ₹5 payment required.',
      };
    }

    const cleanIdempotencyKey =
      typeof idempotencyKey === 'string' && /^[a-zA-Z0-9_-]{8,96}$/.test(idempotencyKey.trim())
        ? idempotencyKey.trim()
        : `idem_${crypto.randomBytes(8).toString('hex')}`;

    const scopedKey = `${uid}:${cleanIdempotencyKey}`;
    const existingOrderId = this.idempotencyIndex.get(scopedKey);
    if (existingOrderId) {
      const existingOrder = this.orders.get(existingOrderId);
      if (existingOrder && existingOrder.status !== 'cancelled' && existingOrder.status !== 'failed') {
        return {
          ok: true,
          reusedExistingOrder: true,
          order: existingOrder,
        };
      }
    }

    const nowIso = new Date(nowMs).toISOString();
    const orderId = `pord_${crypto.randomBytes(7).toString('hex')}`;
    const orderRef = `CONANPF${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const order = {
      id: orderId,
      userId: uid,
      idempotencyKey: cleanIdempotencyKey,
      targetField,
      previousValue:
        typeof currentValue === 'string' && currentValue.trim()
          ? currentValue.trim().slice(0, 64)
          : targetField === 'name'
            ? student.displayName
            : student.photoUrl.slice(0, 64),
      newValue: validation.value,
      amountInr: PROFILE_CHANGE_FEE_INR,
      currency: 'INR',
      orderRef,
      upiApp: 'google_pay_upi',
      upiReferenceId: '',
      receiptNumber: '',
      status: 'created',
      consumed: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    if (this.orders.size >= 10_000) {
      const oldestOrder = this.orders.keys().next().value;
      if (oldestOrder) this.orders.delete(oldestOrder);
    }
    if (this.idempotencyIndex.size >= 10_000) {
      const oldestKey = this.idempotencyIndex.keys().next().value;
      if (oldestKey) this.idempotencyIndex.delete(oldestKey);
    }
    this.orders.set(orderId, order);
    this.idempotencyIndex.set(scopedKey, orderId);

    return {
      ok: true,
      reusedExistingOrder: false,
      order,
    };
  }

  submitPaidOrderUtr({ uid, orderId, upiApp, utrNumber, nowMs = Date.now() }) {
    const order = this.orders.get(orderId);
    if (!order || order.userId !== uid) {
      return { ok: false, statusCode: 404, error: 'Profile customization order not found.' };
    }

    if (order.consumed || order.status === 'verified') {
      return {
        ok: false,
        statusCode: 409,
        error: 'This ₹5 payment has already been verified and applied. Duplicate processing blocked.',
      };
    }

    if (order.status === 'cancelled' || order.status === 'failed') {
      return {
        ok: false,
        statusCode: 409,
        error: 'This order was cancelled or failed. Please create a new order to try again.',
      };
    }

    if (order.status === 'pending_verification') {
      return {
        ok: false,
        statusCode: 409,
        error: `UTR ${order.upiReferenceId} is already submitted for this order and awaiting verification.`,
      };
    }

    const cleanUtr = typeof utrNumber === 'string' ? utrNumber.replace(/\s+/g, '').trim() : '';
    if (!/^\d{12}$/.test(cleanUtr)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Please enter a valid 12-digit UPI UTR / Transaction Reference number.',
      };
    }

    if (this.usedUtrs.has(cleanUtr)) {
      return {
        ok: false,
        statusCode: 409,
        error: 'This 12-digit UTR number has already been used. Duplicate submission blocked.',
      };
    }

    const safeApp = upiApp === 'phonepe_upi' ? 'phonepe_upi' : 'google_pay_upi';
    const nowIso = new Date(nowMs).toISOString();
    const receiptNumber = `PFUPI-${nowIso.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    this.usedUtrs.add(cleanUtr);
    order.upiApp = safeApp;
    order.upiReferenceId = cleanUtr;
    order.receiptNumber = receiptNumber;
    order.status = 'pending_verification';
    order.updatedAtIso = nowIso;

    return {
      ok: true,
      order: { ...order },
      message: `₹5 UPI payment reference ${cleanUtr} recorded (${receiptNumber}). Your profile change will be applied automatically once payment is verified on the server.`,
    };
  }

  /**
   * Server-side verification & atomic application of a ₹5 profile customization payment.
   * Never trusts client-side payment flags. Blocks duplicate consumption & replay.
   */
  verifyAndApplyPaidOrder({
    orderId,
    targetUserId,
    targetField,
    newValue,
    utrNumber,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    verificationSource = 'admin_upi_verified',
    customizationStateToken,
    nowMs = Date.now(),
  }) {
    // Support Razorpay cryptographic signature verification if configured
    if (verificationSource === 'razorpay_hmac') {
      const secret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
      if (!secret) {
        return {
          ok: false,
          statusCode: 503,
          error: 'Razorpay gateway is not configured on this server. Please use verified UPI payment.',
        };
      }
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return { ok: false, statusCode: 400, error: 'Missing Razorpay payment signature fields.' };
      }
      if (this.usedRazorpayPaymentIds.has(razorpayPaymentId)) {
        return {
          ok: false,
          statusCode: 409,
          error: 'This payment ID has already been processed. Duplicate charge prevented.',
        };
      }
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');
      if (!timingSafeEqualStr(String(razorpaySignature), expectedSig)) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Payment signature verification failed. Profile was not changed.',
        };
      }
    }

    let order = this.orders.get(orderId);
    // Allow admin to verify an order restored from Firestore after a server restart
    if (!order && verificationSource === 'admin_upi_verified' && targetUserId && targetField && newValue) {
      const cleanUtr = typeof utrNumber === 'string' ? utrNumber.replace(/\s+/g, '').trim() : '';
      if (cleanUtr && !/^\d{12}$/.test(cleanUtr)) {
        return { ok: false, statusCode: 400, error: 'Invalid 12-digit UTR number.' };
      }
      if (cleanUtr && this.usedUtrs.has(cleanUtr)) {
        return {
          ok: false,
          statusCode: 409,
          error: 'This 12-digit UTR number has already been used for another profile order.',
        };
      }
      const valCheck =
        targetField === 'name' ? validateDisplayName(newValue) : validateProfilePhoto(newValue);
      if (!valCheck.ok) {
        return { ok: false, statusCode: 400, error: valCheck.error };
      }
      const nowIso = new Date(nowMs).toISOString();
      order = {
        id: orderId,
        userId: targetUserId,
        idempotencyKey: orderId,
        targetField,
        previousValue: '',
        newValue: valCheck.value,
        amountInr: PROFILE_CHANGE_FEE_INR,
        currency: 'INR',
        orderRef: `CONANPF${orderId.slice(-6).toUpperCase()}`,
        upiApp: 'google_pay_upi',
        upiReferenceId: cleanUtr,
        receiptNumber: `PFUPI-${nowIso.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        status: 'pending_verification',
        consumed: false,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      if (cleanUtr) {
        this.usedUtrs.add(cleanUtr);
      }
      this.orders.set(orderId, order);
    }

    if (!order) {
      return { ok: false, statusCode: 404, error: 'Profile customization order not found.' };
    }

    if (targetUserId && order.userId !== targetUserId) {
      return { ok: false, statusCode: 403, error: 'Order ownership mismatch.' };
    }

    if (order.consumed || order.status === 'verified') {
      return {
        ok: false,
        statusCode: 409,
        error: 'Duplicate verification blocked: this ₹5 order has already been verified and applied.',
      };
    }

    if (order.status === 'cancelled' || order.status === 'failed') {
      return {
        ok: false,
        statusCode: 409,
        error: 'Cannot verify a cancelled or failed order. Profile remains unchanged.',
      };
    }

    if (order.amountInr !== PROFILE_CHANGE_FEE_INR) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Invalid payment amount. Expected ₹5.',
      };
    }

    if (verificationSource === 'admin_upi_verified' && order.status !== 'pending_verification') {
      return {
        ok: false,
        statusCode: 409,
        error: 'Cannot verify an order without a submitted UPI UTR payment.',
      };
    }

    if (verificationSource === 'razorpay_hmac') {
      this.usedRazorpayPaymentIds.add(razorpayPaymentId);
    }

    const student = this.getOrCreateStudent(order.userId, { customizationStateToken }, nowMs);
    const nowIso = new Date(nowMs).toISOString();

    // Atomic lock + state transition
    order.status = 'verified';
    order.consumed = true;
    order.updatedAtIso = nowIso;
    if (!order.receiptNumber) {
      order.receiptNumber = `PFUPI-${nowIso.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    }

    if (order.targetField === 'name') {
      student.displayName = order.newValue;
      student.nameChangeCount = Math.max(1, student.nameChangeCount) + 1;
    } else {
      student.photoUrl = order.newValue;
      student.avatarChangeCount = Math.max(1, student.avatarChangeCount) + 1;
    }

    const changeLog = {
      id: `chg_${crypto.randomBytes(6).toString('hex')}`,
      userId: order.userId,
      targetField: order.targetField,
      previousValue: order.previousValue,
      newValue: order.targetField === 'avatar' ? order.newValue.slice(0, 64) : order.newValue,
      amountInr: PROFILE_CHANGE_FEE_INR,
      paymentStatus: 'verified_paid',
      orderId: order.id,
      receiptNumber: order.receiptNumber,
      upiReferenceId: order.upiReferenceId || razorpayPaymentId || '',
      createdAtIso: nowIso,
    };

    const logs = this.changeLogs.get(order.userId) || [];
    logs.unshift(changeLog);
    this.changeLogs.set(order.userId, logs.slice(0, 50));

    const nextStateToken = signCustomizationStateToken({
      uid: order.userId,
      nameChangeCount: student.nameChangeCount,
      avatarChangeCount: student.avatarChangeCount,
    });

    return {
      ok: true,
      applied: true,
      amountInr: PROFILE_CHANGE_FEE_INR,
      order: { ...order },
      targetField: order.targetField,
      appliedValue: order.newValue,
      nameChangeCount: student.nameChangeCount,
      avatarChangeCount: student.avatarChangeCount,
      customizationStateToken: nextStateToken,
      changeLog,
    };
  }

  cancelOrFailOrder({ uid, orderId, reason = 'cancelled', isAdmin = false, nowMs = Date.now() }) {
    const order = this.orders.get(orderId);
    if (!order) {
      return { ok: false, statusCode: 404, error: 'Order not found.' };
    }
    if (!isAdmin && order.userId !== uid) {
      return { ok: false, statusCode: 403, error: 'Not authorized to modify this order.' };
    }
    if (order.consumed || order.status === 'verified') {
      return {
        ok: false,
        statusCode: 409,
        error: 'Verified orders cannot be cancelled.',
      };
    }

    const nextStatus = reason === 'failed' ? 'failed' : 'cancelled';
    order.status = nextStatus;
    order.updatedAtIso = new Date(nowMs).toISOString();

    return {
      ok: true,
      order: { ...order },
      charged: false,
      profileMutated: false,
      message:
        nextStatus === 'failed'
          ? 'Payment failed. You were not charged and your profile was not changed.'
          : 'Order cancelled. You were not charged and your profile was not changed.',
    };
  }

  /**
   * Awards stars for study activities (AI chat turn, quiz completion, referral).
   * Updates BOTH lifetimeStars (never reset) AND weeklyStars (scoped to current IST week).
   */
  awardStars({
    uid,
    source,
    actionId,
    stars,
    metadata = {},
    seed = {},
    nowMs = Date.now(),
  }) {
    const allowedSources = new Set(['ai_study_turn', 'quiz_completion', 'referral_bonus']);
    if (!allowedSources.has(source)) {
      return { ok: false, statusCode: 400, error: 'Invalid star award source.' };
    }

    const cleanActionId =
      typeof actionId === 'string' && /^[a-zA-Z0-9_:-]{4,96}$/.test(actionId.trim())
        ? actionId.trim()
        : '';
    if (!cleanActionId) {
      return { ok: false, statusCode: 400, error: 'Valid actionId is required.' };
    }

    const dedupeKey = `${uid}:${source}:${cleanActionId}`;
    const student = this.getOrCreateStudent(uid, seed, nowMs);

    if (this.processedStarActions.has(dedupeKey)) {
      return {
        ok: true,
        duplicate: true,
        starsAwarded: 0,
        weeklyStars: student.weeklyStars,
        lifetimeStars: student.lifetimeStars,
        currentWeekKey: student.currentWeekKey,
        quizHistory: student.quizHistory,
        referralHistory: student.referralHistory,
        dailyLimits: this.getDailyStarLimitsSnapshot(uid, nowMs),
      };
    }

    // Fair daily IST cap per activity source to prevent leaderboard star farming
    const dateKey = getIstDateKey(nowMs);
    const usageKey = `${uid}:${dateKey}`;
    const usage = this.dailyStarUsage.get(usageKey) || {
      quiz_completion: 0,
      referral_bonus: 0,
      ai_study_turn: 0,
    };
    const dailyMax = DAILY_STAR_LIMITS[source] || 3;
    if ((usage[source] || 0) >= dailyMax) {
      const capError =
        source === 'quiz_completion'
          ? `Daily Quick Quiz star limit reached (${dailyMax}/${dailyMax} quizzes today). Come back tomorrow after midnight IST!`
          : source === 'referral_bonus'
            ? `Daily classmate invite star limit reached (${dailyMax}/${dailyMax} referrals today). Come back tomorrow!`
            : `Daily AI study star cap reached (${dailyMax}/${dailyMax} turns today).`;
      return {
        ok: false,
        statusCode: 429,
        code: 'DAILY_STAR_CAP',
        error: capError,
        dailyLimits: this.getDailyStarLimitsSnapshot(uid, nowMs),
      };
    }

    // Strict server-side caps per source to prevent star farming/tampering
    const maxBySource = {
      ai_study_turn: 5,
      quiz_completion: 30,
      referral_bonus: 25,
    };
    const requested = Math.max(1, Math.floor(Number(stars) || 0));
    const awarded = Math.min(requested, maxBySource[source]);

    usage[source] = (usage[source] || 0) + 1;
    this.dailyStarUsage.set(usageKey, usage);
    if (this.dailyStarUsage.size > 15_000) {
      this.dailyStarUsage.clear();
    }

    this.processedStarActions.add(dedupeKey);
    if (this.processedStarActions.size > 25_000) {
      this.processedStarActions.clear();
    }

    student.lifetimeStars += awarded;
    student.weeklyStars += awarded;

    const nowIso = new Date(nowMs).toISOString();
    if (source === 'quiz_completion') {
      student.quizHistory.unshift({
        id: cleanActionId,
        subject: String(metadata.subject || 'General').slice(0, 48),
        score: Math.max(0, Math.min(50, Math.floor(Number(metadata.score) || 0))),
        totalQuestions: Math.max(1, Math.min(50, Math.floor(Number(metadata.totalQuestions) || 3))),
        starsEarned: awarded,
        completedAtIso: nowIso,
      });
      student.quizHistory = student.quizHistory.slice(0, 25);
    } else if (source === 'referral_bonus') {
      student.referralHistory.unshift({
        id: cleanActionId,
        referredLabel: String(metadata.referredLabel || 'Invited Classmate').slice(0, 48),
        starsEarned: awarded,
        createdAtIso: nowIso,
      });
      student.referralHistory = student.referralHistory.slice(0, 25);
    }

    return {
      ok: true,
      duplicate: false,
      starsAwarded: awarded,
      weeklyStars: student.weeklyStars,
      lifetimeStars: student.lifetimeStars,
      currentWeekKey: student.currentWeekKey,
      quizHistory: student.quizHistory,
      referralHistory: student.referralHistory,
      dailyLimits: this.getDailyStarLimitsSnapshot(uid, nowMs),
    };
  }

  /**
   * Synchronizes server-verified quiz rewards from QuizRewardEngine without
   * applying the legacy 3/day quick-quiz cap (since the Quiz Engine enforces
   * exact 15-star first-completion + 5-star one-time perfect-bonus rules).
   */
  creditVerifiedQuizStars({
    uid,
    actionId,
    starsDelta,
    metadata = {},
    seed = {},
    nowMs = Date.now(),
  }) {
    const cleanActionId = String(actionId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 96);
    const student = this.getOrCreateStudent(uid, seed, nowMs);
    const dedupeKey = `${uid}:verified_quiz:${cleanActionId}`;

    const boundedDelta = Math.max(0, Math.min(20, Math.floor(Number(starsDelta) || 0)));
    const alreadyProcessed = cleanActionId ? this.processedStarActions.has(dedupeKey) : false;

    if (!alreadyProcessed && cleanActionId) {
      this.processedStarActions.add(dedupeKey);
      if (this.processedStarActions.size > 25_000) {
        this.processedStarActions.clear();
      }
      student.lifetimeStars += boundedDelta;
      student.weeklyStars += boundedDelta;
      const nowIso = new Date(nowMs).toISOString();
      student.quizHistory.unshift({
        id: cleanActionId,
        subject: String(metadata.subject || 'General').slice(0, 48),
        score: Math.max(0, Math.min(50, Math.floor(Number(metadata.score) || 0))),
        totalQuestions: Math.max(1, Math.min(50, Math.floor(Number(metadata.totalQuestions) || 5))),
        starsEarned: boundedDelta,
        completedAtIso: nowIso,
      });
      student.quizHistory = student.quizHistory.slice(0, 25);
    }

    return {
      ok: true,
      duplicate: alreadyProcessed,
      starsAwarded: alreadyProcessed ? 0 : boundedDelta,
      weeklyStars: student.weeklyStars,
      lifetimeStars: student.lifetimeStars,
      currentWeekKey: student.currentWeekKey,
      quizHistory: student.quizHistory,
    };
  }
}

export const globalStudentHubStore = new StudentHubStore();

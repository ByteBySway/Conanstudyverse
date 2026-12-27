/**
 * CONAN AI — Centralized Subscription, Pricing & Entitlement Configuration
 * SINGLE SOURCE OF TRUTH for all backend plan definitions, pricing in integer paise,
 * durations, video quality allowances, daily login star rewards, and fair-use safeguards.
 *
 * Legacy plan IDs (plus_monthly, plus_quarterly, pro_yearly) are preserved strictly
 * for backward compatibility with existing paying students.
 */

export const IST_TIMEZONE_OFFSET_MS = (5 * 60 + 30) * 60 * 1000; // UTC+05:30 (Asia/Kolkata)
export const MS_PER_HOUR = 60 * 60 * 1000;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

export const OFFICIAL_PAID_PLAN_IDS = Object.freeze([
  'daily_pass',
  'weekly_pass',
  'monthly_plus',
  'quarterly_pro',
  'annual_unlimited',
]);

export const LEGACY_PAID_PLAN_IDS = Object.freeze([
  'plus_monthly',
  'plus_quarterly',
  'pro_yearly',
]);

export const ALL_PAID_PLAN_IDS = new Set([
  ...OFFICIAL_PAID_PLAN_IDS,
  ...LEGACY_PAID_PLAN_IDS,
]);

export const ALL_PLAN_IDS = new Set(['free', 'trial', ...ALL_PAID_PLAN_IDS]);

/**
 * Returns YYYY-MM-DD in India Standard Time (Asia/Kolkata, UTC+05:30).
 * Always derived from server time (never device clock).
 */
export function getIstDateKey(nowMs = Date.now()) {
  const ist = new Date(nowMs + IST_TIMEZONE_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Centralized official plan catalog.
 * Monetary values are stored in integer paise (pricePaise) AND derived INR (priceInr).
 * Unlimited video allowances use null (never a hidden hard daily cap).
 */
export const SUBSCRIPTION_CATALOG = Object.freeze({
  free: Object.freeze({
    id: 'free',
    tierRank: 0,
    family: 'free',
    name: 'Free Starter',
    shortName: 'Free',
    badge: 'Free Forever',
    pricePaise: 0,
    priceInr: 0,
    durationHours: null,
    durationDays: null,
    durationLabel: 'Forever',
    billingLabel: '₹0 / forever',
    highQualityVideosPerDay: 0,
    lowQualityVideosPerDay: 0,
    lifetimeFreeVideos: 3,
    isVideoUnlimited: false,
    dailyStars: 0,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 20,
    premiumAiAccess: false,
    premiumExplainerAccess: false,
    recommended: false,
    isPaidPlan: false,
    isLegacy: false,
    fairUseNotice: 'Includes 3 lifetime free Explainer Studio videos and daily AI study turns.',
    videoSummaryLabel: '3 lifetime free videos',
  }),

  trial: Object.freeze({
    id: 'trial',
    tierRank: 1,
    family: 'trial',
    name: '7-Day Pro Trial',
    shortName: 'Free Trial',
    badge: 'Opt-In Trial',
    pricePaise: 0,
    priceInr: 0,
    durationHours: 7 * 24,
    durationDays: 7,
    durationLabel: '7 Days',
    billingLabel: '₹0 for 7 days',
    highQualityVideosPerDay: 0,
    lowQualityVideosPerDay: 0,
    lifetimeFreeVideos: 3,
    isVideoUnlimited: false,
    dailyStars: 0,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 15,
    premiumAiAccess: true,
    premiumExplainerAccess: false,
    recommended: false,
    isPaidPlan: false,
    isLegacy: false,
    fairUseNotice: 'One-time opt-in trial. Automatically reverts to Free Starter after 7 days with zero auto-charge.',
    videoSummaryLabel: '3 lifetime free videos',
  }),

  daily_pass: Object.freeze({
    id: 'daily_pass',
    tierRank: 10,
    family: 'daily',
    name: 'Daily Pass',
    shortName: 'Daily Pass',
    badge: '24-Hour Pass',
    pricePaise: 400, // ₹4
    priceInr: 4,
    durationHours: 24,
    durationDays: 1,
    durationLabel: '24 Hours',
    billingLabel: '₹4 / 24 hours',
    highQualityVideosPerDay: 3,
    lowQualityVideosPerDay: 2,
    lifetimeFreeVideos: 0,
    isVideoUnlimited: false,
    dailyStars: 0,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 15,
    premiumAiAccess: false,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: false,
    fairUseNotice: '5 total videos per 24-hour entitlement window (3 High + 2 Low quality). No auto-renewal.',
    videoSummaryLabel: '3 High + 2 Low / 24h (5 total)',
  }),

  weekly_pass: Object.freeze({
    id: 'weekly_pass',
    tierRank: 20,
    family: 'weekly',
    name: 'Weekly Pass',
    shortName: 'Weekly Pass',
    badge: '7-Day Sprint',
    pricePaise: 2900, // ₹29
    priceInr: 29,
    durationHours: 168,
    durationDays: 7,
    durationLabel: '7 Days (168 Hours)',
    billingLabel: '₹29 / 7 days',
    highQualityVideosPerDay: 5,
    lowQualityVideosPerDay: 2,
    lifetimeFreeVideos: 0,
    isVideoUnlimited: false,
    dailyStars: 0,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 12,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: false,
    fairUseNotice: '7 videos per entitlement day (5 High + 2 Low quality), resetting every 24h from activation.',
    videoSummaryLabel: '5 High + 2 Low / day (7 total)',
  }),

  monthly_plus: Object.freeze({
    id: 'monthly_plus',
    tierRank: 30,
    family: 'monthly',
    name: 'Monthly Plus',
    shortName: 'Monthly Plus',
    badge: 'Recommended Student Plan',
    pricePaise: 11900, // ₹119
    priceInr: 119,
    durationHours: 30 * 24,
    durationDays: 30,
    durationLabel: '30 Days',
    billingLabel: '₹119 / 30 days',
    highQualityVideosPerDay: 7,
    lowQualityVideosPerDay: 5,
    lifetimeFreeVideos: 0,
    isVideoUnlimited: false,
    dailyStars: 5,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 10,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: true,
    isPaidPlan: true,
    isLegacy: false,
    fairUseNotice: '12 videos per entitlement day (7 High + 5 Low) + 5 daily login stars (IST calendar day). No auto-debit.',
    videoSummaryLabel: '7 High + 5 Low / day (12 total)',
  }),

  quarterly_pro: Object.freeze({
    id: 'quarterly_pro',
    tierRank: 40,
    family: 'quarterly',
    name: 'Quarterly Pro',
    shortName: 'Quarterly Pro',
    badge: 'Unlimited Fair-Use',
    pricePaise: 40000, // ₹400
    priceInr: 400,
    durationHours: 90 * 24,
    durationDays: 90,
    durationLabel: '90 Days',
    billingLabel: '₹400 / 90 days',
    highQualityVideosPerDay: null, // UNLIMITED — NO hidden hard daily cap
    lowQualityVideosPerDay: null,  // UNLIMITED — NO hidden hard daily cap
    lifetimeFreeVideos: 0,
    isVideoUnlimited: true,
    dailyStars: 5,
    priorityRendering: true,
    maxConcurrentVideoJobs: 2,
    videoCooldownSec: 8,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: false,
    fairUseNotice: 'UNLIMITED — FAIR USE APPLIES. Protected by concurrency limits (2 active), queue pacing, and automated abuse prevention.',
    videoSummaryLabel: 'Unlimited (Fair Use)',
  }),

  annual_unlimited: Object.freeze({
    id: 'annual_unlimited',
    tierRank: 50,
    family: 'annual',
    name: 'Annual Unlimited',
    shortName: 'Annual Unlimited',
    badge: 'Flagship Membership',
    pricePaise: 144900, // ₹1,449
    priceInr: 1449,
    durationHours: 365 * 24,
    durationDays: 365,
    durationLabel: '365 Days',
    billingLabel: '₹1,449 / 365 days',
    highQualityVideosPerDay: null, // UNLIMITED — NO hidden hard daily cap
    lowQualityVideosPerDay: null,  // UNLIMITED — NO hidden hard daily cap
    lifetimeFreeVideos: 0,
    isVideoUnlimited: true,
    dailyStars: 5,
    priorityRendering: true,
    maxConcurrentVideoJobs: 2,
    videoCooldownSec: 6,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: false,
    fairUseNotice: 'UNLIMITED — FAIR USE APPLIES. All premium animation engines, priority rendering, and 5 daily login stars (IST).',
    videoSummaryLabel: 'Unlimited (Fair Use)',
  }),

  // --- LEGACY PLANS (Preserved for existing paying students; never erased or downgraded) ---
  plus_monthly: Object.freeze({
    id: 'plus_monthly',
    tierRank: 28,
    family: 'legacy_monthly',
    name: 'Conan Plus (Legacy 28 Days)',
    shortName: 'Plus (Legacy)',
    badge: 'Legacy Pass',
    pricePaise: 4900,
    priceInr: 49,
    durationHours: 28 * 24,
    durationDays: 28,
    durationLabel: '28 Days',
    billingLabel: '₹49 / 28 days',
    highQualityVideosPerDay: 5,
    lowQualityVideosPerDay: 2,
    lifetimeFreeVideos: 0,
    isVideoUnlimited: false,
    dailyStars: 0,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 12,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: true,
    fairUseNotice: 'Legacy paid pass preserved in full until expiry.',
    videoSummaryLabel: '5 High + 2 Low / day (legacy)',
  }),

  plus_quarterly: Object.freeze({
    id: 'plus_quarterly',
    tierRank: 38,
    family: 'legacy_quarterly',
    name: 'Conan Plus 3-Month (Legacy)',
    shortName: 'Plus 3M (Legacy)',
    badge: 'Legacy Pass',
    pricePaise: 14900,
    priceInr: 149,
    durationHours: 90 * 24,
    durationDays: 90,
    durationLabel: '90 Days',
    billingLabel: '₹149 / 90 days',
    highQualityVideosPerDay: 7,
    lowQualityVideosPerDay: 5,
    lifetimeFreeVideos: 0,
    isVideoUnlimited: false,
    dailyStars: 5,
    priorityRendering: false,
    maxConcurrentVideoJobs: 1,
    videoCooldownSec: 10,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: true,
    fairUseNotice: 'Legacy 3-month pass preserved in full until expiry.',
    videoSummaryLabel: '7 High + 5 Low / day (legacy)',
  }),

  pro_yearly: Object.freeze({
    id: 'pro_yearly',
    tierRank: 48,
    family: 'legacy_annual',
    name: 'Conan Pro Annual (Legacy)',
    shortName: 'Pro Annual (Legacy)',
    badge: 'Legacy Pro',
    pricePaise: 59900,
    priceInr: 599,
    durationHours: 365 * 24,
    durationDays: 365,
    durationLabel: '365 Days',
    billingLabel: '₹599 / 365 days',
    highQualityVideosPerDay: null,
    lowQualityVideosPerDay: null,
    lifetimeFreeVideos: 0,
    isVideoUnlimited: true,
    dailyStars: 5,
    priorityRendering: true,
    maxConcurrentVideoJobs: 2,
    videoCooldownSec: 8,
    premiumAiAccess: true,
    premiumExplainerAccess: true,
    recommended: false,
    isPaidPlan: true,
    isLegacy: true,
    fairUseNotice: 'Legacy Pro Annual membership preserved in full until expiry.',
    videoSummaryLabel: 'Unlimited (Fair Use, legacy)',
  }),
});

export function getSubscriptionSpec(planId) {
  if (typeof planId === 'string' && planId in SUBSCRIPTION_CATALOG) {
    return SUBSCRIPTION_CATALOG[planId];
  }
  return SUBSCRIPTION_CATALOG.free;
}

export function isOfficialPaidPlan(planId) {
  return OFFICIAL_PAID_PLAN_IDS.includes(planId);
}

export function isPaidPlan(planId) {
  return ALL_PAID_PLAN_IDS.has(planId);
}

export function isDailyStarEligible(planId) {
  return getSubscriptionSpec(planId).dailyStars > 0;
}

/**
 * Computes the current 24-hour entitlement window anchored strictly to the
 * server-issued activation timestamp (never the user's device clock).
 */
export function computeEntitlementWindow({ planId, startsAtIso, expiresAtIso, nowMs = Date.now() }) {
  const spec = getSubscriptionSpec(planId);
  const startMs = startsAtIso ? Date.parse(startsAtIso) : NaN;
  const expiryMs = expiresAtIso ? Date.parse(expiresAtIso) : NaN;

  if (!Number.isFinite(startMs) || !spec.isPaidPlan) {
    return {
      isActivePaid: false,
      entitlementDayIndex: 0,
      entitlementDayKey: `free:lifetime`,
      windowStartedAtIso: null,
      nextResetAtIso: null,
      remainingMs: 0,
      remainingHours: 0,
      remainingDays: 0,
    };
  }

  if (Number.isFinite(expiryMs) && nowMs > expiryMs) {
    return {
      isActivePaid: false,
      entitlementDayIndex: 0,
      entitlementDayKey: `free:lifetime`,
      windowStartedAtIso: null,
      nextResetAtIso: null,
      remainingMs: 0,
      remainingHours: 0,
      remainingDays: 0,
    };
  }

  const elapsedMs = Math.max(0, nowMs - startMs);
  const dayIndex = Math.floor(elapsedMs / MS_PER_DAY);
  const windowStartMs = startMs + dayIndex * MS_PER_DAY;
  const nextResetMs = windowStartMs + MS_PER_DAY;
  const effectiveResetMs = Number.isFinite(expiryMs) ? Math.min(nextResetMs, expiryMs) : nextResetMs;
  const remainingMs = Number.isFinite(expiryMs) ? Math.max(0, expiryMs - nowMs) : 0;

  return {
    isActivePaid: true,
    entitlementDayIndex: dayIndex,
    entitlementDayKey: `${spec.id}:${Math.floor(startMs)}:${dayIndex}`,
    windowStartedAtIso: new Date(windowStartMs).toISOString(),
    nextResetAtIso: new Date(effectiveResetMs).toISOString(),
    remainingMs,
    remainingHours: Math.max(0, Math.ceil(remainingMs / MS_PER_HOUR)),
    remainingDays: remainingMs > 0 ? Math.max(1, Math.ceil(remainingMs / MS_PER_DAY)) : 0,
  };
}

/**
 * Upgrade / renewal / extension policy using exact server timestamps and hours:
 *  - Renewing the same plan while active: extends from existing expiry (never loses paid hours).
 *  - Upgrading to a higher tier while active: activates new tier immediately from now;
 *    never shortens expiry below the user's current paid expiry.
 *  - Switching after expiry (or new user): starts immediately for full plan duration.
 */
export function computePlanActivationPeriod({
  existingPlanId = 'free',
  existingExpiresAtIso = null,
  targetPlanId,
  nowMs = Date.now(),
}) {
  const target = getSubscriptionSpec(targetPlanId);
  const existing = getSubscriptionSpec(existingPlanId);
  const durationHours = Math.max(1, Number(target.durationHours) || (target.durationDays || 1) * 24);
  const durationMs = durationHours * MS_PER_HOUR;

  const existingMs = existingExpiresAtIso ? Date.parse(existingExpiresAtIso) : NaN;
  const hasActivePaid = existing.isPaidPlan && Number.isFinite(existingMs) && existingMs > nowMs;

  let action = 'new';
  let expiresMs = nowMs + durationMs;
  let extendedFromExisting = false;

  if (hasActivePaid) {
    if (target.id === existing.id) {
      action = 'renewal';
      expiresMs = existingMs + durationMs;
      extendedFromExisting = true;
    } else if (target.tierRank > existing.tierRank) {
      action = 'upgrade';
      expiresMs = Math.max(nowMs + durationMs, existingMs);
      extendedFromExisting = expiresMs > nowMs + durationMs;
    } else {
      // Lower/different paid plan purchased while higher/active plan is still valid:
      // stack duration onto the end so user NEVER loses existing paid validity.
      action = 'queued_extension';
      expiresMs = existingMs + durationMs;
      extendedFromExisting = true;
    }
  }

  return {
    action,
    startedAtIso: new Date(nowMs).toISOString(),
    expiresAtIso: new Date(expiresMs).toISOString(),
    durationHours,
    durationDays: target.durationDays || Math.ceil(durationHours / 24),
    extendedFromExisting,
    amountPaise: target.pricePaise,
    amountInr: target.priceInr,
  };
}

/**
 * Verifies exact integer-paise amount against the centralized plan catalog.
 */
export function validatePlanAmountPaise(planId, submittedPaise) {
  const spec = getSubscriptionSpec(planId);
  if (!spec.isPaidPlan) {
    return { ok: false, error: 'Selected plan is not a valid paid plan.' };
  }
  const intPaise = Number(submittedPaise);
  if (!Number.isInteger(intPaise) || intPaise !== spec.pricePaise) {
    return {
      ok: false,
      error: `Amount mismatch for ${spec.name}: expected ₹${spec.priceInr} (${spec.pricePaise} paise).`,
    };
  }
  return { ok: true, amountPaise: spec.pricePaise, amountInr: spec.priceInr, plan: spec };
}

/**
 * Quality profiles for the two explicit Explainer Studio video categories.
 */
export const VIDEO_QUALITY_PROFILES = Object.freeze({
  high: Object.freeze({
    id: 'high',
    label: 'High Quality',
    shortLabel: 'High (1080p)',
    resolution: '1080p',
    fps: 24,
    voiceQualityMode: 'ultra_human',
    description: '1080p Full HD, smooth 24fps motion, rich transitions, detailed script & premium voice.',
  }),
  low: Object.freeze({
    id: 'low',
    label: 'Low Quality',
    shortLabel: 'Low (480p Fast)',
    resolution: '480p',
    fps: 15,
    voiceQualityMode: 'standard',
    description: 'Lightweight 480p render, faster generation, clean narration & complete working MP4.',
  }),
});

export function getVideoQualityProfile(qualityTier) {
  return qualityTier === 'low' ? VIDEO_QUALITY_PROFILES.low : VIDEO_QUALITY_PROFILES.high;
}

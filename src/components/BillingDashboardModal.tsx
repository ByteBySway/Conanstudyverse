import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  HeartHandshake,
  Loader2,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Video,
  X,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { triggerHaptic } from '../lib/capacitorBridge';
import {
  buildGooglePayAppUri,
  buildPhonePeUpiUri,
  GOOGLE_PAY_QR_IMAGE_PATH,
  MERCHANT_DISPLAY_NAME,
  MERCHANT_GOOGLE_PAY_UPI_ID,
  type ConanPaidPlanId,
} from '../lib/billing';
import {
  activateFreeTrialOnServer,
  cancelServerSubscription,
  claimDailyLoginStarsOnServer,
  createRazorpayOrderOnServer,
  FALLBACK_PLANS,
  fetchBillingConfig,
  fetchBillingHealth,
  submitUpiUtrPayment,
  syncServerBillingStatus,
  verifyRazorpayPaymentOnServer,
  type BillingHealthResponse,
} from '../lib/conanBillingClient';
import {
  subscribeUserTransactions,
  updateConanBillingAccount,
} from '../lib/conanFirestore';
import {
  activateTrialRecordAtomic,
  deriveCanonicalSubscriptionState,
  persistDailyLoginStarsToFirestore,
  submitPaymentSubmissionAtomic,
  subscribeUserPaymentSubmissions,
  subscribeUserSubscription,
  subscribeUserTodayUsage,
  subscribeUserTrial,
} from '../lib/subscriptionFirestore';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { PlanExpiryBanner } from './PlanExpiryBanner';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  CanonicalSubscriptionState,
  ConanBillingAccount,
  ConanBillingConfig,
  ConanPaymentTransaction,
  ConanPlanOption,
  DailyStarRewardStatus,
  EntitlementWindowInfo,
  PersistentPaymentSubmission,
  PersistentSubscriptionRecord,
  PersistentTrialRecord,
  PersistentUsageRecord,
  PlanTierId,
  UpiAppMethod,
  VideoAllowanceSnapshot,
} from '../types/conan';

interface BillingDashboardModalProps {
  open: boolean;
  user: User | null;
  billingAccount: ConanBillingAccount | null;
  effectivePlanId: PlanTierId;
  isAdminUser?: boolean;
  initialSelectedPlanId?: ConanPaidPlanId | null;
  startOnPayment?: boolean;
  onRequireAuth?: (planId: ConanPaidPlanId) => void;
  onClose: () => void;
}

type CheckoutStep = 'select' | 'confirm' | 'pay';

function formatCountdown(targetIso?: string): string | null {
  if (!targetIso) return null;
  const ms = Date.parse(targetIso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalHours = Math.floor(ms / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.max(1, Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60)));
  return `${hours}h ${mins}m left`;
}

function formatShortDateIn(isoOrMs: string | number): string {
  const date = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDurationLabel(days: number | null, durationHours?: number | null): string {
  if (durationHours === 24 || days === 1) return '24 Hours';
  if (durationHours === 168 || days === 7) return '7 Days (168 Hours)';
  if (!days) return 'Forever';
  if (days === 365) return '1 Year (365 Days)';
  if (days === 90) return '3 Months (90 Days)';
  if (days === 30) return '30 Days';
  return `${days} Days`;
}

function formatPaymentMethodLabel(method: string): string {
  if (method === 'google_pay_upi') return 'Google Pay UPI';
  if (method === 'phonepe_upi') return 'PhonePe UPI';
  return method.replace(/_/g, ' ');
}

function formatTransactionStatus(status: ConanPaymentTransaction['status']): {
  label: string;
  classes: string;
} {
  if (status === 'verified') {
    return { label: 'Confirmed', classes: 'bg-emerald-500/20 text-emerald-200' };
  }
  if (status === 'pending_verification' || status === 'created') {
    return { label: 'Checking Payment', classes: 'bg-amber-500/20 text-amber-200' };
  }
  if (status === 'failed') {
    return { label: 'Could Not Match', classes: 'bg-rose-500/20 text-rose-200' };
  }
  return { label: status, classes: 'bg-slate-500/20 text-slate-300' };
}

function createOrderReference(planId: ConanPaidPlanId): string {
  const prefixMap: Record<string, string> = {
    daily_pass: 'DAY',
    weekly_pass: 'WK7',
    monthly_plus: 'M30',
    quarterly_pro: 'Q90',
    annual_unlimited: 'YR1',
    pro_yearly: 'PRO',
    plus_quarterly: 'PLQ',
    plus_monthly: 'PL28',
  };
  const prefix = prefixMap[planId] || 'PLN';
  const suffix = Date.now().toString(36).toUpperCase().slice(-6);
  return `CONAN${prefix}${suffix}`;
}

function getPlanFriendlyCopy(plan: ConanPlanOption): {
  tierIdentity: string;
  bestForLabel: string;
  perDayText: string;
  totalValueLine: string;
  storyLine: string;
  anchorCallout: string | null;
  ctaLabel: string;
  badgeAwardLabel: string;
} {
  if (plan.id === 'daily_pass') {
    return {
      tierIdentity: 'Quick 1-Day Pass',
      bestForLabel: 'Best for tonight’s homework or revision',
      perDayText: '₹4.00 / day',
      totalValueLine: '5 videos total (3 HD + 2 Fast)',
      storyLine: 'Skip late-night stress with 3 clear HD (1080p) and 2 quick (480p) explanation videos for the next 24 hours.',
      anchorCallout: 'Try it once for less than a cup of tea.',
      ctaLabel: `Pick Daily Pass · ₹${plan.priceInr}`,
      badgeAwardLabel: 'Verified Daily Pass',
    };
  }
  if (plan.id === 'weekly_pass') {
    const perDay = (plan.priceInr / 7).toFixed(2);
    return {
      tierIdentity: 'Exam Week Pass',
      bestForLabel: 'Best for a unit test or busy school week',
      perDayText: `₹${perDay} / day`,
      totalValueLine: 'Up to 49 videos over 7 days',
      storyLine: 'Get 5 HD (1080p) and 2 quick (480p) videos every single day for 7 full days — fresh count every 24 hours.',
      anchorCallout: 'Built for stress-free test week prep.',
      ctaLabel: `Pick Weekly Pass · ₹${plan.priceInr}`,
      badgeAwardLabel: 'Verified Weekly Pass',
    };
  }
  if (plan.id === 'monthly_plus') {
    const perDay = (plan.priceInr / 30).toFixed(2);
    return {
      tierIdentity: 'Most Popular · Best Balance',
      bestForLabel: 'Best for steady daily learning all month',
      perDayText: `₹${perDay} / day`,
      totalValueLine: '12 videos/day + 150 bonus stars',
      storyLine: '7 HD + 5 quick videos every day, full study notes, and +5 bonus stars every day you log in for 30 days.',
      anchorCallout: 'Lower cost per day than the Daily & Weekly pass — plus 150 free bonus stars over 30 days.',
      ctaLabel: `Choose Monthly Plus · ₹${plan.priceInr}`,
      badgeAwardLabel: 'Verified Gold Badge',
    };
  }
  if (plan.id === 'quarterly_pro') {
    const perDay = (plan.priceInr / 90).toFixed(2);
    return {
      tierIdentity: 'Unlimited · 3 Months',
      bestForLabel: 'Best for board prep & heavy revision',
      perDayText: `₹${perDay} / day`,
      totalValueLine: 'Unlimited videos + 450 bonus stars',
      storyLine: 'Never worry about running out of videos before big exams. Includes faster rendering & +5 bonus stars daily.',
      anchorCallout: 'Unlimited videos (fair-use rules apply) + faster queue + 450 bonus stars.',
      ctaLabel: `Choose Quarterly Pro · ₹${plan.priceInr}`,
      badgeAwardLabel: 'Verified Gold Badge',
    };
  }
  if (plan.id === 'annual_unlimited') {
    const perDay = (plan.priceInr / 365).toFixed(2);
    return {
      tierIdentity: 'Best All-Year Value',
      bestForLabel: 'Best for the whole school year',
      perDayText: `₹${perDay} / day`,
      totalValueLine: 'Unlimited videos + 1,825 bonus stars',
      storyLine: 'One simple payment covers the entire year — unlimited videos (fair use), priority speed, and +5 stars every day.',
      anchorCallout: 'Same ₹3.97/day rate as Monthly Plus, with Unlimited videos and 1,825 bonus stars all year.',
      ctaLabel: `Choose Annual · ₹${plan.priceInr.toLocaleString('en-IN')}`,
      badgeAwardLabel: 'Verified Platinum Badge',
    };
  }
  const days = Math.max(1, plan.durationDays || 28);
  const perDay = (plan.priceInr / days).toFixed(2);
  return {
    tierIdentity: plan.badge || 'Previous Pass',
    bestForLabel: 'Earlier study pass',
    perDayText: `₹${perDay} / day`,
    totalValueLine: `${days} days access`,
    storyLine: plan.fairUseNotice || 'Earlier study pass preserved for your account.',
    anchorCallout: null,
    ctaLabel: `Pick Pass · ₹${plan.priceInr}`,
    badgeAwardLabel: 'Verified Pass',
  };
}

const GOAL_PICKER_OPTIONS: Array<{
  id: ConanPaidPlanId;
  title: string;
  subtitle: string;
  priceLabel: string;
}> = [
  { id: 'daily_pass', title: 'Tonight’s exam', subtitle: '24 hrs · 5 videos', priceLabel: '₹4' },
  { id: 'weekly_pass', title: 'This week’s test', subtitle: '7 days · 7/day', priceLabel: '₹29' },
  { id: 'monthly_plus', title: 'Full month', subtitle: 'Most popular · +150★', priceLabel: '₹119' },
  { id: 'quarterly_pro', title: '3 months unlimited', subtitle: 'Fair use · +450★', priceLabel: '₹400' },
  { id: 'annual_unlimited', title: 'Whole school year', subtitle: 'Unlimited · +1,825★', priceLabel: '₹1,449' },
];

function formatCanonicalBadge(state: CanonicalSubscriptionState): {
  label: string;
  classes: string;
} {
  if (state === 'PRO_ACTIVE') {
    return { label: 'Active', classes: 'text-emerald-300' };
  }
  if (state === 'TRIAL') {
    return { label: 'Free Trial', classes: 'text-sky-300' };
  }
  if (state === 'PAYMENT_PENDING') {
    return { label: 'Checking Payment', classes: 'text-amber-300' };
  }
  if (state === 'PRO_EXPIRED') {
    return { label: 'Pass Ended', classes: 'text-rose-300' };
  }
  if (state === 'CONFIG_ERROR') {
    return { label: 'Active (Checking)', classes: 'text-amber-200' };
  }
  return { label: 'Free Plan', classes: 'text-slate-300' };
}

export function BillingDashboardModal({
  open,
  user,
  billingAccount,
  effectivePlanId,
  isAdminUser = false,
  initialSelectedPlanId = null,
  startOnPayment = false,
  onRequireAuth,
  onClose,
}: BillingDashboardModalProps) {
  const [config, setConfig] = useState<ConanBillingConfig>({
    currency: 'INR',
    paymentMode: 'upi_qr_direct',
    preferredMethod: 'google_pay_upi',
    supportedUpiApps: ['google_pay_upi', 'phonepe_upi'],
    merchantUpiId: MERCHANT_GOOGLE_PAY_UPI_ID,
    merchantName: MERCHANT_DISPLAY_NAME,
    qrImagePath: GOOGLE_PAY_QR_IMAGE_PATH,
    supportEmail: 'support@conanstudy.co.in',
    usdToInrRate: 85.5,
    dailyResetTimezone: 'UTC',
    plans: FALLBACK_PLANS,
  });
  const [billingHealth, setBillingHealth] = useState<BillingHealthResponse | null>(null);
  const [activeView, setActiveView] = useState<'student' | 'admin'>('student');
  const [selectedQrPlanId, setSelectedQrPlanId] = useState<ConanPaidPlanId>('monthly_plus');
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('select');
  const [orderRef, setOrderRef] = useState<string>('');
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppMethod>('google_pay_upi');
  const [launchedUpiApp, setLaunchedUpiApp] = useState<string | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [payerUpiInput, setPayerUpiInput] = useState('');
  const [qrImageFailed, setQrImageFailed] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [merchantUpiId, setMerchantUpiId] = useState(MERCHANT_GOOGLE_PAY_UPI_ID);
  const [googlePayQrSrc, setGooglePayQrSrc] = useState(GOOGLE_PAY_QR_IMAGE_PATH);
  const [transactions, setTransactions] = useState<ConanPaymentTransaction[]>([]);
  const [persistentSub, setPersistentSub] = useState<PersistentSubscriptionRecord | null>(null);
  const [persistentTrial, setPersistentTrial] = useState<PersistentTrialRecord | null>(null);
  const [persistentSubmissions, setPersistentSubmissions] = useState<PersistentPaymentSubmission[]>([]);
  const [todayUsage, setTodayUsage] = useState<PersistentUsageRecord | null>(null);
  const [videoAllowance, setVideoAllowance] = useState<VideoAllowanceSnapshot | null>(null);
  const [dailyStarReward, setDailyStarReward] = useState<DailyStarRewardStatus | null>(null);
  const [entitlementWindow, setEntitlementWindow] = useState<EntitlementWindowInfo | null>(null);
  const [serverAmountInr, setServerAmountInr] = useState<number | null>(null);
  const [trialConsent, setTrialConsent] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  const [highlightedPlanId, setHighlightedPlanId] = useState<ConanPaidPlanId | null>('monthly_plus');

  const checkoutSectionRef = useRef<HTMLDivElement>(null);
  const trackerSectionRef = useRef<HTMLDivElement>(null);
  const planCardsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setBannerError('');
    setBannerSuccess('');
    setConfirmCancel(false);
    setQrImageFailed(false);
    setLaunchedUpiApp(null);
    setActiveView('student');

    if (initialSelectedPlanId) {
      setSelectedQrPlanId(initialSelectedPlanId);
      if (startOnPayment) {
        setOrderRef(createOrderReference(initialSelectedPlanId));
        setCheckoutStep('pay');
        window.setTimeout(() => {
          checkoutSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 90);
      } else {
        setCheckoutStep('confirm');
      }
    } else {
      setCheckoutStep('select');
    }

    let cancelled = false;
    void Promise.all([
      fetchBillingConfig().catch(() => null),
      fetchBillingHealth().catch(() => null),
    ]).then(([liveConfig, health]) => {
      if (cancelled) return;
      if (health) setBillingHealth(health);
      if (liveConfig) {
        setMerchantUpiId(liveConfig.merchantUpiId || MERCHANT_GOOGLE_PAY_UPI_ID);
        setGooglePayQrSrc(liveConfig.qrImagePath || GOOGLE_PAY_QR_IMAGE_PATH);
        setConfig(liveConfig);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, initialSelectedPlanId, startOnPayment]);

  useEffect(() => {
    if (!open || !user) {
      setTransactions([]);
      setPersistentSub(null);
      setPersistentTrial(null);
      setPersistentSubmissions([]);
      setTodayUsage(null);
      return;
    }
    const unsubTx = subscribeUserTransactions(
      user.uid,
      setTransactions,
      (err) => setBannerError(formatFirestoreErrorForUi(err, 'Unable to load payment history.')),
    );
    const unsubSub = subscribeUserSubscription(user.uid, setPersistentSub);
    const unsubTrial = subscribeUserTrial(user.uid, setPersistentTrial);
    const unsubSubs = subscribeUserPaymentSubmissions(user.uid, setPersistentSubmissions);
    const unsubUsage = subscribeUserTodayUsage(user.uid, setTodayUsage);

    return () => {
      unsubTx();
      unsubSub();
      unsubTrial();
      unsubSubs();
      unsubUsage();
    };
  }, [open, user]);

  useEffect(() => {
    if (!open || !user) {
      setVideoAllowance(null);
      setDailyStarReward(null);
      setEntitlementWindow(null);
      setServerAmountInr(null);
      return;
    }
    const token =
      persistentSub?.entitlementToken || billingAccount?.entitlementToken || '';
    const hasPending = persistentSubmissions.some((s) => s.status === 'pending');
    let cancelled = false;
    void syncServerBillingStatus(token, '', hasPending)
      .then((res) => {
        if (cancelled) return;
        setVideoAllowance(res.videoAllowance ?? null);
        setDailyStarReward(res.dailyStarReward ?? null);
        setEntitlementWindow(res.entitlementWindow ?? null);
        setServerAmountInr(typeof res.amountInr === 'number' ? res.amountInr : null);
      })
      .catch(() => {
        // non-blocking dashboard sync
      });
    return () => {
      cancelled = true;
    };
  }, [open, user, persistentSub?.entitlementToken, billingAccount?.entitlementToken, persistentSubmissions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busyAction, onClose]);

  const plansById = useMemo(() => {
    const map = new Map<PlanTierId, ConanPlanOption>();
    for (const p of config.plans) map.set(p.id, p);
    return map;
  }, [config.plans]);

  const activePlan = plansById.get(effectivePlanId) || FALLBACK_PLANS[0];
  const paidPlans = useMemo(
    () => config.plans.filter((p) => p.isPaidPlan && !p.isLegacy),
    [config.plans],
  );
  const trialPlan = plansById.get('trial') || FALLBACK_PLANS[0];

  const selectedPlanOption = useMemo(
    () => plansById.get(selectedQrPlanId) || paidPlans[0],
    [plansById, selectedQrPlanId, paidPlans],
  );

  const selectedQrPaidPlan = useMemo(() => {
    if (selectedPlanOption) {
      return {
        priceInr: selectedPlanOption.priceInr,
        shortName: selectedPlanOption.shortName,
        merchantUpiId,
      };
    }
    return null;
  }, [selectedPlanOption, merchantUpiId]);

  const googlePayAppUri = useMemo(() => {
    if (!selectedQrPaidPlan) return '';
    return buildGooglePayAppUri(selectedQrPaidPlan, merchantUpiId, orderRef || undefined);
  }, [selectedQrPaidPlan, merchantUpiId, orderRef]);

  const phonePeAppUri = useMemo(() => {
    if (!selectedQrPaidPlan) return '';
    return buildPhonePeUpiUri(selectedQrPaidPlan, merchantUpiId, orderRef || undefined);
  }, [selectedQrPaidPlan, merchantUpiId, orderRef]);

  const handleCopyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(merchantUpiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setBannerError(`Copy UPI ID manually: ${merchantUpiId}`);
    }
  };

  if (!open) return null;

  const canonicalView = deriveCanonicalSubscriptionState({
    subscription: persistentSub,
    trial: persistentTrial,
    submissions: persistentSubmissions,
    secretConfigError: Boolean(billingHealth && !billingHealth.entitlementSecretConfigured && billingHealth.mode === 'production'),
  });
  const trialAlreadyUsed = Boolean(billingAccount?.trialUsed || persistentTrial);

  const todayUtcDate = new Date().toISOString().slice(0, 10);
  const mirrorDailyUsed =
    billingAccount?.dailyResetDate === todayUtcDate ? (billingAccount?.dailyTurnsUsed ?? 0) : 0;
  const dailyUsed = Math.max(mirrorDailyUsed, todayUsage?.usedTurns ?? 0);
  const dailyLimit = activePlan.dailyTurnLimit;
  const dailyRemaining = Math.max(0, dailyLimit - dailyUsed);
  const usagePct = Math.min(100, Math.round((dailyUsed / Math.max(1, dailyLimit)) * 100));

  const periodUsed = billingAccount?.periodTurnsUsed ?? 0;
  const periodLimit = activePlan.periodTurnLimit;
  const periodPct = periodLimit
    ? Math.min(100, Math.round((periodUsed / Math.max(1, periodLimit)) * 100))
    : 0;

  const activeStartIso =
    persistentSub?.status === 'PRO_ACTIVE'
      ? persistentSub.startedAtIso
      : effectivePlanId === 'trial'
        ? (persistentTrial?.activatedAtIso || billingAccount?.trialStartsAtIso)
        : activePlan.isPaidPlan
          ? billingAccount?.planStartsAtIso
          : undefined;
  const activeExpiryIso =
    persistentSub?.status === 'PRO_ACTIVE'
      ? persistentSub.expiresAtIso
      : effectivePlanId === 'trial'
        ? (persistentTrial?.expiresAtIso || billingAccount?.trialExpiresAtIso)
        : activePlan.isPaidPlan
          ? billingAccount?.planExpiresAtIso
          : undefined;

  const activeCountdown = formatCountdown(activeExpiryIso);

  const validityProgress = (() => {
    if (!activeStartIso || !activeExpiryIso) return null;
    const startMs = Date.parse(activeStartIso);
    const endMs = Date.parse(activeExpiryIso);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
    const totalMs = endMs - startMs;
    const totalDays = Math.max(1, Math.round(totalMs / (1000 * 60 * 60 * 24)));
    const elapsedMs = Math.max(0, Math.min(totalMs, Date.now() - startMs));
    const currentDay = Math.min(totalDays, Math.max(1, Math.floor(elapsedMs / (1000 * 60 * 60 * 24)) + 1));
    const pct = Math.min(100, Math.max(4, Math.round((elapsedMs / totalMs) * 100)));
    return {
      totalDays,
      currentDay,
      pct,
      startDateLabel: formatShortDateIn(startMs),
      endDateLabel: formatShortDateIn(endMs),
    };
  })();

  const latestPendingTx = transactions.find(
    (tx) => tx.status === 'pending_verification' || tx.status === 'created',
  );
  const latestTrackedTx = latestPendingTx || transactions[0] || null;

  const handleSelectPlanForConfirm = (planId: ConanPaidPlanId) => {
    setBannerError('');
    setBannerSuccess('');
    setSelectedQrPlanId(planId);
    setCheckoutStep('confirm');
    setLaunchedUpiApp(null);
    trackEvent('upgrade_clicked', { source: 'billing_plan_select', plan_id: planId });
    window.setTimeout(() => {
      checkoutSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleConfirmPlanToPay = () => {
    setBannerError('');
    setBannerSuccess('');
    setOrderRef(createOrderReference(selectedQrPlanId));
    setCheckoutStep('pay');
    setLaunchedUpiApp(null);
    window.setTimeout(() => {
      checkoutSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleStartTrial = async () => {
    if (!user) {
      onRequireAuth?.(selectedQrPlanId);
      return;
    }
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('trial');
    try {
      const res = await activateFreeTrialOnServer({
        consentAccepted: trialConsent,
        clientTrialAlreadyUsed: trialAlreadyUsed,
      });
      await activateTrialRecordAtomic({
        uid: user.uid,
        startsAtIso: res.startsAtIso,
        expiresAtIso: res.expiresAtIso,
        entitlementToken: res.entitlementToken,
      });
      setBannerSuccess(
        '7-Day Pro Trial activated. It will automatically return to Free Starter after 7 days with zero charges.',
      );
    } catch (err) {
      setBannerError(
        formatFirestoreErrorForUi(err, 'Could not activate free trial right now.'),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth?.(selectedQrPlanId);
      return;
    }
    if (!selectedPlanOption) {
      setBannerError('Please select a valid plan first.');
      return;
    }
    setBannerError('');
    setBannerSuccess('');

    const cleanUtr = utrInput.replace(/\D+/g, '').trim();
    if (cleanUtr.length !== 12) {
      setBannerError(
        'Please enter the exact 12-digit UPI UTR / Transaction Reference number from Google Pay or PhonePe.',
      );
      return;
    }

    setBusyAction('submit-utr');
    try {
      const submitted = await submitUpiUtrPayment({
        planId: selectedQrPlanId,
        amountPaise: selectedPlanOption.pricePaise ?? Math.round(selectedPlanOption.priceInr * 100),
        amountInr: selectedPlanOption.priceInr,
        upiApp: selectedUpiApp,
        utrNumber: cleanUtr,
        payerUpiId: payerUpiInput.trim() || undefined,
      });

      await submitPaymentSubmissionAtomic({
        submissionId: submitted.submissionId,
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        planId: submitted.planId,
        planName: submitted.planName,
        durationDays: submitted.durationDays,
        amount: submitted.amountInr,
        utr: submitted.utrNumber,
        paymentMethod: submitted.upiApp,
        receiptNumber: submitted.receiptNumber,
        upiVpaMasked: submitted.upiVpaMasked || undefined,
        submittedAtIso: submitted.submittedAtIso,
      });

      trackEvent('payment_success', {
        plan_id: submitted.planId,
        amount_inr: submitted.amountInr,
        method: submitted.upiApp,
        status: 'pending_verification',
      });
      setUtrInput('');
      setPayerUpiInput('');
      setCheckoutStep('select');
      setBannerSuccess('Payment submitted — awaiting verification.');
      window.setTimeout(() => {
        trackerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } catch (err) {
      setBannerError(
        formatFirestoreErrorForUi(err, 'Unable to record your UPI UTR right now. Please try again.'),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const loadRazorpayCheckoutScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (typeof window === 'undefined') {
        resolve(false);
        return;
      }
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handlePayWithRazorpay = async () => {
    if (!user) {
      onRequireAuth?.(selectedQrPlanId);
      return;
    }
    if (!selectedPlanOption) {
      setBannerError('Please select a valid plan first.');
      return;
    }
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('razorpay');
    try {
      const scriptReady = await loadRazorpayCheckoutScript();
      if (!scriptReady) {
        throw new Error('Could not load secure payment window. Please check your internet connection.');
      }
      const order = await createRazorpayOrderOnServer(selectedQrPlanId);
      const RazorpayCtor = (
        window as unknown as {
          Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
        }
      ).Razorpay;

      const existingToken =
        persistentSub?.entitlementToken || billingAccount?.entitlementToken || '';

      await new Promise<void>((resolve, reject) => {
        const rzp = new RazorpayCtor({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: order.merchantName || 'CONAN AI',
          description: `${order.planName} (${formatDurationLabel(order.durationDays, order.durationHours)})`,
          order_id: order.orderId,
          prefill: {
            name: user.displayName || '',
            email: user.email || '',
          },
          theme: {
            color: '#4f46e5',
          },
          method: {
            upi: true,
            card: false,
            netbanking: false,
            wallet: false,
            emi: false,
            paylater: false,
          },
          config: {
            display: {
              blocks: {
                upi_only: {
                  name: 'Google Pay, PhonePe & Official QR Only',
                  instruments: [
                    {
                      method: 'upi',
                      flows: ['qr', 'intent', 'collect'],
                    },
                  ],
                },
              },
              sequence: ['block.upi_only'],
              preferences: {
                show_default_blocks: false,
              },
            },
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await verifyRazorpayPaymentOnServer({
                planId: order.planId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                existingEntitlementToken: existingToken,
              });
              await updateConanBillingAccount(user.uid, {
                planId: verified.planId,
                status: 'active',
                planStartsAtIso: verified.startsAtIso,
                planExpiresAtIso: verified.expiresAtIso,
                entitlementToken: verified.entitlementToken,
                lastOrderId: verified.orderId,
                lastPaymentId: verified.paymentId,
              });
              trackEvent('payment_success', {
                plan_id: verified.planId,
                amount_inr: verified.amountInr,
                method: 'razorpay_auto',
                status: 'activated',
              });
              triggerHaptic('success');
              setCheckoutStep('select');
              setBannerSuccess(
                `${verified.planName} activated automatically! Ref: ${verified.receiptNumber}. Enjoy your study pass.`,
              );
              window.setTimeout(() => {
                trackerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
              resolve();
            } catch (verifyErr) {
              reject(verifyErr);
            }
          },
          modal: {
            ondismiss: () => resolve(),
          },
        });
        rzp.open();
      });
    } catch (err) {
      setBannerError(
        formatFirestoreErrorForUi(err, 'Could not complete automatic payment right now.'),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelPlan = async () => {
    if (!user) return;
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('cancel');
    try {
      const res = await cancelServerSubscription();
      await updateConanBillingAccount(user.uid, {
        planId: 'free',
        status: 'cancelled',
        entitlementToken: res.entitlementToken,
      });
      setConfirmCancel(false);
      setBannerSuccess(res.message);
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Could not cancel subscription.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimDailyStars = async () => {
    if (!user) return;
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('claim-stars');
    try {
      const token =
        persistentSub?.entitlementToken || billingAccount?.entitlementToken || '';
      const serverClaim = await claimDailyLoginStarsOnServer(token);
      if (!serverClaim.ok || !serverClaim.ledgerId || !serverClaim.istDateKey || !serverClaim.rewardSignature) {
        if (serverClaim.status) setDailyStarReward(serverClaim.status);
        setBannerError(serverClaim.error || 'Could not claim daily login stars right now.');
        return;
      }
      const persisted = await persistDailyLoginStarsToFirestore({
        uid: user.uid,
        ledgerId: serverClaim.ledgerId,
        istDateKey: serverClaim.istDateKey,
        starsDelta: serverClaim.starsDelta || 5,
        rewardSignature: serverClaim.rewardSignature,
        claimedAtIso: serverClaim.claimedAtIso,
      });
      if (serverClaim.status) setDailyStarReward(serverClaim.status);
      if (persisted.alreadyClaimed) {
        setBannerSuccess(`You already claimed your +5 daily login stars for ${serverClaim.istDateKey} (IST).`);
      } else {
        setBannerSuccess(
          `+5 daily login stars added to your wallet for ${serverClaim.istDateKey} (IST)!${
            typeof persisted.lifetimeStars === 'number'
              ? ` Lifetime stars: ${persisted.lifetimeStars}★.`
              : ''
          }`,
        );
      }
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Unable to claim daily login stars right now.'));
    } finally {
      setBusyAction(null);
    }
  };

  const projectedStartMs = Date.now();
  const projectedDurationHours =
    selectedPlanOption?.durationHours ?? (selectedPlanOption?.durationDays || 1) * 24;
  const projectedEndMs = projectedStartMs + projectedDurationHours * 60 * 60 * 1000;
  const activeAmountPaidInr =
    persistentSub?.status === 'PRO_ACTIVE' && typeof persistentSub.amountInr === 'number'
      ? persistentSub.amountInr
      : serverAmountInr;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-dashboard-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyAction) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="conan-sheet-enter max-h-[92dvh] w-full max-w-4xl overflow-y-auto overscroll-y-contain rounded-t-3xl border border-white/12 bg-[#0d0f14] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-100 shadow-2xl sm:rounded-3xl sm:p-7">
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-300" aria-hidden="true" />
              <h2
                id="billing-dashboard-title"
                className="font-display text-lg font-semibold text-white sm:text-xl"
              >
                Simple Study Passes — Zero Auto-Pay
              </h2>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-300">
              Pay once whenever you need extra help — never charged automatically. Clear lessons,
              HD explanation videos, visual notes, and bonus stars made easy for students and parents.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onClose}
            aria-label="Close billing dashboard"
            className="conan-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Admin View Switcher (Server & Firestore rules independently verify admin on every action) */}
        {isAdminUser && user && (
          <div className="mt-4 flex items-center gap-2 border-b border-white/10 pb-3 text-xs">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setActiveView('student');
              }}
              className={`conan-press min-h-[40px] rounded-xl px-3.5 py-1.5 font-semibold transition-colors ${
                activeView === 'student'
                  ? 'bg-white text-slate-950'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
              }`}
            >
              Student Dashboard
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setActiveView('admin');
              }}
              className={`conan-press min-h-[40px] rounded-xl px-3.5 py-1.5 font-semibold transition-colors ${
                activeView === 'admin'
                  ? 'bg-indigo-400 text-slate-950'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
              }`}
            >
              Admin Overview
            </button>
          </div>
        )}

        {isAdminUser && user && activeView === 'admin' ? (
          <AdminPaymentsPanel adminUser={user} billingHealth={billingHealth} />
        ) : (
        <>
        {/* Status Feedback */}
        {bannerError && (
          <div className="conan-msg-enter mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{bannerError}</span>
          </div>
        )}
        {bannerSuccess && (
          <div className="conan-success-pop mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{bannerSuccess}</span>
          </div>
        )}

        {/* LIVE PLAN & VALIDITY TRACKER */}
        {user && (
        <div
          ref={trackerSectionRef}
          className="mt-5 rounded-2xl border border-white/10 bg-[#0e1320] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                Your Current Pass
              </span>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h3 className="font-display text-lg font-semibold text-white">
                  {activePlan.name}
                </h3>
                <span className="text-xs text-slate-400">
                  {activePlan.billingLabel}
                </span>
                <span className="text-xs text-slate-600" aria-hidden="true">·</span>
                <span
                  className={`text-xs font-semibold ${
                    formatCanonicalBadge(canonicalView.state).classes
                  }`}
                >
                  {formatCanonicalBadge(canonicalView.state).label}
                </span>
              </div>
              {canonicalView.latestRejectedSubmission && canonicalView.state !== 'PRO_ACTIVE' && (
                <p className="mt-1.5 text-[11px] text-rose-200">
                  Last payment (Ref {canonicalView.latestRejectedSubmission.utr}) could not be matched:{' '}
                  {canonicalView.latestRejectedSubmission.rejectionReason || 'Please check the 12-digit reference number.'}
                </p>
              )}
              {canonicalView.hasPendingPayment && (
                <p className="mt-1 text-[11px] text-amber-200">
                  We received your payment reference and are checking it. Your pass will turn on once confirmed.
                </p>
              )}
            </div>

            {activeCountdown ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200">
                <Clock className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span className="font-mono-tabular">{activeCountdown}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-slate-300">
                <CalendarDays className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                <span>Free Starter · No Expiry</span>
              </div>
            )}
          </div>

          <PlanExpiryBanner
            variant="modal"
            planId={effectivePlanId}
            planName={activePlan.name}
            expiresAtIso={activeExpiryIso}
            videoAllowance={videoAllowance}
            dailyTurnsRemaining={dailyRemaining}
            dailyTurnLimit={dailyLimit}
            onRenew={() => {
              const target: ConanPaidPlanId =
                activePlan.isPaidPlan && !activePlan.isLegacy
                  ? (effectivePlanId as ConanPaidPlanId)
                  : 'monthly_plus';
              handleSelectPlanForConfirm(target);
            }}
          />

          {/* Validity Progress Timeline (Paid or Trial) */}
          {validityProgress && (
            <div className="mt-4 rounded-xl border border-white/8 bg-black/25 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-200">
                  Validity Cycle: Day {validityProgress.currentDay} of {validityProgress.totalDays}
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {validityProgress.startDateLabel} → {validityProgress.endDateLabel}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{ width: `${validityProgress.pct}%` }}
                />
              </div>
            </div>
          )}

          {/* Video Allowance & Daily Login Star Dashboard */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explainer Video Allowance</span>
              </div>
              {videoAllowance?.displayMode === 'unlimited_fair_use' || activePlan.isVideoUnlimited ? (
                <div className="mt-1.5">
                  <p className="font-display text-sm font-bold text-emerald-300">
                    UNLIMITED — FAIR USE APPLIES
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-300">
                    Total generated: {videoAllowance?.totalSuccessfulGenerations ?? 0} · Priority queue ({videoAllowance?.maxConcurrentJobs ?? 2} concurrent)
                  </p>
                </div>
              ) : videoAllowance?.displayMode === 'daily_metered' ? (
                <div className="mt-1.5 space-y-1 text-xs">
                  <div className="flex justify-between font-mono-tabular">
                    <span className="text-slate-300">High (1080p)</span>
                    <span className="font-semibold text-white">
                      {videoAllowance.highQualityRemaining ?? 0} / {videoAllowance.highQualityLimit ?? 0} left
                    </span>
                  </div>
                  <div className="flex justify-between font-mono-tabular">
                    <span className="text-slate-300">Low (480p Fast)</span>
                    <span className="font-semibold text-white">
                      {videoAllowance.lowQualityRemaining ?? 0} / {videoAllowance.lowQualityLimit ?? 0} left
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Total completed: {videoAllowance.totalSuccessfulGenerations}
                    {entitlementWindow?.nextResetAtIso
                      ? ` · Resets ${new Date(entitlementWindow.nextResetAtIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                  </p>
                </div>
              ) : (
                <div className="mt-1.5">
                  <p className="font-mono-tabular text-sm font-semibold text-white">
                    {videoAllowance?.remainingCount ?? 3} / {videoAllowance?.totalLifetimeLimit ?? 3} free lifetime left
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    Total generated: {videoAllowance?.totalSuccessfulGenerations ?? 0}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Daily Bonus Stars</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-amber-100">
                  {dailyStarReward ? (dailyStarReward.eligible ? `+${dailyStarReward.rewardAmount}★/day` : '0★/day') : `${activePlan.dailyStars ?? 0}★/day`}
                </span>
              </div>
              {dailyStarReward?.eligible ? (
                <div className="mt-2">
                  <button
                    type="button"
                    disabled={!dailyStarReward.canClaim || busyAction !== null}
                    onClick={() => void handleClaimDailyStars()}
                    className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busyAction === 'claim-stars' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {dailyStarReward.claimedToday
                        ? `Claimed Today (${dailyStarReward.istDateKey})`
                        : 'Claim +5 Daily Stars'}
                    </span>
                  </button>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                  {dailyStarReward?.reason ||
                    'Get +5 free stars every day you sign in with Monthly Plus, Quarterly Pro, or Annual Unlimited.'}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-white/8 bg-black/25 p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                <span>Subscription Summary</span>
                {typeof activeAmountPaidInr === 'number' && activeAmountPaidInr > 0 && (
                  <span className="font-mono-tabular text-emerald-300">₹{activeAmountPaidInr} paid</span>
                )}
              </div>
              <dl className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                <div className="flex justify-between">
                  <dt className="text-slate-400">Started</dt>
                  <dd className="font-mono-tabular text-white">
                    {activeStartIso ? formatShortDateIn(activeStartIso) : '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Expires</dt>
                  <dd className="font-mono-tabular text-white">
                    {activeExpiryIso ? formatShortDateIn(activeExpiryIso) : 'No expiry'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Remaining</dt>
                  <dd className="font-mono-tabular text-emerald-300">
                    {entitlementWindow?.isActivePaid
                      ? entitlementWindow.remainingHours <= 48
                        ? `${entitlementWindow.remainingHours}h left`
                        : `${entitlementWindow.remainingDays}d left`
                      : activeCountdown || 'Free Forever'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Daily & Period Quota Trackers */}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/8 bg-black/20 p-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Today&apos;s Study Turns</span>
                <span className="font-mono-tabular text-white">
                  {dailyUsed} / {dailyLimit} ({dailyRemaining} left)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-indigo-400 transition-all"
                  style={{ width: `${usagePct}%` }}
                />
              </div>
            </div>

            {periodLimit ? (
              <div className="rounded-xl border border-white/8 bg-black/20 p-3">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Plan Period Turns</span>
                  <span className="font-mono-tabular text-white">
                    {periodUsed} / {periodLimit} used
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all"
                    style={{ width: `${periodPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center rounded-xl border border-white/8 bg-black/20 p-3 text-xs text-slate-400">
                {activePlan.fairUseNotice}
              </div>
            )}
          </div>

          {effectivePlanId !== 'free' && (
            <div className="mt-4 border-t border-white/8 pt-3">
              {!confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="text-xs font-medium text-slate-400 underline-offset-4 hover:text-rose-300 hover:underline"
                >
                  Switch back to Free Starter
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs">
                  <span className="text-rose-100">
                    Cancel current pass and move to Free Starter immediately?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyAction === 'cancel'}
                      onClick={() => void handleCancelPlan()}
                      className="rounded-lg bg-rose-400 px-3 py-1.5 font-semibold text-black hover:bg-rose-300 disabled:opacity-50"
                    >
                      {busyAction === 'cancel' ? 'Updating...' : 'Confirm Switch'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/10"
                    >
                      Keep Plan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* LIVE 3-STEP PAYMENT TRACKER */}
        {latestTrackedTx && (
          <div className="mt-4 rounded-2xl border border-indigo-400/25 bg-[#0c1222] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Latest UPI Payment Status
                </h3>
              </div>
              <span
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                  formatTransactionStatus(latestTrackedTx.status).classes
                }`}
              >
                {formatTransactionStatus(latestTrackedTx.status).label}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border border-white/8 bg-black/25 p-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[10px] text-slate-400 uppercase">Plan &amp; Duration</p>
                <p className="mt-0.5 font-semibold text-white">
                  {plansById.get(latestTrackedTx.planId)?.shortName || latestTrackedTx.planId}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 uppercase">Amount Paid</p>
                <p className="mt-0.5 font-mono-tabular font-semibold text-emerald-300">
                  ₹{latestTrackedTx.amountInr} INR
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 uppercase">UTR Reference</p>
                <p className="mt-0.5 font-mono-tabular text-slate-200">
                  {latestTrackedTx.upiReferenceId || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 uppercase">Paid Via</p>
                <p className="mt-0.5 text-slate-200">
                  {formatPaymentMethodLabel(latestTrackedTx.paymentMethod)}
                </p>
              </div>
            </div>

            {/* 3-Step Visual Progress */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] p-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-white">1. Payment Recorded</p>
                  <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                    Receipt: {latestTrackedTx.receiptNumber}
                  </p>
                </div>
              </div>

              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                  latestTrackedTx.status === 'verified'
                    ? 'border-emerald-400/25 bg-emerald-500/[0.08]'
                    : latestTrackedTx.status === 'failed'
                      ? 'border-rose-400/30 bg-rose-500/10'
                      : 'border-amber-400/30 bg-amber-500/10'
                }`}
              >
                {latestTrackedTx.status === 'verified' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                ) : latestTrackedTx.status === 'failed' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                ) : (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                )}
                <div>
                  <p className="text-xs font-semibold text-white">2. UPI Verification</p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {latestTrackedTx.status === 'verified'
                      ? 'Verified against merchant UPI'
                      : latestTrackedTx.status === 'failed'
                        ? 'UTR could not be matched'
                        : 'Checking UTR on UPI account'}
                  </p>
                </div>
              </div>

              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                  latestTrackedTx.status === 'verified'
                    ? 'border-emerald-400/25 bg-emerald-500/[0.08]'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <ShieldCheck
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    latestTrackedTx.status === 'verified' ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-white">3. Plan Activated</p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {latestTrackedTx.status === 'verified'
                      ? activeCountdown
                        ? `Live now (${activeCountdown})`
                        : 'Activated on your account'
                      : 'Activates automatically once verified'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Opt-In 7-Day Free Trial */}
        {user && !trialAlreadyUsed && effectivePlanId === 'free' && (
          <div className="mt-5 rounded-2xl border border-indigo-400/30 bg-indigo-500/[0.08] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                  Feel the Difference Risk-Free
                </span>
                <h3 className="font-display text-base font-semibold text-white">
                  Experience the Full Study Desk — ₹0 for 7 Days
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  No Google Pay, PhonePe, or card required. Reverts safely to Free Starter on Day 8.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-indigo-200">
                {trialPlan.dailyTurnLimit} turns/day · 7 Days · ₹0
              </span>
            </div>

            <ul className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-slate-300 sm:grid-cols-2">
              {trialPlan.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" aria-hidden="true" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={trialConsent}
                onChange={(e) => setTrialConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-indigo-400 focus:ring-indigo-400"
              />
              <span>
                I opt in to the free 7-day trial. I understand it costs ₹0 and automatically switches back to Free Starter with zero automatic charges.
              </span>
            </label>

            <button
              type="button"
              disabled={!trialConsent || busyAction !== null}
              onClick={() => void handleStartTrial()}
              className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-indigo-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busyAction === 'trial' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Activate 7-Day Free Trial</span>
            </button>
          </div>
        )}

        {/* GUIDED CHECKOUT FLOW: SELECT -> CONFIRM -> DIRECT GOOGLE PAY / PHONEPE */}
        <div className="mt-6" ref={checkoutSectionRef}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                {checkoutStep === 'select'
                  ? 'Pick the Pass That Fits You Best'
                  : checkoutStep === 'confirm'
                    ? 'Double-Check Your Pass Before Paying'
                    : 'Pay Once via Google Pay or PhonePe'}
              </h3>
              <p className="text-xs text-slate-300">
                {checkoutStep === 'select'
                  ? 'Every paid pass unlocks HD (1080p) and fast (480p) explanation videos plus clear visual notes — with zero automatic renewals.'
                  : checkoutStep === 'confirm'
                    ? 'Your exact rupee price, start date, and end date are locked right here. No surprise charges later.'
                    : 'Send the exact amount once, then enter the 12-digit reference number so we can turn your pass on.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              Google Pay · PhonePe UPI
            </span>
          </div>

          {/* Step Indicator Bar */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setCheckoutStep('select')}
              className={`rounded-xl border px-3 py-2 text-left font-medium transition-colors ${
                checkoutStep === 'select'
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-white'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
              }`}
            >
              1. Choose Plan
            </button>
            <div
              className={`rounded-xl border px-3 py-2 font-medium ${
                checkoutStep === 'confirm'
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-white'
                  : checkoutStep === 'pay'
                    ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-white/10 bg-white/[0.02] text-slate-500'
              }`}
            >
              2. Confirm Plan
            </div>
            <div
              className={`rounded-xl border px-3 py-2 font-medium ${
                checkoutStep === 'pay'
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-white'
                  : 'border-white/10 bg-white/[0.02] text-slate-500'
              }`}
            >
              3. Pay via UPI
            </div>
          </div>

          {/* STEP 1: GOAL PICKER, TRUST FACTS, PLAN CARDS & COMPARISON TABLE */}
          {checkoutStep === 'select' && (
            <>
              {/* Quick Goal-Based Picker */}
              <div className="mt-4 rounded-2xl border border-white/10 bg-[#0d1220] p-3.5">
                <p className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                  What do you need right now?
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {GOAL_PICKER_OPTIONS.map((goal) => {
                    const isPicked = highlightedPlanId === goal.id;
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        onClick={() => {
                          setHighlightedPlanId(goal.id);
                          setSelectedQrPlanId(goal.id);
                          planCardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }}
                        className={`min-h-[56px] rounded-xl border px-3 py-2 text-left transition-colors ${
                          isPicked
                            ? 'border-indigo-400 bg-indigo-500/18 text-white'
                            : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-1.5">
                          <span className="truncate text-xs font-semibold">{goal.title}</span>
                          <span className="shrink-0 font-mono-tabular text-xs font-bold text-emerald-300">
                            {goal.priceLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {goal.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Honest Parent & Student Trust Strip */}
              <div className="mt-4 grid grid-cols-1 gap-3 border-y border-white/10 py-3.5 text-xs sm:grid-cols-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">One-time payment only</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      Never auto-renews. No card, bank mandate, or hidden fees — when your pass ends, you simply stop paying.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">Easy for parents to approve</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      Clear fixed rupee price from ₹4 to ₹1,449. You know the exact end date and video count before you pay.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">Real human verification</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      After paying via Google Pay or PhonePe, share your 12-digit reference number. We verify it and activate your pass.
                    </p>
                  </div>
                </div>
              </div>

              {/* 5 Official Plan Cards */}
              <div
                ref={planCardsRef}
                className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3"
              >
                {paidPlans.map((plan) => {
                  const isCurrent = effectivePlanId === plan.id;
                  const isRecommended = Boolean(plan.recommended || plan.id === 'monthly_plus');
                  const isUnlimited = Boolean(plan.isVideoUnlimited);
                  const isHighlighted = highlightedPlanId === plan.id;
                  const copy = getPlanFriendlyCopy(plan);

                  return (
                    <div
                      key={plan.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                        isRecommended
                          ? 'border-indigo-400/75 bg-[#12182d]'
                          : isUnlimited
                            ? 'border-emerald-400/40 bg-[#0e1520]'
                            : isHighlighted
                              ? 'border-indigo-300/60 bg-[#111728]'
                              : 'border-white/10 bg-[#0d111d]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-semibold ${
                              isRecommended
                                ? 'text-indigo-200'
                                : isUnlimited
                                  ? 'text-emerald-300'
                                  : 'text-slate-300'
                            }`}
                          >
                            {copy.tierIdentity}
                          </span>
                          {isCurrent ? (
                            <span className="font-semibold text-emerald-300">Active now</span>
                          ) : isRecommended ? (
                            <span className="font-mono-tabular text-[10px] font-semibold text-amber-200">
                              ★ Popular
                            </span>
                          ) : null}
                        </div>

                        <h4 className="mt-1.5 font-display text-lg font-semibold text-white">
                          {plan.name}
                        </h4>
                        <p className="text-[11px] text-slate-400">{copy.bestForLabel}</p>

                        <div className="mt-3 flex items-baseline gap-2 font-mono-tabular">
                          <span className="font-display text-3xl font-bold text-white">
                            ₹{plan.priceInr.toLocaleString('en-IN')}
                          </span>
                          <span className="text-xs font-semibold text-emerald-300">
                            {copy.perDayText}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                          {formatDurationLabel(plan.durationDays, plan.durationHours)} ·{' '}
                          {copy.totalValueLine}
                        </p>

                        <p className="mt-2.5 text-xs leading-relaxed text-slate-200">
                          {copy.storyLine}
                        </p>

                        {copy.anchorCallout && (
                          <p className="mt-2 border-t border-white/10 pt-2 text-[11px] font-medium text-indigo-200">
                            {copy.anchorCallout}
                          </p>
                        )}

                        <ul className="mt-3 space-y-1.5 border-t border-white/8 pt-3 text-xs text-slate-300">
                          {plan.highlights.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <Check
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-4">
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => handleSelectPlanForConfirm(plan.id as ConanPaidPlanId)}
                          className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            isRecommended
                              ? 'bg-white text-slate-950 hover:bg-indigo-100'
                              : isUnlimited
                                ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                                : 'border border-white/20 bg-white/[0.08] text-white hover:bg-white/[0.16]'
                          }`}
                        >
                          <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="whitespace-nowrap">
                            {isCurrent ? 'Your Current Pass' : copy.ctaLabel}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Plain-English Side-by-Side Comparison Table */}
              <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d111d] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="font-display text-sm font-semibold text-white">
                    Compare Every Pass Side by Side
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Swipe sideways on smaller screens to see all columns
                  </span>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] text-slate-400">
                        <th className="py-2 pr-3 font-medium">What you get</th>
                        <th className="px-2 py-2 font-medium">Free</th>
                        <th className="px-2 py-2 font-medium">Daily</th>
                        <th className="px-2 py-2 font-medium">Weekly</th>
                        <th className="px-2 py-2 font-semibold text-indigo-200">Monthly ★</th>
                        <th className="px-2 py-2 font-medium">Quarterly</th>
                        <th className="px-2 py-2 font-medium text-emerald-300">Annual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 font-mono-tabular text-slate-200">
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">One-time price</td>
                        <td className="px-2 py-2">₹0</td>
                        <td className="px-2 py-2">₹4</td>
                        <td className="px-2 py-2">₹29</td>
                        <td className="px-2 py-2 font-bold text-white">₹119</td>
                        <td className="px-2 py-2">₹400</td>
                        <td className="px-2 py-2 font-bold text-emerald-300">₹1,449</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">Cost per day</td>
                        <td className="px-2 py-2">₹0</td>
                        <td className="px-2 py-2">₹4.00</td>
                        <td className="px-2 py-2">₹4.14</td>
                        <td className="px-2 py-2 text-emerald-300">₹3.97</td>
                        <td className="px-2 py-2">₹4.44</td>
                        <td className="px-2 py-2 text-emerald-300">₹3.97</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">Lasts for</td>
                        <td className="px-2 py-2 font-sans">Forever</td>
                        <td className="px-2 py-2">24 hrs</td>
                        <td className="px-2 py-2">7 days</td>
                        <td className="px-2 py-2">30 days</td>
                        <td className="px-2 py-2">90 days</td>
                        <td className="px-2 py-2">365 days</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">HD videos (1080p)</td>
                        <td className="px-2 py-2 font-sans">3 total</td>
                        <td className="px-2 py-2">3 / day</td>
                        <td className="px-2 py-2">5 / day</td>
                        <td className="px-2 py-2">7 / day</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Unlimited*</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Unlimited*</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">Fast videos (480p)</td>
                        <td className="px-2 py-2 font-sans">Shared</td>
                        <td className="px-2 py-2">2 / day</td>
                        <td className="px-2 py-2">2 / day</td>
                        <td className="px-2 py-2">5 / day</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Unlimited*</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Unlimited*</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">Free daily stars</td>
                        <td className="px-2 py-2 text-slate-500">—</td>
                        <td className="px-2 py-2 text-slate-500">—</td>
                        <td className="px-2 py-2 text-slate-500">—</td>
                        <td className="px-2 py-2 text-amber-200">+5★ (150)</td>
                        <td className="px-2 py-2 text-amber-200">+5★ (450)</td>
                        <td className="px-2 py-2 text-amber-200">+5★ (1,825)</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">Faster video queue</td>
                        <td className="px-2 py-2 text-slate-500">No</td>
                        <td className="px-2 py-2 text-slate-500">No</td>
                        <td className="px-2 py-2 text-slate-500">No</td>
                        <td className="px-2 py-2 text-slate-500">No</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Yes</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Yes</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-300">Auto-renewal</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Never</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Never</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Never</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Never</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Never</td>
                        <td className="px-2 py-2 font-sans text-emerald-300">Never</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="mt-2.5 text-[11px] text-slate-400">
                  *Unlimited plans follow fair-use protection (up to 2 videos rendering at once, normal personal study use). Questions? Write to{' '}
                  <span className="text-slate-200">{config.supportEmail}</span>.
                </p>
              </div>
            </>
          )}

          {/* STEP 2: CONFIRM PLAN DETAILS */}
          {checkoutStep === 'confirm' && selectedPlanOption && (
            <div className="mt-4 rounded-2xl border border-indigo-400/35 bg-[#101628] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                    Confirm Your Study Pass
                  </span>
                  <h4 className="mt-1 font-display text-xl font-bold text-white">
                    {selectedPlanOption.name}
                  </h4>
                  <p className="mt-1 text-xs text-slate-300">
                    One-time Google Pay or PhonePe UPI payment ·{' '}
                    {getPlanFriendlyCopy(selectedPlanOption).badgeAwardLabel} included · Never
                    renews automatically.
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <div className="font-display text-3xl font-bold text-white">
                    ₹{selectedPlanOption.priceInr.toLocaleString('en-IN')}
                  </div>
                  <div className="text-xs text-indigo-200">
                    for {formatDurationLabel(selectedPlanOption.durationDays, selectedPlanOption.durationHours)}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Plan Validity</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    {formatDurationLabel(selectedPlanOption.durationDays, selectedPlanOption.durationHours)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {formatShortDateIn(projectedStartMs)} → {formatShortDateIn(projectedEndMs)}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Video Allowance</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    {selectedPlanOption.isVideoUnlimited
                      ? 'UNLIMITED'
                      : `${selectedPlanOption.highQualityVideosPerDay ?? 0} High + ${selectedPlanOption.lowQualityVideosPerDay ?? 0} Low`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {selectedPlanOption.isVideoUnlimited
                      ? 'Fair-use safeguards apply'
                      : 'Resets every 24h from activation'}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Daily Login Stars</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    {(selectedPlanOption.dailyStars ?? 0) > 0
                      ? `+${selectedPlanOption.dailyStars} Stars / day`
                      : '0 Stars / day'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {(selectedPlanOption.dailyStars ?? 0) > 0
                      ? 'Claimable once per IST day'
                      : 'Included on Monthly+ plans'}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Direct UPI Recipient</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-300">
                    {config.merchantName}
                  </p>
                  <p className="mt-0.5 truncate font-mono-tabular text-[11px] text-slate-300">
                    {merchantUpiId}
                  </p>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-[11px] text-amber-100">
                <strong>Pre-Payment Disclosure:</strong> One-time payment of{' '}
                <strong className="font-mono-tabular">₹{selectedPlanOption.priceInr}</strong> (no auto-debit or auto-renewal).{' '}
                {config.razorpayEnabled
                  ? 'Your pass activates automatically right after secure payment verification — zero manual approval wait.'
                  : 'Automatic instant activation turns on as soon as Razorpay keys are enabled on the server. Manual UTR submissions stay recorded safely in your history.'}
                {selectedPlanOption.isVideoUnlimited && ' Unlimited video access is subject to reasonable fair-use safeguards (concurrency & abuse prevention).'}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCheckoutStep('select')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Change Plan</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmPlanToPay}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-indigo-100"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>Confirm &amp; Proceed to Pay ₹{selectedPlanOption.priceInr}</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: DIRECT GOOGLE PAY / PHONEPE CHECKOUT + FULL PAYMENT SUMMARY */}
          {checkoutStep === 'pay' && selectedPlanOption && selectedQrPaidPlan && (
            <div className="mt-4 space-y-4 rounded-2xl border border-indigo-400/35 bg-[#0e1322] p-4 sm:p-5">
              {/* Full Payment Details Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 p-3.5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      {selectedPlanOption.name}
                    </span>
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-indigo-200">
                      {formatDurationLabel(selectedPlanOption.durationDays, selectedPlanOption.durationHours)} Validity
                    </span>
                  </div>
                  <p className="font-mono-tabular text-[11px] text-slate-400">
                    Order Ref: <span className="text-slate-200">{orderRef}</span> · Pay To:{' '}
                    <span className="text-emerald-300">{merchantUpiId}</span>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right font-mono-tabular">
                    <div className="text-[10px] text-slate-400 uppercase">Exact Payable</div>
                    <div className="font-display text-xl font-bold text-white">
                      ₹{selectedPlanOption.priceInr.toFixed(2)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('confirm')}
                    className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    Back
                  </button>
                </div>
              </div>

              {/* Instant Automatic Secure Checkout (Google Pay & PhonePe UPI Only) */}
              {config.razorpayEnabled ? (
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/[0.09] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                        <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                        <span>Instant Automatic Activation (Google Pay &amp; PhonePe UPI Only)</span>
                      </p>
                      <p className="mt-1 text-[11px] text-emerald-50/85">
                        Pay securely using Google Pay, PhonePe, or UPI QR only (no cards or netbanking). Your {selectedPlanOption.name} starts automatically right after payment.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handlePayWithRazorpay()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-300 disabled:opacity-50"
                    >
                      {busyAction === 'razorpay' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>Pay ₹{selectedPlanOption.priceInr} via GPay / PhonePe</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.07] px-4 py-3 text-[11px] text-amber-100">
                  <strong className="text-amber-200">Google Pay · PhonePe · Official QR Only:</strong> Cards and netbanking are disabled. Pay directly with Google Pay, PhonePe, or scan your official QR code below. To enable instant automatic activation without manual checks, connect <code className="rounded bg-black/40 px-1 py-0.5">RAZORPAY_KEY_ID</code> &amp; <code className="rounded bg-black/40 px-1 py-0.5">RAZORPAY_KEY_SECRET</code> (UPI-only mode).
                </div>
              )}

              {/* Direct Google Pay & PhonePe Launch Buttons */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <a
                  href={googlePayAppUri}
                  onClick={() => {
                    setSelectedUpiApp('google_pay_upi');
                    setLaunchedUpiApp('Google Pay');
                  }}
                  className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-slate-950 transition-colors hover:bg-indigo-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                      GPay
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-950">
                        Pay ₹{selectedPlanOption.priceInr} with Google Pay
                      </p>
                      <p className="truncate text-[11px] text-slate-600">
                        Direct UPI to {merchantUpiId}
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
                </a>

                <a
                  href={phonePeAppUri}
                  onClick={() => {
                    setSelectedUpiApp('phonepe_upi');
                    setLaunchedUpiApp('PhonePe');
                  }}
                  className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-purple-400/50 bg-[#5f259f] px-4 py-3 text-white transition-colors hover:bg-[#6d2cb5]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-xs font-bold text-[#5f259f]">
                      Pe
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        Pay ₹{selectedPlanOption.priceInr} with PhonePe
                      </p>
                      <p className="truncate text-[11px] text-purple-100">
                        Direct UPI to {merchantUpiId}
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-purple-100" aria-hidden="true" />
                </a>
              </div>

              {launchedUpiApp && (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100">
                  Opening <strong>{launchedUpiApp}</strong> for exact amount{' '}
                  <strong className="font-mono-tabular">₹{selectedPlanOption.priceInr}</strong>. If you are on a laptop/desktop, scan the official QR code below with Google Pay or PhonePe only, then enter the 12-digit UTR to record your payment.
                </div>
              )}

              {/* Official Merchant QR + UTR Confirmation */}
              <div className="flex flex-col gap-5 border-t border-white/10 pt-4 sm:flex-row sm:items-start">
                <div className="mx-auto w-52 shrink-0 sm:mx-0">
                  <div className="overflow-hidden rounded-2xl border border-white/15 bg-white p-2.5">
                    {!qrImageFailed ? (
                      <img
                        src={googlePayQrSrc}
                        alt={`Official Google Pay & PhonePe QR Code for CONAN AI (${merchantUpiId})`}
                        referrerPolicy="no-referrer"
                        onError={() => setQrImageFailed(true)}
                        className="aspect-square w-full rounded-lg object-contain"
                      />
                    ) : (
                      <div className="flex aspect-square w-full flex-col items-center justify-center rounded-lg bg-slate-100 p-3 text-center text-slate-800">
                        <QrCode className="h-8 w-8 text-indigo-600" aria-hidden="true" />
                        <span className="mt-2 text-[11px] font-semibold">UPI QR Code</span>
                        <span className="mt-1 break-all font-mono text-[10px] text-slate-600">
                          {merchantUpiId}
                        </span>
                      </div>
                    )}
                    <div className="mt-2 rounded-lg bg-slate-950 px-2 py-1 text-center font-mono-tabular text-[11px] font-bold text-white">
                      ₹{selectedPlanOption.priceInr} · {formatDurationLabel(selectedPlanOption.durationDays, selectedPlanOption.durationHours)}
                    </div>
                    <p className="mt-1 text-center text-[10px] font-semibold text-slate-700">
                      Scan via Google Pay or PhonePe
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => void handleCopyUpiId()}
                      className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/[0.12]"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                          <span>UPI Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-slate-300" aria-hidden="true" />
                          <span>Copy Official UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="mt-1.5 text-center text-[10px] font-medium text-slate-400">
                    Official QR · GPay &amp; PhonePe Only
                  </p>
                </div>

                {/* UTR Verification Submission Form */}
                <form
                  onSubmit={(e) => void handleSubmitUtr(e)}
                  className="min-w-0 flex-1 space-y-3.5 rounded-2xl border border-white/10 bg-black/35 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-white">
                        Confirm Payment &amp; Start Plan Tracker
                      </h4>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        After paying ₹{selectedPlanOption.priceInr}, paste your 12-digit UTR / UPI Ref ID from your receipt.
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] text-slate-400">Paid Using App</span>
                    <div className="mt-1.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedUpiApp('google_pay_upi')}
                        className={`min-h-[36px] flex-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selectedUpiApp === 'google_pay_upi'
                            ? 'bg-indigo-400 text-slate-950'
                            : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        Google Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedUpiApp('phonepe_upi')}
                        className={`min-h-[36px] flex-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selectedUpiApp === 'phonepe_upi'
                            ? 'bg-purple-400 text-slate-950'
                            : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        PhonePe
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="upi-utr-input" className="block text-[11px] text-slate-300">
                        12-Digit UTR / UPI Ref Number *
                      </label>
                      <input
                        id="upi-utr-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.replace(/\D+/g, '').slice(0, 12))}
                        placeholder="e.g. 412345678901"
                        className="conan-dark-input mt-1 w-full rounded-xl border border-white/15 bg-[#090c15] px-3 py-2.5 font-mono-tabular text-xs text-white caret-[#10b981] placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="upi-payer-input" className="block text-[11px] text-slate-300">
                        Your UPI ID (Optional)
                      </label>
                      <input
                        id="upi-payer-input"
                        type="text"
                        maxLength={80}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={payerUpiInput}
                        onChange={(e) => setPayerUpiInput(e.target.value)}
                        placeholder="e.g. student@okaxis"
                        className="conan-dark-input mt-1 w-full rounded-xl border border-white/15 bg-[#090c15] px-3 py-2.5 text-xs text-white caret-[#10b981] placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {user ? (
                    <button
                      type="submit"
                      disabled={busyAction !== null || utrInput.replace(/\D+/g, '').length !== 12}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {busyAction === 'submit-utr' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        Submit ₹{selectedPlanOption.priceInr} Payment &amp; Track Activation
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2.5 rounded-xl border border-indigo-400/25 bg-indigo-500/[0.08] p-3">
                      <p className="text-[11px] leading-relaxed text-indigo-100">
                        Sign in to link your 12-digit UTR receipt to your CONAN AI account and activate your pass.
                      </p>
                      <button
                        type="button"
                        onClick={() => onRequireAuth?.(selectedQrPlanId)}
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-indigo-100"
                      >
                        <span>Sign in to Submit UTR &amp; Activate Pass</span>
                      </button>
                    </div>
                  )}
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Full Payment & Receipt History */}
        {user && (
        <div className="mt-6 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-white">
              Complete Payment &amp; Receipt History
            </h3>
            <span className="text-xs text-slate-400">
              Billing support: <span className="text-slate-200">{config.supportEmail}</span>
            </span>
          </div>

          {transactions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-white/8 bg-black/25 px-4 py-3 text-xs text-slate-400">
              No payments recorded yet. Once you pay via Google Pay or PhonePe, your full payment receipt and activation status will appear here.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] text-[11px] text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Receipt / UTR</th>
                    <th className="px-3 py-2.5">Plan &amp; Validity</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">App</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-slate-200">
                  {transactions.map((tx) => {
                    const statusBadge = formatTransactionStatus(tx.status);
                    const txPlan = plansById.get(tx.planId);
                    return (
                      <tr key={tx.id}>
                        <td className="px-3 py-2.5 font-mono-tabular text-[11px]">
                          <div>{tx.receiptNumber || tx.id.slice(0, 14)}</div>
                          {tx.upiReferenceId && (
                            <div className="text-[10px] text-indigo-300">
                              UTR: {tx.upiReferenceId}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div>{txPlan?.shortName || tx.planId}</div>
                          {txPlan?.durationDays && (
                            <div className="text-[10px] text-slate-400">
                              {txPlan.durationDays} Days Validity
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular font-semibold text-white">
                          ₹{tx.amountInr}
                        </td>
                        <td className="px-3 py-2.5">
                          {formatPaymentMethodLabel(tx.paymentMethod)}
                          {tx.upiVpaMasked ? ` (${tx.upiVpaMasked})` : ''}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadge.classes}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-slate-400">
                          {formatShortDateIn(tx.createdAtIso)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}
        </>
        )}
      </div>
    </div>
  );
}

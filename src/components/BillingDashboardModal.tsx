import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  buildGooglePayAppUri,
  buildGooglePayUpiUri,
  buildPhonePeUpiUri,
  GOOGLE_PAY_QR_IMAGE_PATH,
  MERCHANT_DISPLAY_NAME,
  MERCHANT_GOOGLE_PAY_UPI_ID,
  type ConanPaidPlanId,
} from '../lib/billing';
import {
  activateFreeTrialOnServer,
  cancelServerSubscription,
  FALLBACK_PLANS,
  fetchBillingConfig,
  fetchBillingHealth,
  submitUpiUtrPayment,
  type BillingHealthResponse,
} from '../lib/conanBillingClient';
import {
  subscribeUserTransactions,
  updateConanBillingAccount,
} from '../lib/conanFirestore';
import {
  activateTrialRecordAtomic,
  deriveCanonicalSubscriptionState,
  submitPaymentSubmissionAtomic,
  subscribeUserPaymentSubmissions,
  subscribeUserSubscription,
  subscribeUserTodayUsage,
  subscribeUserTrial,
} from '../lib/subscriptionFirestore';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  CanonicalSubscriptionState,
  ConanBillingAccount,
  ConanBillingConfig,
  ConanPaymentTransaction,
  ConanPlanOption,
  PersistentPaymentSubmission,
  PersistentSubscriptionRecord,
  PersistentTrialRecord,
  PersistentUsageRecord,
  PlanTierId,
  UpiAppMethod,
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

function formatDurationLabel(days: number | null): string {
  if (!days) return 'Forever';
  if (days === 365) return '1 Year (365 Days)';
  if (days === 90) return '3 Months (90 Days)';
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
    return { label: 'Verified & Active', classes: 'bg-emerald-500/20 text-emerald-200' };
  }
  if (status === 'pending_verification' || status === 'created') {
    return { label: 'Pending Verification', classes: 'bg-amber-500/20 text-amber-200' };
  }
  if (status === 'failed') {
    return { label: 'Rejected / Failed', classes: 'bg-rose-500/20 text-rose-200' };
  }
  return { label: status, classes: 'bg-slate-500/20 text-slate-300' };
}

function createOrderReference(planId: ConanPaidPlanId): string {
  const prefix = planId === 'pro_yearly' ? 'PRO' : planId === 'plus_quarterly' ? 'PLQ' : 'PL28';
  const suffix = Date.now().toString(36).toUpperCase().slice(-6);
  return `CONAN${prefix}${suffix}`;
}

function getPlanPsychologyCopy(plan: ConanPlanOption): {
  tierIdentity: string;
  perDayText: string;
  storyLine: string;
  anchorCallout: string | null;
  ctaLabel: string;
  badgeAwardLabel: string;
} {
  const days = Math.max(1, plan.durationDays || 28);
  const perDay = (plan.priceInr / days).toFixed(2);

  if (plan.id === 'plus_quarterly') {
    return {
      tierIdentity: 'Gold Badge · 3-Month Term Pack',
      perDayText: `₹${perDay} / day · 90 Days`,
      storyLine:
        'Cover an entire school term and pre-boards without ever watching the turn counter.',
      anchorCallout: 'Full 90-day coverage with 450 study turns and HD Visual Notes.',
      ctaLabel: `Claim 3-Month Pass — ₹${plan.priceInr}`,
      badgeAwardLabel: 'Verified Gold Badge',
    };
  }
  if (plan.id === 'pro_yearly') {
    return {
      tierIdentity: 'Platinum Badge · Full Board Year',
      perDayText: `₹${perDay} / day · 365 Days`,
      storyLine:
        'For Class 10, 12 & JEE/NEET learners building a full year of unbroken momentum.',
      anchorCallout: 'Deepest 14-turn memory + priority Conan Core reasoning all year.',
      ctaLabel: `Go Platinum for 1 Year — ₹${plan.priceInr}`,
      badgeAwardLabel: 'Verified Platinum Badge',
    };
  }
  return {
    tierIdentity: 'Gold Badge · Exam Sprint',
    perDayText: `₹${perDay} / day`,
    storyLine:
      'Built for unit test weeks, rapid chapter revisions, and HD Visual Revision Notes PNGs.',
    anchorCallout: null,
    ctaLabel: `Start 28-Day Sprint — ₹${plan.priceInr}`,
    badgeAwardLabel: 'Verified Gold Badge',
  };
}

function formatCanonicalBadge(state: CanonicalSubscriptionState): {
  label: string;
  classes: string;
} {
  if (state === 'PRO_ACTIVE') {
    return { label: 'PRO_ACTIVE', classes: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200' };
  }
  if (state === 'TRIAL') {
    return { label: 'TRIAL', classes: 'border-sky-400/35 bg-sky-500/15 text-sky-200' };
  }
  if (state === 'PAYMENT_PENDING') {
    return { label: 'PAYMENT_PENDING', classes: 'border-amber-400/35 bg-amber-500/15 text-amber-200' };
  }
  if (state === 'PRO_EXPIRED') {
    return { label: 'PRO_EXPIRED', classes: 'border-rose-400/35 bg-rose-500/15 text-rose-200' };
  }
  if (state === 'CONFIG_ERROR') {
    return { label: 'PRESERVED (CONFIG CHECK)', classes: 'border-amber-400/45 bg-amber-500/20 text-amber-100' };
  }
  return { label: 'FREE', classes: 'border-white/15 bg-white/[0.06] text-slate-300' };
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
  const [selectedQrPlanId, setSelectedQrPlanId] = useState<ConanPaidPlanId>('plus_monthly');
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('select');
  const [orderRef, setOrderRef] = useState<string>('');
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppMethod>('google_pay_upi');
  const [launchedUpiApp, setLaunchedUpiApp] = useState<string | null>(null);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>('');
  const [showStaticQr, setShowStaticQr] = useState(false);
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
  const [trialConsent, setTrialConsent] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  const checkoutSectionRef = useRef<HTMLDivElement>(null);
  const trackerSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setBannerError('');
    setBannerSuccess('');
    setConfirmCancel(false);
    setQrImageFailed(false);
    setLaunchedUpiApp(null);
    setShowStaticQr(false);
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
    () => config.plans.filter((p) => p.isPaidPlan),
    [config.plans],
  );
  const trialPlan = plansById.get('trial') || FALLBACK_PLANS[1];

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

  const activeUpiPayUri = useMemo(() => {
    if (!selectedQrPaidPlan) return '';
    return buildGooglePayUpiUri(selectedQrPaidPlan, merchantUpiId, orderRef || undefined);
  }, [selectedQrPaidPlan, merchantUpiId, orderRef]);

  const googlePayAppUri = useMemo(() => {
    if (!selectedQrPaidPlan) return '';
    return buildGooglePayAppUri(selectedQrPaidPlan, merchantUpiId, orderRef || undefined);
  }, [selectedQrPaidPlan, merchantUpiId, orderRef]);

  const phonePeAppUri = useMemo(() => {
    if (!selectedQrPaidPlan) return '';
    return buildPhonePeUpiUri(selectedQrPaidPlan, merchantUpiId, orderRef || undefined);
  }, [selectedQrPaidPlan, merchantUpiId, orderRef]);

  useEffect(() => {
    if (!open || checkoutStep !== 'pay' || !activeUpiPayUri) {
      setDynamicQrDataUrl('');
      return;
    }

    let cancelled = false;
    void QRCode.toDataURL(activeUpiPayUri, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#060810',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setDynamicQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDynamicQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [open, checkoutStep, activeUpiPayUri]);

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

  const isTrialExpiringSoon = (() => {
    if (effectivePlanId !== 'trial' || !billingAccount?.trialExpiresAtIso) return false;
    const msLeft = Date.parse(billingAccount.trialExpiresAtIso) - Date.now();
    return msLeft > 0 && msLeft <= 48 * 60 * 60 * 1000;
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
    setShowStaticQr(false);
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

  const projectedStartMs = Date.now();
  const projectedDurationDays = selectedPlanOption?.durationDays || 28;
  const projectedEndMs = projectedStartMs + projectedDurationDays * 24 * 60 * 60 * 1000;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-dashboard-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyAction) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-white/12 bg-[#090c15] p-5 text-slate-100 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-300" aria-hidden="true" />
              <h2
                id="billing-dashboard-title"
                className="font-display text-lg font-semibold text-white sm:text-xl"
              >
                Choose Your Study Advantage
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Not a recurring subscription trap — a one-time study pass built for calmer exam nights,
              HD Visual Revision Notes, and verified Gold or Platinum standing.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onClose}
            aria-label="Close billing dashboard"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Admin View Switcher (Server & Firestore rules independently verify admin on every action) */}
        {isAdminUser && user && (
          <div className="mt-4 flex items-center gap-2 border-b border-white/10 pb-3 text-xs">
            <button
              type="button"
              onClick={() => setActiveView('student')}
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 font-semibold transition-colors ${
                activeView === 'student'
                  ? 'bg-white text-slate-950'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
              }`}
            >
              Student Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 font-semibold transition-colors ${
                activeView === 'admin'
                  ? 'bg-indigo-400 text-slate-950'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
              }`}
            >
              Admin Payment Approvals
            </button>
          </div>
        )}

        {isAdminUser && user && activeView === 'admin' ? (
          <AdminPaymentsPanel adminUser={user} billingHealth={billingHealth} />
        ) : (
        <>
        {/* Status Feedback */}
        {bannerError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{bannerError}</span>
          </div>
        )}
        {bannerSuccess && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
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
                Live Plan &amp; Validity Track
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-lg font-semibold text-white">
                  {activePlan.name}
                </h3>
                <span className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-200">
                  {activePlan.billingLabel}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
                    formatCanonicalBadge(canonicalView.state).classes
                  }`}
                >
                  {formatCanonicalBadge(canonicalView.state).label}
                </span>
              </div>
              {canonicalView.latestRejectedSubmission && canonicalView.state !== 'PRO_ACTIVE' && (
                <p className="mt-1.5 text-[11px] text-rose-200">
                  Last payment (UTR {canonicalView.latestRejectedSubmission.utr}) was rejected:{' '}
                  {canonicalView.latestRejectedSubmission.rejectionReason || 'Verification mismatch.'}
                </p>
              )}
              {canonicalView.hasPendingPayment && (
                <p className="mt-1 text-[11px] text-amber-200">
                  Payment submitted — awaiting verification. Access activates after admin confirmation.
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

          {isTrialExpiringSoon && (
            <p className="mt-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              Your free 7-day trial ends soon ({activeCountdown}). It will revert safely to Free Starter with zero charges unless you choose a plan below.
            </p>
          )}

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

          {/* Daily & Period Quota Trackers */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                  ? 'Step 1: Choose the Pass That Fits Your Exam Goal'
                  : checkoutStep === 'confirm'
                    ? 'Step 2: Review & Confirm Before Paying'
                    : 'Step 3: One-Time Direct UPI Checkout'}
              </h3>
              <p className="text-xs text-slate-400">
                {checkoutStep === 'select'
                  ? 'Every paid pass includes HD Visual Notes-on-Image PNGs, deeper Conan Core steps, and a verified Gold or Platinum badge.'
                  : checkoutStep === 'confirm'
                    ? 'Exact validity dates, daily turn limits, and INR total locked upfront — zero hidden charges or auto-renewals.'
                    : 'Pay directly via Google Pay or PhonePe UPI and enter your 12-digit UTR to track live activation.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
              <Smartphone className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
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

          {/* STEP 1: ETHOS / PATHOS / LOGOS FRAMING + PLAN CARDS */}
          {checkoutStep === 'select' && (
            <>
              <div className="mt-4 grid grid-cols-1 gap-3 border-y border-white/8 py-3.5 text-xs sm:grid-cols-3">
                <div>
                  <p className="font-mono-tabular text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
                    The Math
                  </p>
                  <p className="mt-1 font-medium text-white">Starting at ₹1.64/day on Annual</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                    One-time ₹49 (28 days), ₹149 (3 months), or ₹599 (1 year) — transparent student pricing.
                  </p>
                </div>
                <div>
                  <p className="font-mono-tabular text-[10px] font-semibold tracking-wider text-indigo-300 uppercase">
                    The Experience
                  </p>
                  <p className="mt-1 font-medium text-white">Never stall at 11 PM again</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                    Turn tough chapters into HD Visual Revision PNGs, voice doubts, and board-ready steps.
                  </p>
                </div>
                <div>
                  <p className="font-mono-tabular text-[10px] font-semibold tracking-wider text-amber-200 uppercase">
                    The Guarantee
                  </p>
                  <p className="mt-1 font-medium text-white">Zero auto-debit. Verified UPI.</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                    One-time Google Pay or PhonePe payment — no saved cards, no surprise renewals.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                {paidPlans.map((plan) => {
                  const isCurrent = effectivePlanId === plan.id;
                  const isBestValue = plan.id === 'plus_quarterly';
                  const copy = getPlanPsychologyCopy(plan);

                  return (
                    <div
                      key={plan.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                        isBestValue
                          ? 'border-indigo-400/55 bg-[#12182d] shadow-[0_14px_40px_rgba(79,70,229,0.18)]'
                          : 'border-white/10 bg-[#0d111d]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-indigo-300">
                          <span>{copy.tierIdentity}</span>
                          {isCurrent && <span className="text-emerald-300">Active</span>}
                        </div>
                        <h4 className="mt-1.5 font-display text-base font-semibold text-white">
                          {plan.name}
                        </h4>
                        <div className="mt-2 flex items-baseline gap-2 font-mono-tabular">
                          <span className="font-display text-2xl font-bold text-white">
                            ₹{plan.priceInr}
                          </span>
                          <span className="text-xs font-medium text-emerald-300">
                            {copy.perDayText}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                          One-time · {formatDurationLabel(plan.durationDays)} · {plan.dailyTurnLimit}{' '}
                          turns/day
                        </p>

                        {copy.anchorCallout && (
                          <p className="mt-2.5 border-t border-indigo-300/20 pt-2 text-[11px] font-medium leading-relaxed text-indigo-200">
                            {copy.anchorCallout}
                          </p>
                        )}

                        <p className="mt-2 text-xs leading-relaxed text-slate-300">
                          {copy.storyLine}
                        </p>

                        <ul className="mt-3.5 space-y-2 border-t border-white/8 pt-3.5 text-xs text-slate-300">
                          {plan.highlights.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <Check
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-5">
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => handleSelectPlanForConfirm(plan.id as ConanPaidPlanId)}
                          className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            isBestValue
                              ? 'bg-white text-slate-950 hover:bg-indigo-100'
                              : 'border border-white/18 bg-white/[0.08] text-white hover:bg-white/[0.15]'
                          }`}
                        >
                          <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="whitespace-nowrap">
                            {isCurrent ? 'Currently Active' : copy.ctaLabel}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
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
                    {getPlanPsychologyCopy(selectedPlanOption).badgeAwardLabel} included · Zero
                    auto-renewal or saved mandate.
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <div className="font-display text-3xl font-bold text-white">
                    ₹{selectedPlanOption.priceInr}
                  </div>
                  <div className="text-xs text-indigo-200">
                    for {formatDurationLabel(selectedPlanOption.durationDays)}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Plan Validity</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    {projectedDurationDays} Days
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {formatShortDateIn(projectedStartMs)} → {formatShortDateIn(projectedEndMs)}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Daily Quota</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    {selectedPlanOption.dailyTurnLimit} turns / day
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Up to {selectedPlanOption.dailyCoreTurnLimit} Core deep turns/day
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[10px] text-slate-400 uppercase">Total Period Turns</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    {selectedPlanOption.periodTurnLimit ?? 'Fair-use'} turns
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Image &amp; notes upload included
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
                      {projectedDurationDays} Days Validity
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
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                      GPay
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-950">
                        Pay ₹{selectedPlanOption.priceInr} with Google Pay
                      </p>
                      <p className="text-[11px] text-slate-600">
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
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-xs font-bold text-[#5f259f]">
                      Pe
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        Pay ₹{selectedPlanOption.priceInr} with PhonePe
                      </p>
                      <p className="text-[11px] text-purple-100">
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
                  <strong className="font-mono-tabular">₹{selectedPlanOption.priceInr}</strong>. If you are on a laptop/desktop, scan the amount-locked QR code below with Google Pay or PhonePe, then enter the 12-digit UTR to start tracking.
                </div>
              )}

              {/* Dynamic Amount-Locked QR + UTR Confirmation */}
              <div className="flex flex-col gap-5 border-t border-white/10 pt-4 sm:flex-row sm:items-start">
                <div className="mx-auto w-52 shrink-0 sm:mx-0">
                  <div className="overflow-hidden rounded-2xl border border-white/15 bg-white p-2.5">
                    {!showStaticQr && dynamicQrDataUrl ? (
                      <img
                        src={dynamicQrDataUrl}
                        alt={`Amount-locked ₹${selectedPlanOption.priceInr} UPI QR Code for ${merchantUpiId}`}
                        className="aspect-square w-full rounded-lg object-contain"
                      />
                    ) : !qrImageFailed ? (
                      <img
                        src={googlePayQrSrc}
                        alt={`Google Pay & PhonePe UPI QR Code for CONAN AI (${merchantUpiId})`}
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
                      ₹{selectedPlanOption.priceInr} · {projectedDurationDays} Days
                    </div>
                    <p className="mt-1 text-center text-[10px] font-semibold text-slate-700">
                      Scan via Google Pay or PhonePe
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyUpiId()}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/[0.12]"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                          <span>UPI Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-slate-300" aria-hidden="true" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                    <a
                      href={activeUpiPayUri}
                      className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/[0.1] hover:text-white"
                    >
                      Any UPI
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowStaticQr((prev) => !prev)}
                    className="mt-1.5 w-full text-center text-[10px] text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
                  >
                    {showStaticQr ? 'Use amount-locked ₹ QR' : 'Switch to static merchant QR'}
                  </button>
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
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.replace(/\D+/g, '').slice(0, 12))}
                        placeholder="e.g. 412345678901"
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#090c15] px-3 py-2.5 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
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
                        value={payerUpiInput}
                        onChange={(e) => setPayerUpiInput(e.target.value)}
                        placeholder="e.g. student@okaxis"
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#090c15] px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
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

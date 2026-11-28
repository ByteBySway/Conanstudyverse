import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Loader2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildGooglePayAppUri,
  buildGooglePayUpiUri,
  buildPhonePeUpiUri,
  fetchSecureBillingPlans,
  GOOGLE_PAY_QR_IMAGE_PATH,
  MERCHANT_DISPLAY_NAME,
  MERCHANT_GOOGLE_PAY_UPI_ID,
  toConanPlanOption,
  type ConanPaidPlan,
  type ConanPaidPlanId,
} from '../lib/billing';
import {
  activateFreeTrialOnServer,
  cancelServerSubscription,
  FALLBACK_PLANS,
  fetchBillingConfig,
  submitUpiUtrPayment,
} from '../lib/conanBillingClient';
import {
  createUpiPaymentTransactionRecord,
  subscribeUserTransactions,
  updateConanBillingAccount,
} from '../lib/conanFirestore';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  ConanBillingAccount,
  ConanBillingConfig,
  ConanPaymentTransaction,
  ConanPlanOption,
  PlanTierId,
  UpiAppMethod,
} from '../types/conan';

interface BillingDashboardModalProps {
  open: boolean;
  user: User;
  billingAccount: ConanBillingAccount | null;
  effectivePlanId: PlanTierId;
  onClose: () => void;
}

function formatCountdown(targetIso?: string): string | null {
  if (!targetIso) return null;
  const ms = Date.parse(targetIso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalHours = Math.floor(ms / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h remaining`;
  const mins = Math.max(1, Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60)));
  return `${hours}h ${mins}m remaining`;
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
    return { label: 'Verified', classes: 'bg-emerald-500/20 text-emerald-200' };
  }
  if (status === 'pending_verification' || status === 'created') {
    return { label: 'Pending Verification', classes: 'bg-amber-500/20 text-amber-200' };
  }
  if (status === 'failed') {
    return { label: 'Rejected / Failed', classes: 'bg-rose-500/20 text-rose-200' };
  }
  return { label: status, classes: 'bg-slate-500/20 text-slate-300' };
}

export function BillingDashboardModal({
  open,
  user,
  billingAccount,
  effectivePlanId,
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
    plans: FALLBACK_PLANS,
  });
  const [securePaidPlans, setSecurePaidPlans] = useState<ConanPaidPlan[]>([]);
  const [selectedQrPlanId, setSelectedQrPlanId] = useState<ConanPaidPlanId>('plus_quarterly');
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppMethod>('google_pay_upi');
  const [utrInput, setUtrInput] = useState('');
  const [payerUpiInput, setPayerUpiInput] = useState('');
  const [qrImageFailed, setQrImageFailed] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [merchantUpiId, setMerchantUpiId] = useState(MERCHANT_GOOGLE_PAY_UPI_ID);
  const [googlePayQrSrc, setGooglePayQrSrc] = useState(GOOGLE_PAY_QR_IMAGE_PATH);
  const [transactions, setTransactions] = useState<ConanPaymentTransaction[]>([]);
  const [trialConsent, setTrialConsent] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  useEffect(() => {
    if (!open) return;
    setBannerError('');
    setBannerSuccess('');
    setConfirmCancel(false);
    setQrImageFailed(false);

    const controller = new AbortController();

    void Promise.all([
      fetchSecureBillingPlans({ signal: controller.signal }).catch(() => null),
      fetchBillingConfig().catch(() => null),
    ]).then(([secureCatalog, liveConfig]) => {
      if (controller.signal.aborted) return;

      if (secureCatalog) {
        setSecurePaidPlans(secureCatalog.plans);
        setMerchantUpiId(secureCatalog.merchantUpiId);
        setGooglePayQrSrc(secureCatalog.googlePayQrImagePath);
      }

      if (liveConfig) {
        setMerchantUpiId(liveConfig.merchantUpiId || MERCHANT_GOOGLE_PAY_UPI_ID);
        setGooglePayQrSrc(liveConfig.qrImagePath || GOOGLE_PAY_QR_IMAGE_PATH);
        const mergedPaidOptions =
          liveConfig.plans.filter((p) => p.isPaidPlan).length > 0
            ? liveConfig.plans.filter((p) => p.isPaidPlan)
            : secureCatalog
              ? secureCatalog.plans.map(toConanPlanOption)
              : FALLBACK_PLANS.filter((p) => p.isPaidPlan);

        const basePlans = liveConfig.plans.filter((p) => !p.isPaidPlan);
        setConfig({
          ...liveConfig,
          plans: [...basePlans, ...mergedPaidOptions],
        });
      } else if (secureCatalog) {
        const nonPaid = FALLBACK_PLANS.filter((p) => !p.isPaidPlan);
        setConfig((prev) => ({
          ...prev,
          plans: [...nonPaid, ...secureCatalog.plans.map(toConanPlanOption)],
        }));
      }
    });

    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const unsub = subscribeUserTransactions(
      user.uid,
      setTransactions,
      (err) => setBannerError(formatFirestoreErrorForUi(err, 'Unable to load payment history.')),
    );
    return () => unsub();
  }, [open, user.uid]);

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
  const selectedQrPaidPlan = useMemo(
    () =>
      securePaidPlans.find((p) => p.id === selectedQrPlanId) ||
      securePaidPlans[1] ||
      securePaidPlans[0] ||
      null,
    [securePaidPlans, selectedQrPlanId],
  );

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

  const todayUtcDate = new Date().toISOString().slice(0, 10);
  const dailyUsed =
    billingAccount?.dailyResetDate === todayUtcDate ? (billingAccount?.dailyTurnsUsed ?? 0) : 0;
  const dailyLimit = activePlan.dailyTurnLimit;
  const dailyRemaining = Math.max(0, dailyLimit - dailyUsed);
  const usagePct = Math.min(100, Math.round((dailyUsed / Math.max(1, dailyLimit)) * 100));

  const trialCountdown =
    effectivePlanId === 'trial' ? formatCountdown(billingAccount?.trialExpiresAtIso) : null;
  const paidCountdown =
    activePlan.isPaidPlan ? formatCountdown(billingAccount?.planExpiresAtIso) : null;

  const isTrialExpiringSoon = (() => {
    if (effectivePlanId !== 'trial' || !billingAccount?.trialExpiresAtIso) return false;
    const msLeft = Date.parse(billingAccount.trialExpiresAtIso) - Date.now();
    return msLeft > 0 && msLeft <= 48 * 60 * 60 * 1000;
  })();

  const handleStartTrial = async () => {
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('trial');
    try {
      const res = await activateFreeTrialOnServer({
        consentAccepted: trialConsent,
        clientTrialAlreadyUsed: Boolean(billingAccount?.trialUsed),
      });
      await updateConanBillingAccount(user.uid, {
        planId: 'trial',
        status: 'active',
        trialUsed: true,
        trialConsentAccepted: true,
        trialStartsAtIso: res.startsAtIso,
        trialExpiresAtIso: res.expiresAtIso,
        entitlementToken: res.entitlementToken,
        periodTurnsUsed: 0,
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
        upiApp: selectedUpiApp,
        utrNumber: cleanUtr,
        payerUpiId: payerUpiInput.trim() || undefined,
      });

      await createUpiPaymentTransactionRecord({
        uid: user.uid,
        planId: submitted.planId,
        amountInr: submitted.amountInr,
        upiApp: submitted.upiApp,
        utrNumber: submitted.utrNumber,
        receiptNumber: submitted.receiptNumber,
        upiVpaMasked: submitted.upiVpaMasked || undefined,
      });

      setUtrInput('');
      setPayerUpiInput('');
      setBannerSuccess(submitted.message);
    } catch (err) {
      setBannerError(
        formatFirestoreErrorForUi(err, 'Unable to record your UPI UTR right now. Please try again.'),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelPlan = async () => {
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

  const selectedPlanOption = plansById.get(selectedQrPlanId) || paidPlans[0];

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
              <h2 id="billing-dashboard-title" className="font-display text-lg font-semibold text-white sm:text-xl">
                Plans &amp; UPI Payment
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Direct Google Pay &amp; PhonePe UPI QR checkout. Zero auto-debit or hidden fees.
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

        {/* Current Plan & Usage Summary */}
        <div className="mt-5 rounded-2xl border border-white/10 bg-[#0e1320] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                Active Plan
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-lg font-semibold text-white">
                  {activePlan.name}
                </h3>
                <span className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-200">
                  {activePlan.billingLabel}
                </span>
              </div>
            </div>

            {(trialCountdown || paidCountdown) && (
              <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-slate-200">
                <Clock className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                <span>{trialCountdown || paidCountdown}</span>
              </div>
            )}
          </div>

          {isTrialExpiringSoon && (
            <p className="mt-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              Your free 7-day trial ends soon ({trialCountdown}). It will revert safely to Free Starter with zero charges unless you choose a plan below.
            </p>
          )}

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Today&apos;s AI Study Turns</span>
              <span className="font-mono-tabular">
                {dailyUsed} / {dailyLimit} used ({dailyRemaining} left today)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-indigo-400 transition-all"
                style={{ width: `${usagePct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">{activePlan.fairUseNotice}</p>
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

        {/* Opt-In 7-Day Free Trial */}
        {!billingAccount?.trialUsed && effectivePlanId === 'free' && (
          <div className="mt-5 rounded-2xl border border-indigo-400/30 bg-indigo-500/[0.08] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                  Try Pro Features Free
                </span>
                <h3 className="font-display text-base font-semibold text-white">
                  {trialPlan.name} — ₹0 (No Google Pay / PhonePe Needed)
                </h3>
              </div>
              <span className="rounded-lg border border-indigo-300/30 bg-indigo-500/20 px-2.5 py-1 text-xs font-medium text-indigo-100">
                {trialPlan.dailyTurnLimit} turns/day · 7 Days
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
              className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-indigo-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busyAction === 'trial' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Activate 7-Day Free Trial</span>
            </button>
          </div>
        )}

        {/* Paid Plans Grid */}
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Step 1: Choose Your Plan
              </h3>
              <p className="text-xs text-slate-400">
                One-time transparent INR passes — pay only via Google Pay or PhonePe UPI.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
              <Smartphone className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              Google Pay · PhonePe UPI Only
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {paidPlans.map((plan) => {
              const isCurrent = effectivePlanId === plan.id;
              const isQrSelected = selectedQrPlanId === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                    isQrSelected
                      ? 'border-indigo-400/60 bg-[#121728]'
                      : 'border-white/10 bg-[#0d111d]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-indigo-300">
                      <span>{plan.badge}</span>
                      {isCurrent && <span className="text-emerald-300">Active</span>}
                    </div>
                    <h4 className="mt-1.5 font-display text-base font-semibold text-white">
                      {plan.name}
                    </h4>
                    <div className="mt-2 flex items-baseline gap-1.5 font-mono-tabular">
                      <span className="font-display text-2xl font-bold text-white">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs text-slate-400">
                        / {plan.durationDays === 365 ? '1 Year (365d)' : plan.durationDays === 90 ? '3 Months (90d)' : '1 Month (30d)'}
                      </span>
                    </div>
                    <p className="mt-1 font-mono-tabular text-[11px] text-slate-400">
                      {plan.dailyTurnLimit} turns/day · {plan.dailyCoreTurnLimit} Core/day
                    </p>

                    <ul className="mt-4 space-y-2 text-xs text-slate-300">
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
                      onClick={() => setSelectedQrPlanId(plan.id as ConanPaidPlanId)}
                      className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        isQrSelected
                          ? 'bg-white text-slate-950 hover:bg-indigo-100'
                          : 'border border-white/18 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                      }`}
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="whitespace-nowrap">
                        {isCurrent
                          ? 'Active Plan'
                          : isQrSelected
                            ? `Selected · ₹${plan.priceInr}`
                            : `Select ₹${plan.priceInr} Plan`}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Direct Google Pay & PhonePe QR + UTR Verification Panel */}
          <div className="mt-5 rounded-2xl border border-indigo-400/25 bg-[#0e1320] p-4 sm:p-5">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="mx-auto w-48 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-white p-2.5 sm:mx-0">
                {!qrImageFailed ? (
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
                    <span className="mt-2 text-[11px] font-semibold">Google Pay / PhonePe QR</span>
                    <span className="mt-1 break-all font-mono text-[10px] text-slate-600">
                      {merchantUpiId}
                    </span>
                  </div>
                )}
                <p className="mt-2 text-center text-[10px] font-semibold text-slate-700">
                  Scan with Google Pay or PhonePe
                </p>
              </div>

              <div className="min-w-0 flex-1 space-y-3.5">
                <div>
                  <h4 className="font-display text-sm font-semibold text-white">
                    Step 2: Scan &amp; Pay with Google Pay or PhonePe
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Scan the QR code above using <strong className="text-slate-200">Google Pay</strong> or{' '}
                    <strong className="text-slate-200">PhonePe</strong>, pay exact plan amount, and enter your 12-digit UPI UTR / Reference number below to submit for verification.
                  </p>
                </div>

                {selectedPlanOption && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/[0.08] px-3 py-2 text-xs text-slate-200 font-mono-tabular">
                    <span className="font-semibold text-white">{selectedPlanOption.name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-indigo-200">₹{selectedPlanOption.priceInr} INR</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedPlanOption.dailyTurnLimit} turns/day</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex min-h-[38px] items-center gap-2 rounded-xl border border-white/12 bg-black/35 px-3 py-1.5 text-xs">
                    <span className="text-slate-400">UPI ID:</span>
                    <span className="font-mono-tabular font-medium text-slate-100 select-all">
                      {merchantUpiId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpiId()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.12] whitespace-nowrap shrink-0"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                        <span>Copy UPI ID</span>
                      </>
                    )}
                  </button>
                </div>

                {selectedQrPaidPlan && (
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildGooglePayAppUri(selectedQrPaidPlan, merchantUpiId)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
                    >
                      <span>Pay ₹{selectedQrPaidPlan.priceInr} in Google Pay</span>
                    </a>
                    <a
                      href={buildPhonePeUpiUri(selectedQrPaidPlan, merchantUpiId)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/20 px-3.5 py-2 text-xs font-semibold text-purple-100 transition-colors hover:bg-purple-500/30 whitespace-nowrap shrink-0"
                    >
                      <span>Pay ₹{selectedQrPaidPlan.priceInr} in PhonePe</span>
                    </a>
                    <a
                      href={buildGooglePayUpiUri(selectedQrPaidPlan, merchantUpiId)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1] whitespace-nowrap shrink-0"
                    >
                      <span>Other UPI App</span>
                    </a>
                  </div>
                )}

                {/* Step 3: Submit 12-Digit UTR */}
                <form
                  onSubmit={(e) => void handleSubmitUtr(e)}
                  className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/30 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Step 3: Submit Your 12-Digit UPI UTR Number
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedUpiApp('google_pay_upi')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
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
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          selectedUpiApp === 'phonepe_upi'
                            ? 'bg-purple-400 text-slate-950'
                            : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        PhonePe
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="upi-utr-input" className="block text-[11px] text-slate-400">
                        12-Digit UTR / Transaction Ref *
                      </label>
                      <input
                        id="upi-utr-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.replace(/\D+/g, '').slice(0, 12))}
                        placeholder="e.g. 412345678901"
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#090c15] px-3 py-2 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="upi-payer-input" className="block text-[11px] text-slate-400">
                        Your UPI ID (Optional)
                      </label>
                      <input
                        id="upi-payer-input"
                        type="text"
                        maxLength={80}
                        value={payerUpiInput}
                        onChange={(e) => setPayerUpiInput(e.target.value)}
                        placeholder="e.g. student@okaxis"
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#090c15] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-400">
                      Find the 12-digit UTR inside your Google Pay / PhonePe payment receipt.
                    </p>
                    <button
                      type="submit"
                      disabled={busyAction !== null || utrInput.replace(/\D+/g, '').length !== 12}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      {busyAction === 'submit-utr' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Submit UPI Payment for Verification</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>

        {/* Payment History */}
        <div className="mt-6 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-white">
              Payment &amp; Receipt History
            </h3>
            <span className="text-xs text-slate-400">
              Billing support: <span className="text-slate-200">{config.supportEmail}</span>
            </span>
          </div>

          {transactions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-white/8 bg-black/25 px-4 py-3 text-xs text-slate-400">
              No payments recorded yet. Your Google Pay &amp; PhonePe UPI receipts will appear here.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] text-[11px] text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Receipt / UTR</th>
                    <th className="px-3 py-2.5">Plan</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">App</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-slate-200">
                  {transactions.map((tx) => {
                    const statusBadge = formatTransactionStatus(tx.status);
                    return (
                      <tr key={tx.id}>
                        <td className="px-3 py-2.5 font-mono-tabular text-[11px]">
                          <div>{tx.receiptNumber || tx.id.slice(0, 14)}</div>
                          {tx.upiReferenceId && (
                            <div className="text-[10px] text-slate-400">UTR: {tx.upiReferenceId}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {plansById.get(tx.planId)?.shortName || tx.planId}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular">₹{tx.amountInr}</td>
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
                        <td className="px-3 py-2.5 text-slate-400">
                          {new Date(tx.createdAtIso).toLocaleDateString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

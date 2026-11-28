import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildGooglePayUpiUri,
  fetchSecureBillingPlans,
  GOOGLE_PAY_QR_IMAGE_PATH,
  MERCHANT_GOOGLE_PAY_UPI_ID,
  toConanPlanOption,
  type ConanPaidPlan,
  type ConanPaidPlanId,
} from '../lib/billing';
import {
  activateFreeTrialOnServer,
  cancelServerSubscription,
  createGooglePayOrder,
  FALLBACK_PLANS,
  fetchBillingConfig,
  loadRazorpayCheckoutScript,
  verifyGooglePayPayment,
} from '../lib/conanBillingClient';
import {
  createPaymentTransactionRecord,
  subscribeUserTransactions,
  updateConanBillingAccount,
  updatePaymentTransactionRecord,
} from '../lib/conanFirestore';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  ConanBillingAccount,
  ConanBillingConfig,
  ConanPaymentTransaction,
  ConanPlanOption,
  PlanTierId,
} from '../types/conan';

interface BillingDashboardModalProps {
  open: boolean;
  user: User;
  billingAccount: ConanBillingAccount | null;
  effectivePlanId: PlanTierId;
  onClose: () => void;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckoutInstance;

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

export function BillingDashboardModal({
  open,
  user,
  billingAccount,
  effectivePlanId,
  onClose,
}: BillingDashboardModalProps) {
  const [config, setConfig] = useState<ConanBillingConfig>({
    gatewayConfigured: false,
    keyId: '',
    isTestMode: false,
    currency: 'INR',
    preferredMethod: 'google_pay_upi',
    supportEmail: 'support@conanverse.co.in',
    usdToInrRate: 85.5,
    plans: FALLBACK_PLANS,
  });
  const [securePaidPlans, setSecurePaidPlans] = useState<ConanPaidPlan[]>([]);
  const [selectedQrPlanId, setSelectedQrPlanId] = useState<ConanPaidPlanId>('plus_quarterly');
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
        const mergedPaidOptions =
          secureCatalog && !liveConfig.gatewayConfigured
            ? secureCatalog.plans.map(toConanPlanOption)
            : liveConfig.plans.filter((p) => p.isPaidPlan);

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

  const dailyUsed = billingAccount?.dailyTurnsUsed ?? 0;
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

  const handlePayWithGooglePay = async (
    planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly',
  ) => {
    setBannerError('');
    setBannerSuccess('');
    setBusyAction(planId);

    let createdTxId = '';
    try {
      const order = await createGooglePayOrder(planId);
      const tx = await createPaymentTransactionRecord({
        uid: user.uid,
        planId,
        amountInr: order.amountInr,
        razorpayOrderId: order.orderId,
        paymentMethod: 'google_pay_upi',
      });
      createdTxId = tx.id;

      await loadRazorpayCheckoutScript();
      const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!RazorpayCtor) {
        throw new Error('Google Pay / Razorpay Checkout could not initialize.');
      }

      const rzp = new RazorpayCtor({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'CONAN AI',
        description: `${order.planName} — ₹${order.amountInr}`,
        order_id: order.orderId,
        prefill: {
          name: user.displayName || 'CONAN Student',
          email: user.email || '',
        },
        theme: { color: '#6366f1' },
        config: {
          display: {
            blocks: {
              upi: {
                name: 'Pay via Google Pay / UPI',
                instruments: [
                  {
                    method: 'upi',
                    flows: ['intent', 'qr', 'collect'],
                    apps: ['google_pay', 'phonepe', 'paytm'],
                  },
                ],
              },
            },
            sequence: ['block.upi'],
            preferences: { show_default_blocks: true },
          },
        },
        modal: {
          ondismiss: () => {
            setBusyAction(null);
          },
        },
        handler: async (response: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          try {
            const verified = await verifyGooglePayPayment({
              planId,
              razorpay_order_id: response.razorpay_order_id || order.orderId,
              razorpay_payment_id: response.razorpay_payment_id || '',
              razorpay_signature: response.razorpay_signature || '',
            });

            await updatePaymentTransactionRecord(createdTxId, {
              razorpayPaymentId: verified.paymentId,
              paymentMethod: verified.paymentMethod,
              receiptNumber: verified.receiptNumber,
              upiVpaMasked: verified.upiVpaMasked,
              status: 'verified',
            });

            await updateConanBillingAccount(user.uid, {
              planId: verified.planId,
              status: 'active',
              planStartsAtIso: verified.startsAtIso,
              planExpiresAtIso: verified.expiresAtIso,
              entitlementToken: verified.entitlementToken,
              periodTurnsUsed: 0,
              lastOrderId: verified.orderId,
              lastPaymentId: verified.paymentId,
            });

            setBannerSuccess(
              `${order.planName} activated! Receipt ${verified.receiptNumber} saved to your billing history.`,
            );
          } catch (verifyErr) {
            await updatePaymentTransactionRecord(createdTxId, {
              razorpayPaymentId: response.razorpay_payment_id || '',
              status: 'failed',
            }).catch(() => undefined);
            setBannerError(
              formatFirestoreErrorForUi(verifyErr, 'Payment verification failed.'),
            );
          } finally {
            setBusyAction(null);
          }
        },
      });

      rzp.on('payment.failed', (failure) => {
        void updatePaymentTransactionRecord(createdTxId, { status: 'failed' }).catch(
          () => undefined,
        );
        setBannerError(
          failure.error?.description || 'Google Pay / UPI payment was not completed.',
        );
        setBusyAction(null);
      });

      rzp.open();
    } catch (err) {
      if (createdTxId) {
        await updatePaymentTransactionRecord(createdTxId, { status: 'failed' }).catch(
          () => undefined,
        );
      }
      setBannerError(formatFirestoreErrorForUi(err, 'Unable to start payment checkout.'));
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
                Plans &amp; Billing Dashboard
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Transparent student plans with Google Pay &amp; UPI checkout. Zero hidden charges.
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
                  {trialPlan.name} — ₹0 (No Google Pay / Card Needed)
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
                Upgrade with Google Pay / UPI
              </h3>
              <p className="text-xs text-slate-400">
                One-time transparent INR passes — no hidden fees or silent auto-renewals.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <CreditCard className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              Google Pay · UPI · Cards
            </span>
          </div>

          {!config.gatewayConfigured && (
            <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
              Merchant checkout is awaiting Razorpay API credentials (`RAZORPAY_KEY_ID` &amp; `RAZORPAY_KEY_SECRET`) in server secrets before live or sandbox Google Pay transactions can be processed.
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {paidPlans.map((plan) => {
              const isCurrent = effectivePlanId === plan.id;
              const isHighlighted = plan.id === 'plus_quarterly';
              const isBusy = busyAction === plan.id;
              const isQrSelected = selectedQrPlanId === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                    isHighlighted
                      ? 'border-indigo-400/50 bg-[#121728]'
                      : 'border-white/10 bg-[#0d111d]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-indigo-300">
                      <span>{plan.badge}</span>
                      {isCurrent && (
                        <span className="text-emerald-300">Active</span>
                      )}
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
                    {config.gatewayConfigured ? (
                      <button
                        type="button"
                        disabled={isCurrent || busyAction !== null}
                        onClick={() =>
                          void handlePayWithGooglePay(
                            plan.id as 'plus_monthly' | 'plus_quarterly' | 'pro_yearly',
                          )
                        }
                        className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                          isHighlighted
                            ? 'bg-white text-slate-950 hover:bg-indigo-100'
                            : 'border border-white/18 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                        }`}
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span className="whitespace-nowrap">
                          {isCurrent ? 'Active Plan' : `Pay ₹${plan.priceInr} via Google Pay`}
                        </span>
                      </button>
                    ) : (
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
                              ? `Selected for QR (₹${plan.priceInr})`
                              : `Select ₹${plan.priceInr} Google Pay QR`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Direct Google Pay QR & UPI Panel */}
          <div className="mt-5 flex flex-col gap-5 rounded-2xl border border-white/10 bg-[#0e1320] p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="mx-auto w-44 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-white p-2.5 sm:mx-0">
              {!qrImageFailed ? (
                <img
                  src={googlePayQrSrc}
                  alt={`Google Pay UPI QR Code for CONAN AI (${merchantUpiId})`}
                  referrerPolicy="no-referrer"
                  onError={() => setQrImageFailed(true)}
                  className="aspect-square w-full rounded-lg object-contain"
                />
              ) : (
                <div className="flex aspect-square w-full flex-col items-center justify-center rounded-lg bg-slate-100 p-3 text-center text-slate-800">
                  <QrCode className="h-8 w-8 text-indigo-600" aria-hidden="true" />
                  <span className="mt-2 text-[11px] font-semibold">Google Pay UPI</span>
                  <span className="mt-1 break-all font-mono text-[10px] text-slate-600">
                    {merchantUpiId}
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <h4 className="font-display text-sm font-semibold text-white">
                  Scan &amp; Pay with Google Pay / UPI
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Scan this Google Pay QR from any UPI app or copy the UPI ID below. After payment, share your 12-digit UPI UTR reference and signed-in email with{' '}
                  <span className="text-slate-200">{config.supportEmail}</span> for manual verification if instant Razorpay checkout is not active.
                </p>
              </div>

              {selectedQrPaidPlan && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono-tabular">
                  <span className="font-semibold text-white">{selectedQrPaidPlan.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>₹{selectedQrPaidPlan.priceInr} INR</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedQrPaidPlan.duration.label}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedQrPaidPlan.dailyQuota.totalTurnsPerDay} turns/day</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex min-h-[40px] items-center gap-2 rounded-xl border border-white/12 bg-black/35 px-3 py-1.5 text-xs">
                  <span className="text-slate-400">UPI ID:</span>
                  <span className="font-mono-tabular font-medium text-slate-100 select-all">
                    {merchantUpiId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyUpiId()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.12] whitespace-nowrap shrink-0"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                      <span>Copied UPI ID</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                      <span>Copy UPI ID</span>
                    </>
                  )}
                </button>
                {selectedQrPaidPlan && (
                  <a
                    href={buildGooglePayUpiUri(selectedQrPaidPlan)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-300 whitespace-nowrap shrink-0"
                  >
                    <span>Open UPI App (₹{selectedQrPaidPlan.priceInr})</span>
                  </a>
                )}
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
              No payments recorded yet. Verified Google Pay &amp; UPI receipts will appear here.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] text-[11px] text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Receipt</th>
                    <th className="px-3 py-2.5">Plan</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">Method</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-slate-200">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2.5 font-mono-tabular text-[11px]">
                        {tx.receiptNumber || tx.razorpayOrderId.slice(0, 14)}
                      </td>
                      <td className="px-3 py-2.5">{plansById.get(tx.planId)?.shortName || tx.planId}</td>
                      <td className="px-3 py-2.5 font-mono-tabular">₹{tx.amountInr}</td>
                      <td className="px-3 py-2.5">
                        {tx.paymentMethod === 'google_pay_upi' ? 'Google Pay / UPI' : tx.paymentMethod}
                        {tx.upiVpaMasked ? ` (${tx.upiVpaMasked})` : ''}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            tx.status === 'verified'
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : tx.status === 'failed'
                                ? 'bg-rose-500/20 text-rose-200'
                                : 'bg-slate-500/20 text-slate-300'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-400">
                        {new Date(tx.createdAtIso).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

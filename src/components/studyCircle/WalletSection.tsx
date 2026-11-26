import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  IndianRupee,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  createStarsOrderApi,
  fetchWalletSummaryApi,
  submitDirectUpiUtrApi,
} from '../../lib/studyCircleEconomyApi';
import {
  DIRECT_UPI_MERCHANT,
  STARS_PACKS,
  buildDirectUpiDeepLink,
  type PaymentOrderRecord,
  type StudentEconomyAccount,
  type UpiAppChoice,
  type WalletSummary,
} from '../../types/studyCircle';

interface WalletSectionProps {
  isSignedIn: boolean;
  emailVerified: boolean;
  economyAccount: StudentEconomyAccount | null;
  wallet: WalletSummary | null;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onRequireAuth: () => void;
  onNavigateCreatorDashboard: () => void;
}

const UPI_OPTIONS: Array<{
  id: UpiAppChoice;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'direct_qr',
    label: 'Google Pay QR (0% Fee)',
    subtitle: 'Scan QR (Laptop) or UPI App (Mobile)',
  },
  { id: 'gpay', label: 'Google Pay (UPI)', subtitle: 'Pay via GPay UPI / QR' },
  { id: 'phonepe', label: 'PhonePe (UPI)', subtitle: 'Pay via PhonePe UPI' },
  { id: 'upi_intent', label: 'Any UPI App', subtitle: 'BHIM, Paytm, Cred UPI' },
];

export const WalletSection: React.FC<WalletSectionProps> = ({
  isSignedIn,
  emailVerified,
  wallet,
  onWalletUpdated,
  onRequireAuth,
  onNavigateCreatorDashboard,
}) => {
  const [selectedPackId, setSelectedPackId] = useState<string>(STARS_PACKS[2].id);
  const [preferredApp, setPreferredApp] = useState<UpiAppChoice>('direct_qr');
  const [refreshing, setRefreshing] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [activeDirectOrder, setActiveDirectOrder] = useState<PaymentOrderRecord | null>(null);
  const [orderNotice, setOrderNotice] = useState<{
    order: PaymentOrderRecord;
    checkoutReady: boolean;
    message: string;
  } | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [utrFeedback, setUtrFeedback] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRefresh = useCallback(async () => {
    if (!isSignedIn) return;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const next = await fetchWalletSummaryApi();
      onWalletUpdated(next);
      setActiveDirectOrder((prev) => {
        if (!prev) return null;
        const matched = next.orders.find((o) => o.orderId === prev.orderId);
        return matched || prev;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refresh wallet.');
    } finally {
      setRefreshing(false);
    }
  }, [isSignedIn, onWalletUpdated]);

  useEffect(() => {
    if (isSignedIn && !wallet) {
      void handleRefresh();
    }
  }, [isSignedIn, wallet, handleRefresh]);

  const handleCreateOrder = async () => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    setCreatingOrder(true);
    setErrorMsg(null);
    setOrderNotice(null);
    setUtrFeedback(null);
    try {
      const res = await createStarsOrderApi({
        packId: selectedPackId,
        preferredApp,
      });
      setOrderNotice({
        order: res.order,
        checkoutReady: res.checkoutReady,
        message: res.message,
      });
      if (res.order.provider === 'direct_upi_qr') {
        setActiveDirectOrder(res.order);
        setUtrInput(res.order.submittedUtr || '');
      } else {
        setActiveDirectOrder(null);
      }
      const updated = await fetchWalletSummaryApi();
      onWalletUpdated(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initiate UPI checkout order.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(DIRECT_UPI_MERCHANT.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDirectOrder) return;
    const cleaned = utrInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{10,32}$/.test(cleaned)) {
      setErrorMsg('Enter a valid 10-to-32 character UPI Reference / UTR ID (e.g., 432819048215).');
      return;
    }
    setSubmittingUtr(true);
    setErrorMsg(null);
    setUtrFeedback(null);
    try {
      const res = await submitDirectUpiUtrApi(activeDirectOrder.orderId, cleaned);
      setActiveDirectOrder(res.order);
      setUtrFeedback(
        `UTR ${res.order.submittedUtr} submitted for verification. Stars will credit after admin approval.`,
      );
      const updated = await fetchWalletSummaryApi();
      onWalletUpdated(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit UTR.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
          <Wallet className="h-6 w-6" />
        </div>
        <h1 className="mt-3 text-xl font-bold text-zinc-900">StudyVerse Stars Wallet</h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600">
          Sign in to view your Purchased Stars, Earned Creator Stars, Approved INR Rewards, and
          UPI QR checkout history.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 min-h-[44px] rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
        >
          Sign In to Open Wallet
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Wallet Header */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
              StudyVerse Economy Ledger
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-zinc-900">
              Stars Wallet &amp; UPI Checkout
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Purchased Stars and Earned Creator Rewards are tracked in separate auditable buckets.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onNavigateCreatorDashboard}
              className="min-h-[40px] rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
            >
              Creator Payouts
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        {/* Separated Balances */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
              <span>Total Spendable Stars</span>
              <Sparkles className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-zinc-900 tabular-nums">
              {(wallet?.totalStars ?? 0).toLocaleString('en-IN')} ★
            </p>
            <p className="mt-1 text-[11px] text-amber-900/75">
              For peer notes, guilds &amp; customisation
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-600">
              <span>Purchased Stars</span>
              <CreditCard className="h-4 w-4 text-violet-700" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-zinc-900 tabular-nums">
              {(wallet?.purchasedStars ?? 0).toLocaleString('en-IN')} ★
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Non-withdrawable UPI top-ups</p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-600">
              <span>Earned Stars</span>
              <Coins className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-zinc-900 tabular-nums">
              {(wallet?.earnedStars ?? 0).toLocaleString('en-IN')} ★
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">From peer resources unlocked</p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
              <span>Approved Creator Rewards</span>
              <IndianRupee className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-zinc-900 tabular-nums">
              ₹{(wallet?.rewardBalanceInr ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-1 text-[11px] text-emerald-800/80">
              Pending payout: ₹{(wallet?.pendingEarningsInr ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* Buy Stars via Free Direct Google Pay QR / UPI */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              Buy StudyVerse Stars (0% Fee UPI QR &amp; App Checkout)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              10 Stars = ₹1. Scan QR on laptop or launch Google Pay / PhonePe on mobile, then submit your 12-digit UTR for verification.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Server &amp; UTR Verified
          </span>
        </div>

        {!emailVerified && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Verify your email address first before initiating a Stars purchase order.
            </span>
          </div>
        )}

        {/* 6 Stars Packs */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {STARS_PACKS.map((pack) => {
            const active = selectedPackId === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => setSelectedPackId(pack.id)}
                className={`relative rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-violet-700 bg-violet-50/70 ring-1 ring-violet-700'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                }`}
              >
                {pack.popular && (
                  <span className="mb-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    Popular
                  </span>
                )}
                <p className="text-sm font-bold text-zinc-900 tabular-nums">
                  {pack.starsAmount.toLocaleString('en-IN')} ★
                </p>
                <p className="mt-0.5 text-xs font-semibold text-violet-700 tabular-nums">
                  ₹{pack.inrAmount} INR
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">{pack.label}</p>
              </button>
            );
          })}
        </div>

        {/* UPI Payment Option Selector */}
        <div className="mt-4">
          <p className="text-xs font-semibold text-zinc-700">Choose UPI Payment Method</p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {UPI_OPTIONS.map((opt) => {
              const active = preferredApp === opt.id;
              const isQr = opt.id === 'direct_qr';
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreferredApp(opt.id)}
                  className={`flex min-h-[52px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-violet-700 bg-violet-50/70 text-zinc-900'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  {isQr ? (
                    <QrCode
                      className={`h-4 w-4 shrink-0 ${active ? 'text-violet-700' : 'text-zinc-400'}`}
                    />
                  ) : (
                    <Smartphone
                      className={`h-4 w-4 shrink-0 ${active ? 'text-violet-700' : 'text-zinc-400'}`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{opt.label}</p>
                    <p className="truncate text-[11px] text-zinc-500">{opt.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        {orderNotice && orderNotice.order.provider !== 'direct_upi_qr' && (
          <div
            className={`mt-4 rounded-xl border p-3.5 text-xs leading-relaxed ${
              orderNotice.checkoutReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {orderNotice.checkoutReady ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              )}
              <div className="space-y-1">
                <p className="font-bold">
                  Order {orderNotice.order.orderId} ({orderNotice.order.starsAmount} ★ · ₹
                  {orderNotice.order.inrAmount})
                </p>
                <p>{orderNotice.message}</p>
                <p className="text-[11px] opacity-80">
                  Provider: {orderNotice.order.provider.toUpperCase()} · Status:{' '}
                  {orderNotice.order.status}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Responsive Laptop QR + Mobile Deep-Link Checkout Panel */}
        {activeDirectOrder && activeDirectOrder.status !== 'paid_verified' && (
          <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/40 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-200/70 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                  0% Fee Direct Google Pay / UPI Checkout
                </p>
                <h3 className="text-sm font-bold text-zinc-900">
                  Pay ₹{activeDirectOrder.inrAmount} for{' '}
                  {activeDirectOrder.starsAmount.toLocaleString('en-IN')} ★
                </h3>
                <p className="text-[11px] text-zinc-600">
                  Order ID: <span className="font-mono font-semibold">{activeDirectOrder.orderId}</span> ·
                  Status: <span className="font-semibold capitalize">{activeDirectOrder.status.replace('_', ' ')}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDirectOrder(null)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-50"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Left Column: Laptop Scannable QR Card */}
              <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-white p-4 text-center shadow-xs">
                <span className="mb-2 inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                  <QrCode className="h-3 w-3 text-violet-700" />
                  Scan with any UPI app (Laptop / Desktop)
                </span>
                <p className="mb-2 text-sm font-extrabold tracking-tight text-violet-800">
                  {DIRECT_UPI_MERCHANT.payeeName} Official UPI
                </p>
                <img
                  src={DIRECT_UPI_MERCHANT.qrImagePath}
                  alt={`${DIRECT_UPI_MERCHANT.payeeName} Google Pay UPI QR Code`}
                  className="h-52 w-52 rounded-xl border border-zinc-200 bg-white object-contain p-1.5"
                />
                <p className="mt-2 text-xs font-bold text-zinc-900">
                  Pay to: {DIRECT_UPI_MERCHANT.payeeName}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                  <code className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-800">
                    {DIRECT_UPI_MERCHANT.upiId}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpi()}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy UPI ID</span>
                      </>
                    )}
                  </button>
                </div>
                <a
                  href={DIRECT_UPI_MERCHANT.qrImagePath}
                  download="StudyVerse_UPI_QR.png"
                  className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 hover:text-violet-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download QR Image</span>
                </a>
              </div>

              {/* Right Column: Mobile UPI Deep Link + 12-Digit UTR Submission */}
              <div className="flex flex-col justify-between space-y-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-800">
                    <Smartphone className="h-3 w-3" />
                    On Mobile Phone? Tap to Pay Directly
                  </span>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-600">
                    Tap the button below on Android or iPhone to launch Google Pay, PhonePe, Paytm, or BHIM pre-filled with{' '}
                    <strong className="text-zinc-900">₹{activeDirectOrder.inrAmount}</strong>.
                  </p>
                  <a
                    href={buildDirectUpiDeepLink(
                      activeDirectOrder.inrAmount,
                      activeDirectOrder.orderId,
                    )}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>
                      Open Google Pay / PhonePe / UPI (₹{activeDirectOrder.inrAmount})
                    </span>
                  </a>
                </div>

                <form onSubmit={(e) => void handleSubmitUtr(e)} className="border-t border-zinc-100 pt-3">
                  <label
                    htmlFor="utr-reference-input"
                    className="block text-xs font-bold text-zinc-900"
                  >
                    Step 2: Enter 12-Digit UTR / UPI Reference ID
                  </label>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Found on your Google Pay / PhonePe payment receipt after paying ₹
                    {activeDirectOrder.inrAmount}.
                  </p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="utr-reference-input"
                      type="text"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="e.g. 432819048215"
                      maxLength={32}
                      className="min-h-[42px] flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs uppercase text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submittingUtr}
                      className="min-h-[42px] rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                    >
                      {submittingUtr ? 'Submitting...' : 'Submit UTR'}
                    </button>
                  </div>
                  {activeDirectOrder.rejectionReason && (
                    <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                      Previous verification note: {activeDirectOrder.rejectionReason}
                    </p>
                  )}
                  {utrFeedback && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{utrFeedback}</span>
                    </p>
                  )}
                </form>
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
          <p className="text-[11px] text-zinc-500">
            Gateway status:{' '}
            {wallet?.gatewayConfigured.razorpay || wallet?.gatewayConfigured.phonepe
              ? 'Live merchant gateway & Direct Google Pay QR active (0% fee option available)'
              : 'Direct Google Pay / UPI QR active (0% fee · Laptop QR scan & Mobile UPI deep-link)'}
          </p>
          <button
            type="button"
            disabled={creatingOrder || !emailVerified}
            onClick={() => void handleCreateOrder()}
            className="min-h-[44px] rounded-xl bg-violet-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creatingOrder ? 'Creating Secure UPI Order...' : 'Proceed to UPI Checkout'}
          </button>
        </div>
      </div>

      {/* Transaction History */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-zinc-900">Stars &amp; Reward Transaction History</h2>
        {!wallet || wallet.transactions.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">No wallet transactions recorded yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-zinc-100">
            {wallet.transactions.slice(0, 25).map((tx) => {
              const isCredit = tx.delta >= 0;
              return (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-900">{tx.description}</p>
                      <p className="text-[11px] text-zinc-500">
                        {tx.balanceBucket} · {new Date(tx.createdAtIso).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-bold tabular-nums ${
                      isCredit ? 'text-emerald-700' : 'text-zinc-900'
                    }`}
                  >
                    {isCredit ? '+' : ''}
                    {tx.delta} {tx.currency === 'inr' ? '₹' : '★'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* UPI Purchase Orders */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-zinc-900">UPI Purchase Order History</h2>
        {!wallet || wallet.orders.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">No Stars purchase orders created yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {wallet.orders.slice(0, 20).map((ord) => {
              const canResumeQr =
                ord.provider === 'direct_upi_qr' &&
                (ord.status === 'created' ||
                  ord.status === 'pending_verification' ||
                  ord.status === 'failed');
              return (
                <div
                  key={ord.orderId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-zinc-900">
                      {ord.starsAmount.toLocaleString('en-IN')} ★ (₹{ord.inrAmount}) ·{' '}
                      {ord.preferredApp.toUpperCase()}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {ord.orderId} · {new Date(ord.createdAtIso).toLocaleString('en-IN')}
                      {ord.submittedUtr ? ` · UTR: ${ord.submittedUtr}` : ''}
                    </p>
                    {ord.rejectionReason && (
                      <p className="text-[11px] text-rose-600">Note: {ord.rejectionReason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {canResumeQr && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDirectOrder(ord);
                          setUtrInput(ord.submittedUtr || '');
                          setUtrFeedback(null);
                          setErrorMsg(null);
                        }}
                        className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100"
                      >
                        {ord.submittedUtr ? 'Update UTR' : 'Pay / Submit UTR'}
                      </button>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        ord.status === 'paid_verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : ord.status === 'failed' || ord.status === 'refunded'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

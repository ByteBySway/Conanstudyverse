import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Coins,
  Eye,
  Heart,
  IndianRupee,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Upload,
} from 'lucide-react';
import {
  createPayoutRequestApi,
  fetchCreatorDashboardApi,
  promoteNoteApi,
} from '../../lib/studyCircleEconomyApi';
import {
  ECONOMY_PRICING,
  type CreatorDashboardStats,
  type StudentEconomyAccount,
  type WalletSummary,
} from '../../types/studyCircle';

interface CreatorDashboardSectionProps {
  isSignedIn: boolean;
  emailVerified: boolean;
  economyAccount: StudentEconomyAccount | null;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onRequireAuth: () => void;
  onOpenMarketplace: () => void;
}

export const CreatorDashboardSection: React.FC<CreatorDashboardSectionProps> = ({
  isSignedIn,
  emailVerified,
  economyAccount,
  onWalletUpdated,
  onRequireAuth,
  onOpenMarketplace,
}) => {
  const [dashboard, setDashboard] = useState<CreatorDashboardStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  // Payout Request Form
  const [amountInr, setAmountInr] = useState('20');
  const [method, setMethod] = useState<'upi' | 'bank_transfer'>('upi');
  const [destination, setDestination] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelation, setGuardianRelation] = useState('Parent');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const isMinor = economyAccount?.ageCategory !== 'adult_18_plus';

  const loadDashboard = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchCreatorDashboardApi();
      setDashboard(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Creator Dashboard.');
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handlePromote = async (noteId: string) => {
    setPromotingId(noteId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await promoteNoteApi(noteId);
      onWalletUpdated(res.wallet);
      setSuccessMsg('Note promoted for 7 days in its class/subject category (50 Stars).');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not promote note.');
    } finally {
      setPromotingId(null);
    }
  };

  const handlePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingPayout) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedAmount = Math.round(Number(amountInr));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 20) {
      setErrorMsg('Minimum creator reward withdrawal is ₹20.');
      return;
    }
    if (!destination.trim() || destination.trim().length < 5) {
      setErrorMsg(
        method === 'upi'
          ? 'Enter a valid UPI ID (e.g. name@okaxis).'
          : 'Enter valid Bank Account Number + IFSC details.',
      );
      return;
    }
    if (isMinor && (!guardianName.trim() || !guardianConsent)) {
      setErrorMsg(
        'Creators under 18 require Parent/Guardian full name and verifiable payout consent.',
      );
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await createPayoutRequestApi({
        amountInr: parsedAmount,
        method,
        destination: destination.trim(),
        guardianName: isMinor ? guardianName.trim() : undefined,
        guardianRelation: isMinor ? guardianRelation.trim() : undefined,
        guardianConsentConfirmed: isMinor ? guardianConsent : true,
      });
      onWalletUpdated(res.wallet);
      setDestination('');
      setGuardianConsent(false);
      setSuccessMsg(
        `Payout request submitted (${res.payout.maskedDestination}) — awaiting Admin review.`,
      );
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit payout request.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Award className="h-6 w-6" />
        </div>
        <h1 className="mt-3 text-xl font-bold text-zinc-900">Creator Dashboard</h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600">
          Sign in to track your uploaded notes analytics, Stars earnings, Weekly Top 10 ranking,
          and creator reward withdrawals.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 min-h-[44px] rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
        >
          Sign In to Creator Studio
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
              Study Circle Creator Studio · {dashboard?.classLevel || economyAccount?.classLevel || 'Class 10'}
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-zinc-900">
              Creator Performance &amp; Payouts
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Top 10 creators per Class World earn ₹{ECONOMY_PRICING.weeklyCreatorRewardInr}/week
              after Admin verification. Purchased Stars are never cash-withdrawable.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Notes</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadDashboard()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Stat Grid */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
              <Eye className="h-3.5 w-3.5 text-violet-700" /> Views &amp; Notes
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-900 tabular-nums">
              {dashboard?.totalViews ?? 0}
            </p>
            <p className="text-[11px] text-zinc-500">{dashboard?.uploadedNotesCount ?? 0} notes</p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
              <Heart className="h-3.5 w-3.5 text-rose-600" /> Likes &amp; Helpful
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-900 tabular-nums">
              {dashboard?.totalLikes ?? 0}{' '}
              <span className="text-xs font-medium text-zinc-500">
                / {dashboard?.totalHelpfulRatings ?? 0} ★
              </span>
            </p>
            <p className="text-[11px] text-zinc-500">
              {dashboard?.totalPurchases ?? 0} paid unlocks
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
              <Coins className="h-3.5 w-3.5 text-amber-600" /> Earned Stars
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-900 tabular-nums">
              {(dashboard?.earnedStars ?? 0).toLocaleString('en-IN')} ★
            </p>
            <p className="text-[11px] text-amber-900/75">
              Purchased: {(dashboard?.purchasedStars ?? 0).toLocaleString('en-IN')} ★
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
              <IndianRupee className="h-3.5 w-3.5 text-emerald-700" /> Approved Rewards
            </p>
            <p className="mt-1 text-xl font-bold text-zinc-900 tabular-nums">
              ₹{dashboard?.approvedRewardsInr ?? 0}
            </p>
            <p className="text-[11px] text-emerald-800/80">
              Weekly rank:{' '}
              {dashboard?.currentWeeklyRank
                ? `#${dashboard.currentWeeklyRank} (${dashboard.currentWeeklyScore}/100)`
                : 'Unranked'}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Published Notes & Promotion */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Your Marketplace Notes</h2>
            <p className="text-xs text-zinc-500">
              Promote any approved note for 7 days ({ECONOMY_PRICING.promoteNote7DaysStars} Stars).
              Promoted notes display a transparent badge and do not override quality moderation.
            </p>
          </div>
          {(dashboard?.creatorOfTheWeekCount ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Creator of the Week ×{dashboard?.creatorOfTheWeekCount}
            </span>
          )}
        </div>

        {!dashboard || dashboard.notes.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500">
            You haven&apos;t uploaded any notes to the Marketplace yet. Click &ldquo;Upload Notes&rdquo;
            above to publish your first chapter sheet!
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {dashboard.notes.map((note) => (
              <div
                key={note.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-zinc-900">{note.title}</span>
                    {note.isPromotedNow && (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800">
                        Promoted
                      </span>
                    )}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        note.moderationStatus === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : note.moderationStatus === 'pending_approval'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {note.moderationStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {note.classLevel} · {note.subject} ·{' '}
                    {note.pricingType === 'premium' ? `${note.priceStars} ★` : 'Free'} ·{' '}
                    {note.viewsCount} views · {note.likesCount} likes ·{' '}
                    <span className="inline-flex items-center gap-0.5">
                      <ThumbsUp className="h-3 w-3" /> {note.helpfulCount}
                    </span>{' '}
                    · {note.starsEarnedByCreator} ★ earned
                  </p>
                </div>

                <button
                  type="button"
                  disabled={
                    promotingId === note.id ||
                    note.isPromotedNow ||
                    note.moderationStatus !== 'approved'
                  }
                  onClick={() => void handlePromote(note.id)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  <span>
                    {note.isPromotedNow
                      ? 'Active Promo'
                      : promotingId === note.id
                        ? 'Boosting...'
                        : `Promote (${ECONOMY_PRICING.promoteNote7DaysStars} ★)`}
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Minor-Compliant Creator Reward Withdrawal */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              Request Creator Reward Payout (INR)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Withdraw strictly from Approved Weekly Rewards (min ₹20). Purchased Stars cannot be
              withdrawn as cash.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
            <ShieldCheck className="h-3.5 w-3.5 text-violet-700" />
            Admin Audited
          </span>
        </div>

        {!emailVerified && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Email verification is required before requesting creator payouts.</span>
          </div>
        )}

        <form onSubmit={handlePayoutSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Withdrawal Amount (₹ INR)
              </label>
              <input
                type="number"
                min={20}
                max={Math.max(20, dashboard?.approvedRewardsInr ?? 20)}
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Payout Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'upi' | 'bank_transfer')}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              >
                <option value="upi">UPI ID (Masked Storage)</option>
                <option value="bank_transfer">Bank Account (Masked Storage)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                {method === 'upi' ? 'UPI ID' : 'Bank Account + IFSC'}
              </label>
              <input
                type="text"
                maxLength={80}
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={
                  method === 'upi' ? 'parentname@okaxis' : 'Acct ending XXXX · IFSC'
                }
                className="mt-1 min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {isMinor && (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
              <p className="text-xs font-bold text-amber-900">
                Under-18 Creator Guardian Consent Required
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={80}
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="Parent / Guardian Full Name"
                  className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-xs text-zinc-900 focus:border-violet-600 focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={40}
                  value={guardianRelation}
                  onChange={(e) => setGuardianRelation(e.target.value)}
                  placeholder="Relationship (Mother / Father / Guardian)"
                  className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-xs text-zinc-900 focus:border-violet-600 focus:outline-none"
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-amber-950">
                <input
                  type="checkbox"
                  checked={guardianConsent}
                  onChange={(e) => setGuardianConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-violet-700"
                />
                <span>
                  I confirm my Parent/Guardian approves this creator reward payout to their
                  verified UPI/bank account.
                </span>
              </label>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                submittingPayout ||
                !emailVerified ||
                (dashboard?.approvedRewardsInr ?? 0) < 20
              }
              className="min-h-[44px] rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submittingPayout ? 'Submitting Payout Request...' : 'Submit Payout Request'}
            </button>
          </div>
        </form>

        {/* Payout History */}
        {dashboard && dashboard.payouts.length > 0 && (
          <div className="mt-5 border-t border-zinc-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Payout Request History
            </h3>
            <div className="mt-2.5 space-y-2">
              {dashboard.payouts.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-zinc-900">
                      ₹{p.amountInr} · {p.method.toUpperCase()} ({p.maskedDestination})
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {new Date(p.createdAtIso).toLocaleString('en-IN')}
                      {p.transactionReference ? ` · Ref: ${p.transactionReference}` : ''}
                      {p.adminNote ? ` · Note: ${p.adminNote}` : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      p.status === 'paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : p.status === 'approved'
                          ? 'bg-violet-100 text-violet-800'
                          : p.status === 'rejected' || p.status === 'disputed'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

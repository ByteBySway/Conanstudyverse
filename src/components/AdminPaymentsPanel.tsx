import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  getCountFromServer,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import {
  approveUpiPaymentAsAdmin,
  rejectUpiPaymentAsAdmin,
  type BillingHealthResponse,
} from '../lib/conanBillingClient';
import {
  approvePaymentSubmissionAtomic,
  getUserSubscriptionRecord,
  rejectPaymentSubmissionAtomic,
  subscribeAllPaymentSubmissionsAdmin,
} from '../lib/subscriptionFirestore';
import { db, formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type { PersistentPaymentSubmission } from '../types/conan';

interface AdminPaymentsPanelProps {
  adminUser: User;
  billingHealth: BillingHealthResponse | null;
}

interface AdminUserCounts {
  totalUsers: number | null;
  activePaidPasses: number | null;
  studentHubProfiles: number | null;
  fetchedAtIso: string;
}

const DEFAULT_REJECT_REASON = 'UTR not found in GPay / PhonePe statement';

function formatMethod(method: string): string {
  return method === 'phonepe_upi' ? 'PhonePe' : 'Google Pay';
}

function formatDateIn(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminPaymentsPanel({ adminUser, billingHealth }: AdminPaymentsPanelProps) {
  const [counts, setCounts] = useState<AdminUserCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Temporary Pending Payments (until Razorpay UPI-only auto-activation keys are added)
  const [submissions, setSubmissions] = useState<PersistentPaymentSubmission[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmedMap, setConfirmedMap] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rejectDraftId, setRejectDraftId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState(DEFAULT_REJECT_REASON);

  const loadCounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersResult, activePassesResult, hubProfilesResult] = await Promise.allSettled([
        getCountFromServer(collection(db, 'conan_profiles')),
        getCountFromServer(
          query(collection(db, 'conan_billing_accounts'), where('status', '==', 'active')),
        ),
        getCountFromServer(collection(db, 'conan_student_hub')),
      ]);

      const totalUsers =
        usersResult.status === 'fulfilled' ? usersResult.value.data().count : null;
      const activePaidPasses =
        activePassesResult.status === 'fulfilled' ? activePassesResult.value.data().count : null;
      const studentHubProfiles =
        hubProfilesResult.status === 'fulfilled' ? hubProfilesResult.value.data().count : null;

      if (totalUsers === null && activePaidPasses === null && hubProfilesResult.status === 'rejected') {
        const firstRejected =
          usersResult.status === 'rejected'
            ? usersResult.reason
            : activePassesResult.status === 'rejected'
              ? activePassesResult.reason
              : hubProfilesResult.reason;
        throw firstRejected;
      }

      setCounts({
        totalUsers,
        activePaidPasses,
        studentHubProfiles,
        fetchedAtIso: new Date().toISOString(),
      });
    } catch (err) {
      setError(formatFirestoreErrorForUi(err, 'Unable to load total user count right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    const unsub = subscribeAllPaymentSubmissionsAdmin(
      setSubmissions,
      (err) => setActionError(formatFirestoreErrorForUi(err, 'Could not load pending payments.')),
    );
    return () => unsub();
  }, []);

  const pendingSubmissions = useMemo(
    () =>
      submissions
        .filter((s) => s.status === 'pending')
        .sort((a, b) => (Date.parse(b.submittedAtIso) || 0) - (Date.parse(a.submittedAtIso) || 0)),
    [submissions],
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      setActionError(`Copy manually: ${text}`);
    }
  };

  const handleApprove = async (sub: PersistentPaymentSubmission) => {
    if (!confirmedMap[sub.submissionId]) {
      setActionError('Confirm you received this exact amount in your GPay / PhonePe app first.');
      return;
    }
    setActionError('');
    setActionSuccess('');
    setBusyId(sub.submissionId);
    try {
      const existingSub = await getUserSubscriptionRecord(sub.uid);
      const serverRes = await approveUpiPaymentAsAdmin({
        targetUserId: sub.uid,
        planId: sub.planId,
        submissionId: sub.submissionId,
        utrNumber: sub.utr,
        receiptNumber: sub.receiptNumber,
        existingPlanId: existingSub?.status === 'PRO_ACTIVE' ? existingSub.planId : undefined,
        existingExpiresAtIso:
          existingSub?.status === 'PRO_ACTIVE' ? existingSub.expiresAtIso : undefined,
      });

      await approvePaymentSubmissionAtomic({
        submission: sub,
        adminUid: adminUser.uid,
        adminEmail: (adminUser.email || '').toLowerCase(),
        entitlementToken: serverRes.entitlementToken,
        planName: serverRes.planName,
        durationDays: serverRes.durationDays,
        amountInr: serverRes.amountInr,
        startsAtIso: serverRes.startsAtIso,
        expiresAtIso: serverRes.expiresAtIso,
        reviewedAtIso: serverRes.reviewedAtIso,
        extendedFromExisting: serverRes.extendedFromExisting,
      });

      setConfirmedMap((prev) => ({ ...prev, [sub.submissionId]: false }));
      setActionSuccess(
        `Approved UTR ${sub.utr} — ${serverRes.planName} is now active for ${sub.displayName || sub.email || sub.uid}.`,
      );
      void loadCounts();
    } catch (err) {
      setActionError(formatFirestoreErrorForUi(err, 'Could not approve this payment.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (sub: PersistentPaymentSubmission) => {
    const cleanReason = rejectReason.trim() || DEFAULT_REJECT_REASON;
    if (cleanReason.length < 4) {
      setActionError('Please enter a short rejection reason (at least 4 characters).');
      return;
    }
    setActionError('');
    setActionSuccess('');
    setBusyId(sub.submissionId);
    try {
      const serverRes = await rejectUpiPaymentAsAdmin({
        targetUserId: sub.uid,
        submissionId: sub.submissionId,
        rejectionReason: cleanReason,
      });

      await rejectPaymentSubmissionAtomic({
        submission: sub,
        adminUid: adminUser.uid,
        adminEmail: (adminUser.email || '').toLowerCase(),
        rejectionReason: serverRes.rejectionReason,
        reviewedAtIso: serverRes.reviewedAtIso,
      });

      setRejectDraftId(null);
      setRejectReason(DEFAULT_REJECT_REASON);
      setActionSuccess(`Rejected UTR ${sub.utr}.`);
    } catch (err) {
      setActionError(formatFirestoreErrorForUi(err, 'Could not reject this payment.'));
    } finally {
      setBusyId(null);
    }
  };

  const razorpayReady = Boolean(billingHealth?.razorpayEnabled);
  const secretReady = Boolean(billingHealth?.entitlementSecretConfigured);

  return (
    <div className="mt-5 space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-white">
            Admin Overview
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Signed in as <span className="text-slate-200">{adminUser.email}</span> · Total registered &amp; logged-in users.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadCounts()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh Count</span>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary Hero Metric: Total Logged-In Users */}
      <div className="rounded-3xl border border-indigo-400/30 bg-[#0d1222] p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-indigo-300 uppercase">
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Total Logged-In Users</span>
            </div>
            <div className="mt-3 flex items-baseline gap-3">
              {loading && !counts ? (
                <div className="flex items-center gap-2 text-slate-300">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-300" aria-hidden="true" />
                  <span className="text-sm">Counting registered users...</span>
                </div>
              ) : (
                <span className="font-mono-tabular text-5xl font-bold tracking-tight text-white sm:text-6xl">
                  {counts?.totalUsers !== null && counts?.totalUsers !== undefined
                    ? counts.totalUsers.toLocaleString('en-IN')
                    : '—'}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Live count of unique Google / student accounts registered in CONAN AI.
              {counts?.fetchedAtIso && (
                <span className="ml-1 font-mono-tabular text-slate-500">
                  Updated {new Date(counts.fetchedAtIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:min-w-[260px]">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Active Passes</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-white">
                {counts?.activePaidPasses !== null && counts?.activePaidPasses !== undefined
                  ? counts.activePaidPasses.toLocaleString('en-IN')
                  : '—'}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-200">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Student Hubs</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-white">
                {counts?.studentHubProfiles !== null && counts?.studentHubProfiles !== undefined
                  ? counts.studentHubProfiles.toLocaleString('en-IN')
                  : '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Pending Payments (Temporary 1-Click Approval until Razorpay UPI-only is connected) */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0d121f] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-display text-sm font-semibold text-white">
                Pending Payments (GPay / PhonePe / QR)
              </h4>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-amber-200">
                {pendingSubmissions.length}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {razorpayReady
                ? 'Automatic Razorpay UPI checkout is active. Use this only for older manual QR requests.'
                : 'Temporary 1-click approval while Razorpay UPI-only keys are not connected yet.'}
            </p>
          </div>
        </div>

        {actionError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {pendingSubmissions.length === 0 ? (
          <p className="rounded-xl border border-white/8 bg-black/25 px-3.5 py-3 text-xs text-slate-400">
            No pending GPay / PhonePe payments waiting right now.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingSubmissions.map((sub) => {
              const isBusy = busyId === sub.submissionId;
              const checked = Boolean(confirmedMap[sub.submissionId]);
              const isRejectOpen = rejectDraftId === sub.submissionId;

              return (
                <div
                  key={sub.submissionId}
                  className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-sm font-bold text-white">
                          {sub.utr}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(`utr-${sub.submissionId}`, sub.utr)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300 hover:text-indigo-200"
                        >
                          {copiedKey === `utr-${sub.submissionId}` ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                              <span className="text-emerald-300">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy UTR</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-slate-200">
                        <span className="font-semibold text-white">
                          {sub.displayName || sub.email || 'Student'}
                        </span>
                        {sub.email && <span className="text-slate-400"> · {sub.email}</span>}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-slate-300">
                        <span className="font-sans font-semibold text-white">
                          {sub.planName || sub.planId}
                        </span>{' '}
                        · <span className="font-bold text-emerald-300">₹{sub.amount}</span> ·{' '}
                        <span className="font-sans">{formatMethod(sub.paymentMethod)}</span> ·{' '}
                        {formatDateIn(sub.submittedAtIso)}
                      </p>
                    </div>

                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[250px]">
                      <label className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setConfirmedMap((prev) => ({
                              ...prev,
                              [sub.submissionId]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-emerald-400"
                        />
                        <span>
                          I received <strong className="font-mono-tabular">₹{sub.amount}</strong> in GPay / PhonePe
                        </span>
                      </label>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy || !checked}
                          onClick={() => void handleApprove(sub)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-1.5 font-bold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectDraftId(isRejectOpen ? null : sub.submissionId);
                            setRejectReason(DEFAULT_REJECT_REASON);
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-45"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {isRejectOpen && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row">
                      <input
                        type="text"
                        maxLength={300}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Short reason for rejecting..."
                        className="conan-dark-input flex-1 rounded-xl border border-white/15 bg-[#090c15] px-3 py-2 text-xs text-white caret-[#10b981] placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy || rejectReason.trim().length < 4}
                        onClick={() => void handleReject(sub)}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-rose-400 px-4 py-1.5 font-bold text-slate-950 hover:bg-rose-300 disabled:opacity-45"
                      >
                        Confirm Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Automatic Payment & Security Status */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          className={`rounded-2xl border p-4 text-xs ${
            razorpayReady
              ? 'border-emerald-400/30 bg-emerald-500/[0.07]'
              : 'border-amber-400/30 bg-amber-500/[0.07]'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-white">
            {razorpayReady ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
            )}
            <span>Automatic Payment Activation</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-300">
            {razorpayReady
              ? 'Instant Razorpay UPI-only checkout is live. Verified payments start automatically.'
              : 'Using temporary 1-click approval above. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET anytime for 100% automatic GPay/PhonePe activation.'}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 text-xs ${
            secretReady
              ? 'border-emerald-400/30 bg-emerald-500/[0.07]'
              : 'border-amber-400/30 bg-amber-500/[0.07]'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-white">
            <ShieldCheck
              className={`h-4 w-4 ${secretReady ? 'text-emerald-300' : 'text-amber-300'}`}
              aria-hidden="true"
            />
            <span>Subscription Security</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-300">
            {secretReady
              ? 'Server signing key is active. All student pass dates and assured badges are cryptographically verified.'
              : billingHealth?.warning ||
                'Add a permanent 32+ character CONAN_ENTITLEMENT_SECRET to keep student passes signed securely across restarts.'}
          </p>
        </div>
      </div>
    </div>
  );
}

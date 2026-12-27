import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Search,
  ShieldCheck,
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
  subscribeAdminAuditLogs,
  subscribeAllPaymentSubmissionsAdmin,
} from '../lib/subscriptionFirestore';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  AdminAuditLogRecord,
  PersistentPaymentSubmission,
} from '../types/conan';

interface AdminPaymentsPanelProps {
  adminUser: User;
  billingHealth: BillingHealthResponse | null;
}

type AdminFilterTab = 'pending' | 'approved' | 'rejected' | 'all' | 'audit';

function formatDateIn(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMethod(method: string): string {
  return method === 'phonepe_upi' ? 'PhonePe UPI' : 'Google Pay UPI';
}

export function AdminPaymentsPanel({ adminUser, billingHealth }: AdminPaymentsPanelProps) {
  const [tab, setTab] = useState<AdminFilterTab>('pending');
  const [search, setSearch] = useState('');
  const [submissions, setSubmissions] = useState<PersistentPaymentSubmission[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCheckMap, setConfirmCheckMap] = useState<Record<string, boolean>>({});
  const [rejectDraftId, setRejectDraftId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    const unsubSubs = subscribeAllPaymentSubmissionsAdmin(
      setSubmissions,
      (err) => setError(formatFirestoreErrorForUi(err, 'Could not load payment submissions.')),
    );
    const unsubAudit = subscribeAdminAuditLogs(setAuditLogs);
    return () => {
      unsubSubs();
      unsubAudit();
    };
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const s of submissions) {
      if (s.status === 'pending') pending += 1;
      else if (s.status === 'approved') approved += 1;
      else if (s.status === 'rejected') rejected += 1;
    }
    return { pending, approved, rejected, all: submissions.length };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return submissions.filter((s) => {
      if (tab !== 'all' && tab !== 'audit' && s.status !== tab) return false;
      if (!q) return true;
      return (
        s.utr.toLowerCase().includes(q) ||
        s.uid.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.displayName || '').toLowerCase().includes(q) ||
        s.submissionId.toLowerCase().includes(q) ||
        s.receiptNumber.toLowerCase().includes(q) ||
        s.planId.toLowerCase().includes(q)
      );
    });
  }, [submissions, tab, search]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.targetUid.toLowerCase().includes(q) ||
        l.utr.toLowerCase().includes(q) ||
        l.submissionId.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q),
    );
  }, [auditLogs, search]);

  const handleApprove = async (sub: PersistentPaymentSubmission) => {
    if (!confirmCheckMap[sub.submissionId]) {
      setError('Confirm you verified this UTR inside your Google Pay / PhonePe merchant app first.');
      return;
    }
    setError('');
    setSuccess('');
    setBusyId(sub.submissionId);
    try {
      const existingSub = await getUserSubscriptionRecord(sub.uid);
      const serverRes = await approveUpiPaymentAsAdmin({
        targetUserId: sub.uid,
        planId: sub.planId,
        submissionId: sub.submissionId,
        utrNumber: sub.utr,
        receiptNumber: sub.receiptNumber,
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

      setConfirmCheckMap((prev) => ({ ...prev, [sub.submissionId]: false }));
      setSuccess(
        serverRes.extendedFromExisting
          ? `Approved UTR ${sub.utr} — extended ${sub.email || sub.uid} by ${serverRes.durationDays} days.`
          : `Approved UTR ${sub.utr} — activated ${serverRes.planName} for ${sub.email || sub.uid}.`,
      );
    } catch (err) {
      setError(formatFirestoreErrorForUi(err, 'Failed to approve payment submission.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (sub: PersistentPaymentSubmission) => {
    const cleanReason = rejectReason.trim();
    if (cleanReason.length < 4) {
      setError('Please enter a clear rejection reason (at least 4 characters).');
      return;
    }
    setError('');
    setSuccess('');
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
      setRejectReason('');
      setSuccess(`Rejected UTR ${sub.utr} and recorded reason in history.`);
    } catch (err) {
      setError(formatFirestoreErrorForUi(err, 'Failed to reject payment submission.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-5 space-y-4">
      {billingHealth && !billingHealth.entitlementSecretConfigured && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="font-semibold">CONAN_ENTITLEMENT_SECRET is not configured</p>
            <p className="mt-0.5 text-[11px] text-amber-100/85">
              {billingHealth.warning ||
                'Set a permanent 32+ character secret in Vercel Environment Variables before approving production subscriptions.'}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-100">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {([
            ['pending', `Pending (${counts.pending})`],
            ['approved', `Approved (${counts.approved})`],
            ['rejected', `Rejected (${counts.rejected})`],
            ['all', `All (${counts.all})`],
            ['audit', `Audit Log (${auditLogs.length})`],
          ] as Array<[AdminFilterTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[36px] rounded-xl px-3 py-1.5 font-medium transition-colors ${
                tab === id
                  ? 'bg-indigo-400 text-slate-950'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search UTR, email, UID..."
            className="w-full rounded-xl border border-white/12 bg-[#090c15] py-2 pr-3 pl-8 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
          />
        </div>
      </div>

      {tab === 'audit' ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0d121f]">
          {filteredLogs.length === 0 ? (
            <p className="p-4 text-xs text-slate-400">No admin review actions logged yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.04] text-[10px] text-slate-400 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Student UID</th>
                  <th className="px-3 py-2.5">UTR</th>
                  <th className="px-3 py-2.5">Plan</th>
                  <th className="px-3 py-2.5">Reason / Note</th>
                  <th className="px-3 py-2.5">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-slate-200">
                {filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-3 py-2.5 font-medium">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] uppercase ${
                          log.action === 'approve_payment'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-rose-500/20 text-rose-200'
                        }`}
                      >
                        {log.action.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[11px]">{log.targetUid}</td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[11px]">{log.utr}</td>
                    <td className="px-3 py-2.5">{log.planId}</td>
                    <td className="px-3 py-2.5 text-slate-300">{log.reason}</td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[11px] text-slate-400">
                      {formatDateIn(log.createdAtIso)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0d121f] p-4 text-xs text-slate-400">
          <ClipboardList className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <span>No payment submissions found for this filter.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSubmissions.map((sub) => {
            const isBusy = busyId === sub.submissionId;
            const isPending = sub.status === 'pending';
            const checked = Boolean(confirmCheckMap[sub.submissionId]);

            return (
              <div
                key={sub.submissionId}
                className="rounded-2xl border border-white/10 bg-[#0d121f] p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-sm font-semibold text-white">
                        UTR: {sub.utr}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          sub.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : sub.status === 'rejected'
                              ? 'bg-rose-500/20 text-rose-200'
                              : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                    <p className="text-slate-300">
                      {sub.email || 'Unknown email'} · UID:{' '}
                      <span className="font-mono-tabular text-slate-400">{sub.uid}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Plan: <strong className="text-white">{sub.planName || sub.planId}</strong> ·{' '}
                      <strong className="text-emerald-300">₹{sub.amount}</strong> ·{' '}
                      {formatMethod(sub.paymentMethod)} · Receipt: {sub.receiptNumber} ·{' '}
                      {formatDateIn(sub.submittedAtIso)}
                    </p>
                    {sub.status === 'rejected' && sub.rejectionReason && (
                      <p className="text-[11px] text-rose-200">
                        Rejection reason: {sub.rejectionReason}
                      </p>
                    )}
                    {sub.reviewedBy && (
                      <p className="text-[10px] text-slate-500">
                        Reviewed by {sub.reviewedBy} · {formatDateIn(sub.reviewedAtIso)}
                      </p>
                    )}
                  </div>

                  {isPending && (
                    <div className="flex flex-col gap-2 sm:min-w-[260px]">
                      <label className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setConfirmCheckMap((prev) => ({
                              ...prev,
                              [sub.submissionId]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-3.5 w-3.5 rounded border-white/25 bg-black/40 text-emerald-400"
                        />
                        <span>I verified ₹{sub.amount} received in GPay / PhonePe app</span>
                      </label>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy || !checked}
                          onClick={() => void handleApprove(sub)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-45"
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
                            setRejectDraftId(
                              rejectDraftId === sub.submissionId ? null : sub.submissionId,
                            );
                            setRejectReason('');
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-45"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isPending && rejectDraftId === sub.submissionId && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row">
                    <input
                      type="text"
                      maxLength={300}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Reason (e.g., UTR not found in merchant statement / amount mismatch)"
                      className="flex-1 rounded-xl border border-white/15 bg-[#090c15] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy || rejectReason.trim().length < 4}
                      onClick={() => void handleReject(sub)}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-rose-400 px-4 py-2 font-semibold text-slate-950 hover:bg-rose-300 disabled:opacity-45"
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
  );
}

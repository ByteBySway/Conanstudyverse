import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  IndianRupee,
  Loader2,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAdminRuntimeMetrics,
  type AdminRuntimeMetricsResponse,
} from '../lib/conanBillingClient';
import {
  fetchAdminFirestoreAnalytics,
  type AdminFirestoreAnalytics,
} from '../lib/conanFirestore';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';

interface AdminAnalyticsModalProps {
  open: boolean;
  onClose: () => void;
}

export function AdminAnalyticsModal({ open, onClose }: AdminAnalyticsModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [firestoreData, setFirestoreData] = useState<AdminFirestoreAnalytics | null>(null);
  const [runtimeData, setRuntimeData] = useState<AdminRuntimeMetricsResponse | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorText('');
    try {
      const [fsAnalytics, serverMetrics] = await Promise.all([
        fetchAdminFirestoreAnalytics(),
        fetchAdminRuntimeMetrics(),
      ]);
      setFirestoreData(fsAnalytics);
      setRuntimeData(serverMetrics);
    } catch (err) {
      setErrorText(formatFirestoreErrorForUi(err, 'Unable to load admin analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadAnalytics();
  }, [open, loadAnalytics]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const grossMarginInr =
    firestoreData ? Number((firestoreData.verifiedRevenueInr - firestoreData.totalAiCostInr).toFixed(2)) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-analytics-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-white/12 bg-[#080b13] p-5 text-slate-100 shadow-2xl sm:p-7">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-indigo-300" aria-hidden="true" />
            <div>
              <h2 id="admin-analytics-title" className="font-display text-lg font-semibold text-white">
                CONAN AI Platform Admin Analytics
              </h2>
              <p className="text-xs text-slate-400">
                Revenue, Google Pay UPI transactions, model routing &amp; Gemini API cost telemetry
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAnalytics()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 hover:bg-white/[0.09] disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin dashboard"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-white/25 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {errorText && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{errorText}</span>
          </div>
        )}

        {loading && !firestoreData ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
            <span>Loading platform telemetry...</span>
          </div>
        ) : (
          firestoreData && (
            <div className="mt-5 space-y-6">
              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Registered Students</span>
                    <Users className="h-4 w-4 text-indigo-300" />
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-white">
                    {firestoreData.registeredUsers}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {firestoreData.activePaidSubscribers} paid · {firestoreData.activeTrialUsers} trial · {firestoreData.freeUsers} free
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Verified Revenue</span>
                    <IndianRupee className="h-4 w-4 text-emerald-300" />
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-emerald-300">
                    ₹{firestoreData.verifiedRevenueInr}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {firestoreData.successfulTxCount} paid · {firestoreData.failedTxCount} failed
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>AI API Expenditure</span>
                    <Activity className="h-4 w-4 text-amber-300" />
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-white">
                    ₹{firestoreData.totalAiCostInr.toFixed(2)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    ${firestoreData.totalAiCostUsd.toFixed(4)} · ₹{firestoreData.costPerActiveUserInr.toFixed(2)}/user
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Net Unit Margin</span>
                    <BarChart3 className="h-4 w-4 text-indigo-300" />
                  </div>
                  <p className={`mt-2 font-display text-2xl font-bold ${grossMarginInr >= 0 ? 'text-white' : 'text-rose-300'}`}>
                    ₹{grossMarginInr}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Cache hits: {firestoreData.cacheHitCount} / {firestoreData.totalAiRequests} requests
                  </p>
                </div>
              </div>

              {/* Plan & Model Breakdown */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Subscription Plan Breakdown
                  </h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Free Starter</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.planBreakdown.free}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">7-Day Pro Trial</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.planBreakdown.trial}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Conan Plus Monthly (₹50)</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.planBreakdown.plus_monthly}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Conan Plus 3-Month (₹75)</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.planBreakdown.plus_quarterly}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Conan Pro Annual (₹500)</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.planBreakdown.pro_yearly}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Model Routing &amp; Token Volume
                  </h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Conan Core (gemini-4-hydrogen)</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.coreRequestsCount} turns</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Conan Swift (gemini-3.1-flash-lite)</dt>
                      <dd className="font-mono-tabular text-white">{firestoreData.swiftRequestsCount} turns</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Total Logged Tokens</dt>
                      <dd className="font-mono-tabular text-white">
                        {firestoreData.totalTokens.toLocaleString('en-IN')}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Live Node Buffer Requests</dt>
                      <dd className="font-mono-tabular text-white">
                        {runtimeData?.runtimeTelemetry.totalRequests ?? 0} ({runtimeData?.runtimeTelemetry.cacheHits ?? 0} cached)
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Verified Webhooks Received</dt>
                      <dd className="font-mono-tabular text-white">
                        {runtimeData?.webhookEvents.length ?? 0}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Recent Transactions */}
              <div className="rounded-2xl border border-white/10 bg-[#0d1220] p-4">
                <h3 className="font-display text-sm font-semibold text-white">
                  Recent Google Pay / UPI Transactions
                </h3>
                {firestoreData.recentTransactions.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">No payment transactions recorded yet.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 text-[11px] text-slate-400 uppercase">
                        <tr>
                          <th className="py-2 pr-3">Receipt</th>
                          <th className="py-2 pr-3">Plan</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Method</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8 text-slate-200">
                        {firestoreData.recentTransactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-2 pr-3 font-mono-tabular">{tx.receiptNumber || tx.razorpayOrderId}</td>
                            <td className="py-2 pr-3">{tx.planId}</td>
                            <td className="py-2 pr-3 font-mono-tabular">₹{tx.amountInr}</td>
                            <td className="py-2 pr-3">{tx.paymentMethod}</td>
                            <td className="py-2 pr-3 uppercase">{tx.status}</td>
                            <td className="py-2 text-slate-400">
                              {new Date(tx.createdAtIso).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  FileText,
  Flag,
  IndianRupee,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  adminAdjustStarsApi,
  adminConfirmWeeklyRewardsApi,
  adminDownloadEncryptedBackupApi,
  adminFetchOverviewApi,
  adminManageGuildApi,
  adminMigrateLegacyNoteApi,
  adminModerateNoteApi,
  adminModerateStudentApi,
  adminResolveReportApi,
  adminUpdatePayoutApi,
  adminVerifyDirectUpiOrderApi,
  type AdminSnapshotPayload,
} from '../../lib/studyCircleEconomyApi';
import {
  archiveLegacyFirestoreLibraryItem,
  fetchLegacyLibraryForAdminAudit,
} from '../../lib/studyCircleApi';
import {
  CIRCLE_CLASS_WORLDS,
  type CircleClassLevel,
  type CircleLibraryItem,
  type NoteModerationStatus,
} from '../../types/studyCircle';

type AdminTab =
  | 'overview'
  | 'students'
  | 'guilds'
  | 'notes'
  | 'creators'
  | 'stars'
  | 'payments'
  | 'rewards'
  | 'payouts'
  | 'reports'
  | 'leaderboards'
  | 'analytics'
  | 'logs';

interface AdminStudyCirclePageProps {
  isAdmin: boolean;
  isSignedIn: boolean;
  emailVerified: boolean;
  onNavigateHome: () => void;
  onNavigateStudyCircle: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
}

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: '1. Overview', icon: Activity },
  { id: 'students', label: '2. Students', icon: Users },
  { id: 'guilds', label: '3. Guilds', icon: ShieldCheck },
  { id: 'notes', label: '4. Notes Mod', icon: BookOpen },
  { id: 'creators', label: '5. Creators', icon: Award },
  { id: 'stars', label: '6. Stars Ledger', icon: Coins },
  { id: 'payments', label: '7. UPI & Txns', icon: CreditCard },
  { id: 'rewards', label: '8. Weekly Rewards', icon: IndianRupee },
  { id: 'payouts', label: '9. Payouts', icon: IndianRupee },
  { id: 'reports', label: '10. Reports/Appeals', icon: Flag },
  { id: 'leaderboards', label: '11. Leaderboards', icon: Award },
  { id: 'analytics', label: '12. Analytics', icon: BarChart3 },
  { id: 'logs', label: '13. Audit & Backup', icon: FileText },
];

export const AdminStudyCirclePage: React.FC<AdminStudyCirclePageProps> = ({
  isAdmin,
  isSignedIn,
  emailVerified,
  onNavigateHome,
  onNavigateStudyCircle,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [snapshot, setSnapshot] = useState<AdminSnapshotPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reasonInput, setReasonInput] = useState('Verified policy enforcement & audit review');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<CircleClassLevel>('Class 10');
  const [starsAdjustTargetUid, setStarsAdjustTargetUid] = useState('');
  const [starsDelta, setStarsDelta] = useState('50');
  const [starsBucket, setStarsBucket] = useState<'purchasedStars' | 'earnedStars'>('earnedStars');
  const [payoutRefMap, setPayoutRefMap] = useState<Record<string, string>>({});
  const [notesModFilter, setNotesModFilter] = useState<
    'all' | 'pending' | 'approved' | 'flagged' | 'rejected_removed'
  >('all');
  const [legacyItems, setLegacyItems] = useState<CircleLibraryItem[]>([]);
  const [loadingLegacy, setLoadingLegacy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadSnapshot = useCallback(async () => {
    if (!isSignedIn || !isAdmin || !emailVerified) return;
    setLoading(true);
    try {
      const data = await adminFetchOverviewApi();
      setSnapshot(data);
      if (data.students.length > 0 && !starsAdjustTargetUid) {
        setStarsAdjustTargetUid(data.students[0].uid);
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to fetch Admin snapshot.',
      });
    } finally {
      setLoading(false);
    }
  }, [isSignedIn, isAdmin, emailVerified, starsAdjustTargetUid]);

  const loadLegacyAudit = useCallback(async () => {
    if (!isSignedIn || !isAdmin || !emailVerified) return;
    setLoadingLegacy(true);
    try {
      const items = await fetchLegacyLibraryForAdminAudit();
      setLegacyItems(items);
    } finally {
      setLoadingLegacy(false);
    }
  }, [isSignedIn, isAdmin, emailVerified]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    if (tab === 'notes') {
      void loadLegacyAudit();
    }
  }, [tab, loadLegacyAudit]);

  const requireReason = (): string | null => {
    const clean = reasonInput.trim();
    if (clean.length < 4) {
      setFeedback({
        kind: 'err',
        text: 'Enter a clear mandatory audit reason (min 4 characters) above before performing any Admin action.',
      });
      return null;
    }
    return clean;
  };

  const runAction = async (key: string, fn: (reason: string) => Promise<void>, successText: string) => {
    const reason = requireReason();
    if (!reason) return;
    setBusyKey(key);
    setFeedback(null);
    try {
      await fn(reason);
      setFeedback({ kind: 'ok', text: successText });
      await loadSnapshot();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Admin operation failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadBackup = async () => {
    const reason = requireReason();
    if (!reason) return;
    setBusyKey('backup');
    setFeedback(null);
    try {
      const { backup } = await adminDownloadEncryptedBackupApi(reason);
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studyverse-study-circle-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        kind: 'ok',
        text: `AES-256-GCM encrypted backup exported (${backup.usingConfiguredEnvKey ? 'configured env key' : 'ephemeral server key'}).`,
      });
      await loadSnapshot();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Backup download failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const filteredStudents = useMemo(() => {
    const rows = snapshot?.students || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.classLevel.toLowerCase().includes(q),
    );
  }, [snapshot?.students, searchQuery]);

  if (!isSignedIn || !isAdmin || !emailVerified) {
    return (
      <section className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-950/30 text-rose-300">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="font-display mt-4 text-3xl font-semibold text-[#f4f1ea]">
          Admin Access Restricted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          The Study Circle Admin Control Panel requires an authorized, email-verified StudyVerse
          Admin account. This route is excluded from search indexing.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[44px] rounded-xl bg-[#e5c158] px-5 py-2.5 text-xs font-semibold text-[#05070d]"
            >
              Admin Sign In
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateHome}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#0a0d16] px-5 py-2.5 text-xs font-semibold text-slate-200"
          >
            Back to StudyVerse Home
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAFAFA] text-zinc-900 pb-12">
      <div className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateStudyCircle}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Study Circle
            </button>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                13-Module Operations &amp; Security Console
              </p>
              <h1 className="text-lg font-bold text-zinc-900">
                Study Circle Admin Control Panel
              </h1>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSnapshot()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 pt-5 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Sidebar Navigation (13 sections) */}
        <aside className="rounded-2xl border border-zinc-200 bg-white p-2.5 shadow-xs lg:sticky lg:top-20 lg:self-start">
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {ADMIN_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                  tab === id
                    ? 'bg-violet-700 text-white'
                    : 'text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Admin Workspace */}
        <main className="min-w-0 space-y-4">
          {/* Mandatory Audit Reason Bar */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <label className="block text-xs font-bold text-zinc-700">
              Mandatory Audit Reason (logged immutably for every Admin action)
            </label>
            <input
              type="text"
              maxLength={240}
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              placeholder="Explain why you are approving, adjusting, suspending, or paying..."
              className="mt-1.5 min-h-[40px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
            />
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                feedback.kind === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {feedback.kind === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* 1. Overview */}
          {tab === 'overview' && snapshot && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[
                { label: 'Total Students', value: snapshot.overview.totalStudents },
                { label: 'Verified Emails', value: snapshot.overview.verifiedStudents },
                { label: 'Suspended/Banned', value: snapshot.overview.suspendedStudents },
                { label: 'Active Guilds', value: snapshot.overview.totalGuilds },
                { label: 'Notes Uploaded', value: snapshot.overview.totalMarketplaceNotes },
                { label: 'Flagged Notes', value: snapshot.overview.flaggedNotesCount },
                { label: 'Quiz Battles', value: snapshot.overview.totalQuizSubmissions },
                { label: 'Stars INR Paid', value: `₹${snapshot.overview.totalInrPurchased}` },
                { label: 'Pending Payouts', value: snapshot.overview.pendingPayoutsCount },
                { label: 'Open Reports', value: snapshot.overview.openReportsCount },
                { label: 'Weekly Reward Pool', value: `₹${snapshot.overview.weeklyRewardPoolInr}` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
                >
                  <p className="text-[11px] font-semibold text-zinc-500">{stat.label}</p>
                  <p className="mt-1 text-2xl font-bold text-zinc-900 tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* 2. Student Management */}
          {tab === 'students' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-zinc-900">Student Management</h2>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, @username, class..."
                  className="min-h-[38px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs"
                />
              </div>
              <div className="space-y-2.5">
                {filteredStudents.map((s) => (
                  <div
                    key={s.uid}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-zinc-900">
                        {s.displayName} (@{s.username}) · {s.classLevel} · {s.board}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {s.email} · Status: <strong>{s.moderationStatus}</strong> · Warnings:{' '}
                        {s.warningCount} · Purchased: {s.wallet.purchasedStars} ★ · Earned:{' '}
                        {s.wallet.earnedStars} ★
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['warn', 'suspend', 'ban', 'restore'] as const).map((action) => (
                        <button
                          key={action}
                          type="button"
                          disabled={busyKey === `${s.uid}:${action}`}
                          onClick={() =>
                            void runAction(
                              `${s.uid}:${action}`,
                              (reason) =>
                                adminModerateStudentApi(s.uid, { action, reason }).then(() => {}),
                              `Student ${s.username} action '${action}' logged.`,
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold capitalize ${
                            action === 'restore'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : action === 'warn'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-rose-200 bg-rose-50 text-rose-700'
                          }`}
                        >
                          {action}
                        </button>
                      ))}
                      <select
                        value={s.classLevel}
                        onChange={(e) => {
                          const nextCls = e.target.value as CircleClassLevel;
                          void runAction(
                            `${s.uid}:cls`,
                            (reason) =>
                              adminModerateStudentApi(s.uid, {
                                action: 'change_class',
                                classLevel: nextCls,
                                reason,
                              }).then(() => {}),
                            `Updated class world to ${nextCls}.`,
                          );
                        }}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold"
                      >
                        {CIRCLE_CLASS_WORLDS.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Guild Management */}
          {tab === 'guilds' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Guild Management</h2>
              {snapshot.guilds.length === 0 ? (
                <p className="text-xs text-zinc-500">No guilds created yet.</p>
              ) : (
                snapshot.guilds.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-zinc-900">
                        {g.name} ({g.classLevel}) {g.isFrozen ? '· FROZEN' : ''}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {g.members.length}/{g.maxMembers} members · Weekly: {g.weeklyQuizPoints}{' '}
                        pts · Analytics: {g.analyticsUnlocked ? 'Unlocked' : 'Locked'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `g:${g.id}:freeze`,
                            (reason) =>
                              adminManageGuildApi(g.id, {
                                action: g.isFrozen ? 'unfreeze' : 'freeze',
                                reason,
                              }).then(() => {}),
                            `Guild ${g.name} ${g.isFrozen ? 'unfrozen' : 'frozen'}.`,
                          )
                        }
                        className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-zinc-50"
                      >
                        {g.isFrozen ? 'Unfreeze' : 'Freeze'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `g:${g.id}:reset`,
                            (reason) =>
                              adminManageGuildApi(g.id, {
                                action: 'reset_weekly_points',
                                reason,
                              }).then(() => {}),
                            `Reset weekly points for ${g.name}.`,
                          )
                        }
                        className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
                      >
                        Reset Weekly Pts
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 4. Notes Moderation & Legacy Migration */}
          {tab === 'notes' && snapshot && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Student Notes Moderation Queue ({snapshot.notes.length})
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Review student uploads for Approval, Rejection, Removal, Copyright claims, and
                      Inappropriate content reports.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'pending', label: 'Pending Approval' },
                        { id: 'approved', label: 'Approved' },
                        { id: 'flagged', label: 'Flagged' },
                        { id: 'rejected_removed', label: 'Rejected / Removed' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setNotesModFilter(f.id)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          notesModFilter === f.id
                            ? 'border-violet-700 bg-violet-50 text-violet-800'
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const filtered = snapshot.notes.filter((n) => {
                    if (notesModFilter === 'pending') return n.moderationStatus === 'pending_approval';
                    if (notesModFilter === 'approved') return n.moderationStatus === 'approved' && !n.isLegacyArchived;
                    if (notesModFilter === 'flagged') {
                      return (
                        n.moderationStatus === 'flagged_copyright' ||
                        n.moderationStatus === 'flagged_inappropriate' ||
                        n.moderationStatus === 'flagged_duplicate' ||
                        n.moderationStatus === 'flagged_suspicious'
                      );
                    }
                    if (notesModFilter === 'rejected_removed') {
                      return n.moderationStatus === 'rejected' || n.moderationStatus === 'removed';
                    }
                    return true;
                  });

                  if (filtered.length === 0) {
                    return (
                      <p className="text-xs text-zinc-500">
                        No student notes match the selected moderation filter.
                      </p>
                    );
                  }

                  return filtered.map((n) => (
                    <div
                      key={n.id}
                      className="flex flex-col gap-2.5 rounded-xl border border-zinc-200 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-zinc-900">
                            {n.title} · {n.classLevel} {n.subject}
                          </span>
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700">
                            {n.resourceType}
                          </span>
                          {n.originSource === 'legacy_migrated' && (
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800">
                              Legacy Migrated
                            </span>
                          )}
                          {n.isLegacyArchived && (
                            <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700">
                              Archived
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-600">
                          Creator: <strong>{n.originalCreatorAttribution || `@${n.authorUsername}`}</strong> ({n.authorName}) ·{' '}
                          {n.pricingType === 'free' ? 'Free' : `${n.priceStars} ★`} · Likes: {n.likesCount} · Purchases: {n.purchasesCount} · Reports: {n.reportsCount || 0}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Status:{' '}
                          <strong
                            className={
                              n.moderationStatus === 'approved'
                                ? 'text-emerald-700'
                                : n.moderationStatus === 'pending_approval'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                            }
                          >
                            {n.moderationStatus}
                          </strong>
                          {n.moderationReason ? ` — ${n.moderationReason}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { status: 'approved', label: 'Approve', cls: 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' },
                            { status: 'rejected', label: 'Reject', cls: 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100' },
                            { status: 'flagged_copyright', label: 'Copyright Flag', cls: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100' },
                            { status: 'flagged_inappropriate', label: 'Inappropriate Flag', cls: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100' },
                            { status: 'flagged_duplicate', label: 'Duplicate Flag', cls: 'border-zinc-200 text-zinc-700 hover:bg-zinc-50' },
                            { status: 'removed', label: 'Remove', cls: 'border-rose-300 bg-rose-600 text-white hover:bg-rose-700' },
                          ] as Array<{ status: NoteModerationStatus; label: string; cls: string }>
                        ).map((btn) => (
                          <button
                            key={btn.status}
                            type="button"
                            onClick={() =>
                              void runAction(
                                `n:${n.id}:${btn.status}`,
                                (reason) =>
                                  adminModerateNoteApi(n.id, {
                                    moderationStatus: btn.status,
                                    reason,
                                  }).then(() => {}),
                                `Note marked ${btn.status.replace(/_/g, ' ')}.`,
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${btn.cls}`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ));
                })()}
              </div>

              {/* Legacy Notes Inspection & Non-Destructive Migration */}
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900">
                      Existing / Legacy Notes Inspection &amp; Safe Migration
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Legacy notes are removed from public listings without deleting historical DB
                      records. Inspect ownership below and migrate reusable notes with attribution.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loadingLegacy}
                    onClick={() => void loadLegacyAudit()}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingLegacy ? 'animate-spin' : ''}`} />
                    Inspect Legacy Records
                  </button>
                </div>

                {legacyItems.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No legacy Firestore notes records found to migrate. All historical database records remain preserved.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {legacyItems.map((item) => {
                      const isArchived =
                        item.isHidden ||
                        snapshot.archivedLegacyFirestoreIds.includes(item.id) ||
                        snapshot.notes.some((n) => n.migratedFromId === item.id);
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs"
                        >
                          <div className="space-y-0.5">
                            <p className="font-bold text-zinc-900">
                              {item.title} ({item.classLevel} · {item.subject})
                            </p>
                            <p className="text-[11px] text-zinc-600">
                              Source Ownership: <strong>@{item.authorUsername}</strong> ({item.authorName}) · UID: {item.authorUid} · Format: {item.resourceType}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              Legacy ID: <span className="font-mono">{item.id}</span> · State:{' '}
                              <strong>{isArchived ? 'Archived / Handled' : 'Unmigrated Legacy Record'}</strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `mig:${item.id}:migrate`,
                                  async (reason) => {
                                    await adminMigrateLegacyNoteApi({
                                      sourceSystem: 'firestore_circle_library',
                                      legacyId: item.id,
                                      action: 'migrate_to_library',
                                      title: item.title,
                                      description: item.description,
                                      classLevel: item.classLevel,
                                      subject: item.subject,
                                      chapter: item.chapter,
                                      resourceType: item.resourceType,
                                      originalCreatorAttribution: `@${item.authorUsername}`,
                                      authorUid: item.authorUid,
                                      authorName: item.authorName,
                                      authorUsername: item.authorUsername,
                                      pricingType: 'free',
                                      legacyFileUrl: item.fileUrl,
                                      fileType: item.fileType,
                                      fileName: item.fileName,
                                      reason,
                                    });
                                    await archiveLegacyFirestoreLibraryItem(item.id);
                                    await loadLegacyAudit();
                                  },
                                  `Migrated "${item.title}" to Student Notes Library with attribution @${item.authorUsername}.`,
                                )
                              }
                              className="rounded-lg bg-violet-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-violet-800"
                            >
                              Migrate with Attribution
                            </button>
                            {!isArchived && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(
                                    `mig:${item.id}:archive`,
                                    async (reason) => {
                                      await adminMigrateLegacyNoteApi({
                                        sourceSystem: 'firestore_circle_library',
                                        legacyId: item.id,
                                        action: 'archive_only',
                                        reason,
                                      });
                                      await archiveLegacyFirestoreLibraryItem(item.id);
                                      await loadLegacyAudit();
                                    },
                                    `Preserved & archived legacy note "${item.title}" without deletion.`,
                                  )
                                }
                                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                              >
                                Preserve &amp; Archive Only
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Creator Management */}
          {tab === 'creators' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Creator Management</h2>
              {snapshot.students
                .filter((s) => snapshot.notes.some((n) => n.authorUid === s.uid))
                .map((c) => {
                  const notes = snapshot.notes.filter((n) => n.authorUid === c.uid);
                  return (
                    <div
                      key={c.uid}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-zinc-900">
                          {c.displayName} (@{c.username}) · {c.classLevel}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {notes.length} notes · Earned Stars: {c.wallet.earnedStars} ★ · Reward
                          Balance: ₹{c.wallet.rewardBalanceInr} · Creator Badges:{' '}
                          {c.creatorOfTheWeekCount}
                        </p>
                      </div>
                      <span className="rounded-md bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-800">
                        Active Creator
                      </span>
                    </div>
                  );
                })}
            </div>
          )}

          {/* 6. Stars Management */}
          {tab === 'stars' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Manual Stars Bucket Adjustment</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select
                  value={starsAdjustTargetUid}
                  onChange={(e) => setStarsAdjustTargetUid(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs sm:col-span-2"
                >
                  {snapshot.students.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.displayName} (@{s.username}) — P:{s.wallet.purchasedStars} / E:
                      {s.wallet.earnedStars}
                    </option>
                  ))}
                </select>
                <select
                  value={starsBucket}
                  onChange={(e) =>
                    setStarsBucket(e.target.value as 'purchasedStars' | 'earnedStars')
                  }
                  className="min-h-[40px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs"
                >
                  <option value="earnedStars">Earned Stars</option>
                  <option value="purchasedStars">Purchased Stars</option>
                </select>
                <input
                  type="number"
                  value={starsDelta}
                  onChange={(e) => setStarsDelta(e.target.value)}
                  placeholder="+/- Stars"
                  className="min-h-[40px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={!starsAdjustTargetUid}
                onClick={() =>
                  void runAction(
                    'adjust-stars',
                    (reason) =>
                      adminAdjustStarsApi(starsAdjustTargetUid, {
                        deltaStars: Math.round(Number(starsDelta)),
                        bucket: starsBucket,
                        reason,
                      }).then(() => {}),
                    'Stars ledger adjusted and recorded in Audit Log.',
                  )
                }
                className="min-h-[40px] rounded-xl bg-violet-700 px-4 text-xs font-semibold text-white hover:bg-violet-800"
              >
                Apply Stars Adjustment
              </button>
            </div>
          )}

          {/* 7. Payment Transactions & Direct QR UTR Verification */}
          {tab === 'payments' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    UPI Orders ({snapshot.orders.length}) &amp; Transactions (
                    {snapshot.transactions.length})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Verify 12-digit UTR / UPI Reference IDs for Direct Google Pay QR orders before
                    crediting Purchased Stars.
                  </p>
                </div>
              </div>
              <div className="space-y-2.5">
                {snapshot.orders.length === 0 ? (
                  <p className="text-xs text-zinc-500">No Stars UPI orders created yet.</p>
                ) : (
                  snapshot.orders.slice(0, 40).map((o) => {
                    const canVerify = o.status !== 'paid_verified' && o.status !== 'refunded';
                    return (
                      <div
                        key={o.orderId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <p className="font-bold text-zinc-900">
                            {o.orderId} · ₹{o.inrAmount} = {o.starsAmount.toLocaleString('en-IN')} ★
                            {' '}({o.provider} / {o.preferredApp})
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            uid: {o.uid.slice(0, 12)} ·{' '}
                            {new Date(o.createdAtIso).toLocaleString('en-IN')}
                          </p>
                          {o.submittedUtr && (
                            <p className="text-[11px] text-zinc-800">
                              Submitted UTR:{' '}
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold text-amber-950">
                                {o.submittedUtr}
                              </span>
                            </p>
                          )}
                          {o.rejectionReason && (
                            <p className="text-[11px] text-rose-600">
                              Note: {o.rejectionReason}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              o.status === 'paid_verified'
                                ? 'bg-emerald-100 text-emerald-800'
                                : o.status === 'failed' || o.status === 'refunded'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {o.status}
                          </span>
                          {canVerify && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `ord:${o.orderId}:approve`}
                                onClick={() =>
                                  void runAction(
                                    `ord:${o.orderId}:approve`,
                                    (reason) =>
                                      adminVerifyDirectUpiOrderApi(o.orderId, {
                                        action: 'approve',
                                        reason,
                                      }).then(() => {}),
                                    `Order ${o.orderId} verified & ${o.starsAmount} ★ credited.`,
                                  )
                                }
                                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                              >
                                Approve &amp; Credit {o.starsAmount} ★
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `ord:${o.orderId}:reject`}
                                onClick={() =>
                                  void runAction(
                                    `ord:${o.orderId}:reject`,
                                    (reason) =>
                                      adminVerifyDirectUpiOrderApi(o.orderId, {
                                        action: 'reject',
                                        reason,
                                      }).then(() => {}),
                                    `Order ${o.orderId} marked failed / rejected.`,
                                  )
                                }
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 8. Creator Rewards Confirmation */}
          {tab === 'rewards' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    Weekly Top 10 Creator Rewards ({snapshot.weeklyCycle.weekLabel})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Cycle Status: <strong>{snapshot.weeklyCycle.status}</strong> · ₹20 per top-10
                    creator per class (₹800/week cap).
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        'rewards-confirm',
                        (reason) =>
                          adminConfirmWeeklyRewardsApi({
                            weekId: snapshot.weeklyCycle.weekId,
                            action: 'confirm_winners',
                            reason,
                          }).then(() => {}),
                        'Weekly Top 10 winners confirmed, ₹20 INR rewards credited, and badges awarded.',
                      )
                    }
                    className="min-h-[38px] rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Confirm &amp; Credit ₹20 Winners
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        'rewards-hold',
                        (reason) =>
                          adminConfirmWeeklyRewardsApi({
                            weekId: snapshot.weeklyCycle.weekId,
                            action: 'dispute_hold',
                            reason,
                          }).then(() => {}),
                        'Weekly cycle placed on dispute hold.',
                      )
                    }
                    className="min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700"
                  >
                    Place Dispute Hold
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setSelectedClass(cls)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      selectedClass === cls
                        ? 'border-violet-700 bg-violet-50 text-violet-800'
                        : 'border-zinc-200 text-zinc-600'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {(snapshot.weeklyCycle.classes[selectedClass] || []).map((entry) => (
                  <div
                    key={entry.uid}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-zinc-900">
                        #{entry.rank} {entry.displayName} (@{entry.username})
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Score: {entry.breakdown.totalWeightedScore}/100 (Q:
                        {entry.breakdown.qualityScore}, O:{entry.breakdown.originalityScore}, L:
                        {entry.breakdown.genuineLikesScore}, H:
                        {entry.breakdown.helpfulRatingsScore}, A:
                        {entry.breakdown.accuracyModerationScore})
                      </p>
                    </div>
                    <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                      ₹{entry.rewardAmountInr} · {entry.rewardStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. Payout Management */}
          {tab === 'payouts' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Creator Payout Queue</h2>
              {snapshot.payouts.length === 0 ? (
                <p className="text-xs text-zinc-500">No creator payout requests yet.</p>
              ) : (
                snapshot.payouts.map((p) => (
                  <div
                    key={p.id}
                    className="space-y-2 rounded-xl border border-zinc-200 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-zinc-900">
                          ₹{p.amountInr} · @{p.creatorUsername} · {p.maskedDestination}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Status: <strong>{p.status}</strong>
                          {p.isMinor
                            ? ` · Minor Guardian: ${p.guardianName} (${p.guardianRelation})`
                            : ' · Adult Creator'}
                        </p>
                      </div>
                      <input
                        type="text"
                        value={payoutRefMap[p.id] || ''}
                        onChange={(e) =>
                          setPayoutRefMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="Bank / UTR Ref ID (when Paid)"
                        className="min-h-[34px] rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['approved', 'paid', 'rejected', 'disputed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            void runAction(
                              `pay:${p.id}:${st}`,
                              (reason) =>
                                adminUpdatePayoutApi(p.id, {
                                  status: st,
                                  transactionReference: payoutRefMap[p.id] || undefined,
                                  reason,
                                }).then(() => {}),
                              `Payout ${p.id} updated to ${st}.`,
                            )
                          }
                          className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold capitalize hover:bg-zinc-50"
                        >
                          Mark {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 10. Reports & Appeals */}
          {tab === 'reports' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Reports &amp; Appeals</h2>
              {snapshot.reports.length === 0 ? (
                <p className="text-xs text-zinc-500">No reports or suspension appeals open.</p>
              ) : (
                snapshot.reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-zinc-900">
                        [{r.type}] {r.targetType}:{r.targetId}
                      </p>
                      <p className="text-[11px] text-zinc-600">{r.reason}</p>
                      <p className="text-[11px] text-zinc-400">
                        By {r.reporterName} · Status: {r.status}
                      </p>
                    </div>
                    {r.status === 'open' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `rep:${r.id}:act`,
                              (reason) =>
                                adminResolveReportApi(r.id, {
                                  status: 'resolved_actioned',
                                  reason,
                                }).then(() => {}),
                              'Report resolved & actioned.',
                            )
                          }
                          className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Action
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `rep:${r.id}:dis`,
                              (reason) =>
                                adminResolveReportApi(r.id, {
                                  status: 'dismissed',
                                  reason,
                                }).then(() => {}),
                              'Report dismissed.',
                            )
                          }
                          className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 11. Leaderboard Management */}
          {tab === 'leaderboards' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Class-Wise Guild Rankings</h2>
              {snapshot.guilds
                .slice()
                .sort((a, b) => b.weeklyQuizPoints - a.weeklyQuizPoints)
                .map((g, i) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 text-xs"
                  >
                    <span className="font-bold">
                      #{i + 1} {g.name} ({g.classLevel})
                    </span>
                    <span className="tabular-nums font-semibold text-violet-700">
                      {g.weeklyQuizPoints} weekly pts · {g.totalQuizPoints} total
                    </span>
                  </div>
                ))}
            </div>
          )}

          {/* 12. Platform Analytics */}
          {tab === 'analytics' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Class World Distribution</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {CIRCLE_CLASS_WORLDS.map((cls) => (
                  <div key={cls} className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                    <p className="text-xs font-semibold text-zinc-500">{cls} World</p>
                    <p className="mt-1 text-2xl font-bold text-zinc-900 tabular-nums">
                      {snapshot.overview.classBreakdown[cls] || 0}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 13. Immutable Audit Logs & AES-256-GCM Encrypted Backups */}
          {tab === 'logs' && snapshot && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    Immutable Admin Audit Log &amp; Encrypted Backup
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Every moderation, Stars adjustment, payout, and backup action is permanently
                    recorded.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyKey === 'backup'}
                  onClick={() => void handleDownloadBackup()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {busyKey === 'backup'
                      ? 'Encrypting Snapshot...'
                      : 'Download AES-256-GCM Backup'}
                  </span>
                </button>
              </div>

              <div className="space-y-2">
                {snapshot.auditLogs.length === 0 ? (
                  <p className="text-xs text-zinc-500">No admin audit actions recorded yet.</p>
                ) : (
                  snapshot.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-zinc-900">
                          {log.action} · {log.targetType}:{log.targetId}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {new Date(log.createdAtIso).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-700">Reason: {log.reason}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">Admin: {log.adminEmail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default AdminStudyCirclePage;

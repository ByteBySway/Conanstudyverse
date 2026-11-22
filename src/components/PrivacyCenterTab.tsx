import { memo, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  exportMyStudyData,
  fetchConsentHistory,
  fetchParentalConsentRecord,
  fetchPublicSecurityIncidents,
  requestAndExecuteAccountDeletion,
  saveChildParentalConsentRequest,
  updateConsentPreference,
} from '../lib/firebase';
import { LEGAL_ORG_CONFIG } from '../lib/legalConfig';
import type {
  ConsentCategory,
  ConsentHistoryEntry,
  ConsentPreferences,
  ParentalConsentRecord,
  SecurityIncidentNotice,
  StudentProfile,
  WatchedVideoMap,
} from '../types/studyverse';

interface PrivacyCenterTabProps {
  student: StudentProfile | null;
  watchedVideos: WatchedVideoMap;
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
  onResetLocalProgress: () => void;
  onAccountDeleted: () => Promise<void>;
  onOpenParentalPortal: (childUid: string) => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
}

const DEFAULT_PREFS: ConsentPreferences = {
  essentialAccount: true,
  cloudSync: true,
  analyticsMeasurement: true,
  marketingUpdates: false,
};

export const PrivacyCenterTab = memo(function PrivacyCenterTab({
  student,
  watchedVideos,
  focusMinutes,
  focusSessions,
  focusXp,
  onResetLocalProgress,
  onAccountDeleted,
  onOpenParentalPortal,
  onOpenAuth,
}: PrivacyCenterTabProps) {
  const [prefs, setPrefs] = useState<ConsentPreferences>(student?.consentPrefs || DEFAULT_PREFS);
  const [history, setHistory] = useState<ConsentHistoryEntry[]>([]);
  const [parentalRecord, setParentalRecord] = useState<ParentalConsentRecord | null>(null);
  const [incidents, setIncidents] = useState<SecurityIncidentNotice[]>([]);
  const [parentEmailInput, setParentEmailInput] = useState(student?.parentEmail || '');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('Student requested DPDP right to erasure');
  const [copiedLink, setCopiedLink] = useState(false);

  const isUnder18 = student?.ageCategory !== 'adult_18_plus';

  const loadPrivacyState = useCallback(async () => {
    const publicInc = await fetchPublicSecurityIncidents();
    setIncidents(publicInc);

    if (!student?.uid) return;
    try {
      const [logs, pc] = await Promise.all([
        fetchConsentHistory(student.uid),
        fetchParentalConsentRecord(student.uid).catch(() => null),
      ]);
      setHistory(logs);
      setParentalRecord(pc);
      if (pc?.parentEmail) setParentEmailInput(pc.parentEmail);
    } catch {
      // Non-fatal
    }
  }, [student?.uid]);

  useEffect(() => {
    setPrefs(student?.consentPrefs || DEFAULT_PREFS);
    void loadPrivacyState();
  }, [student?.consentPrefs, loadPrivacyState]);

  const handleToggleConsent = async (category: ConsentCategory, granted: boolean) => {
    if (!student?.uid) return;
    if (isUnder18 && category === 'marketingUpdates'.replace('U', '_u')) {
      return;
    }
    setBusyAction(category);
    setErrorMsg(null);
    setStatusMsg(null);

    const nextPrefs: ConsentPreferences = {
      ...prefs,
      cloudSync: category === 'cloud_sync' ? granted : prefs.cloudSync,
      analyticsMeasurement:
        category === 'analytics_measurement' ? granted : prefs.analyticsMeasurement,
      marketingUpdates:
        isUnder18
          ? false
          : category === 'marketing_updates'
            ? granted
            : prefs.marketingUpdates,
    };

    try {
      await updateConsentPreference({
        uid: student.uid,
        nextPrefs,
        changedCategory: category,
        granted,
      });
      setPrefs(nextPrefs);
      setStatusMsg(
        granted
          ? `Consent granted for ${category.replace('_', ' ')}.`
          : `Consent withdrawn for ${category.replace('_', ' ')} and logged in consent history.`,
      );
      await loadPrivacyState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update consent preference.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveParentEmail = async () => {
    if (!student?.uid) return;
    setBusyAction('parent_email');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const rec = await saveChildParentalConsentRequest({
        childUid: student.uid,
        childDisplayName: student.name,
        parentEmail: parentEmailInput,
      });
      setParentalRecord(rec);
      setStatusMsg(
        'Parent/Guardian email saved. Share the Verifiable Parental Consent link below with your parent/guardian.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save parent/guardian email.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyParentLink = async () => {
    if (!student?.uid) return;
    const url = `${window.location.origin}/parental-consent?requestId=${encodeURIComponent(student.uid)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setStatusMsg(`Share this link with your Parent/Guardian: ${url}`);
    }
  };

  const handleDownloadData = async () => {
    if (!student?.uid) return;
    setBusyAction('export');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = await exportMyStudyData(student.uid, {
        watchedVideos,
        focusMinutes,
        focusSessions,
        focusXp,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `studyverse-data-export-${student.uid.slice(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);
      setStatusMsg('Personal data export (.json) downloaded and access request logged.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Data export failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (!student?.uid) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMsg('Type DELETE in the confirmation box to erase your cloud account.');
      return;
    }
    setBusyAction('delete');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await requestAndExecuteAccountDeletion(student.uid, deleteReason);
      onResetLocalProgress();
      if (res.deletedAuth) {
        await onAccountDeleted();
      } else {
        setStatusMsg(
          'Your Firestore cloud data has been deleted. Please log out and sign back in once to finalize Firebase Authentication removal.',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mt-6 space-y-5">
      {statusMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Active Security / Data Breach Notices (DPDP Preparedness) */}
      {incidents.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <span>SECURITY &amp; PRIVACY NOTICE</span>
          </p>
          {incidents.map((inc) => (
            <div key={inc.incidentId} className="mt-2 text-xs text-amber-100">
              <p className="font-semibold">{inc.title}</p>
              <p className="mt-0.5 text-amber-200/80">{inc.summary}</p>
              <p className="mt-0.5 text-[11px] text-amber-200/70">
                Action Taken: {inc.remediationSteps}
              </p>
            </div>
          ))}
        </div>
      )}

      {!student?.uid ? (
        <div className="rounded-xl border border-white/10 bg-[#05070d] p-5">
          <h3 className="text-sm font-semibold text-[#f4f1ea]">
            On-Device Privacy Controls (Guest Mode)
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            You are browsing without an account. Your watched videos and focus minutes stay locally
            on this device. Sign in to inspect cloud consent history, verifiable parental consent, or
            download a full cloud data export.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onResetLocalProgress}
              className="min-h-[40px] rounded-lg border border-rose-500/35 px-3.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/30"
            >
              Clear On-Device Study Data
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[40px] rounded-lg bg-[#e5c158] px-3.5 py-1.5 text-xs font-semibold text-[#05070d]"
            >
              Sign In to Manage Cloud Data
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Child Protection / Verifiable Parental Consent Card */}
          <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#f4f1ea]">
                <ShieldCheck className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                <span>Child Protection &amp; Verifiable Parental Consent</span>
              </h3>
              <span className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-slate-300">
                {isUnder18 ? 'Under-18 Protected Mode' : '18+ Adult Account'} · Consent:{' '}
                <strong className="text-[#e5c158]">
                  {(parentalRecord?.status || student.parentalConsentStatus || 'pending').toUpperCase()}
                </strong>
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              {isUnder18
                ? 'Behavioural tracking and targeted ads are permanently disabled. Nominate a Parent/Guardian email so they can confirm guardianship using their own verified account.'
                : 'Your account uses minimal educational data collection with non-personalized ad protections.'}
            </p>

            {isUnder18 && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="email"
                    value={parentEmailInput}
                    onChange={(e) => setParentEmailInput(e.target.value)}
                    placeholder="parent.guardian@gmail.com"
                    className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#0a0d16] px-3 text-xs text-[#f4f1ea]"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'parent_email'}
                    onClick={() => void handleSaveParentEmail()}
                    className="min-h-[42px] rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] disabled:opacity-60"
                  >
                    {busyAction === 'parent_email' ? 'Saving...' : 'Save Parent Email'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyParentLink()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:border-[#e5c158]"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    <span>{copiedLink ? 'Parent Link Copied!' : 'Copy Parent Verification Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenParentalPortal(student.uid!)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:border-[#e5c158]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    <span>Open Parent Consent Portal</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Purpose-Specific Consent Preferences */}
          <div className="rounded-xl border border-white/10 bg-[#05070d] p-5">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
              PURPOSE-SPECIFIC CONSENT CONTROLS (INDIA DPDP ACT)
            </h3>
            <div className="mt-4 space-y-3">
              {[
                {
                  key: 'cloud_sync' as const,
                  title: 'Cloud Study Progress & Focus Sync',
                  desc: 'Syncs watched videos, Focus Studio hours, and Focus XP across devices.',
                  checked: prefs.cloudSync,
                  disabled: false,
                },
                {
                  key: 'analytics_measurement' as const,
                  title: 'Anonymized Platform Measurement (GA4)',
                  desc: 'Aggregate page views without personalized profiling or PII.',
                  checked: prefs.analyticsMeasurement,
                  disabled: false,
                },
                {
                  key: 'marketing_updates' as const,
                  title: 'Optional Academic Updates (Marketing)',
                  desc: isUnder18
                    ? 'Permanently disabled for Under-18 protected accounts.'
                    : 'Never preselected; receive optional study release updates.',
                  checked: isUnder18 ? false : prefs.marketingUpdates,
                  disabled: isUnder18,
                },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0a0d16] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#f4f1ea]">{row.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{row.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={row.disabled || busyAction === row.key}
                    onClick={() => void handleToggleConsent(row.key, !row.checked)}
                    className={`min-h-[36px] shrink-0 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      row.checked
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/15 bg-[#05070d] text-slate-300 hover:border-[#e5c158]'
                    }`}
                  >
                    {busyAction === row.key
                      ? 'Saving...'
                      : row.checked
                        ? 'Granted (Withdraw)'
                        : 'Withdrawn (Grant)'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right to Access: Download My Data */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#05070d] p-5">
              <h3 className="text-sm font-semibold text-[#f4f1ea]">Request &amp; Download My Data</h3>
              <p className="mt-1 text-xs text-slate-400">
                Download a structured JSON copy of your profile, consent history logs, and study
                stats.
              </p>
              <button
                type="button"
                disabled={busyAction === 'export'}
                onClick={() => void handleDownloadData()}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busyAction === 'export' ? 'Preparing JSON...' : 'Download My Data (.json)'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#05070d] p-5">
              <h3 className="text-sm font-semibold text-[#f4f1ea]">Contact Privacy Support</h3>
              <p className="mt-1 text-xs text-slate-400">
                Reach {LEGAL_ORG_CONFIG.grievanceOfficerName} for corrections, parental consent help,
                or grievance redressal.
              </p>
              <a
                href={`mailto:${LEGAL_ORG_CONFIG.privacyContactEmail}?subject=STUDYVERSE%20DPDP%20Privacy%20Support`}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#e5c158] hover:border-[#e5c158]"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{LEGAL_ORG_CONFIG.privacyContactEmail}</span>
              </a>
            </div>
          </div>

          {/* Timestamped Consent History */}
          <div className="rounded-xl border border-white/10 bg-[#05070d] p-5">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-slate-400">
              CONSENT AUDIT HISTORY ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Toggle any consent option above to view your timestamped DPDP audit log here.
              </p>
            ) : (
              <ul className="mt-3 max-h-40 space-y-2 overflow-y-auto pr-1 text-xs">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#0a0d16] px-3 py-2"
                  >
                    <span className="text-slate-200">
                      <strong className={item.granted ? 'text-emerald-300' : 'text-amber-300'}>
                        {item.granted ? 'GRANTED' : 'WITHDRAWN'}
                      </strong>{' '}
                      · {item.category} ({item.source})
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-500">
                      {item.timestampIso.slice(0, 19).replace('T', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Right to Erasure: Request Account Deletion */}
          <div className="rounded-xl border border-rose-500/35 bg-rose-950/15 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-rose-200">
              <Trash2 className="h-4 w-4 text-rose-400" aria-hidden="true" />
              <span>Request Permanent Account Deletion</span>
            </h3>
            <p className="mt-1 text-xs text-rose-200/80">
              Erases your Firestore profile, consent logs, parental consent link, leaderboard entry,
              and Firebase Auth login. Type <strong className="text-white">DELETE</strong> to confirm.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Reason (optional)"
                className="min-h-[40px] rounded-lg border border-rose-400/30 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="min-h-[40px] rounded-lg border border-rose-400/30 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={() => void handleDeleteAccount()}
                className="min-h-[40px] rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {busyAction === 'delete' ? 'Deleting...' : 'Delete My Account'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
});

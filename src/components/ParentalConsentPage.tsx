import { memo, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  fetchParentalConsentRecord,
  verifyOrRevokeParentalConsentAsParent,
} from '../lib/firebase';
import type { ParentalConsentRecord } from '../types/studyverse';

interface ParentalConsentPageProps {
  currentUid: string | null;
  currentEmail: string | null;
  emailVerified: boolean;
  onNavigateHome: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onGoogleSignIn: () => Promise<void>;
}

export const ParentalConsentPage = memo(function ParentalConsentPage({
  currentUid,
  currentEmail,
  emailVerified,
  onNavigateHome,
  onOpenAuth,
  onGoogleSignIn,
}: ParentalConsentPageProps) {
  const [consentId, setConsentId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('requestId') || '';
  });
  const [record, setRecord] = useState<ParentalConsentRecord | null>(null);
  const [adultAttestation, setAdultAttestation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadRecord = useCallback(async (id: string) => {
    const clean = id.trim();
    if (!clean || !currentUid) {
      setRecord(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rec = await fetchParentalConsentRecord(clean);
      setRecord(rec);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign in with the student or parent/guardian email to inspect this consent request.',
      );
    } finally {
      setLoading(false);
    }
  }, [currentUid]);

  useEffect(() => {
    const targetId = consentId || currentUid || '';
    if (!consentId && currentUid) {
      setConsentId(currentUid);
    }
    if (targetId && currentUid) {
      void loadRecord(targetId);
    }
  }, [consentId, currentUid, loadRecord]);

  const handleAction = async (action: 'verified' | 'revoked') => {
    if (!record) return;
    if (action === 'verified' && !adultAttestation) {
      setError('Please confirm that you are 18+ and the Parent or Legal Guardian of this student.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await verifyOrRevokeParentalConsentAsParent({
        consentId: record.consentId,
        action,
      });
      setRecord(updated);
      setStatusMessage(
        action === 'verified'
          ? 'Verifiable Parental Consent approved! Child-Protected Mode safeguards remain permanently active.'
          : 'Parental consent revoked. Student cloud processing consent has been withdrawn.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parental verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 pb-24 pt-10 sm:px-8">
      <button
        type="button"
        onClick={onNavigateHome}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to STUDYVERSE</span>
      </button>

      <div className="mt-6 rounded-3xl border border-[#e5c158]/30 bg-[#080b13] p-6 sm:p-9">
        <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>INDIA DPDP ACT SEC 9 · VERIFIABLE PARENTAL CONSENT</span>
        </p>

        <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-4xl">
          Parent &amp; Guardian Verification Portal
        </h1>

        <p className="mt-2 text-xs leading-relaxed text-slate-400 sm:text-sm">
          STUDYVERSE never asks for government ID uploads, Aadhaar numbers, residential addresses,
          or phone numbers. Instead, parental consent is verified cryptographically when a parent
          or legal guardian signs in with their own verified Google or Email account matching the
          parent email nominated by the student.
        </p>

        {!currentUid ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-[#05070d] p-5">
            <h2 className="text-sm font-semibold text-[#f4f1ea]">
              Step 1: Sign in with the Nominated Parent / Guardian Account
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              To verify or revoke consent for a student account, authenticate as the parent/guardian.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d]"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Verify with Parent Google Account</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[44px] rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50"
              >
                Log In via Email
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-white/10 bg-[#05070d] p-4 text-xs text-slate-300">
              Signed in as <strong className="text-[#f4f1ea]">{currentEmail}</strong> · Email
              Verification:{' '}
              <span className={emailVerified ? 'text-emerald-400' : 'text-amber-300'}>
                {emailVerified ? 'Verified' : 'Unverified'}
              </span>
            </div>

            {loading && <p className="text-xs text-slate-400">Loading consent record...</p>}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {statusMessage && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            {record ? (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-[#05070d] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#f4f1ea]">
                    Student: {record.childDisplayName}
                  </h2>
                  <span
                    className={`rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
                      record.status === 'verified'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : record.status === 'revoked'
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {record.status.toUpperCase()}
                  </span>
                </div>

                <p className="text-xs text-slate-400">
                  Nominated Parent Email:{' '}
                  <strong className="text-slate-200">{record.parentEmail}</strong>
                </p>
                <p className="text-xs leading-relaxed text-slate-400">{record.purposeSummary}</p>

                {currentUid === record.childUid ? (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5 text-xs text-amber-200">
                    You are currently signed in with the student account. Under India DPDP rules,
                    the student cannot self-approve parental consent. Share this page link with your
                    parent/guardian ({record.parentEmail}) so they can sign in on their own verified
                    account and approve.
                  </div>
                ) : (
                  <div className="space-y-4 border-t border-white/10 pt-4">
                    <label className="flex items-start gap-2.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={adultAttestation}
                        onChange={(e) => setAdultAttestation(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        I confirm that I am an adult (18+) and the Parent or Legal Guardian of{' '}
                        <strong className="text-[#f4f1ea]">{record.childDisplayName}</strong>, and
                        I consent to child-safe study progress sync under the Privacy Policy.
                      </span>
                    </label>

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction('verified')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Approve Verifiable Consent</span>
                      </button>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction('revoked')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-950/40 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Withdraw / Revoke Consent</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              !loading && (
                <p className="text-xs text-slate-400">
                  No parental consent request found for the signed-in account. If a minor signed up
                  recently, share their verification link with `?requestId=CHILD_UID`.
                </p>
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
});

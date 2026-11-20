import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Lock, Settings, ShieldCheck, Smartphone } from 'lucide-react';
import {
  OWNER_ADMIN_EMAIL,
  saveOwnerBillingConfig,
  submitUpiPaymentUnlock,
} from '../lib/firebase';
import type { BillingConfig } from '../types/studyverse';

interface UpiPaywallCardProps {
  uid: string | null;
  userEmail: string | null;
  aiQueriesUsed: number;
  freeQueryLimit: number;
  billingConfig: BillingConfig | null;
  onBillingUpdated: (cfg: BillingConfig) => void;
  onUnlocked: (submissionId: string) => void;
  onRequireSignIn: () => void;
}

export function UpiPaywallCard({
  uid,
  userEmail,
  aiQueriesUsed,
  freeQueryLimit,
  billingConfig,
  onBillingUpdated,
  onUnlocked,
  onRequireSignIn,
}: UpiPaywallCardProps) {
  const isAdmin =
    Boolean(userEmail) && userEmail?.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();

  const [utrInput, setUtrInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'number' | 'upi' | null>(null);

  // Owner admin UPI configuration state
  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [adminPhone, setAdminPhone] = useState(billingConfig?.upiNumber || '');
  const [adminUpiId, setAdminUpiId] = useState(billingConfig?.upiId || '');
  const [adminAmount, setAdminAmount] = useState(String(billingConfig?.amountInr || 99));
  const [savingConfig, setSavingConfig] = useState(false);

  const hasConfiguredUpi = Boolean(
    billingConfig && (billingConfig.upiNumber.trim() || billingConfig.upiId.trim()),
  );
  const amountInr = billingConfig?.amountInr ?? 99;
  const upiId = billingConfig?.upiId || '';
  const upiNumber = billingConfig?.upiNumber || '';

  const upiDeepLink = hasConfiguredUpi
    ? `upi://pay?pa=${encodeURIComponent(upiId || `${upiNumber}@upi`)}&pn=${encodeURIComponent(
        billingConfig?.merchantName || 'STUDYVERSE Class 10',
      )}&am=${amountInr}&cu=INR&tn=${encodeURIComponent('STUDYVERSE Conan Pro Unlock')}`
    : '';

  const handleCopy = async (text: string, field: 'number' | 'upi') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSaveAdminUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPhone.trim() && !adminUpiId.trim()) {
      setErrorMsg('Enter your UPI mobile number or UPI ID.');
      return;
    }
    setErrorMsg(null);
    setSavingConfig(true);
    try {
      const cleanPhone = adminPhone.trim();
      const nextConfig: BillingConfig = {
        upiNumber: cleanPhone || adminUpiId.trim(),
        upiId: adminUpiId.trim() || `${cleanPhone}@upi`,
        merchantName: 'STUDYVERSE Class 10',
        amountInr: Math.max(1, Math.min(5000, Number(adminAmount) || 99)),
        freeQueryLimit,
      };
      await saveOwnerBillingConfig(nextConfig);
      onBillingUpdated(nextConfig);
      setShowAdminSetup(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save UPI settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) {
      onRequireSignIn();
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const submissionId = await submitUpiPaymentUnlock({
        uid,
        upiNumber: upiNumber || upiId,
        utrReference: utrInput,
        amountInr,
      });
      setUtrInput('');
      onUnlocked(submissionId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify UTR reference.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#e5c158]/40 bg-[#05070d] p-4 text-left">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5c158]/40 bg-[#e5c158]/10 text-[#e5c158]">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#e5c158]">
              FREE LIMIT REACHED ({aiQueriesUsed}/{freeQueryLimit})
            </p>
            <h4 className="font-display text-lg font-semibold text-[#f4f1ea]">
              Unlock Unlimited Conan AI
            </h4>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAdminSetup((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#0a0d16] px-2 py-1 text-[10px] font-medium text-[#e5c158] hover:border-[#e5c158]"
          >
            <Settings className="h-3 w-3" aria-hidden="true" />
            <span>Owner UPI</span>
          </button>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        You have used your {freeQueryLimit} free quizzes & chapter queries. Pay{' '}
        <span className="font-semibold text-[#f4f1ea]">₹{amountInr}</span> once via any UPI app
        (GPay, PhonePe, Paytm, BHIM) to unlock unlimited CBSE Class 10 quizzes & chapter doubts.
      </p>

      {/* Owner-only UPI number configuration panel */}
      {isAdmin && showAdminSetup && (
        <form
          onSubmit={handleSaveAdminUpi}
          className="mt-3 space-y-2.5 rounded-lg border border-[#e5c158]/30 bg-[#0a0d16] p-3"
        >
          <p className="text-[11px] font-semibold text-[#e5c158]">
            Configure Your Owner UPI Receiver Number
          </p>
          <input
            type="text"
            value={adminPhone}
            onChange={(e) => setAdminPhone(e.target.value)}
            placeholder="Your UPI Mobile Number (e.g. 98XXXXXXXX)"
            className="w-full rounded-md border border-white/15 bg-[#05070d] px-2.5 py-1.5 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={adminUpiId}
              onChange={(e) => setAdminUpiId(e.target.value)}
              placeholder="UPI ID (optional)"
              className="w-full rounded-md border border-white/15 bg-[#05070d] px-2.5 py-1.5 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={5000}
              value={adminAmount}
              onChange={(e) => setAdminAmount(e.target.value)}
              placeholder="Amount ₹"
              className="w-full rounded-md border border-white/15 bg-[#05070d] px-2.5 py-1.5 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingConfig}
            className="w-full rounded-md bg-[#e5c158] py-1.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-60"
          >
            {savingConfig ? 'Saving UPI Details...' : 'Save Owner UPI Number'}
          </button>
        </form>
      )}

      {/* Payment instructions */}
      {hasConfiguredUpi ? (
        <div className="mt-3 space-y-2.5 rounded-lg border border-white/10 bg-[#0a0d16] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Smartphone className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
              <span>GPay · PhonePe · Paytm · BHIM</span>
            </span>
            <span className="font-mono-tabular font-semibold text-[#e5c158]">₹{amountInr}</span>
          </div>

          {upiNumber && (
            <div className="flex items-center justify-between rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1.5">
              <div>
                <span className="block text-[10px] text-slate-500">Pay to UPI Mobile Number</span>
                <span className="font-mono-tabular text-xs font-semibold text-[#f4f1ea]">
                  {upiNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(upiNumber, 'number')}
                className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
              >
                {copiedField === 'number' ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedField === 'number' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          {upiId && (
            <div className="flex items-center justify-between rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1.5">
              <div>
                <span className="block text-[10px] text-slate-500">UPI ID</span>
                <span className="font-mono-tabular text-xs text-slate-200">{upiId}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(upiId, 'upi')}
                className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
              >
                {copiedField === 'upi' ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedField === 'upi' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          <a
            href={upiDeepLink}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#e5c158]/50 bg-[#e5c158]/15 py-2 text-xs font-semibold text-[#f8e7b0] transition-colors hover:bg-[#e5c158]/25"
          >
            <span>Open Any UPI App to Pay ₹{amountInr}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <form onSubmit={handleSubmitUtr} className="space-y-2 pt-1">
            <label htmlFor="utr-input" className="block text-[11px] font-medium text-slate-300">
              Enter 12-Digit UPI Transaction / UTR Reference after paying:
            </label>
            <div className="flex gap-2">
              <input
                id="utr-input"
                type="text"
                required
                minLength={8}
                maxLength={32}
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder="e.g. 432198765432"
                className="font-mono-tabular min-w-0 flex-1 rounded-lg border border-white/15 bg-[#05070d] px-3 py-1.5 text-xs text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#e5c158] px-3 py-1.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitting ? 'Verifying...' : 'Unlock'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-white/10 bg-[#0a0d16] p-3 text-xs text-slate-300">
          <p>
            Owner UPI receiver number is not configured yet.
            {isAdmin
              ? ' Click "Owner UPI" above to add your live mobile number.'
              : ` Ask the owner (${OWNER_ADMIN_EMAIL}) to set their UPI number in Owner UPI Settings.`}
          </p>
        </div>
      )}

      {errorMsg && (
        <p className="mt-2 rounded-md border border-rose-500/30 bg-rose-950/30 px-2.5 py-1.5 text-[11px] text-rose-300">
          {errorMsg}
        </p>
      )}
    </div>
  );
}

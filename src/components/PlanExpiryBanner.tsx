import { useEffect, useMemo, useState } from 'react';
import { Clock, Sparkles, Video, X } from 'lucide-react';
import type { PlanTierId, VideoAllowanceSnapshot } from '../types/conan';

interface PlanExpiryBannerProps {
  planId: PlanTierId;
  planName: string;
  expiresAtIso?: string | null;
  videoAllowance?: VideoAllowanceSnapshot | null;
  dailyTurnsRemaining?: number | null;
  dailyTurnLimit?: number | null;
  onRenew: () => void;
  variant?: 'modal' | 'workspace';
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const THREE_DAYS_MS = 72 * 60 * 60 * 1000;

function formatTimeRemaining(ms: number): string {
  if (ms <= 0) return 'Ending now';
  const totalMinutes = Math.max(1, Math.floor(ms / (60 * 1000)));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) {
    return `${days}d ${hours}h left`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m left`;
  }
  return `${mins}m left`;
}

function getDismissStorageKey(planId: PlanTierId, expiresAtIso: string): string {
  return `conan_expiry_dismissed_${planId}_${expiresAtIso}`;
}

export function PlanExpiryBanner({
  planId,
  planName,
  expiresAtIso,
  videoAllowance,
  dailyTurnsRemaining,
  dailyTurnLimit,
  onRenew,
  variant = 'workspace',
}: PlanExpiryBannerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!expiresAtIso) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [expiresAtIso]);

  const warningState = useMemo(() => {
    if (!expiresAtIso || planId === 'free') return null;
    const expiresMs = Date.parse(expiresAtIso);
    if (!Number.isFinite(expiresMs)) return null;
    const remainingMs = expiresMs - nowMs;
    if (remainingMs <= 0) return null;

    // 1-day plan (daily_pass): warn 6 hours before expiry.
    // Longer plans (weekly, monthly, quarterly, annual, trial, legacy): warn 3 days (72h) before expiry.
    const thresholdMs = planId === 'daily_pass' ? SIX_HOURS_MS : THREE_DAYS_MS;
    if (remainingMs > thresholdMs) return null;

    const storageKey = getDismissStorageKey(planId, expiresAtIso);
    let alreadyDismissed = dismissedKey === storageKey;
    if (!alreadyDismissed) {
      try {
        alreadyDismissed = window.localStorage.getItem(storageKey) === '1';
      } catch {
        alreadyDismissed = false;
      }
    }
    if (alreadyDismissed) return null;

    return {
      storageKey,
      timeLabel: formatTimeRemaining(remainingMs),
      isDailyPass: planId === 'daily_pass',
    };
  }, [planId, expiresAtIso, nowMs, dismissedKey]);

  if (!warningState) return null;

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(warningState.storageKey, '1');
    } catch {
      // ignore storage errors
    }
    setDismissedKey(warningState.storageKey);
  };

  const usageParts: string[] = [];
  if (videoAllowance) {
    if (videoAllowance.displayMode === 'unlimited_fair_use' || videoAllowance.isUnlimited) {
      usageParts.push('Videos: Unlimited (fair use)');
    } else if (videoAllowance.displayMode === 'daily_metered') {
      const hqLeft = videoAllowance.highQualityRemaining ?? 0;
      const hqLimit = videoAllowance.highQualityLimit ?? 0;
      const lqLeft = videoAllowance.lowQualityRemaining ?? 0;
      const lqLimit = videoAllowance.lowQualityLimit ?? 0;
      usageParts.push(`Videos left: ${hqLeft}/${hqLimit} HD · ${lqLeft}/${lqLimit} Fast`);
    } else if (typeof videoAllowance.remainingCount === 'number') {
      usageParts.push(
        `Videos left: ${videoAllowance.remainingCount}/${videoAllowance.totalLifetimeLimit ?? 3}`,
      );
    }
  }

  if (
    typeof dailyTurnsRemaining === 'number' &&
    typeof dailyTurnLimit === 'number' &&
    dailyTurnLimit > 0
  ) {
    usageParts.push(`Turns left today: ${Math.max(0, dailyTurnsRemaining)}/${dailyTurnLimit}`);
  }

  const containerClass =
    variant === 'modal'
      ? 'mt-4 rounded-2xl border border-amber-400/40 bg-amber-500/[0.1] px-4 py-3 text-xs text-amber-50'
      : 'border-b border-amber-400/35 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 sm:px-4 dark:bg-amber-500/[0.12] dark:text-amber-50';

  const renewBtnClass =
    variant === 'modal'
      ? 'inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300'
      : 'inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-amber-600 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300';

  const closeBtnClass =
    variant === 'modal'
      ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-200 transition-colors hover:bg-white/10 hover:text-white'
      : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-800 transition-colors hover:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-white/10';

  return (
    <div role="status" aria-live="polite" className={containerClass}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-300" aria-hidden="true" />
            <span>
              Your {planName} ends soon — <span className="font-mono-tabular">{warningState.timeLabel}</span>
            </span>
          </div>
          {usageParts.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] opacity-90">
              {usageParts.map((part) => (
                <span key={part} className="inline-flex items-center gap-1 font-mono-tabular">
                  {part.startsWith('Videos') ? (
                    <Video className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  {part}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onRenew} className={renewBtnClass}>
            <span>Renew Pass</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close expiry reminder"
            title="Dismiss reminder"
            className={closeBtnClass}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { syncAnalyticsConsent } from '../lib/analytics';
import { isNativeAndroidApp } from '../lib/platform';
import type { PublicPageView } from '../lib/seo';

const CONSENT_STORAGE_KEY = 'conan_dpdp_consent_v1';

interface DpdpConsentBannerProps {
  onNavigatePage: (view: PublicPageView) => void;
}

export function DpdpConsentBanner({ onNavigatePage }: DpdpConsentBannerProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isNativeAndroidApp()) return undefined;
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!saved) {
        const timer = window.setTimeout(() => setVisible(true), 1200);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage access errors in restricted browsers
    }
    return undefined;
  }, []);

  const savePreference = (choice: 'essential' | 'accepted') => {
    try {
      window.localStorage.setItem(
        CONSENT_STORAGE_KEY,
        JSON.stringify({
          choice,
          nonPersonalizedAdsOnly: true,
          updatedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // Ignore storage write errors
    }
    syncAnalyticsConsent(choice);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Privacy and DPDP Act consent notice"
      className="fixed right-3 bottom-3 left-3 z-50 rounded-2xl border border-white/14 bg-[#070b18]/95 px-4 py-3 text-xs text-slate-200 shadow-2xl backdrop-blur-md sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm sm:px-4 sm:py-3.5"
    >
      <div className="flex flex-col gap-2.5">
        <p className="leading-relaxed text-slate-300">
          Essential cookies keep sign-in secure under India’s{' '}
          <button
            type="button"
            onClick={() => onNavigatePage('dpdp-compliance')}
            className="font-medium text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
          >
            DPDP Act, 2023
          </button>
          .{' '}
          <button
            type="button"
            onClick={() => onNavigatePage('privacy-policy')}
            className="font-medium text-slate-200 underline underline-offset-2 hover:text-white"
          >
            Privacy Policy
          </button>
        </p>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => savePreference('essential')}
            className="min-h-[36px] rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => savePreference('accepted')}
            className="min-h-[36px] rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 whitespace-nowrap"
          >
            Accept
          </button>
        </div>
      </div>
    </aside>
  );
}

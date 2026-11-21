import { memo, useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number };
  }
}

export type AdPlacement = 'home-below-subjects' | 'subject-bottom' | 'chapter-mid';

interface AdSlotProps {
  placement: AdPlacement;
  slotId?: string;
  className?: string;
}

const ADSENSE_ENABLED =
  String(import.meta.env.VITE_ADSENSE_ENABLED || '').trim().toLowerCase() === 'true';
const ADSENSE_CLIENT_ID = (
  import.meta.env.VITE_ADSENSE_CLIENT_ID || 'ca-pub-2382170229648190'
).trim();
const VALID_CLIENT_ID = /^ca-pub-\d{10,}$/.test(ADSENSE_CLIENT_ID);

const ENV_SLOT_IDS: Record<AdPlacement, string> = {
  'home-below-subjects': (import.meta.env.VITE_ADSENSE_SLOT_HOME || '').trim(),
  'subject-bottom': (import.meta.env.VITE_ADSENSE_SLOT_SUBJECT || '').trim(),
  'chapter-mid': (import.meta.env.VITE_ADSENSE_SLOT_CHAPTER || '').trim(),
};

let adsenseScriptLoaded = false;

function ensureAdSenseScriptLoaded(clientId: string) {
  if (typeof document === 'undefined' || adsenseScriptLoaded) return;
  adsenseScriptLoaded = true;

  // Enforce child/teen safeguards: request strictly non-personalized ads across the platform
  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.requestNonPersonalizedAds = 1;

  const existingScript = document.querySelector(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
  );
  if (!existingScript && !document.getElementById('studyverse-adsense-script')) {
    const script = document.createElement('script');
    script.id = 'studyverse-adsense-script';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    document.head.appendChild(script);
  }
}

/**
 * Configurable, student-safe AdSense container:
 * - Gracefully disabled when VITE_ADSENSE_ENABLED is false or unset (zero scripts or boxes rendered).
 * - Ready for activation once approved by setting VITE_ADSENSE_ENABLED="true",
 *   VITE_ADSENSE_CLIENT_ID, and the corresponding VITE_ADSENSE_SLOT_* env vars (or slotId prop).
 * - Reserves fixed vertical height when active to prevent Cumulative Layout Shift (CLS).
 * - Never auto-refreshes, never prompts clicks, and marks requests child/teen-safe & non-personalized.
 */
export const AdSlot = memo(function AdSlot({ placement, slotId, className = '' }: AdSlotProps) {
  const resolvedSlotId = (slotId || ENV_SLOT_IDS[placement] || '').trim();
  const hasValidSlot = /^\d{6,}$/.test(resolvedSlotId);
  const canRenderAd = ADSENSE_ENABLED && VALID_CLIENT_ID && hasValidSlot;
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!canRenderAd || pushedRef.current) {
      return;
    }
    ensureAdSenseScriptLoaded(ADSENSE_CLIENT_ID);
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore AdSense initialization timing issues safely
    }
  }, [canRenderAd, resolvedSlotId, placement]);

  if (!canRenderAd) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      data-ad-placement={placement}
      className={`my-8 rounded-2xl border border-white/10 bg-[#080b13] px-4 py-4 text-center ${className}`}
    >
      <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.18em] text-slate-500">
        Advertisement · Non-Personalized Student Safe
      </p>
      <div className="mx-auto flex min-h-[100px] w-full max-w-4xl items-center justify-center overflow-hidden">
        <ins
          className="adsbygoogle block w-full"
          style={{ display: 'block', minHeight: '90px' }}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={resolvedSlotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
          data-npa-on-unknown-consent="true"
          data-tag-for-child-directed-treatment="1"
          data-tag-for-under-age-of-consent="1"
        />
      </div>
    </aside>
  );
});

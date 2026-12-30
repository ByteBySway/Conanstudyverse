/**
 * Privacy-safe Google Analytics 4 (GA4) loader & funnel event tracker.
 *
 * - Uses `VITE_GA_MEASUREMENT_ID` when provided, otherwise defaults to `G-FB42PVL3CV`.
 * - Reuses the Google tag loaded by `index.html` without double-loading or double-firing page views.
 * - Honors the user's DPDP consent banner preference (`conan_dpdp_consent_v1`).
 * - Disables Google Signals and ad personalization for student/minor safety.
 */

const DEFAULT_GA_MEASUREMENT_ID = 'G-FB42PVL3CV';
const CONSENT_STORAGE_KEY = 'conan_dpdp_consent_v1';
const GA_ID_PATTERN = /^G-[A-Z0-9]{4,16}$/i;
const FIRST_ANSWER_SESSION_KEY = 'conan_ga_first_answer_fired_v1';

export type AnalyticsEventName =
  | 'sign_up'
  | 'first_answer'
  | 'quiz_started'
  | 'quiz_completed'
  | 'limit_reached'
  | 'upgrade_clicked'
  | 'payment_success'
  | 'duel_created'
  | 'duel_invited'
  | 'duel_joined'
  | 'duel_completed'
  | 'daily_drop_completed'
  | 'referral_converted'
  | 'returning_user';

type AnalyticsParams = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __CONAN_GA4_ID__?: string;
  }
}

let initialized = false;
let activeMeasurementId: string | null = null;
let lastTrackedPath: string | null = null;

function getMeasurementId(): string | null {
  const envRaw = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
  const raw = envRaw || DEFAULT_GA_MEASUREMENT_ID;
  if (!raw || !GA_ID_PATTERN.test(raw)) return null;
  return raw.toUpperCase();
}

function isConsentDeclined(): boolean {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { choice?: string };
    return parsed?.choice === 'essential';
  } catch {
    return false;
  }
}

export function initAnalytics(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const measurementId = getMeasurementId();
  if (!measurementId) return false;
  if (isConsentDeclined()) return false;
  if (initialized && activeMeasurementId === measurementId) return true;

  // Reuse the tag already initialized by index.html to avoid duplicate loads or page views.
  if (window.__CONAN_GA4_ID__ === measurementId && typeof window.gtag === 'function') {
    activeMeasurementId = measurementId;
    initialized = true;
    lastTrackedPath = window.location.pathname;
    return true;
  }

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
    window.gtag('js', new Date());
  }

  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'granted',
  });
  window.gtag('config', measurementId, {
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    send_page_view: true,
  });

  if (!document.querySelector('script[data-conan-ga4="1"]')) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(measurementId)}`;
    script.dataset.conanGa4 = '1';
    document.head.appendChild(script);
  }

  window.__CONAN_GA4_ID__ = measurementId;
  activeMeasurementId = measurementId;
  initialized = true;
  lastTrackedPath = window.location.pathname;
  return true;
}

export function syncAnalyticsConsent(choice: 'essential' | 'accepted'): void {
  if (typeof window === 'undefined') return;
  if (choice === 'essential') {
    if (window.gtag) {
      window.gtag('consent', 'update', {
        analytics_storage: 'denied',
      });
    }
    return;
  }
  const ok = initAnalytics();
  if (ok && window.gtag) {
    window.gtag('consent', 'update', {
      analytics_storage: 'granted',
    });
  }
}

export function trackPageView(pagePath: string, pageTitle?: string): void {
  if (typeof window === 'undefined') return;
  if (!initialized && !initAnalytics()) return;
  if (isConsentDeclined() || !window.gtag || !activeMeasurementId) return;
  if (lastTrackedPath === pagePath) return;

  lastTrackedPath = pagePath;
  window.gtag('event', 'page_view', {
    page_path: pagePath,
    page_location: window.location.href,
    page_title: pageTitle || document.title,
    send_to: activeMeasurementId,
  });
}

export function trackEvent(eventName: AnalyticsEventName, params?: AnalyticsParams): void {
  if (typeof window === 'undefined') return;
  if (!initialized && !initAnalytics()) return;
  if (isConsentDeclined() || !window.gtag) return;

  const cleanParams: Record<string, string | number | boolean> = {};
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) cleanParams[key] = value;
    }
  }

  window.gtag('event', eventName, cleanParams);
}

export function trackFirstAnswerOnce(params: {
  surface: 'chat' | 'learn';
  isGuest: boolean;
}): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.sessionStorage.getItem(FIRST_ANSWER_SESSION_KEY) === '1') return;
    window.sessionStorage.setItem(FIRST_ANSWER_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors
  }
  trackEvent('first_answer', {
    surface: params.surface,
    is_guest: params.isGuest,
  });
}

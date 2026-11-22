import type { PyqSubjectSlug, SubjectId } from '../types/studyverse';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

export const DEFAULT_GA_MEASUREMENT_ID = 'G-FZ038QMQEF';
const GA_MEASUREMENT_ID = (
  import.meta.env.VITE_GA_MEASUREMENT_ID || DEFAULT_GA_MEASUREMENT_ID
).trim();
const VALID_GA_ID = /^(G|AW|DC)-[A-Z0-9]{6,}$/i.test(GA_MEASUREMENT_ID);
const CONSENT_STORAGE_KEY = 'studyverse_analytics_consent_v1';

let initialized = false;
let lastTrackedPath = '';
let analyticsConsented = true;

try {
  if (typeof window !== 'undefined') {
    const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (stored === 'false') {
      analyticsConsented = false;
      if (VALID_GA_ID) {
        window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
      }
    }
  }
} catch {
  // Ignore storage access errors
}

export function setAnalyticsConsent(granted: boolean): void {
  analyticsConsented = granted;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, granted ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
  if (VALID_GA_ID) {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = !granted;
  }
  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: granted ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }
}

export function getAnalyticsConsent(): boolean {
  return analyticsConsented;
}

/**
 * Coordinates Google Analytics 4 initialization without creating duplicate tags:
 * - Detects if the global Google tag (gtag.js) is already installed in index.html.
 * - Only injects a script/config if a different Measurement ID override is not yet loaded.
 * - Enforces student privacy flags & DPDP analytics consent state.
 */
export function initAnalytics(): void {
  if (typeof window === 'undefined' || initialized || !VALID_GA_ID) {
    return;
  }
  initialized = true;

  window[`ga-disable-${GA_MEASUREMENT_ID}`] = !analyticsConsented;

  const existingTagForId = document.querySelector(
    `script[src*="googletagmanager.com/gtag/js"][src*="${encodeURIComponent(GA_MEASUREMENT_ID)}"]`,
  );

  if (existingTagForId && typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: analyticsConsented ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    return;
  }

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
  }

  window.gtag('consent', 'default', {
    analytics_storage: analyticsConsented ? 'granted' : 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  window.gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    restricted_data_processing: true,
  });

  const anyGtagScript = document.querySelector('script[src*="googletagmanager.com/gtag/js"]');
  if (!anyGtagScript && !document.getElementById('studyverse-ga4-script')) {
    const script = document.createElement('script');
    script.id = 'studyverse-ga4-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
    document.head.appendChild(script);
  }
}

function safeEvent(eventName: string, params: Record<string, string | number | boolean>): void {
  if (
    typeof window === 'undefined' ||
    !VALID_GA_ID ||
    !analyticsConsented ||
    typeof window.gtag !== 'function'
  ) {
    return;
  }
  window.gtag('event', eventName, params);
}

export function trackPageView(pagePath: string, pageTitle: string): void {
  if (!pagePath || lastTrackedPath === pagePath) {
    return;
  }
  lastTrackedPath = pagePath;

  safeEvent('page_view', {
    page_path: pagePath,
    page_title: pageTitle,
    page_location:
      typeof window !== 'undefined' ? `${window.location.origin}${pagePath}` : pagePath,
  });
}

export function trackChapterVisit(
  subjectId: SubjectId,
  chapterNumber: number,
  chapterTitle: string,
): void {
  safeEvent('chapter_visit', {
    subject_id: subjectId,
    chapter_number: chapterNumber,
    chapter_title: chapterTitle,
  });
}

export function trackVideoClick(
  subjectId: SubjectId,
  chapterId: string,
  channel: string,
): void {
  safeEvent('chapter_video_click', {
    subject_id: subjectId,
    chapter_id: chapterId,
    educator_channel: channel,
  });
}

export function trackFocusSession(focusMinutesAdded: number): void {
  safeEvent('focus_session_logged', {
    focus_minutes: focusMinutesAdded,
  });
}

export function trackVerifiedNotesClick(
  subjectId: SubjectId,
  chapterId: string,
  provider: string,
): void {
  safeEvent('verified_notes_click', {
    subject_id: subjectId,
    chapter_id: chapterId,
    provider,
  });
}

export function trackPyqPaperDownload(
  subjectSlug: PyqSubjectSlug,
  year: number,
  examinationType: string,
): void {
  safeEvent('pyq_paper_open', {
    subject_slug: subjectSlug,
    exam_year: year,
    exam_type: examinationType,
  });
}

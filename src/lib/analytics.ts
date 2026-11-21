import type { SubjectId } from '../types/studyverse';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const DEFAULT_GA_MEASUREMENT_ID = 'G-FZ038QMQEF';
const GA_MEASUREMENT_ID = (
  import.meta.env.VITE_GA_MEASUREMENT_ID || DEFAULT_GA_MEASUREMENT_ID
).trim();
const VALID_GA_ID = /^(G|AW|DC)-[A-Z0-9]{6,}$/i.test(GA_MEASUREMENT_ID);

let initialized = false;
let lastTrackedPath = '';

/**
 * Coordinates Google Analytics 4 initialization without creating duplicate tags:
 * - Detects if the global Google tag (gtag.js) is already installed in index.html.
 * - Only injects a script/config if a different Measurement ID override is not yet loaded.
 * - Enforces student privacy flags (anonymized IP, no Google Signals, no ad personalization).
 */
export function initAnalytics(): void {
  if (typeof window === 'undefined' || initialized || !VALID_GA_ID) {
    return;
  }
  initialized = true;

  const existingTagForId = document.querySelector(
    `script[src*="googletagmanager.com/gtag/js"][src*="${encodeURIComponent(GA_MEASUREMENT_ID)}"]`,
  );

  if (existingTagForId && typeof window.gtag === 'function') {
    return;
  }

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
  }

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
  if (typeof window === 'undefined' || !VALID_GA_ID || typeof window.gtag !== 'function') {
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

export function trackQuizStart(
  subjectId: SubjectId,
  chapterId: string,
  fromWatchedTopic: boolean,
): void {
  safeEvent('quiz_start', {
    subject_id: subjectId,
    chapter_id: chapterId,
    from_watched_topic: fromWatchedTopic,
  });
}

export function trackQuizComplete(
  subjectId: SubjectId,
  chapterId: string,
  score: number,
  totalQuestions: number,
): void {
  safeEvent('quiz_complete', {
    subject_id: subjectId,
    chapter_id: chapterId,
    score,
    total_questions: totalQuestions,
  });
}

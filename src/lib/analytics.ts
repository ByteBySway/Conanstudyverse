import type { SubjectId } from '../types/studyverse';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_MEASUREMENT_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
const VALID_GA_ID = /^(G|AW|DC)-[A-Z0-9]{6,}$/i.test(GA_MEASUREMENT_ID);

let initialized = false;

/**
 * Initializes Google Analytics 4 lazily and strictly with child/student privacy safeguards:
 * - No ad personalization
 * - No Google Signals cross-device remarketing
 * - Anonymized IP and restricted data processing
 * - Completely inactive if VITE_GA_MEASUREMENT_ID is unset
 */
export function initAnalytics(): void {
  if (typeof window === 'undefined' || initialized || !VALID_GA_ID) {
    return;
  }
  initialized = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };

  window.gtag('js', new Date());
  window.gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    restricted_data_processing: true,
  });

  const scriptId = 'studyverse-ga4-script';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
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

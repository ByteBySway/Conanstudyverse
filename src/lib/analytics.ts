/**
 * Analytics stub — all Google tags (GA4 / GTM) have been removed.
 * Exports are kept as no-ops so existing components stay clean without loading any external tag scripts.
 */

export type AnalyticsEventName =
  | 'sign_up'
  | 'first_answer'
  | 'quiz_started'
  | 'quiz_completed'
  | 'limit_reached'
  | 'upgrade_clicked'
  | 'payment_success';

type AnalyticsParams = Record<string, string | number | boolean | undefined>;

export function initAnalytics(): boolean {
  return false;
}

export function syncAnalyticsConsent(_choice: 'essential' | 'accepted'): void {
  // No Google tags installed
}

export function trackPageView(_pagePath: string, _pageTitle?: string): void {
  // No Google tags installed
}

export function trackEvent(_eventName: AnalyticsEventName, _params?: AnalyticsParams): void {
  // No Google tags installed
}

export function trackFirstAnswerOnce(_params: {
  surface: 'chat' | 'learn';
  isGuest: boolean;
}): void {
  // No Google tags installed
}

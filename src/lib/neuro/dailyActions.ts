import type { DailyActionLink } from './types';

function formatGoogleCalendarDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildWhatsAppDraftUrl(message: string, phoneDigits?: string): string {
  const cleanPhone = (phoneDigits || '').replace(/\D/g, '');
  const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message.trim())}`;
}

export function buildGoogleCalendarReminderUrl(params: {
  title: string;
  details?: string;
  startTime?: Date;
  durationMinutes?: number;
}): string {
  const start = params.startTime || new Date(Date.now() + 60 * 60 * 1000);
  const end = new Date(start.getTime() + (params.durationMinutes || 45) * 60 * 1000);
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', params.title.trim() || 'CONAN NEURO Study Session');
  url.searchParams.set('dates', `${formatGoogleCalendarDate(start)}/${formatGoogleCalendarDate(end)}`);
  if (params.details?.trim()) {
    url.searchParams.set('details', params.details.trim());
  }
  return url.toString();
}

export function buildWebSearchUrl(query: string): string {
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('q', query.trim());
  return url.toString();
}

export function getQuickDailyActions(topicHint = 'Class 10 Physics Revision'): DailyActionLink[] {
  return [
    {
      id: 'wa-study-group',
      kind: 'whatsapp',
      title: 'WhatsApp Study Share',
      subtitle: 'Pre-filled revision note draft',
      href: buildWhatsAppDraftUrl(
        `Hey! Doing ${topicHint} right now on CONAN NEURO. Let's revise the key formulas together tonight!`,
      ),
    },
    {
      id: 'cal-revision',
      kind: 'calendar',
      title: 'Set Revision Reminder',
      subtitle: '45 min Google Calendar slot',
      href: buildGoogleCalendarReminderUrl({
        title: topicHint,
        details: 'Quick active recall + formula drill with CONAN NEURO.',
        durationMinutes: 45,
      }),
    },
    {
      id: 'web-ncert',
      kind: 'search',
      title: 'Search NCERT Notes',
      subtitle: 'Instant web lookup',
      href: buildWebSearchUrl(`${topicHint} NCERT PDF notes`),
    },
  ];
}

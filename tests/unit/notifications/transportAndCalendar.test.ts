import { describe, expect, it } from 'vitest';
import { readCalendarUrl } from '@/core/calendar/calendarFeed';
import {
  createNotificationTransport,
  isValidTransportEndpoint,
} from '@/core/notifications';

describe('Calendar webcal & NotificationTransport', () => {
  it('конвертирует Apple iCloud webcal:// ссылки в https://', () => {
    expect(readCalendarUrl('webcal://p123-caldav.icloud.com/published/2/abc')).toBe(
      'https://p123-caldav.icloud.com/published/2/abc',
    );
    expect(readCalendarUrl('https://calendar.google.com/calendar/ical/test/basic.ics')).toBe(
      'https://calendar.google.com/calendar/ical/test/basic.ics',
    );
    expect(readCalendarUrl('http://localhost/cal.ics')).toBeUndefined();
  });

  it('валидирует эндпоинты транспорта уведомлений (OpenStream Nexus)', () => {
    expect(isValidTransportEndpoint('none', '')).toBe(true);
    expect(isValidTransportEndpoint('websocket', 'wss://nexus.example.com/ws')).toBe(true);
    expect(isValidTransportEndpoint('websocket', 'https://nexus.example.com/ws')).toBe(false);
    expect(isValidTransportEndpoint('webhook', 'https://nexus.example.com/hook')).toBe(true);
    expect(isValidTransportEndpoint('sse', 'https://nexus.example.com/events')).toBe(true);
    expect(isValidTransportEndpoint('webhook', 'javascript:alert(1)')).toBe(false);

    const idle = createNotificationTransport({ mode: 'none' }, () => undefined);
    expect(idle.status).toBe('idle');

    const ws = createNotificationTransport(
      { mode: 'websocket', endpointUrl: 'wss://nexus.example.com/ws' },
      () => undefined,
    );
    expect(ws.status).toBe('configured');
  });
});

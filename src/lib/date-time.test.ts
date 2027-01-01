import { describe, expect, it, vi } from 'vitest';
import { formatDateTime, formatTime } from './date-time';

const WINTER = '2027-01-01T18:17:05Z';
const SUMMER = '2026-07-01T18:17:05Z';

describe('a date with its time', () => {
  it.each([
    ['Asia/Kolkata', WINTER, '1 Jan 2027, 11:47 PM IST'],
    ['Europe/London', WINTER, '1 Jan 2027, 6:17 PM GMT'],
    ['Europe/London', SUMMER, '1 Jul 2026, 7:17 PM BST'],
    ['Europe/Berlin', WINTER, '1 Jan 2027, 7:17 PM CET'],
    ['Europe/Berlin', SUMMER, '1 Jul 2026, 8:17 PM CEST'],
    ['Europe/Dublin', SUMMER, '1 Jul 2026, 7:17 PM IST'],
    ['America/New_York', WINTER, '1 Jan 2027, 1:17 PM EST'],
    ['America/New_York', SUMMER, '1 Jul 2026, 2:17 PM EDT'],
    ['Australia/Sydney', WINTER, '2 Jan 2027, 5:17 AM AEDT'],
    ['Australia/Sydney', SUMMER, '2 Jul 2026, 4:17 AM AEST'],
    ['Africa/Johannesburg', WINTER, '1 Jan 2027, 8:17 PM SAST'],
    ['UTC', WINTER, '1 Jan 2027, 6:17 PM UTC'],
  ])('has the familiar name of %s at %s', (timeZone, at, text) => {
    expect(formatDateTime(at, { timeZone })).toBe(text);
  });

  it('has the offset of a zone without an English name', () => {
    expect(formatDateTime(WINTER, { timeZone: 'Asia/Kathmandu' })).toBe(
      '2 Jan 2027, 12:02 AM GMT+5:45',
    );
  });

  it('calls an offset of nothing GMT, which Chrome does not in a London winter', () => {
    const parts = {
      day: '1',
      month: 'Jan',
      year: '2027',
      hour: '6',
      minute: '17',
      dayPeriod: 'PM',
    };
    vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue(
      Object.entries({ ...parts, timeZoneName: 'GMT+0' }).map(([type, value]) => ({
        type: type as Intl.DateTimeFormatPartTypes,
        value,
      })),
    );
    expect(formatDateTime(WINTER, { timeZone: 'Europe/London' })).toBe('1 Jan 2027, 6:17 PM GMT');
  });

  it('says midnight and noon as people do, and months with three letters', () => {
    const timeZone = 'UTC';
    expect(formatDateTime('2026-09-05T00:00:00Z', { timeZone })).toBe('5 Sep 2026, 12:00 AM UTC');
    expect(formatDateTime('2026-09-05T12:00:00Z', { timeZone })).toBe('5 Sep 2026, 12:00 PM UTC');
  });

  it('has seconds only where somebody asks for them', () => {
    const timeZone = 'Asia/Kolkata';
    expect(formatDateTime(WINTER, { timeZone, seconds: true })).toBe('1 Jan 2027, 11:47:05 PM IST');
    expect(formatTime(WINTER, { timeZone, seconds: true })).toBe('11:47:05 PM IST');
  });
});

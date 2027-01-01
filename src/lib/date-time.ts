/**
 * Each locale only knows the short names of zones that its readers use, such as IST for en-IN and BST for
 * en-GB. All others get an offset. These together have a name for every zone that has one in English.
 */
const LOCALES = [
  'en-US',
  'en-GB',
  'en-IN',
  'en-IE',
  'en-AU',
  'en-NZ',
  'en-CA',
  'en-ZA',
  'en-SG',
  'en-HK',
  'en-GU',
];

/** What `Intl` writes for a zone without a name, such as GMT+5:30. */
const OFFSET = /^(?:GMT|UTC)[+-]/;

const formatters = new Map<string, Intl.DateTimeFormat>();

type Parts = Partial<Record<Intl.DateTimeFormatPartTypes, string>>;

function partsOf(iso: string, timeZone: string, locale = 'en-US'): Parts {
  const key = `${locale} ${timeZone}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      timeZone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    });
    formatters.set(key, formatter);
  }
  return Object.fromEntries(
    formatter.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  );
}

/** The time zone of the browser, such as Asia/Kolkata. */
export const browserTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The short name that a zone has at this moment, because summer time has another one. */
export function zoneName(iso: string, timeZone: string): string {
  const names = LOCALES.map((locale) => partsOf(iso, timeZone, locale).timeZoneName ?? '');
  // Chrome writes GMT+0 for London in winter.
  return names.find((name) => !OFFSET.test(name)) ?? names[0]?.replace(/\+0$/, '') ?? '';
}

interface TimeOptions {
  /** Where the order and the exact time matter. */
  seconds?: boolean;
  timeZone?: string;
}

/** Such as "11:47 PM IST". */
export function formatTime(iso: string, options: TimeOptions = {}): string {
  const { seconds = false, timeZone = browserTimeZone() } = options;
  const { hour, minute, second, dayPeriod } = partsOf(iso, timeZone);
  const time = [hour, minute, ...(seconds ? [second] : [])].join(':');
  return `${time} ${dayPeriod} ${zoneName(iso, timeZone)}`;
}

/** Such as "1 Jan 2027, 11:47 PM IST", the same for everybody in this zone. */
export function formatDateTime(iso: string, options: TimeOptions = {}): string {
  const { day, month, year } = partsOf(iso, options.timeZone ?? browserTimeZone());
  return `${day} ${month} ${year}, ${formatTime(iso, options)}`;
}

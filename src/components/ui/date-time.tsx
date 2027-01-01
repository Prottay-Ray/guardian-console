import { browserTimeZone, formatDateTime, formatTime, zoneName } from '@/lib/date-time';
import { Tooltip } from './tooltip';

interface DateTimeProps {
  /** As the server sends it. */
  at: string;
  /** To the second, where the order and the exact time matter. */
  seconds?: boolean;
  /** For a moment of today, which needs no date. */
  timeOnly?: boolean;
}

/**
 * When something happened or will happen, in the time zone of the browser. The short name of a zone can mean
 * several ones, so the tooltip and screen readers say which one it is, and the same time in UTC.
 */
export function DateTime({ at, seconds = false, timeOnly = false }: DateTimeProps) {
  const exactly = `${browserTimeZone()}, ${formatDateTime(at, { seconds, timeZone: 'UTC' })}`;
  return (
    <Tooltip label={exactly}>
      <time dateTime={at}>
        {together(timeOnly ? formatTime(at, { seconds }) : formatDateTime(at, { seconds }))}
        <span className="sr-only select-none"> ({exactly})</span>
      </time>
    </Tooltip>
  );
}

/** Where there is no room, the time goes to the next line, and never only the zone or the year. */
const together = (text: string) => text.replace(/(?<!,) /g, '\u00a0');

/** The time zone of the browser, with the name that it has beside a time of this moment. */
export function TimeZone({ at }: { at: string }) {
  const exactly = browserTimeZone();
  return (
    <Tooltip label={exactly}>
      <span>
        {zoneName(at, exactly)}
        <span className="sr-only select-none"> ({exactly})</span>
      </span>
    </Tooltip>
  );
}

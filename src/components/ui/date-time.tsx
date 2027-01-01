import { browserTimeZone, formatDateTime, formatTime } from '@/lib/date-time';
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
        {timeOnly ? formatTime(at, { seconds }) : formatDateTime(at, { seconds })}
        <span className="sr-only select-none"> ({exactly})</span>
      </time>
    </Tooltip>
  );
}

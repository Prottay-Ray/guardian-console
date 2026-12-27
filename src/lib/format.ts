const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

/** To the second, where the order and the exact time matter. */
export function formatTimestamp(iso: string): string {
  return timestamp.format(new Date(iso));
}

const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

/** For a moment within the next minutes, to the second. */
export function formatTime(iso: string): string {
  return time.format(new Date(iso));
}

const UNITS = [
  { ms: 86_400_000, label: 'day', plural: 'days' },
  { ms: 3_600_000, label: 'h', plural: 'h' },
  { ms: 60_000, label: 'min', plural: 'min' },
  { ms: 1000, label: 's', plural: 's' },
  { ms: 1, label: 'ms', plural: 'ms' },
] as const;

/** Formats exactly: 90000 becomes "1 min 30 s", never a rounded value. */
export function formatDuration(ms: number): string {
  if (ms === 0) {
    return '0 s';
  }
  const parts: string[] = [];
  let rest = ms;
  for (const unit of UNITS) {
    const amount = Math.floor(rest / unit.ms);
    if (amount > 0) {
      parts.push(`${amount} ${amount === 1 ? unit.label : unit.plural}`);
      rest -= amount * unit.ms;
    }
  }
  return parts.join(' ');
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

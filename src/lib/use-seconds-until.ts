import { useEffect, useState } from 'react';

/** Counts down to a moment, and stays at 0 once it has come. */
export function useSecondsUntil(iso: string): number {
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((Date.parse(iso) - now) / 1000));
  const isAhead = seconds > 0;
  useEffect(() => {
    if (!isAhead) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isAhead]);
  return seconds;
}

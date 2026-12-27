import { useEffect, useState } from 'react';

/** The current time, which moves on as soon as one of these moments has come. */
export function useMoments(moments: readonly string[]): number {
  const [now, setNow] = useState(() => Date.now());
  const next = Math.min(...moments.map((it) => Date.parse(it)).filter((it) => it > now));
  useEffect(() => {
    if (!Number.isFinite(next)) {
      return;
    }
    // A timer can be a little early, and would then never come again.
    const timer = setTimeout(() => setNow(Math.max(Date.now(), next)), next - Date.now());
    return () => clearTimeout(timer);
  }, [next]);
  return now;
}

export function useIsAhead(moment: string): boolean {
  return Date.parse(moment) > useMoments([moment]);
}

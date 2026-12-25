import { useEffect, useState } from 'react';

/** Long enough to watch how a service is deployed. */
const IN_USE_MS = 10 * 60_000;
const SIGNS_OF_USE = ['pointerdown', 'keydown', 'focus'] as const;

/**
 * How often to ask the server again, for `refetchInterval`. It stops once nobody has used the page for
 * a while, because every request keeps the session, and a page left open must not stay signed in.
 */
export function usePolling(intervalMs: number): number | false {
  const [isInUse, setInUse] = useState(true);
  useEffect(() => {
    let timer = 0;
    const noteUse = () => {
      setInUse(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setInUse(false), IN_USE_MS);
    };
    noteUse();
    SIGNS_OF_USE.forEach((sign) => window.addEventListener(sign, noteUse, true));
    return () => {
      window.clearTimeout(timer);
      SIGNS_OF_USE.forEach((sign) => window.removeEventListener(sign, noteUse, true));
    };
  }, []);
  return isInUse ? intervalMs : false;
}

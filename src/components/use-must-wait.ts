import { useEffect, useState } from 'react';
import { isServerBusy } from '@/api/errors';

/** True while the server is too busy for another try. */
export function useMustWait(error: unknown): boolean {
  const retryAt = isServerBusy(error) ? error.retryAt : null;
  const [passed, setPassed] = useState<number | null>(null);
  useEffect(() => {
    if (retryAt === null) {
      return;
    }
    const timer = setTimeout(() => setPassed(retryAt), retryAt - Date.now());
    return () => clearTimeout(timer);
  }, [retryAt]);
  return retryAt !== null && retryAt !== passed;
}

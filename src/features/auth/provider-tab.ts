import { useCallback, useEffect, useState } from 'react';
import { authApi } from '@/api/endpoints';

/*
 * Someone who has work open signs in or confirms in a second tab. The page they come from stays as it
 * is, so nothing they entered has to be stored anywhere.
 */

/** Where the second tab ends. */
export const RETURN_PATH = '/sign-in/done';
const CHANNEL = 'guardian-provider';

interface Return {
  /** Why it did not work, or null when it did. */
  error: string | null;
}

/** Tells the tab where the work is how it went, and closes this one if the browser allows it. */
export function finishProviderTab(error: string | null): void {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage({ error } satisfies Return);
  channel.close();
  window.close();
}

export type ProviderTab =
  | { kind: 'closed' }
  | { kind: 'open' }
  /** The browser did not let the page open a tab. */
  | { kind: 'blocked' }
  | { kind: 'failed'; error: string }
  | { kind: 'done' };

/** Opens the second tab and follows how it goes. */
export function useProviderTab(purpose: 'sign-in' | 'confirm') {
  const [tab, setTab] = useState<ProviderTab>({ kind: 'closed' });
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({ data }: MessageEvent<Return>) => {
      const { error } = data;
      // Success counts for every tab, because they share the session. A failure is only about one.
      setTab((current) => {
        if (error === null) {
          return { kind: 'done' };
        }
        return current.kind === 'open' ? { kind: 'failed', error } : current;
      });
    };
    return () => channel.close();
  }, []);
  const open = useCallback(() => {
    const opened = window.open(authApi.providerUrl(RETURN_PATH, purpose), '_blank');
    if (opened) {
      // The provider's page gets no way back into this one.
      opened.opener = null;
    }
    setTab({ kind: opened ? 'open' : 'blocked' });
  }, [purpose]);
  return { tab, open };
}

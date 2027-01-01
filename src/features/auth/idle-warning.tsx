import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { authApi } from '@/api/endpoints';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useSession } from './session';

/** After this long without a request, the server ends the session. It does not say so itself. */
const IDLE_LIMIT_MS = 30 * 60_000;
const WARNING_MS = 2 * 60_000;
const CHECK_EVERY_MS = 10_000;

/** When the server last answered, in this tab or another one. */
const useLastAnswer = create(() => ({ at: Date.now() }));
const tabs = new BroadcastChannel('guardian-session');
tabs.onmessage = () => useLastAnswer.setState({ at: Date.now() });

/** Every answer starts the time of the session anew. */
export function noteAnswer(): void {
  useLastAnswer.setState({ at: Date.now() });
  tabs.postMessage(null);
}

/** Sends any request, which is enough to keep the session. */
function staySignedIn(): void {
  // When this fails, the session is over and the client asks for a new sign-in.
  authApi.me().catch(() => undefined);
}

/**
 * Warns before the session ends, so that nobody loses it while they read or need more time to type.
 * Whoever used the page since the last request stays signed in without being asked.
 */
export function IdleWarning() {
  const { at } = useLastAnswer();
  const expired = useSession((state) => state.expired);
  const lastUse = useRef(0);
  const [warnedFor, setWarnedFor] = useState<number | null>(null);

  useEffect(() => {
    const noteUse = () => (lastUse.current = Date.now());
    const check = () => {
      if (Date.now() - at < IDLE_LIMIT_MS - WARNING_MS) {
        return;
      }
      if (lastUse.current > at) {
        staySignedIn();
      } else {
        setWarnedFor(at);
      }
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener('pointerdown', noteUse, true);
    window.addEventListener('keydown', noteUse, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', noteUse, true);
      window.removeEventListener('keydown', noteUse, true);
    };
  }, [at]);

  // An answer in the meantime, such as in another tab, makes the warning pointless.
  if (warnedFor !== at || expired) {
    return null;
  }
  return (
    <Dialog
      open
      onOpenChange={staySignedIn}
      title="Are you still there?"
      description={
        <>
          Nothing happened here for a while. For your safety, Guardian signs you out at{' '}
          <DateTime at={new Date(at + IDLE_LIMIT_MS).toISOString()} />.
        </>
      }
      footer={
        <Button variant="primary" onClick={staySignedIn}>
          Stay signed in
        </Button>
      }
    />
  );
}

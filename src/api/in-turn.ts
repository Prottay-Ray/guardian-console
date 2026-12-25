import { isServerBusy } from './errors';

let last: Promise<unknown> = Promise.resolve();

/**
 * Checks and trials of whole flows, one after the other. The server only takes a few at once, so each
 * waits until the one before it has ended, and gives way when nobody needs its answer any more. The
 * console starts them itself, so a busy server is asked a second time without a word.
 *
 * The signal only ends the waiting. What the server has begun goes on there anyway, and another check
 * beside it would make things worse.
 */
export function inTurn<T>(run: () => Promise<T>, signal: AbortSignal): Promise<T> {
  const turn = last.then(async () => {
    signal.throwIfAborted();
    try {
      return await run();
    } catch (error) {
      if (!isServerBusy(error)) {
        throw error;
      }
      await waitUntil(error.retryAt, signal);
      return run();
    }
  });
  last = turn.catch(() => undefined);
  return turn;
}

async function waitUntil(time: number, signal: AbortSignal): Promise<void> {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, time - Date.now());
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
  signal.throwIfAborted();
}

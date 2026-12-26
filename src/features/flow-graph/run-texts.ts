import type { ResolutionPolicy, StoragePolicy } from '@/api/types';
import type { Counting } from './model/counting';

/*
 * The words for how a run is kept and found. They do not say which technology does it, because that can
 * change, and only matters to whoever sets it up.
 */

/** Where the whole run is kept, its state and its context. */
export const STORAGE_LABELS: Record<StoragePolicy, string> = {
  CLIENT: 'Client-side',
  SERVER: 'Server-side',
};

/** The same within a sentence. */
export const STORAGE_IN_TEXT: Record<StoragePolicy, string> = {
  CLIENT: 'run kept client-side',
  SERVER: 'run kept server-side',
};

/** What each choice makes certain, which is the reason to choose it. */
export const STORAGE_HINTS: Record<StoragePolicy, string> = {
  CLIENT:
    'The client of the user keeps the run, encrypted. Your services store nothing. Nobody can skip a stage or change the run, but an older state can be sent again until it expires, so a stage can be repeated. Good for steps that anyone can call.',
  SERVER:
    'A store of your services keeps the run. This stage and the next one count exactly once. For critical steps, such as a payment.',
};

/** Nobody has signed in yet at most first stages, so this has to be said before it is chosen. */
export const SERVER_SIDE_AT_START_HINT =
  'Here at the first stage, every request adds a run to that store until the run expires. If anyone can send it, many requests can fill the store, so prefer client-side.';

/** Said instead of the usual hint, where client-side cannot be chosen. */
export const CLIENT_SIDE_AFTER_LOOKUP_HINT =
  'Not possible here, because this stage finds its run by lookup. Kept client-side, the run would go to whoever sends the request.';

export const POLICY_LABELS: Record<ResolutionPolicy, string> = {
  INITIALIZE: 'Starts a new run',
  COOKIE_ONLY: 'Sent by the client',
  IDENTIFIER_ONLY: 'Found by lookup',
  COOKIE_OR_IDENTIFIER: 'Sent by the client, otherwise found by lookup',
};

export function countingText(counting: Counting, repeats: boolean): string {
  switch (counting) {
    case 'start':
      return 'Each request starts a new run';
    case 'once':
      return repeats ? 'Each repetition counts exactly once' : 'Counts exactly once';
    case 'repeatable':
      return 'Can be repeated by sending an older state again';
  }
}

import type { StoragePolicy } from '@/api/types';
import type { Counting } from './model/counting';

/** Where the whole run is kept, its state and its context. */
export const STORAGE_LABELS: Record<StoragePolicy, string> = {
  CLIENT: 'Browser cookie',
  SERVER: 'Redis',
};

/** What each choice makes certain, which is the reason to choose it. */
export const STORAGE_HINTS: Record<StoragePolicy, string> = {
  CLIENT:
    'Encrypted, and nothing is stored on your side. Nobody can skip a stage or change the run, but a stage can be repeated with an older cookie until that expires. Good for steps that anyone can call.',
  SERVER:
    'This stage and the next one count exactly once. For critical steps, such as a payment. Your services need Redis for it.',
};

/** Nobody has signed in yet at most first stages, so this has to be said before it is chosen. */
export const REDIS_AT_START_HINT =
  'Here at the first stage, every request takes space in Redis until its run expires. If anyone can send it, many requests can fill Redis, so prefer the cookie.';

/** Said instead of the hint of the cookie, where it cannot be chosen. */
export const COOKIE_AFTER_LOOKUP_HINT =
  'Not possible here, because this stage finds its run by lookup. In a cookie, whoever sends the request would get the run.';

export function countingText(counting: Counting, repeats: boolean): string {
  switch (counting) {
    case 'start':
      return 'Each request starts a new run';
    case 'once':
      return repeats ? 'Each repetition counts exactly once' : 'Counts exactly once';
    case 'repeatable':
      return 'Can be repeated with an older cookie';
  }
}

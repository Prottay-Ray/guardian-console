import type { ContextStoragePolicy } from '@/api/types';
import type { Counting } from './model/counting';

/** Where the whole run is kept, its state and its context. */
export const STORAGE_LABELS: Record<ContextStoragePolicy, string> = {
  CLIENT: 'Browser cookie',
  SERVER: 'Redis',
};

/** What each choice makes certain, which is the reason to choose it. */
export const STORAGE_HINTS: Record<ContextStoragePolicy, string> = {
  CLIENT:
    'Encrypted, and nothing is stored on your side. Nobody can skip a stage or change the run, but a stage can be repeated with an older cookie until that expires. Good for steps that anyone can call.',
  SERVER:
    'This stage and the next one count exactly once. For critical steps, such as a payment. Your services need Redis for it.',
};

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

import { useQueries } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { Flow } from '@/api/types';
import { rolloutQuery } from '@/features/flows';

/** Whoever has to stop a flow in an incident must not wait for a slow answer. */
const LONGEST_WAIT_MS = 2000;

/**
 * Whether the first answer about each environment is there. A problem that appears later pushes the
 * buttons down, and then a click lands on another one. An outage counts as an answer.
 */
export function useProblemsKnown(flow: Flow): boolean {
  const environmentIds = [...new Set(flow.settings.map((it) => it.environmentId))];
  const isMissing = useQueries({
    queries: environmentIds.map((id) => rolloutQuery(flow.id, id)),
    combine: (results) => results.some((it) => it.isPending && it.failureCount === 0),
  });
  // Publishing to another environment asks again, and must not hide the page.
  const [isKnown, setIsKnown] = useState(!isMissing);
  if (!isMissing && !isKnown) {
    setIsKnown(true);
  }
  useEffect(() => {
    const timer = setTimeout(() => setIsKnown(true), LONGEST_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  return isKnown;
}

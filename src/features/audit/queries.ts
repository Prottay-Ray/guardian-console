import { infiniteQueryOptions, keepPreviousData } from '@tanstack/react-query';
import { auditApi } from '@/api/endpoints';
import type { AuditEvent } from '@/api/types';
import { toRequest, type AuditSearch } from './audit-search';

/** Where the next page goes on, in each of the lists that it is made of. */
interface Position {
  /** `null` begins a list, `undefined` means that all of it was loaded. */
  cursors: (string | null | undefined)[];
  /** Loaded already, but older than something that is still to come. */
  waiting: AuditEvent[];
}

export interface AuditPage {
  items: AuditEvent[];
  next: Position | null;
}

export const auditQuery = (search: AuditSearch) =>
  infiniteQueryOptions({
    queryKey: ['audit', search],
    queryFn: ({ pageParam }) => loadPage(search, pageParam),
    initialPageParam: null as Position | null,
    getNextPageParam: (page: AuditPage) => page.next,
    placeholderData: keepPreviousData,
    // Almost everything that people do in the console adds an entry.
    staleTime: 0,
  });

/**
 * The server can say what someone did, or what was done to them, but not both at once. So for a person
 * there are two lists, which become one here.
 */
async function loadPage(search: AuditSearch, position: Position | null): Promise<AuditPage> {
  const request = toRequest(search);
  const requests =
    search.person === undefined
      ? [request]
      : [
          { ...request, actorId: search.person },
          { ...request, affectedUserId: search.person },
        ];
  const { cursors, waiting } = position ?? { cursors: requests.map(() => null), waiting: [] };
  const pages = await Promise.all(
    requests.map(async (it, index) => {
      const cursor = cursors[index];
      return cursor === undefined ? null : await auditApi.list({ ...it, cursor });
    }),
  );
  // An entry can be in both lists, when someone changed their own account.
  const loaded = new Map(
    [...waiting, ...pages.flatMap((page) => page?.items ?? [])].map((event) => [event.id, event]),
  );
  // A list that goes on can still have entries up to its last one, so older ones have to wait.
  const complete = Math.max(
    0,
    ...pages.map((page) => (page?.nextCursor ? (page.items.at(-1)?.id ?? 0) : 0)),
  );
  const sorted = [...loaded.values()].toSorted((a, b) => b.id - a.id);
  const next = {
    cursors: pages.map((page) => page?.nextCursor ?? undefined),
    waiting: sorted.filter((event) => event.id < complete),
  };
  return {
    items: sorted.filter((event) => event.id >= complete),
    next: next.cursors.some((cursor) => cursor !== undefined) ? next : null,
  };
}

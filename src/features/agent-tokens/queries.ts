import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { agentTokensApi } from '@/api/endpoints';
import type { AgentToken, Page } from '@/api/types';

const AGENTS_KEY = ['agent-tokens'] as const;
/** A token ends after 90 days, so almost always the first page has all that still work. */
const PAGE_SIZE = 100;

/** Whose tokens to list. Only administrators can see those of others. */
export type TokenScope = 'own' | { person: number | undefined };

export const agentOptionsQuery = queryOptions({
  queryKey: [...AGENTS_KEY, 'options'],
  queryFn: agentTokensApi.options,
});

/** Newest first. */
export const agentTokensQuery = (scope: TokenScope) =>
  infiniteQueryOptions({
    queryKey: [...AGENTS_KEY, 'list', scope],
    queryFn: ({ pageParam: cursor }) => {
      const page = { cursor, limit: PAGE_SIZE };
      return scope === 'own'
        ? agentTokensApi.listOwn(page)
        : agentTokensApi.listAll({ ...page, userId: scope.person });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    // Agents use their tokens while nobody touches the console.
    staleTime: 0,
  });

/** One token of anybody, or `null`. Only for administrators, because only they can list all of them. */
export const agentTokenQuery = (tokenId: number) =>
  queryOptions({
    queryKey: [...AGENTS_KEY, 'one', tokenId],
    queryFn: async () => {
      let cursor: string | null = null;
      do {
        const page: Page<AgentToken> = await agentTokensApi.listAll({ cursor, limit: PAGE_SIZE });
        const found = page.items.find(({ id }) => id === tokenId);
        if (found) {
          return found;
        }
        cursor = page.nextCursor;
      } while (cursor !== null);
      return null;
    },
    staleTime: 0,
  });

/** Call this after any change to a token. */
export function refreshAgentTokens(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: AGENTS_KEY });
}

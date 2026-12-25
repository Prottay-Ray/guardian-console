import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { agentTokensApi } from '@/api/endpoints';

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

/** Call this after any change to a token. */
export function refreshAgentTokens(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: AGENTS_KEY });
}

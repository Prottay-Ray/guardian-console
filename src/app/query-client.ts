import { MutationCache, QueryClient } from '@tanstack/react-query';
import { ApiError, hasCode } from '@/api/errors';

const MAX_RETRIES = 2;

export function createQueryClient(): QueryClient {
  const queryClient: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      // The page offered something that is not allowed any more, so it shows an old access level.
      onError: (error) => {
        if (hasCode(error, 'ACCESS_DENIED')) {
          void queryClient.invalidateQueries();
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Repeating a request that was refused gives the same answer, so only retry outages.
        retry: (failures, error) =>
          failures < MAX_RETRIES && error instanceof ApiError && error.isTransient,
      },
      // A write is never repeated automatically: it may have taken effect.
      mutations: { retry: false },
    },
  });
  return queryClient;
}

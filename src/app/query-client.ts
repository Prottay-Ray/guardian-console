import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';

const MAX_RETRIES = 2;

export function createQueryClient(): QueryClient {
  return new QueryClient({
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
}

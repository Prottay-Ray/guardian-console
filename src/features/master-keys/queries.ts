import { queryOptions } from '@tanstack/react-query';
import { masterKeysApi } from '@/api/endpoints';

export const masterKeysQuery = queryOptions({
  queryKey: ['master-keys'],
  queryFn: async () => (await masterKeysApi.list()).items,
  // It changes with every credential and every restart of the server, and decides whether a key can go.
  staleTime: 0,
});

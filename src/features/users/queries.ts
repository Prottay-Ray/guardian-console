import { queryOptions } from '@tanstack/react-query';
import { loadAll, usersApi } from '@/api/endpoints';

export const usersQuery = queryOptions({
  queryKey: ['users'],
  queryFn: () => loadAll(usersApi.list),
});

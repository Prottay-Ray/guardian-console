import { queryOptions, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { authApi, loadAll, usersApi } from '@/api/endpoints';
import type { User, UserRole } from '@/api/types';

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: authApi.me,
  staleTime: 5 * 60_000,
  retry: false,
});

export function useMe(): User {
  return useSuspenseQuery(meQuery).data;
}

const RANK: Record<UserRole, number> = { VIEWER: 0, EDITOR: 1, ADMIN: 2 };

export function hasRole(user: User, required: UserRole): boolean {
  return RANK[user.role] >= RANK[required];
}

export function useHasRole(required: UserRole): boolean {
  return hasRole(useMe(), required);
}

export const usersQuery = queryOptions({
  queryKey: ['users'],
  queryFn: () => loadAll(usersApi.list),
});

/** Only administrators may list users, so everyone else sees an ID instead of a name. */
export function useActorName(): (id: number | null) => string {
  const me = useMe();
  const users = useQuery({ ...usersQuery, enabled: hasRole(me, 'ADMIN') }).data;
  return (id) => {
    if (id === null) {
      return 'System';
    }
    if (id === me.id) {
      return 'You';
    }
    return users?.find((user) => user.id === id)?.displayName ?? `User ${id}`;
  };
}

interface SessionState {
  /** The session ended while someone was working, so they are asked to sign in over the page. */
  expired: boolean;
  /** Changes with every new sign-in, so paused work knows when to continue. */
  signInCount: number;
  markExpired: () => void;
  markSignedIn: () => void;
}

export const useSession = create<SessionState>((set) => ({
  expired: false,
  signInCount: 0,
  markExpired: () => set({ expired: true }),
  markSignedIn: () => set((state) => ({ expired: false, signInCount: state.signInCount + 1 })),
}));

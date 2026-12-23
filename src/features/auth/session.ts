import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { authApi } from '@/api/endpoints';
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

/** How to show who did something. The server sends no name when nobody did, and then no ID either. */
export function useActorName(): (id: number | null, name: string | null) => string {
  const me = useMe();
  return (id, name) => (id === me.id ? 'You' : (name ?? 'System'));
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

import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { authApi } from '@/api/endpoints';
import type { User } from '@/api/types';

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: authApi.me,
  staleTime: 5 * 60_000,
  retry: false,
});

export function useMe(): User {
  return useSuspenseQuery(meQuery).data;
}

/** What someone may do in a project or a flow depends on its access level, not on this. */
export function useIsAdmin(): boolean {
  return useMe().role === 'ADMIN';
}

/** How to show who did something. The server sends no name when nobody did, and then no ID either. */
export function useActorName(): (id: number | null, name: string | null) => string {
  const me = useMe();
  return (id, name) => (id === me.id ? 'You' : (name ?? 'System'));
}

interface SessionState {
  /** The session ended while someone was working, so they are asked to sign in over the page. */
  expired: boolean;
  /** Guardian refuses the network of this browser. */
  networkRefused: boolean;
  /** Changes whenever requests work again, so paused work knows when to continue. */
  resumeCount: number;
  markExpired: () => void;
  markSignedIn: () => void;
  markNetworkRefused: () => void;
  markNetworkAllowed: () => void;
}

export const useSession = create<SessionState>((set) => ({
  expired: false,
  networkRefused: false,
  resumeCount: 0,
  markExpired: () => set({ expired: true }),
  markSignedIn: () => set((state) => ({ expired: false, resumeCount: state.resumeCount + 1 })),
  markNetworkRefused: () => set({ networkRefused: true }),
  markNetworkAllowed: () =>
    set((state) => ({ networkRefused: false, resumeCount: state.resumeCount + 1 })),
}));

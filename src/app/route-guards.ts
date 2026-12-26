import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { hasCode } from '@/api/errors';
import type { User } from '@/api/types';
import { meQuery } from '@/features/auth';

export class ForbiddenError extends Error {}

/** Leads to the sign-in and back to `href`, unless somebody is signed in. */
export async function requireSignIn(queryClient: QueryClient, href: string): Promise<User> {
  try {
    return await queryClient.query({ ...meQuery, staleTime: 'static' });
  } catch (error) {
    if (hasCode(error, 'UNAUTHENTICATED')) {
      const to = href === '/' ? undefined : href;
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's API.
      throw redirect({ to: '/sign-in', search: { to } });
    }
    throw error;
  }
}

/** What people may do elsewhere depends on their access to a project or a flow, not on their role. */
export function requireAdmin(user: User): void {
  if (user.role !== 'ADMIN') {
    throw new ForbiddenError('This page is only for administrators');
  }
}

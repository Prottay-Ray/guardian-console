export const SIGN_IN_REASONS = {
  'password-set': 'Your password is set. Sign in with it now.',
  'password-changed': 'Your password was changed. Sign in with the new one.',
  'account-changed': 'Your account was changed, so you need to sign in again.',
} as const;

export type SignInReason = keyof typeof SIGN_IN_REASONS;

export interface SignInSearch {
  to?: string | undefined;
  reason?: SignInReason | undefined;
  /** Why signing in with the identity provider did not work. The server adds it. */
  error?: string | undefined;
}

/**
 * Accepts only paths inside the console, so a crafted link cannot send people to another site. It names
 * what it refuses, because the router keeps the value of the address for every name that is missing.
 */
export function parseSignInSearch(search: Record<string, unknown>): SignInSearch {
  const { to, reason, error } = search;
  return {
    to: typeof to === 'string' && isInternalPath(to) ? to : undefined,
    reason:
      typeof reason === 'string' && Object.hasOwn(SIGN_IN_REASONS, reason)
        ? (reason as SignInReason)
        : undefined,
    error: typeof error === 'string' && error !== '' ? error : undefined,
  };
}

function isInternalPath(path: string): boolean {
  if (!path.startsWith('/')) {
    return false;
  }
  try {
    return new URL(path, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

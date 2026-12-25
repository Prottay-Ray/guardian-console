export const SIGN_IN_REASONS = {
  'password-set': 'Your password is set. Sign in with it now.',
  'password-changed': 'Your password was changed. Sign in with the new one.',
  'account-changed': 'Your account was changed, so you need to sign in again.',
} as const;

export type SignInReason = keyof typeof SIGN_IN_REASONS;

export interface SignInSearch {
  to?: string;
  reason?: SignInReason;
  /** Why signing in with the identity provider did not work. The server adds it. */
  error?: string;
}

/** Accepts only paths inside the console, so a crafted link cannot send people to another site. */
export function parseSignInSearch(search: Record<string, unknown>): SignInSearch {
  const { to, reason, error } = search;
  const result: SignInSearch = {};
  if (typeof to === 'string' && isInternalPath(to)) {
    result.to = to;
  }
  if (typeof reason === 'string' && Object.hasOwn(SIGN_IN_REASONS, reason)) {
    result.reason = reason as SignInReason;
  }
  if (typeof error === 'string' && error !== '') {
    result.error = error;
  }
  return result;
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

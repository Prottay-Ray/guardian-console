import { known } from '@/lib/known';

/** What the server says while its database or Redis is down. The proxy in front of it passes it on. */
export const OUTAGE = 'DEPENDENCY_UNAVAILABLE';

/** Why signing in or confirming with the identity provider did not work, and what to do next. */
const TEXTS: Record<string, (provider: string) => string> = {
  PROVIDER_FAILED: (provider) =>
    `Guardian could not reach ${provider}, or the sign-in took too long. Try again. If it keeps failing, the emergency account still works with its password.`,
  [OUTAGE]: () =>
    'Nobody can sign in at the moment, because a part of Guardian does not answer. Wait a minute, then try again.',
  PROVIDER_REFUSED: (provider) =>
    `You cancelled the sign-in, or ${provider} does not let you use Guardian. Try again, or ask the people who look after ${provider} for access.`,
  EMAIL_NOT_VERIFIED: (provider) =>
    `${provider} has not verified your email address. Verify it there, then try again.`,
  ACCOUNT_UNKNOWN: () =>
    'Nobody in Guardian has your email address. Ask a Guardian administrator to add you, then try again.',
  ACCOUNT_INACTIVE: () =>
    'Your account in Guardian is deactivated. Ask a Guardian administrator to reactivate it.',
  ACCOUNT_IN_USE: (provider) =>
    `Your email address belongs to an account of somebody else at ${provider}. Ask a Guardian administrator to sort this out.`,
  EMERGENCY_ACCOUNT: () =>
    'This is an emergency account, so it only works with its password. Sign in with it instead.',
  EMERGENCY_ACCOUNT_NEEDED: (provider) =>
    `There is no emergency account yet, so administrators keep their passwords. Sign in with yours and make one account an emergency account. Then you can use ${provider}.`,
  OTHER_PERSON: (provider) =>
    `Somebody else is signed in to ${provider}. Sign out there, then confirm with your own account.`,
  NOT_CONFIRMED: (provider) =>
    `${provider} did not ask you to sign in, so Guardian cannot be sure that it is you. Try again, or tell a Guardian administrator.`,
  RATE_LIMITED: () => 'There were too many attempts. Wait a minute, then try again.',
};

/** These accounts have to use their password, so offering the provider again would not help. */
export function needsPassword(error: string | undefined): boolean {
  return error === 'EMERGENCY_ACCOUNT' || error === 'EMERGENCY_ACCOUNT_NEEDED';
}

export function providerErrorText(error: string, provider: string): string {
  const text =
    known(TEXTS, error)?.(provider) ?? `Signing in with ${provider} did not work. Try again.`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { AuthLayout } from './auth-layout';
import { CredentialsForm } from './credentials-form';
import { useEmailEnabled, useTypedEmail } from './password-email';
import { meQuery, useSession } from './session';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';

const REASONS = {
  'password-set': 'Your password is set. Sign in with it now.',
  'password-changed': 'Your password was changed. Sign in with the new one.',
  'account-changed': 'Your account was changed, so you need to sign in again.',
} as const;

export type SignInReason = keyof typeof REASONS;

export interface SignInSearch {
  to?: string;
  reason?: SignInReason;
}

/** Accepts only paths inside the console, so a crafted link cannot send people to another site. */
export function parseSignInSearch(search: Record<string, unknown>): SignInSearch {
  const { to, reason } = search;
  const result: SignInSearch = {};
  if (typeof to === 'string' && isInternalPath(to)) {
    result.to = to;
  }
  if (typeof reason === 'string' && Object.hasOwn(REASONS, reason)) {
    result.reason = reason as SignInReason;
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

export function SignInPage() {
  const { to, reason } = useSearch({ from: '/sign-in' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const emailEnabled = useEmailEnabled();
  const { email, remember } = useTypedEmail();
  return (
    <AuthLayout title="Sign in">
      {reason && <Notice className="mb-4">{REASONS[reason]}</Notice>}
      <CredentialsForm
        defaultEmail={email}
        onEmailChange={remember}
        onSignedIn={(user) => {
          remember('');
          queryClient.clear();
          queryClient.setQueryData(meQuery.queryKey, user);
          useSession.getState().markSignedIn();
          void navigate({ to: to ?? '/flows', replace: true });
        }}
      />
      {/* As high as either of them, so that the page does not jump once the server has answered. */}
      <p className="mt-6 min-h-8 text-xs text-muted">
        {emailEnabled === true && (
          <Link to="/forgot-password" className={textLink({ variant: 'muted' })}>
            Forgot password?
          </Link>
        )}
        {emailEnabled === false &&
          'No account or forgot your password? Ask a Guardian administrator for a link.'}
      </p>
    </AuthLayout>
  );
}

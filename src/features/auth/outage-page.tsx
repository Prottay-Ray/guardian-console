import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { AuthLayout } from './auth-layout';

/** Someone wanted to sign in with the provider while a part of Guardian was down. */
export function OutagePage({ to }: { to: string | undefined }) {
  return (
    <AuthLayout title="Guardian does not answer">
      <p>
        Nobody can sign in at the moment, because a part of Guardian is down. Nothing is wrong with
        your account.
      </p>
      <p className="mt-3 mb-6">
        Wait a minute, then try again. If it stays like this, tell the people who run Guardian.
      </p>
      <Button asChild variant="primary" className="w-full">
        <a href={authApi.providerUrl(to ?? '/', 'sign-in')}>Try again</a>
      </Button>
      {to === undefined && (
        <p className="mt-6 text-xs text-muted">
          Is your work open in another tab? Then close this one, and try again there.
        </p>
      )}
    </AuthLayout>
  );
}

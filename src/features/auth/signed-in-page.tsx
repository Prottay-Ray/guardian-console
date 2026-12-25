import { Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { AuthLayout } from './auth-layout';
import { providerErrorText } from './provider-errors';
import { finishProviderTab } from './provider-tab';
import { useProviderName } from './sign-in-options';

/** The end of the second tab. People only see it when their browser does not close the tab. */
export function SignedInPage({ error = null }: { error?: string | null }) {
  const provider = useProviderName();
  useEffect(() => finishProviderTab(error), [error]);
  return (
    <AuthLayout title={error === null ? 'You are signed in' : 'This did not work'}>
      {error !== null && (
        <Notice tone="danger" className="mb-4">
          {providerErrorText(error, provider)}
        </Notice>
      )}
      <p>Close this tab, and go on in the one that you came from.</p>
      <p className="mt-6 text-xs text-muted">
        Is it gone?{' '}
        <Link to="/" className={textLink()}>
          Open Guardian here
        </Link>
      </p>
    </AuthLayout>
  );
}

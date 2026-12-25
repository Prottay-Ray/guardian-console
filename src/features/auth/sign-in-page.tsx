import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { authApi } from '@/api/endpoints';
import type { AuthOptions } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { textLink, TextButton } from '@/components/ui/text-link';
import { AuthLayout } from './auth-layout';
import { CredentialsForm } from './credentials-form';
import { useTypedEmail } from './password-email';
import { OutagePage } from './outage-page';
import { needsPassword, OUTAGE, providerErrorText } from './provider-errors';
import { finishProviderTab, RETURN_PATH } from './provider-tab';
import { meQuery, useSession } from './session';
import { useProviderName, useSignInOptions } from './sign-in-options';
import { SIGN_IN_REASONS } from './sign-in-search';
import { SignedInPage } from './signed-in-page';
import { focusOnMount } from '@/lib/focus';

/** As long as nobody notices that the page waits, so that it does not change once it is there. */
const PATIENCE_MS = 500;

export function SignInPage() {
  const { to, reason, error } = useSearch({ from: '/sign-in' });
  const options = useSignInOptions();
  const isLate = useIsLate();
  // An error can also reach someone who is still signed in, such as after going back in the browser.
  const me = useQuery({ ...meQuery, enabled: error !== undefined });
  // Coming back from the provider during an outage, nobody knows whether this is the second tab. If it is,
  // the first one waits. The browser only closes a tab that the console opened.
  const mayBeSecondTab = error === OUTAGE && to === undefined;
  useEffect(() => {
    if (mayBeSecondTab) {
      finishProviderTab(OUTAGE);
    }
  }, [mayBeSecondTab]);
  if (error && to === RETURN_PATH) {
    return <SignedInPage error={error} />;
  }
  if (!isLate && (!options || (error && me.isPending))) {
    return null;
  }
  if (error && me.data) {
    return <StillSignedInPage error={error} to={to ?? '/'} name={me.data.displayName} />;
  }
  if (error === OUTAGE) {
    return <OutagePage to={to} />;
  }
  return (
    <AuthLayout title="Sign in">
      {reason && !error && <Notice className="mb-4">{SIGN_IN_REASONS[reason]}</Notice>}
      {error && <ProviderFailure error={error} />}
      <SignInWays options={options} error={error} to={to ?? '/'} />
    </AuthLayout>
  );
}

function useIsLate(): boolean {
  const [isLate, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  return isLate;
}

function ProviderFailure({ error }: { error: string }) {
  const provider = useProviderName();
  return (
    <Notice tone="danger" className="mb-4">
      {providerErrorText(error, provider)}
    </Notice>
  );
}

interface StillSignedInPageProps {
  error: string;
  to: string;
  name: string;
}

function StillSignedInPage({ error, to, name }: StillSignedInPageProps) {
  return (
    <AuthLayout title="This did not work">
      <ProviderFailure error={error} />
      <p className="mb-6">You are still signed in as {name}. Nothing was lost.</p>
      <Button asChild variant="primary" className="w-full">
        <Link to={to}>Back to Guardian</Link>
      </Button>
    </AuthLayout>
  );
}

interface SignInWaysProps {
  /** Missing when the server takes long to answer. The form for a password works anyway. */
  options: AuthOptions | undefined;
  error: string | undefined;
  to: string;
}

function SignInWays({ options, error, to }: SignInWaysProps) {
  const provider = options?.ssoName;
  // Decided once, so that the form does not go away under someone who types already.
  const [usesPassword, setUsesPassword] = useState(!provider || needsPassword(error));
  const [hasSwitched, setSwitched] = useState(false);
  const change = (next: boolean) => {
    setUsesPassword(next);
    setSwitched(true);
  };
  if (provider && !usesPassword) {
    return (
      <div className="flex flex-col items-start gap-6">
        <Button asChild variant="primary" className="w-full">
          <a href={authApi.providerUrl(to, 'sign-in')} ref={hasSwitched ? focusOnMount : undefined}>
            Sign in with {provider}
          </a>
        </Button>
        <TextButton variant="muted" className="text-xs" onClick={() => change(true)}>
          Sign in with a password instead
        </TextButton>
      </div>
    );
  }
  return (
    <>
      {provider && !needsPassword(error) && (
        <p className="mb-4 text-muted">
          Only a few accounts still have a password, such as the emergency account.
        </p>
      )}
      <PasswordForm to={to} isFocused={hasSwitched} />
      {provider && (
        <TextButton variant="muted" className="mt-6 text-xs" onClick={() => change(false)}>
          Sign in with {provider} instead
        </TextButton>
      )}
      <PasswordHelp options={options} />
    </>
  );
}

function PasswordForm({ to, isFocused }: { to: string; isFocused: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { email, remember } = useTypedEmail();
  return (
    <CredentialsForm
      defaultEmail={email}
      onEmailChange={remember}
      isFocused={isFocused}
      onSignedIn={(user) => {
        remember('');
        queryClient.clear();
        queryClient.setQueryData(meQuery.queryKey, user);
        useSession.getState().markSignedIn();
        void navigate({ to, replace: true });
      }}
    />
  );
}

function PasswordHelp({ options }: { options: AuthOptions | undefined }) {
  // As high as either of them, so that the page does not jump once the server has answered.
  return (
    <p className="mt-6 min-h-8 text-xs text-muted">
      {options?.emailEnabled === true && (
        <Link to="/forgot-password" className={textLink({ variant: 'muted' })}>
          Forgot password?
        </Link>
      )}
      {options?.emailEnabled === false &&
        (options.ssoName
          ? 'Forgot your password? Ask a Guardian administrator for a link.'
          : 'No account or forgot your password? Ask a Guardian administrator for a link.')}
    </p>
  );
}

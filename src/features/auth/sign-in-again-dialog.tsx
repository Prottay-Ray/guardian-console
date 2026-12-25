import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { authApi } from '@/api/endpoints';
import { messageOf } from '@/api/errors';
import type { User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { TextButton } from '@/components/ui/text-link';
import { CredentialsForm } from './credentials-form';
import { ProviderProgress } from './provider-progress';
import { useProviderTab } from './provider-tab';
import { meQuery, useSession } from './session';
import { useProviderName, useSignInOptions } from './sign-in-options';

/** Opens over the current page, so unsaved work stays in place. */
export function SignInAgainDialog() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const previous = queryClient.getQueryData(meQuery.queryKey);
  const provider = useProviderName();
  const hasProvider = Boolean(useSignInOptions()?.ssoName);
  const [usesProvider, setUsesProvider] = useState(previous?.linked ?? false);
  const goOn = (user: User) => {
    const isSameUser = user.id === previous?.id;
    if (!isSameUser) {
      queryClient.clear();
    }
    queryClient.setQueryData(meQuery.queryKey, user);
    useSession.getState().markSignedIn();
    if (isSameUser) {
      void queryClient.invalidateQueries();
    } else {
      toast.info(`You are now signed in as ${user.displayName}`);
      void navigate({ to: '/', ignoreBlocker: true });
    }
  };
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      dismissible={false}
      title="Sign in again"
      description="Your session ended. Sign in to continue where you left off."
    >
      {usesProvider ? (
        <ProviderForm provider={provider} onSignedIn={goOn} />
      ) : (
        <CredentialsForm defaultEmail={previous?.email} onSignedIn={goOn} />
      )}
      {(hasProvider || usesProvider) && (
        <TextButton
          variant="muted"
          className="mt-4 text-xs"
          onClick={() => setUsesProvider(!usesProvider)}
        >
          {usesProvider ? 'Sign in with a password instead' : `Sign in with ${provider} instead`}
        </TextButton>
      )}
    </Dialog>
  );
}

interface ProviderFormProps {
  provider: string;
  onSignedIn: (user: User) => void;
}

function ProviderForm({ provider, onSignedIn }: ProviderFormProps) {
  const { tab, open } = useProviderTab('sign-in');
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: authApi.me,
    gcTime: 0,
    onSuccess: onSignedIn,
  });
  useEffect(() => {
    if (tab.kind === 'done') {
      mutate();
    }
  }, [tab, mutate]);
  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Notice tone="danger">{messageOf(error)}</Notice>
      ) : (
        <ProviderProgress
          tab={tab}
          provider={provider}
          closed={`${provider} opens in a new tab. This page stays as it is.`}
          done="You are signed in."
        />
      )}
      <Button
        variant={tab.kind === 'open' ? 'secondary' : 'primary'}
        pending={isPending}
        onClick={() => {
          reset();
          open();
        }}
      >
        {tab.kind === 'open' ? 'Open the tab again' : `Sign in with ${provider}`}
        <ExternalLink aria-hidden />
      </Button>
    </div>
  );
}

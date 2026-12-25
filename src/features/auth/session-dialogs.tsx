import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { authApi } from '@/api/endpoints';
import { messageOf } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { CredentialsForm } from './credentials-form';
import { NetworkRefusedPage } from './network-refused-page';
import { meQuery, useSession } from './session';

interface PasswordPrompt {
  settle: ((confirmed: boolean) => void) | null;
}

const usePasswordPrompt = create<PasswordPrompt>(() => ({ settle: null }));

/** Asks for the password before a sensitive action. Resolves to false when the user cancels. */
export function askForPassword(): Promise<boolean> {
  return new Promise((resolve) => {
    usePasswordPrompt.getState().settle?.(false);
    usePasswordPrompt.setState({
      settle: (confirmed) => {
        usePasswordPrompt.setState({ settle: null });
        resolve(confirmed);
      },
    });
  });
}

export function SessionDialogs() {
  const settle = usePasswordPrompt((state) => state.settle);
  const { expired, networkRefused } = useSession();
  if (networkRefused) {
    return <NetworkRefusedPage />;
  }
  return (
    <>
      {settle && !expired && <ConfirmPasswordDialog settle={settle} />}
      {expired && <SignInAgainDialog />}
    </>
  );
}

function ConfirmPasswordDialog({ settle }: { settle: (confirmed: boolean) => void }) {
  const [password, setPassword] = useState('');
  const confirm = useMutation({
    mutationFn: () => authApi.confirmPassword(password),
    gcTime: 0,
    onSuccess: () => settle(true),
    onError: () => setPassword(''),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          settle(false);
        }
      }}
      title="Confirm your password"
      description="This action needs a recent sign-in."
      footer={
        <>
          <Button onClick={() => settle(false)}>Cancel</Button>
          <Button
            type="submit"
            form="confirm-password"
            variant="primary"
            pending={confirm.isPending}
          >
            Confirm
          </Button>
        </>
      }
    >
      <form
        id="confirm-password"
        onSubmit={(event) => {
          event.preventDefault();
          confirm.mutate();
        }}
      >
        <Field label="Password" error={confirm.isError ? messageOf(confirm.error) : null}>
          {(control) => (
            <Input
              {...control}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}

/** Opens over the current page, so unsaved work stays in place. */
function SignInAgainDialog() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const previous = queryClient.getQueryData(meQuery.queryKey);
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      dismissible={false}
      title="Sign in again"
      description="Your session ended. Sign in to continue where you left off."
    >
      <CredentialsForm
        defaultEmail={previous?.email}
        onSignedIn={(user) => {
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
        }}
      />
    </Dialog>
  );
}

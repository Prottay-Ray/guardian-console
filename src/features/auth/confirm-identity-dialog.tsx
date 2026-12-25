import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { authApi } from '@/api/endpoints';
import { hasCode, messageOf } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { ProviderProgress } from './provider-progress';
import { useProviderTab } from './provider-tab';
import { meQuery } from './session';
import { useProviderName } from './sign-in-options';

interface ConfirmIdentityDialogProps {
  /** True when the action may go on. */
  settle: (confirmed: boolean) => void;
}

/** Asks who somebody is before a sensitive action, in the way they sign in. */
export function ConfirmIdentityDialog({ settle }: ConfirmIdentityDialogProps) {
  const isLinked = useQueryClient().getQueryData(meQuery.queryKey)?.linked ?? false;
  const [usesProvider, setUsesProvider] = useState(isLinked);
  return usesProvider ? (
    <ConfirmWithProvider settle={settle} />
  ) : (
    <ConfirmWithPassword settle={settle} onRefused={() => setUsesProvider(true)} />
  );
}

/** After coming back, nothing happens until the person says so. The page behind it is as they left it. */
function ConfirmWithProvider({ settle }: ConfirmIdentityDialogProps) {
  const provider = useProviderName();
  const { tab, open } = useProviderTab('confirm');
  const isDone = tab.kind === 'done';
  return (
    <Dialog
      open
      onOpenChange={() => settle(false)}
      title={isDone ? 'Confirmed' : 'Confirm that it is you'}
      footer={
        <>
          <Button onClick={() => settle(false)}>Cancel</Button>
          {/* One button for both steps, so that it keeps the focus. */}
          <Button
            variant={tab.kind === 'open' ? 'secondary' : 'primary'}
            onClick={isDone ? () => settle(true) : open}
          >
            {isDone ? (
              'Continue'
            ) : (
              <>
                {tab.kind === 'open' ? 'Open the tab again' : `Confirm with ${provider}`}
                <ExternalLink aria-hidden />
              </>
            )}
          </Button>
        </>
      }
    >
      <ProviderProgress
        tab={tab}
        provider={provider}
        closed={`This action needs a recent sign-in. ${provider} opens in a new tab. What you entered here stays.`}
        done="Nothing has changed yet. Continue to carry out what you chose."
      />
    </Dialog>
  );
}

interface ConfirmWithPasswordProps extends ConfirmIdentityDialogProps {
  /** The account may not use a password any more, because of single sign-on. */
  onRefused: () => void;
}

function ConfirmWithPassword({ settle, onRefused }: ConfirmWithPasswordProps) {
  const [password, setPassword] = useState('');
  const confirm = useMutation({
    mutationFn: () => authApi.confirmPassword(password),
    gcTime: 0,
    onSuccess: () => settle(true),
    onError: (error) => {
      setPassword('');
      if (hasCode(error, 'SSO_ENABLED')) {
        onRefused();
      }
    },
  });
  return (
    <Dialog
      open
      onOpenChange={() => settle(false)}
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

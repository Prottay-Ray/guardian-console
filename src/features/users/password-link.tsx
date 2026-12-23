import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { usersApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { PasswordLink, User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { CopyField } from '@/components/ui/copy-field';
import { Notice } from '@/components/ui/notice';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';
import { formatDateTime } from '@/lib/format';

/** The link is a secret, so it lives only in this component and never in the query cache. */
export function PasswordLinkSection({ user }: { user: User }) {
  const [link, setLink] = useState<PasswordLink | null>(null);
  const create = useMutation({
    mutationFn: () => usersApi.createPasswordLink(user.id),
    gcTime: 0,
    onSuccess: (created) => {
      setLink(created);
      create.reset();
    },
  });
  const isSetup = user.status === 'INVITED';
  const name = isSetup ? 'Setup link' : 'Password reset link';
  const failure = failureText(create.error);
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-muted">
        {isSetup
          ? `${user.displayName} needs a link to choose a password. Guardian does not send emails, so you pass it on yourself.`
          : `Create a link that lets ${user.displayName} choose a new password.`}{' '}
        A new link replaces the previous one.
      </p>
      {failure && (
        <Notice tone="danger" className="w-full">
          {failure}
        </Notice>
      )}
      <Button
        variant={isSetup ? 'primary' : 'secondary'}
        pending={create.isPending}
        onClick={() => create.mutate()}
      >
        Create {name.toLowerCase()}
      </Button>
      {link && (
        <OneTimeDialog
          title={`Pass on the ${name.toLowerCase()}`}
          description={`Send it to ${user.displayName} over a channel you trust. Guardian shows it only now.`}
          confirmation="I have copied the link"
          onClose={() => setLink(null)}
        >
          <CopyField label={name} value={link.url} />
          <p className="text-xs text-muted">
            It works once, until {formatDateTime(link.expiresAt)}.
          </p>
        </OneTimeDialog>
      )}
    </div>
  );
}

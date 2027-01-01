import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { usersApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { PasswordLink, User } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { CopyField } from '@/components/ui/copy-field';
import { Notice } from '@/components/ui/notice';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';
import { LoadingRows } from '@/components/ui/states';
import { useEmailEnabled } from '@/features/auth';

interface PasswordLinkSectionProps {
  user: User;
  /** The link that adding this user has created already. */
  initial?: PasswordLink | null;
}

/** The link is a secret, so it lives only in this component and never in the query cache. */
export function PasswordLinkSection({ user, initial = null }: PasswordLinkSectionProps) {
  const canEmail = useEmailEnabled();
  const emailEnabled = canEmail === true;
  const [link, setLink] = useState(initial);
  const create = useMutation({
    mutationFn: () => usersApi.createPasswordLink(user.id),
    gcTime: 0,
    onMutate: () => setLink(null),
    onSuccess: (created) => {
      setLink(created);
      create.reset();
    },
  });
  const isSetup = user.status === 'INVITED';
  const wasEmailed = link?.delivery === 'EMAILED';
  const failure = failureText(create.error);
  if (canEmail === undefined && !link) {
    return <LoadingRows rows={1} />;
  }
  return (
    <div className="flex flex-col items-start gap-2">
      {wasEmailed && (
        <Notice className="w-full">
          We emailed a link and a code to {user.email}. They work until{' '}
          <DateTime at={link.expiresAt} />.
        </Notice>
      )}
      <p className="text-muted">
        {wasEmailed
          ? 'Nothing arrived? Ask them to look in the spam folder, or send another email.'
          : explain(user, emailEnabled)}{' '}
        A new link replaces the previous one.
      </p>
      {failure && (
        <Notice tone="danger" className="w-full">
          {failure}
        </Notice>
      )}
      <Button
        variant={isSetup && !link ? 'primary' : 'secondary'}
        pending={create.isPending}
        onClick={() => create.mutate()}
      >
        {buttonLabel(isSetup, emailEnabled)}
      </Button>
      {link?.url && (
        <PassOnDialog
          user={user}
          url={link.url}
          expiresAt={link.expiresAt}
          onClose={() => setLink(null)}
        >
          {link.delivery === 'EMAIL_FAILED' && (
            <Notice tone="warning">
              {link === initial
                ? `${user.displayName} was added, but the email could not be sent.`
                : 'The email could not be sent.'}{' '}
              The log of the server has the reason.
            </Notice>
          )}
        </PassOnDialog>
      )}
    </div>
  );
}

function buttonLabel(isSetup: boolean, emailEnabled: boolean): string {
  if (emailEnabled) {
    return isSetup ? 'Email setup link' : 'Email reset link';
  }
  return isSetup ? 'Create setup link' : 'Create password reset link';
}

function explain({ displayName, status }: User, emailEnabled: boolean): string {
  if (emailEnabled) {
    return `${displayName} chooses ${status === 'INVITED' ? 'a' : 'a new'} password with a link and a code. Guardian sends both by email.`;
  }
  return status === 'INVITED'
    ? `${displayName} needs a link to choose a password. Guardian does not send emails, so you pass it on yourself.`
    : `Create a link that lets ${displayName} choose a new password.`;
}

interface PassOnDialogProps {
  user: User;
  url: string;
  expiresAt: string;
  onClose: () => void;
  children: ReactNode;
}

function PassOnDialog({ user, url, expiresAt, onClose, children }: PassOnDialogProps) {
  const name = user.status === 'INVITED' ? 'Setup link' : 'Password reset link';
  return (
    <OneTimeDialog
      title={`Pass on the ${name.toLowerCase()}`}
      description={`Send it to ${user.displayName} over a channel you trust. Guardian shows it only now.`}
      confirmation="I have copied the link"
      onClose={onClose}
    >
      {children}
      <CopyField label={name} value={url} />
      <p className="text-xs text-muted">
        It works once, until <DateTime at={expiresAt} />.
      </p>
    </OneTimeDialog>
  );
}

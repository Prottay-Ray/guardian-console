import { useState } from 'react';
import { messageOf } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Notice } from '@/components/ui/notice';
import { useEmailEnabled, useForgotPassword, useMe } from '@/features/auth';

/** For people who are signed in, but forgot the password that changing it asks for. */
export function ResetPassword() {
  const { email } = useMe();
  const emailEnabled = useEmailEnabled();
  const [isConfirming, setConfirming] = useState(false);
  const send = useForgotPassword();
  if (!emailEnabled) {
    return null;
  }
  const close = () => setConfirming(false);
  return (
    <div className="mt-5 flex max-w-sm flex-col items-start gap-2 border-t border-line pt-4">
      <p className="text-muted">Forgot your current password?</p>
      {send.isSuccess && (
        <Notice className="w-full">
          We sent a link and a code to {email}. They work for 30 minutes. If nothing arrives, look
          in the spam folder.
        </Notice>
      )}
      <Button
        onClick={() => {
          send.reset();
          setConfirming(true);
        }}
      >
        Reset password
      </Button>
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={close}
        title="Reset your password?"
        confirmLabel="Send email"
        pending={send.isPending}
        error={send.isError && messageOf(send.error)}
        onConfirm={() => send.mutate(email, { onSuccess: close })}
      >
        <p>We email a link and a code to {email}.</p>
        <p>
          You stay signed in until you have set the new password. Then you are signed out
          everywhere.
        </p>
      </ConfirmDialog>
    </div>
  );
}

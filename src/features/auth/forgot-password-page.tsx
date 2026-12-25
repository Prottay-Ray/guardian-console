import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { messageOf } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { LoadingRows } from '@/components/ui/states';
import { textLink, TextButton } from '@/components/ui/text-link';
import { AuthLayout } from './auth-layout';
import { emailSchema, useForgotPassword, useTypedEmail } from './password-email';
import { useSignInOptions } from './sign-in-options';
import { focusOnMount } from '@/lib/focus';

export function ForgotPasswordPage() {
  const options = useSignInOptions();
  return (
    <AuthLayout title="Forgot your password?">
      {options?.ssoName && (
        <Notice className="mb-4">
          This is only for the emergency account. If you sign in with {options.ssoName}, your
          password is there.
        </Notice>
      )}
      {options === undefined ? (
        <LoadingRows rows={2} />
      ) : options.emailEnabled ? (
        <RequestLink />
      ) : (
        <p className="text-muted">
          Ask a Guardian administrator for a link. It lets you choose a new password.
        </p>
      )}
      <p className="mt-6 text-xs">
        <Link to="/sign-in" className={textLink({ variant: 'muted' })}>
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

const schema = z.object({ email: emailSchema });

function RequestLink() {
  const { email, remember } = useTypedEmail();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email } });
  const send = useForgotPassword();
  if (sentTo !== null) {
    return (
      <Sent
        email={sentTo}
        onChange={() => {
          send.reset();
          setSentTo(null);
        }}
      />
    );
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit((values) => {
        remember(values.email);
        send.mutate(values.email, { onSuccess: () => setSentTo(values.email) });
      })}
    >
      {send.isError && <Notice tone="danger">{messageOf(send.error)}</Notice>}
      <p className="text-muted">We email you a link and a code to choose a new one.</p>
      <Field label="Email" error={form.formState.errors.email?.message}>
        {(control) => (
          <Input {...control} type="email" autoComplete="username" {...form.register('email')} />
        )}
      </Field>
      <Button type="submit" variant="primary" pending={send.isPending}>
        Send link
      </Button>
    </form>
  );
}

/** Says the same for every address, so that nobody learns who has an account. */
function Sent({ email, onChange }: { email: string; onChange: () => void }) {
  const again = useForgotPassword();
  return (
    <div ref={focusOnMount} tabIndex={-1} className="flex flex-col items-start gap-4 outline-none">
      <p>
        If an account exists for this address, we sent a link and a code. They work for 30 minutes.
      </p>
      <p className="text-muted">
        <span className="break-all">{email}</span> ·{' '}
        <TextButton onClick={onChange}>Use another address</TextButton>
      </p>
      <p className="text-muted">
        Nothing there after a few minutes? Look in the spam folder, or send it again. Only the
        newest email works.
      </p>
      {again.isError && (
        <Notice tone="danger" className="w-full">
          {messageOf(again.error)}
        </Notice>
      )}
      <Button className="w-full" pending={again.isPending} onClick={() => again.mutate(email)}>
        Send again
      </Button>
      <p aria-live="polite" className="text-xs text-muted empty:hidden">
        {again.isSuccess && 'Sent again, if the account exists.'}
      </p>
    </div>
  );
}

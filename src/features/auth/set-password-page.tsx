import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/api/endpoints';
import { hasCode, messageOf } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { LoadingRows } from '@/components/ui/states';
import { AuthLayout } from './auth-layout';
import { MIN_PASSWORD_LENGTH, newPasswordSchema, REPEAT_MISMATCH } from './password-rules';

export interface PasswordLinkToken {
  userId: number;
  token: string;
}

export function parsePasswordLink(fragment: string): PasswordLinkToken | null {
  const values = new URLSearchParams(fragment.replace(/^#/, ''));
  const userId = Number(values.get('user'));
  const token = values.get('token');
  return Number.isSafeInteger(userId) && userId > 0 && token ? { userId, token } : null;
}

export function SetPasswordPage() {
  const [opened, setOpened] = useState(() => ({
    link: parsePasswordLink(window.location.hash),
    count: 0,
  }));

  useEffect(() => {
    // The token must not stay in the address bar or the browser history.
    const hideToken = () =>
      window.history.replaceState(window.history.state, '', window.location.pathname);
    // Another link opened in this tab only changes the fragment, so the page does not reload.
    const openNext = () => {
      const { hash } = window.location;
      if (hash) {
        setOpened(({ count }) => ({ link: parsePasswordLink(hash), count: count + 1 }));
        hideToken();
      }
    };
    hideToken();
    window.addEventListener('hashchange', openNext);
    return () => window.removeEventListener('hashchange', openNext);
  }, []);

  const { link, count } = opened;
  return (
    <AuthLayout title="Set your password">
      {link ? <CheckedForm key={count} link={link} count={count} /> : <UnusableLink />}
    </AuthLayout>
  );
}

function UnusableLink() {
  return (
    <Notice tone="warning">
      This link is invalid, has expired or was already used. Ask a Guardian administrator for a new
      one.
    </Notice>
  );
}

function CheckedForm({ link, count }: { link: PasswordLinkToken; count: number }) {
  const check = useQuery({
    // The token is left out of the key so it does not end up in the query cache.
    queryKey: ['password-link', link.userId, count],
    queryFn: () => authApi.checkPasswordLink(link.userId, link.token),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  if (check.isPending) {
    return <LoadingRows rows={2} />;
  }
  // When only the check failed, setting the password can still work and reports its own errors.
  return check.data?.usable === false ? <UnusableLink /> : <PasswordForm link={link} />;
}

const schema = z
  .object({ password: newPasswordSchema, repeat: z.string() })
  .refine((values) => values.password === values.repeat, {
    path: ['repeat'],
    error: REPEAT_MISMATCH,
  });

function PasswordForm({ link }: { link: PasswordLinkToken }) {
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '', repeat: '' },
  });
  const save = useMutation({
    mutationFn: (password: string) => authApi.setPassword(link.userId, link.token, password),
    gcTime: 0,
    onSuccess: () =>
      navigate({ to: '/sign-in', search: { reason: 'password-set' }, replace: true }),
  });
  if (hasCode(save.error, 'INVALID_PASSWORD_TOKEN')) {
    return <UnusableLink />;
  }
  const { errors } = form.formState;
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit((values) => save.mutate(values.password))}
    >
      {save.isError && <Notice tone="danger">{messageOf(save.error)}</Notice>}
      <Field
        label="New password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        error={errors.password?.message}
      >
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="new-password"
            {...form.register('password')}
          />
        )}
      </Field>
      <Field label="Repeat password" error={errors.repeat?.message}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="new-password"
            {...form.register('repeat')}
          />
        )}
      </Field>
      <Button type="submit" variant="primary" pending={save.isPending}>
        Set password
      </Button>
    </form>
  );
}

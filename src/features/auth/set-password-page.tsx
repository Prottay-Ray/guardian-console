import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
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
import { useEmailEnabled } from './sign-in-options';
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
  const canRequest = useEmailEnabled() === true;
  return (
    <Notice
      tone="warning"
      action={
        canRequest && (
          <Button size="sm" asChild>
            <Link to="/forgot-password">Request a new link</Link>
          </Button>
        )
      }
    >
      This link is invalid, has expired or was already used.
      {!canRequest && ' Ask a Guardian administrator for a new one.'}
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
  return check.data?.usable === false ? (
    <UnusableLink />
  ) : (
    <PasswordForm link={link} codeRequired={check.data?.codeRequired ?? false} />
  );
}

const codeSchema = z.string().regex(/^[0-9]{6}$/, 'Enter the 6 digits from the email');

const schemaFor = (needsCode: boolean) =>
  z
    .object({
      code: needsCode ? codeSchema : z.string(),
      password: newPasswordSchema,
      repeat: z.string(),
    })
    .refine((values) => values.password === values.repeat, {
      path: ['repeat'],
      error: REPEAT_MISMATCH,
    });

interface PasswordFormProps {
  link: PasswordLinkToken;
  codeRequired: boolean;
}

function PasswordForm({ link, codeRequired }: PasswordFormProps) {
  const navigate = useNavigate();
  // Without an answer to the check, only the refusal says that the link needs a code.
  const [wasRefused, setRefused] = useState(false);
  const needsCode = codeRequired || wasRefused;
  const form = useForm({
    resolver: zodResolver(schemaFor(needsCode)),
    defaultValues: { code: '', password: '', repeat: '' },
  });
  const save = useMutation({
    // Takes the secrets from the form, because arguments would be kept in the cache of mutations.
    mutationFn: () => {
      const { code, password } = form.getValues();
      return authApi.setPassword({ ...link, ...(needsCode && { code }), password });
    },
    gcTime: 0,
    onError: (error) => {
      if (hasCode(error, 'INVALID_PASSWORD_CODE')) {
        setRefused(true);
        form.setError('code', {
          message: needsCode ? error.message : 'Enter the 6 digits from the email',
        });
      }
    },
    onSuccess: () =>
      navigate({ to: '/sign-in', search: { reason: 'password-set' }, replace: true }),
  });
  const { setFocus } = form;
  const { error } = save;
  useEffect(() => {
    // Not when the answer arrives, because the field may only appear with it.
    if (hasCode(error, 'INVALID_PASSWORD_CODE')) {
      setFocus('code');
    }
  }, [error, setFocus]);
  if (hasCode(error, 'INVALID_PASSWORD_TOKEN')) {
    return <UnusableLink />;
  }
  const { errors } = form.formState;
  const code = form.register('code', {
    // People copy the code with the spaces around or within it.
    onChange: () => form.setValue('code', form.getValues('code').replace(/\s/g, '')),
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit(() => save.mutate())}
    >
      {error && !hasCode(error, 'INVALID_PASSWORD_CODE') && (
        <Notice tone="danger">{messageOf(error)}</Notice>
      )}
      {needsCode && (
        <Field
          label="One-time code"
          hint="The 6 digits from the email with this link"
          error={errors.code?.message}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="one-time-code"
              canCopy={false}
              className="font-mono"
              {...code}
            />
          )}
        </Field>
      )}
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

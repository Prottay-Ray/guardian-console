import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { authApi } from '@/api/endpoints';
import { messageOf } from '@/api/errors';
import type { User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { focusOnMount } from '@/lib/focus';

interface CredentialsFormProps {
  defaultEmail?: string;
  onEmailChange?: (email: string) => void;
  /** For a form that takes the place of something else, which had the focus. */
  isFocused?: boolean;
  onSignedIn: (user: User) => void;
}

export function CredentialsForm({
  defaultEmail = '',
  onEmailChange,
  isFocused = false,
  onSignedIn,
}: CredentialsFormProps) {
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const signIn = useMutation({
    mutationFn: async () => {
      await authApi.signIn(email.trim(), password);
      return authApi.me();
    },
    gcTime: 0,
    onSuccess: onSignedIn,
    onError: () => setPassword(''),
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        signIn.mutate();
      }}
    >
      {signIn.isError && <Notice tone="danger">{messageOf(signIn.error)}</Notice>}
      <Field label="Email">
        {(control) => (
          <Input
            {...control}
            type="email"
            ref={isFocused ? focusOnMount : undefined}
            autoComplete="username"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              onEmailChange?.(event.target.value);
            }}
          />
        )}
      </Field>
      <Field label="Password">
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
      <Button type="submit" variant="primary" pending={signIn.isPending}>
        Sign in
      </Button>
    </form>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/api/endpoints';
import { hasCode, messageOf } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { Segmented } from '@/components/ui/segmented';
import { MIN_PASSWORD_LENGTH, newPasswordSchema, REPEAT_MISMATCH, useMe } from '@/features/auth';
import { useTheme, type ThemeChoice } from '@/lib/theme';

const ROLES = {
  ADMIN: 'Administrator',
  EDITOR: 'Editor',
  VIEWER: 'Viewer',
} as const;

const THEMES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Match system' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel className="p-5">
      <h2 className="mb-4 text-base font-medium">{title}</h2>
      {children}
    </Panel>
  );
}

export function AccountPage() {
  const me = useMe();
  const theme = useTheme();
  return (
    <Page title="Your account">
      <Section title="Profile">
        <dl className="grid max-w-md grid-cols-[6rem_1fr] gap-y-2">
          <dt className="text-muted">Name</dt>
          <dd>{me.displayName}</dd>
          <dt className="text-muted">Email</dt>
          <dd className="break-all">{me.email}</dd>
          <dt className="text-muted">Role</dt>
          <dd>{ROLES[me.role]}</dd>
        </dl>
        <p className="mt-4 text-xs text-muted">An administrator can change these.</p>
      </Section>
      <Section title="Appearance">
        <Segmented label="Theme" value={theme.choice} options={THEMES} onChange={theme.choose} />
      </Section>
      <Section title="Change password">
        <ChangePasswordForm />
      </Section>
    </Page>
  );
}

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: newPasswordSchema,
    repeat: z.string(),
  })
  .refine((values) => values.newPassword === values.repeat, {
    path: ['repeat'],
    error: REPEAT_MISMATCH,
  });

function ChangePasswordForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', repeat: '' },
  });
  const change = useMutation({
    mutationFn: (values: z.infer<typeof schema>) =>
      authApi.changePassword(values.currentPassword, values.newPassword),
    gcTime: 0,
    onSuccess: async () => {
      // The server ends every session of this user, including this one.
      queryClient.clear();
      await navigate({ to: '/sign-in', search: { reason: 'password-changed' } });
    },
    onError: (error) => {
      if (hasCode(error, 'INVALID_CREDENTIALS')) {
        form.setError('currentPassword', { message: error.message }, { shouldFocus: true });
      }
    },
  });
  const { errors } = form.formState;
  const generalError =
    change.isError && !hasCode(change.error, 'INVALID_CREDENTIALS')
      ? messageOf(change.error)
      : null;
  return (
    <form
      noValidate
      className="flex max-w-sm flex-col gap-4"
      onSubmit={form.handleSubmit((values) => change.mutate(values))}
    >
      {generalError && <Notice tone="danger">{generalError}</Notice>}
      <Field label="Current password" error={errors.currentPassword?.message}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="current-password"
            {...form.register('currentPassword')}
          />
        )}
      </Field>
      <Field
        label="New password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        error={errors.newPassword?.message}
      >
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="new-password"
            {...form.register('newPassword')}
          />
        )}
      </Field>
      <Field label="Repeat new password" error={errors.repeat?.message}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="new-password"
            {...form.register('repeat')}
          />
        )}
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" pending={change.isPending}>
          Change password
        </Button>
        <span className="text-xs text-muted">You will be signed out everywhere.</span>
      </div>
    </form>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/api/endpoints';
import { hasCode, messageOf } from '@/api/errors';
import type { User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, SettingsSection } from '@/components/ui/page';
import { Segmented } from '@/components/ui/segmented';
import { textLink } from '@/components/ui/text-link';
import { agentOptionsQuery } from '@/features/agent-tokens';
import {
  MIN_PASSWORD_LENGTH,
  newPasswordSchema,
  REPEAT_MISMATCH,
  useMe,
  useProviderName,
  useSignInOptions,
} from '@/features/auth';
import { textFor } from '@/lib/known';
import { useTheme } from '@/lib/theme';
import { ResetPassword } from './reset-password';
import { THEMES } from './themes';

const ROLES = {
  ADMIN: 'Administrator',
  MEMBER: 'Member',
} as const;

const THEME_OPTIONS = THEMES.map(({ value, label, Icon }) => ({
  value,
  label: (
    <>
      <Icon className="size-3.5" aria-hidden /> {label}
    </>
  ),
}));

/** While single sign-on is on. Administrators keep their password until there is an emergency account. */
function hasPassword({ emergency, linked, role }: User): boolean {
  return emergency || (!linked && role === 'ADMIN');
}

export function AccountPage() {
  const me = useMe();
  const theme = useTheme();
  const options = useSignInOptions();
  const provider = options?.ssoName;
  const providerName = useProviderName();
  // The server can have them switched off, and then nobody can connect one.
  const hasAgents = useQuery(agentOptionsQuery).data?.enabled;
  return (
    <Page title="Your account">
      <SettingsSection
        title="Profile"
        hint={
          me.linked
            ? `An administrator can change your name. Your email address${options?.rolesManaged ? ' and your role come' : ' comes'} from ${providerName}.`
            : 'An administrator can change your name, email address and role.'
        }
      >
        <dl className="grid max-w-md grid-cols-[6rem_1fr] gap-y-2">
          <dt className="text-muted">Name</dt>
          <dd>{me.displayName}</dd>
          <dt className="text-muted">Email</dt>
          <dd className="break-all">{me.email}</dd>
          <dt className="text-muted">Role</dt>
          <dd>{textFor(ROLES, me.role)}</dd>
        </dl>
      </SettingsSection>
      <SettingsSection title="Theme" hint="Applies to this browser only.">
        <Segmented
          label="Theme"
          value={theme.choice}
          options={THEME_OPTIONS}
          onChange={theme.choose}
        />
      </SettingsSection>
      {hasAgents && (
        <SettingsSection
          title="Coding agents"
          hint="Claude Code, Codex, Cursor and others can work in Guardian for you."
        >
          <Link to="/agent-tokens" className={textLink()}>
            Your agent tokens
          </Link>
        </SettingsSection>
      )}
      {/* Without a wait, the form could show up for people who have no password here. */}
      {options &&
        (provider && !hasPassword(me) ? (
          <SettingsSection title="Password" hint={`You sign in with ${provider}.`}>
            <p>Change your password in {provider}. Guardian does not know it.</p>
          </SettingsSection>
        ) : (
          <SettingsSection title="Change password" hint="You will be signed out everywhere.">
            <ChangePasswordForm />
            <ResetPassword />
          </SettingsSection>
        ))}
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
      <Button type="submit" variant="primary" className="self-start" pending={change.isPending}>
        Change password
      </Button>
    </form>
  );
}

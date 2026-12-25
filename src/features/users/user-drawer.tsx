import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { usersApi, type UserChanges } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { signInOptionsQuery, useMe, useSignInOptions } from '@/features/auth';
import { showFieldErrors } from '@/lib/form-errors';
import { formatDateTime } from '@/lib/format';
import { PasswordLinkSection } from './password-link';
import { usersQuery } from './queries';
import { ProviderSection } from './provider-section';
import { AccessFields, NameField } from './user-fields';
import { accessOf, userSchema, type UserValues } from './user-form';

function changesOf(user: User, values: UserValues): UserChanges {
  const changes: UserChanges = {};
  if (values.displayName !== user.displayName) {
    changes.displayName = values.displayName;
  }
  const { role, emergency } = accessOf(values);
  if (role !== user.role) {
    changes.role = role;
  }
  if (emergency !== user.emergency) {
    changes.emergency = emergency;
  }
  return changes;
}

/** The server then ends all sessions of the user. Only becoming an emergency account keeps them. */
function endsSessions({ role, status, emergency }: UserChanges): boolean {
  return role !== undefined || status !== undefined || emergency === false;
}

export function UserDrawer({ user, onClose }: { user: User; onClose: () => void }) {
  const me = useMe();
  const isSelf = me.id === user.id;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<UserValues, unknown, UserValues>({
    resolver: zodResolver(userSchema),
    values: { displayName: user.displayName, role: user.role, emergency: user.emergency },
  });
  const update = useMutation({
    mutationFn: (changes: UserChanges) => usersApi.update(user.id, changes),
    onMutate: () => setFailure(null),
    onError: (error) => {
      setFailure(
        hasCode(error, 'LAST_ADMIN')
          ? 'This is the last active administrator. Give someone else the administrator role first.'
          : showFieldErrors(form, error),
      );
      if (hasCode(error, 'ROLES_MANAGED', 'CONFLICT')) {
        // How people sign in, or how this person does, changed while the page was open.
        void queryClient.invalidateQueries({ queryKey: signInOptionsQuery.queryKey });
        void queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
      }
    },
    onSuccess: async (saved, changes) => {
      if (isSelf && endsSessions(changes)) {
        queryClient.clear();
        await navigate({ to: '/sign-in', search: { reason: 'account-changed' } });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
      if (isSelf) {
        queryClient.setQueryData(['me'], saved);
      }
      toast.success(`${saved.displayName} saved`);
    },
  });
  const { isDirty } = form.formState;
  const values = useWatch({ control: form.control }) as UserValues;
  const draft = changesOf(user, values);
  const isInactive = user.status === 'INACTIVE';
  return (
    <Dialog
      open
      onOpenChange={onClose}
      placement="right"
      title={user.displayName}
      description={
        user.lastLoginAt
          ? `Last signed in ${formatDateTime(user.lastLoginAt)}`
          : 'Has not signed in yet'
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => update.mutate(changesOf(user, values)))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <NameField
          registration={form.register('displayName')}
          error={form.formState.errors.displayName?.message}
        />
        <div className="flex flex-col gap-1">
          <span className="font-medium">Email</span>
          <span className="break-all">{user.email}</span>
        </div>
        <AccessFields
          user={user}
          role={values.role}
          roleField={form.register('role')}
          emergencyField={form.register('emergency')}
        />
        {endsSessions(draft) && (
          <Notice tone={isSelf ? 'warning' : 'info'}>
            {isSelf
              ? 'This signs you out everywhere. You then sign in again.'
              : `This signs ${user.displayName} out everywhere.`}
          </Notice>
        )}
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          disabled={!isDirty}
          pending={update.isPending && update.variables.status === undefined}
        >
          Save changes
        </Button>
      </form>
      {!isInactive && !isSelf && <SignInSection user={user} />}
      <Section title="Activity">
        <Link to="/audit" search={{ person: user.id }} className={textLink()}>
          Everything about {user.displayName} in the audit log
        </Link>
        <Link
          to="/agent-tokens"
          search={{ view: 'all', person: user.id }}
          className={textLink({ className: 'mt-1.5 block w-fit' })}
        >
          Agent tokens of {user.displayName}
        </Link>
      </Section>
      <Section title={isInactive ? 'Reactivate' : 'Deactivate'}>
        <p className="mb-2 text-muted">
          {isInactive
            ? 'Lets this user sign in again.'
            : isSelf
              ? 'You lose access at once, and another administrator has to let you back in.'
              : 'Signs the user out everywhere and blocks new sign-ins. Their work stays.'}
        </p>
        <Button
          pending={update.isPending && update.variables.status !== undefined}
          onClick={() => update.mutate({ status: isInactive ? 'ACTIVE' : 'INACTIVE' })}
        >
          {isInactive ? 'Reactivate user' : 'Deactivate user'}
        </Button>
      </Section>
    </Dialog>
  );
}

function SignInSection({ user }: { user: User }) {
  const hasProvider = Boolean(useSignInOptions()?.ssoName);
  return hasProvider && !user.emergency ? (
    <Section title="Sign-in">
      <ProviderSection user={user} />
    </Section>
  ) : (
    <Section title="Password">
      <PasswordLinkSection key={user.status} user={user} />
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-line pt-4">
      <h3 className="mb-1 text-base">{title}</h3>
      {children}
    </section>
  );
}

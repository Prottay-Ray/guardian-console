import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { usersApi, type UserChanges } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { User } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { signInOptionsQuery, useMe, useProviderName, useSignInOptions } from '@/features/auth';
import { showFieldErrors } from '@/lib/form-errors';
import { PasswordLinkSection } from './password-link';
import { usersQuery } from './queries';
import { ProviderSection } from './provider-section';
import { NewAddressDialog } from './new-address-dialog';
import { SignOutNotice } from './sign-out-notice';
import { AccessFields, EmailField, NameField, ProviderEmail } from './user-fields';
import { accessOf, schemaFor, type UserValues } from './user-form';

function changesOf(user: User, values: UserValues): UserChanges {
  const changes: UserChanges = {};
  if (values.displayName !== user.displayName) {
    changes.displayName = values.displayName;
  }
  // Somebody can sign in with the provider for the first time while the page is open.
  if (!user.linked && values.email !== user.email) {
    changes.email = values.email;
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
function endsSessions({ email, role, status, emergency }: UserChanges): boolean {
  return email !== undefined || role !== undefined || status !== undefined || emergency === false;
}

export function UserDrawer({ user, onClose }: { user: User; onClose: () => void }) {
  const me = useMe();
  const isSelf = me.id === user.id;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const provider = useProviderName();
  const usesPassword = useUsesPassword(user);
  const [failure, setFailure] = useState<string | null>(null);
  const [needsLink, setNeedsLink] = useState<User | null>(null);
  const form = useForm<UserValues, unknown, UserValues>({
    resolver: zodResolver(schemaFor(user)),
    values: {
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      emergency: user.emergency,
    },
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
      if (changes.email !== undefined && saved.status === 'INVITED' && usesPassword) {
        setNeedsLink(saved);
      } else {
        toast.success(`${saved.displayName} saved`);
      }
    },
  });
  const values = useWatch({ control: form.control }) as UserValues;
  const draft = changesOf(user, values);
  const isInactive = user.status === 'INACTIVE';
  if (needsLink) {
    return <NewAddressDialog key="new-address" user={needsLink} onClose={onClose} />;
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      placement="right"
      title={user.displayName}
      description={
        user.lastLoginAt ? (
          <>
            Last signed in <DateTime at={user.lastLoginAt} />
          </>
        ) : (
          'Has not signed in yet'
        )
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
        {user.linked ? (
          <ProviderEmail email={user.email} />
        ) : (
          <EmailField
            registration={form.register('email')}
            error={form.formState.errors.email?.message}
            hint={usesPassword ? undefined : `The same as in ${provider}.`}
          />
        )}
        <AccessFields
          user={user}
          role={values.role}
          roleField={form.register('role')}
          emergencyField={form.register('emergency')}
        />
        {endsSessions(draft) && (
          <SignOutNotice
            user={user}
            isSelf={isSelf}
            hasNewAddress={draft.email !== undefined}
            usesPassword={usesPassword}
          />
        )}
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          disabled={Object.keys(draft).length === 0}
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

// With single sign-on, only emergency accounts get a link for a password.
function useUsesPassword({ emergency }: User): boolean {
  const hasProvider = Boolean(useSignInOptions()?.ssoName);
  return emergency || !hasProvider;
}

function SignInSection({ user }: { user: User }) {
  return useUsesPassword(user) ? (
    <Section title="Password">
      <PasswordLinkSection key={`${user.status} ${user.email}`} user={user} />
    </Section>
  ) : (
    <Section title="Sign-in">
      <ProviderSection user={user} />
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

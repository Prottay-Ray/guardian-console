import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { usersApi } from '@/api/endpoints';
import type { InvitedUser } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { useSignInOptions } from '@/features/auth';
import { showFieldErrors } from '@/lib/form-errors';
import { PasswordLinkSection } from './password-link';
import { ProviderSection } from './provider-section';
import { usersQuery } from './queries';
import { AccessFields, NameField } from './user-fields';
import { accessOf, isRoleManaged, newUserSchema, type NewUserValues } from './user-form';

export function AddUserDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [added, setAdded] = useState<InvitedUser | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<NewUserValues, unknown, NewUserValues>({
    resolver: zodResolver(newUserSchema),
    defaultValues: { displayName: '', email: '', role: 'MEMBER', emergency: false },
  });
  const role = useWatch({ control: form.control, name: 'role' });
  const options = useSignInOptions();
  const provider = options?.ssoName;
  const create = useMutation({
    mutationFn: ({ displayName, email, ...access }: NewUserValues) =>
      usersApi.create({
        displayName,
        email,
        // When the provider decides who is an administrator, only emergency accounts can be one.
        ...(isRoleManaged(options)
          ? { role: access.emergency ? 'ADMIN' : 'MEMBER', emergency: access.emergency }
          : accessOf(access)),
      }),
    // The answer can hold a link that nobody else may see.
    gcTime: 0,
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: async (user) => {
      setAdded(user);
      create.reset();
      await queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
    },
  });
  const { errors } = form.formState;
  if (added) {
    const signsInAtProvider = Boolean(provider) && !added.emergency;
    return (
      <Dialog
        open
        onOpenChange={onClose}
        title={`${added.displayName} was added`}
        footer={<Button onClick={onClose}>Done</Button>}
      >
        <div className="flex flex-col gap-4">
          {added.role === 'MEMBER' && (
            <Notice>
              {added.displayName} sees nothing until someone adds them to a project or a flow.{' '}
              <Link to="/projects" className={textLink()}>
                Go to projects
              </Link>
              {signsInAtProvider || added.passwordLink?.delivery === 'EMAILED'
                ? ' to do that now.'
                : ' once you have passed on the link.'}
            </Notice>
          )}
          {signsInAtProvider ? (
            <ProviderSection user={added} />
          ) : (
            <PasswordLinkSection user={added} initial={added.passwordLink} />
          )}
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Add a user"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-user" variant="primary" pending={create.isPending}>
            Add user
          </Button>
        </>
      }
    >
      <form
        id="add-user"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => create.mutate(values))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <NameField
          registration={form.register('displayName')}
          error={errors.displayName?.message}
        />
        <Field
          label="Email"
          hint={
            provider
              ? `The same as in ${provider}. Nobody can change it later.`
              : 'Nobody can change the address later, so check it well.'
          }
          error={errors.email?.message}
        >
          {(control) => (
            <Input {...control} type="email" autoComplete="off" {...form.register('email')} />
          )}
        </Field>
        <AccessFields
          role={role}
          roleField={form.register('role')}
          emergencyField={form.register('emergency')}
        />
      </form>
    </Dialog>
  );
}

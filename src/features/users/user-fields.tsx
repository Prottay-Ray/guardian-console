import type { UseFormReturn } from 'react-hook-form';
import { Field, Input } from '@/components/ui/field';
import { ROLES, type UserValues } from './user-form';

export function UserFields({ form }: { form: UseFormReturn<UserValues, unknown, UserValues> }) {
  const { errors } = form.formState;
  return (
    <>
      <Field label="Name" error={errors.displayName?.message}>
        {(control) => <Input {...control} autoComplete="off" {...form.register('displayName')} />}
      </Field>
      <Field label="Email" error={errors.email?.message}>
        {(control) => (
          <Input {...control} type="email" autoComplete="off" {...form.register('email')} />
        )}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">Role</legend>
        {Object.entries(ROLES).map(([role, { label, can }]) => (
          <label key={role} className="flex items-start gap-2">
            <input
              type="radio"
              value={role}
              className="mt-0.5 size-4 accent-accent"
              {...form.register('role')}
            />
            <span>
              {label}
              <span className="block text-xs text-muted">{can}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </>
  );
}

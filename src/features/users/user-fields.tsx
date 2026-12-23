import type { UseFormReturn } from 'react-hook-form';
import { Radio, RadioGroup } from '@/components/ui/choice';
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
      <RadioGroup legend="Role">
        {Object.entries(ROLES).map(([role, { label, can }]) => (
          <Radio key={role} value={role} label={label} hint={can} {...form.register('role')} />
        ))}
      </RadioGroup>
    </>
  );
}

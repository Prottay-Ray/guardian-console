import type { UseFormRegisterReturn } from 'react-hook-form';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { Field, Input } from '@/components/ui/field';
import { ROLES } from './user-form';

interface NameFieldProps {
  registration: UseFormRegisterReturn;
  error: string | undefined;
}

export function NameField({ registration, error }: NameFieldProps) {
  return (
    <Field label="Name" error={error}>
      {(control) => <Input {...control} autoComplete="off" {...registration} />}
    </Field>
  );
}

export function RoleField({ registration }: { registration: UseFormRegisterReturn }) {
  return (
    <RadioGroup legend="Role">
      {Object.entries(ROLES).map(([role, { label, can }]) => (
        <Radio key={role} value={role} label={label} hint={can} {...registration} />
      ))}
    </RadioGroup>
  );
}

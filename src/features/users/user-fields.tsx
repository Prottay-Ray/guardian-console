import type { UseFormRegisterReturn } from 'react-hook-form';
import type { User, UserRole } from '@/api/types';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { Field, Input } from '@/components/ui/field';
import { useProviderName, useSignInOptions } from '@/features/auth';
import { inWords, known } from '@/lib/known';
import { isRoleManaged, ROLES } from './user-form';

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

interface EmailFieldProps extends NameFieldProps {
  hint?: string | undefined;
}

export function EmailField({ registration, error, hint }: EmailFieldProps) {
  return (
    <Field label="Email" hint={hint} error={error}>
      {(control) => <Input {...control} type="email" autoComplete="off" {...registration} />}
    </Field>
  );
}

// Takes the place of the field for a linked account, because the server would refuse a change.
export function ProviderEmail({ email }: { email: string }) {
  const provider = useProviderName();
  return (
    <div>
      <span className="font-medium">Email</span>
      <p className="break-all">{email}</p>
      <p className="text-xs text-muted">
        This account is linked to {provider}, so change the address there. Guardian takes it over at
        the next sign-in.
      </p>
    </div>
  );
}

interface AccessFieldsProps {
  role: UserRole | undefined;
  roleField: UseFormRegisterReturn;
  emergencyField: UseFormRegisterReturn;
  /** Someone who is there already. */
  user?: User;
}

/** What someone may do. With single sign-on, that can be up to the identity provider. */
export function AccessFields({ role, roleField, emergencyField, user }: AccessFieldsProps) {
  const options = useSignInOptions();
  const provider = useProviderName();
  const isManaged = isRoleManaged(options, user);
  const canBeForEmergency =
    !user?.linked && (Boolean(options?.ssoName) || user?.emergency === true);
  return (
    <div className="flex flex-col gap-3">
      {isManaged ? (
        <div>
          <span className="font-medium">Role</span>
          {user && <p>{known(ROLES, user.role)?.label ?? inWords(user.role)}</p>}
          <p className="text-xs text-muted">
            A group in {provider} decides who is an administrator, so change it there.
          </p>
        </div>
      ) : (
        <RadioGroup legend="Role">
          {Object.entries(ROLES).map(([value, { label, can }]) => (
            <Radio key={value} value={value} label={label} hint={can} {...roleField} />
          ))}
        </RadioGroup>
      )}
      {canBeForEmergency && (role === 'ADMIN' || (isManaged && !user)) && (
        <div className={isManaged ? undefined : 'ml-6'}>
          <Checkbox
            label="Emergency account"
            hint={`Signs in with a password, also when ${provider} is down. Keep the password in a safe place, and only use this account when nothing else works.`}
            {...emergencyField}
          />
        </div>
      )}
    </div>
  );
}

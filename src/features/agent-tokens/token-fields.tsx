import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { DateTime } from '@/components/ui/date-time';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { Field, Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useIsAdmin } from '@/features/auth';
import { useNow } from '@/lib/use-now';
import { ReachChoice } from './reach-choice';
import { DEFAULT_LIFETIME, LIFETIMES, tokenSchema, type TokenValues } from './token-form';
import type { ReachChoiceState } from './use-reach';

const DAY_MS = 86_400_000;

export type TokenForm = UseFormReturn<TokenValues, unknown, TokenValues>;

/** Begins with the least that an agent can get. */
export function useTokenForm(name = ''): TokenForm {
  return useForm<TokenValues, unknown, TokenValues>({
    resolver: zodResolver(tokenSchema),
    defaultValues: {
      name,
      expiresInDays: DEFAULT_LIFETIME,
      readOnly: true,
      readsAuditLog: false,
    },
  });
}

interface TokenFieldsProps {
  form: TokenForm;
  choice: ReachChoiceState;
  /** Whether the agent asked for reading only, so that there is no choice. */
  onlyReads?: boolean;
}

/** Everything that decides what an agent can do for a person, and for how long. */
export function TokenFields({ form, choice, onlyReads = false }: TokenFieldsProps) {
  const now = useNow();
  const isAdmin = useIsAdmin();
  const rights = useId();
  const values = useWatch({ control: form.control }) as TokenValues;
  const { errors, isSubmitted } = form.formState;
  const set = <K extends keyof TokenValues>(field: K, value: TokenValues[K]) =>
    form.setValue(field, value as never, { shouldValidate: isSubmitted });
  return (
    <>
      <Field
        label="Name"
        hint="Everybody sees it beside your name when the agent changes something. For example: Claude on my laptop"
        error={errors.name?.message}
      >
        {(control) => <Input {...control} autoComplete="off" {...form.register('name')} />}
      </Field>
      <RadioGroup legend="What it can do">
        {onlyReads ? (
          <p>Only read: find, explain and check flows. It did not ask for more.</p>
        ) : (
          <>
            <Radio
              name={rights}
              label="Only read"
              hint="Find, explain and check flows."
              checked={values.readOnly}
              onChange={() => set('readOnly', true)}
            />
            <Radio
              name={rights}
              label="Read, save drafts and publish"
              hint="As far as you can do it yourself, and never to a protected environment such as Production."
              checked={!values.readOnly}
              onChange={() => set('readOnly', false)}
            />
          </>
        )}
        {isAdmin && (
          <div className="mt-1 border-t border-line pt-3">
            <Checkbox
              label="Also read the audit log"
              hint="It then gets who changed what, with the names of people and the network addresses they worked from. Whoever runs its model receives these too. Guardian adds no email addresses. If you choose only some projects or flows below, it only gets the entries about these."
              checked={values.readsAuditLog}
              onChange={(event) => set('readsAuditLog', event.target.checked)}
            />
          </div>
        )}
      </RadioGroup>
      <ReachChoice {...choice} />
      <Field
        label="Works for"
        hint={
          <>
            Until <DateTime at={new Date(now + values.expiresInDays * DAY_MS).toISOString()} />. You
            can revoke it at any time.
          </>
        }
        error={errors.expiresInDays?.message}
      >
        {(control) => (
          <Select
            {...control}
            className="w-40"
            value={values.expiresInDays}
            options={LIFETIMES}
            onChange={(days) => set('expiresInDays', days)}
          />
        )}
      </Field>
    </>
  );
}

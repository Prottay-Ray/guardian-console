import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import type { Project } from '@/api/types';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { Field, Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { formatDateTime } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { ProjectChoice } from './project-choice';
import { DEFAULT_LIFETIME, LIFETIMES, tokenSchema, type TokenValues } from './token-form';

const DAY_MS = 86_400_000;

export type TokenForm = UseFormReturn<TokenValues, unknown, TokenValues>;

/** Begins with the least that an agent can get. */
export function useTokenForm(projects: readonly Project[], name = ''): TokenForm {
  return useForm<TokenValues, unknown, TokenValues>({
    resolver: zodResolver(tokenSchema),
    defaultValues: {
      name,
      expiresInDays: DEFAULT_LIFETIME,
      allProjects: projects.length === 0,
      projectIds: projects.length === 1 ? projects.map(({ id }) => id) : [],
      readOnly: true,
    },
  });
}

interface TokenFieldsProps {
  form: TokenForm;
  projects: Project[];
  /** Whether the agent asked for reading only, so that there is no choice. */
  onlyReads?: boolean;
}

/** Everything that decides what an agent can do for a person, and for how long. */
export function TokenFields({ form, projects, onlyReads = false }: TokenFieldsProps) {
  const now = useNow();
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
      {onlyReads ? (
        <div>
          <p className="font-medium">What it can do</p>
          <p>Only read: find, explain and check flows. It did not ask for more.</p>
        </div>
      ) : (
        <RadioGroup legend="What it can do">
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
        </RadioGroup>
      )}
      <ProjectChoice
        projects={projects}
        allProjects={values.allProjects}
        projectIds={values.projectIds}
        error={errors.projectIds?.message}
        onAllChange={(allProjects) => set('allProjects', allProjects)}
        onChange={(projectIds) => set('projectIds', projectIds)}
      />
      <Field
        label="Works for"
        hint={`Until ${formatDateTime(new Date(now + values.expiresInDays * DAY_MS).toISOString())}. You can revoke it at any time.`}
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

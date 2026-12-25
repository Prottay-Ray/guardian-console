import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { agentTokensApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { IssuedAgentToken, Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { projectsQuery } from '@/features/projects';
import { showFieldErrors } from '@/lib/form-errors';
import { formatDateTime } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { ProjectChoice } from './project-choice';
import { refreshAgentTokens } from './queries';
import {
  DEFAULT_LIFETIME,
  LIFETIMES,
  tokenSchema,
  toRequest,
  type TokenValues,
} from './token-form';

const DAY_MS = 86_400_000;

interface CreateDialogProps {
  onClose: () => void;
  /** The secret is in here, so it must only be kept in the state of a component. */
  onCreated: (issued: IssuedAgentToken) => void;
}

export function CreateDialog({ onClose, onCreated }: CreateDialogProps) {
  const projects = useQuery(projectsQuery);
  const [isPending, setPending] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Create an agent token"
      description="Use one token for each agent, so that the history says which one did what."
      className="max-w-lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            form="create-token"
            variant="primary"
            disabled={!projects.data}
            pending={isPending}
          >
            Create token
          </Button>
        </>
      }
    >
      {projects.data ? (
        <TokenForm projects={projects.data} onPending={setPending} onCreated={onCreated} />
      ) : projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />
      ) : (
        <LoadingRows />
      )}
    </Dialog>
  );
}

interface TokenFormProps {
  projects: Project[];
  onPending: (isPending: boolean) => void;
  onCreated: (issued: IssuedAgentToken) => void;
}

function TokenForm({ projects, onPending, onCreated }: TokenFormProps) {
  const queryClient = useQueryClient();
  const now = useNow();
  const rights = useId();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<TokenValues, unknown, TokenValues>({
    resolver: zodResolver(tokenSchema),
    defaultValues: {
      name: '',
      expiresInDays: DEFAULT_LIFETIME,
      allProjects: projects.length === 0,
      projectIds: projects.length === 1 ? projects.map(({ id }) => id) : [],
      readOnly: true,
    },
  });
  const create = useMutation({
    mutationFn: (values: TokenValues) => agentTokensApi.create(toRequest(values)),
    // The answer has the secret.
    gcTime: 0,
    onMutate: () => {
      setFailure(null);
      onPending(true);
    },
    onError: (error) =>
      setFailure(
        hasCode(error, 'NETWORK')
          ? 'The connection broke, so the token may be lost. If the list shows a new one, revoke it and create another one.'
          : showFieldErrors(form, error),
      ),
    onSuccess: (issued) => {
      create.reset();
      onCreated(issued);
    },
    onSettled: () => {
      onPending(false);
      return refreshAgentTokens(queryClient);
    },
  });
  const values = useWatch({ control: form.control }) as TokenValues;
  const { errors, isSubmitted } = form.formState;
  const set = <K extends keyof TokenValues>(field: K, value: TokenValues[K]) =>
    form.setValue(field, value as never, { shouldValidate: isSubmitted });
  return (
    <form
      id="create-token"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((valid) => create.mutate(valid))}
    >
      {failure && <Notice tone="danger">{failure}</Notice>}
      <Field
        label="Name"
        hint="Everybody sees it beside your name when the agent changes something. For example: Claude on my laptop"
        error={errors.name?.message}
      >
        {(control) => <Input {...control} autoComplete="off" {...form.register('name')} />}
      </Field>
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
          hint="As far as you can do it yourself, and never to Production."
          checked={!values.readOnly}
          onChange={() => set('readOnly', false)}
        />
      </RadioGroup>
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
    </form>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { flowsApi, type FlowChanges } from '@/api/endpoints';
import { ApiError, failureText } from '@/api/errors';
import type { Flow } from '@/api/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Panel } from '@/components/ui/page';
import { useHasRole } from '@/features/auth';
import { showFieldErrors } from '@/lib/form-errors';
import { flowSchema } from './flow-form';
import { refreshFlows } from './queries';

export function FlowSettings({ flow }: { flow: Flow }) {
  const canEdit = useHasRole('EDITOR');
  return (
    <div className="flex flex-col gap-5">
      {!canEdit && <Notice>Only editors and administrators can change a flow.</Notice>}
      <DetailsForm flow={flow} canEdit={canEdit} />
      {canEdit && <StatusSection flow={flow} />}
    </div>
  );
}

function DetailsForm({ flow, canEdit }: { flow: Flow; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(flowSchema),
    values: { name: flow.name, description: flow.description ?? '' },
    resetOptions: { keepDirtyValues: true },
  });
  const save = useMutation({
    mutationFn: (changes: FlowChanges) => flowsApi.update(flow.id, changes),
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: async (saved) => {
      form.reset({ name: saved.name, description: saved.description ?? '' });
      await refreshFlows(queryClient);
      toast.success('Flow saved');
    },
  });
  const { errors, isDirty } = form.formState;
  return (
    <Panel className="p-5">
      <form
        noValidate
        className="flex max-w-lg flex-col gap-4"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <Field label="Name" error={errors.name?.message}>
          {(control) => (
            <Input {...control} autoComplete="off" readOnly={!canEdit} {...form.register('name')} />
          )}
        </Field>
        <Field label="Description" error={errors.description?.message}>
          {(control) => (
            <Textarea {...control} readOnly={!canEdit} {...form.register('description')} />
          )}
        </Field>
        {canEdit && (
          <Button
            type="submit"
            variant="primary"
            className="self-start"
            disabled={!isDirty}
            pending={save.isPending}
          >
            Save changes
          </Button>
        )}
      </form>
    </Panel>
  );
}

function StatusSection({ flow }: { flow: Flow }) {
  const queryClient = useQueryClient();
  const [isConfirming, setConfirming] = useState(false);
  const isActive = flow.status === 'ACTIVE';
  const change = useMutation({
    mutationFn: () => flowsApi.update(flow.id, { status: isActive ? 'INACTIVE' : 'ACTIVE' }),
    onSuccess: async () => {
      setConfirming(false);
      await refreshFlows(queryClient);
      toast.success(isActive ? 'Flow deactivated' : 'Flow activated');
    },
  });
  // Activating checks the live version again, because its services may have changed since.
  const issues = change.error instanceof ApiError ? change.error.flowIssues?.errors : undefined;
  return (
    <Panel className="p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base font-medium">
            {isActive ? 'Deactivate this flow' : 'Activate this flow'}
          </h2>
          <p className="text-muted">
            {isActive
              ? 'Services are told that it is inactive, and no version can be published until it is active again.'
              : 'Services are told that it is active again, and versions can be published.'}
          </p>
        </div>
        <Button
          pending={change.isPending && !isConfirming}
          onClick={() => (isActive ? setConfirming(true) : change.mutate())}
        >
          {isActive ? 'Deactivate' : 'Activate'}
        </Button>
      </div>
      {!isConfirming && change.isError && (
        <Notice tone="danger" className="mt-4">
          {failureText(change.error)}
          {issues && (
            <ul className="mt-1 list-disc pl-5">
              {issues.map((issue, index) => (
                <li key={index}>{issue.message}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={(open) => {
          change.reset();
          setConfirming(open);
        }}
        title={`Deactivate ${flow.name}?`}
        confirmLabel="Deactivate"
        destructive
        pending={change.isPending}
        error={failureText(change.error)}
        onConfirm={() => change.mutate()}
      >
        <p>
          Every service that uses this flow is told that it is inactive. The versions and the
          publish history stay, and you can activate the flow again later.
        </p>
      </ConfirmDialog>
    </Panel>
  );
}

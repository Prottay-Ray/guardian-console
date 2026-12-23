import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { ApiError, failureText, hasCode, type FlowsInUse } from '@/api/errors';
import type { Service } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { textLink } from '@/components/ui/text-link';
import { useHasRole } from '@/features/auth';
import { cn } from '@/lib/cn';
import { showFieldErrors } from '@/lib/form-errors';
import { CredentialsPanel } from './credentials-panel';
import { SERVICES_KEY, serviceQuery } from './queries';
import { GRACE_PERIOD_HINT, serviceSettingsSchema } from './service-form';

export function ServicePage() {
  const { serviceId } = useParams({ from: '/signed-in/layout/services/$serviceId' });
  const isAdmin = useHasRole('ADMIN');
  const service = useQuery(serviceQuery(serviceId));
  const back = (
    <Link to="/services" className={textLink({ variant: 'muted' })}>
      Services
    </Link>
  );
  if (service.isPending) {
    return (
      <Page title="Service" back={back}>
        <Panel>
          <LoadingRows />
        </Panel>
      </Page>
    );
  }
  if (service.isLoadingError) {
    return (
      <Page title="Service" back={back}>
        <Panel>
          {hasCode(service.error, 'NOT_FOUND') ? (
            <EmptyState title="This service does not exist">The link may be wrong.</EmptyState>
          ) : (
            <ErrorState error={service.error} onRetry={() => void service.refetch()} />
          )}
        </Panel>
      </Page>
    );
  }
  return (
    <Page
      title={service.data.name}
      back={back}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge status={service.data.status} />
          {service.data.description}
        </span>
      }
    >
      {isAdmin ? (
        <>
          <CredentialsPanel service={service.data} />
          <SettingsPanel key={service.data.id} service={service.data} />
          <StatusPanel service={service.data} />
        </>
      ) : (
        <Notice>Only administrators can see credentials and change a service.</Notice>
      )}
    </Page>
  );
}

function SettingsPanel({ service }: { service: Service }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(serviceSettingsSchema),
    values: {
      description: service.description ?? '',
      credentialRotationGracePeriodMs: service.credentialRotationGracePeriodMs,
    },
    resetOptions: { keepDirtyValues: true },
  });
  const save = useMutation({
    mutationFn: (values: { description: string; credentialRotationGracePeriodMs: number }) =>
      servicesApi.update(service.id, values),
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: async (saved) => {
      form.reset({
        description: saved.description ?? '',
        credentialRotationGracePeriodMs: saved.credentialRotationGracePeriodMs,
      });
      await queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
      toast.success('Service saved');
    },
  });
  const { errors, isDirty } = form.formState;
  return (
    <Panel className="p-5">
      <h2 className="mb-4 text-base font-medium">Settings</h2>
      <form
        noValidate
        className="flex max-w-lg flex-col gap-4"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <Field label="Description" error={errors.description?.message}>
          {(control) => <Textarea {...control} {...form.register('description')} />}
        </Field>
        <Controller
          control={form.control}
          name="credentialRotationGracePeriodMs"
          render={({ field, fieldState }) => (
            <Field
              label="Rotation grace period"
              hint={GRACE_PERIOD_HINT}
              error={fieldState.error?.message}
            >
              {(control) => (
                <DurationInput
                  {...control}
                  label="Rotation grace period"
                  value={Number.isNaN(field.value) ? null : field.value}
                  onChange={(value) => field.onChange(value ?? Number.NaN)}
                />
              )}
            </Field>
          )}
        />
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          disabled={!isDirty}
          pending={save.isPending}
        >
          Save changes
        </Button>
      </form>
    </Panel>
  );
}

function StatusPanel({ service }: { service: Service }) {
  const queryClient = useQueryClient();
  const [isConfirming, setConfirming] = useState(false);
  const isActive = service.status === 'ACTIVE';
  const change = useMutation({
    mutationFn: () => servicesApi.update(service.id, { status: isActive ? 'INACTIVE' : 'ACTIVE' }),
    onSuccess: async () => {
      setConfirming(false);
      await queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
      toast.success(isActive ? 'Service deactivated' : 'Service activated');
    },
    onError: (error) => {
      if (!isActive) {
        toast.error(failureText(error));
      }
    },
  });
  const { error } = change;
  const failure =
    error instanceof ApiError && error.flowsInUse ? (
      <FlowsUsingService {...error.flowsInUse} />
    ) : (
      failureText(error)
    );
  return (
    <Panel className="flex flex-wrap items-center gap-4 p-5">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-base font-medium">
          {isActive ? 'Deactivate this service' : 'Activate this service'}
        </h2>
        <p className="text-muted">
          {isActive
            ? 'Its SDK can no longer connect to Guardian, and new stages cannot use it.'
            : 'Its SDK can connect to Guardian again, and stages can use it.'}
        </p>
      </div>
      <Button
        pending={change.isPending}
        onClick={() => (isActive ? setConfirming(true) : change.mutate())}
      >
        {isActive ? 'Deactivate' : 'Activate'}
      </Button>
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={(open) => {
          change.reset();
          setConfirming(open);
        }}
        title={`Deactivate ${service.name}?`}
        confirmLabel="Deactivate"
        destructive
        pending={change.isPending}
        error={failure}
        onConfirm={() => change.mutate()}
      >
        <p>
          The SDK in this service can no longer connect to Guardian. You can activate the service
          again later.
        </p>
      </ConfirmDialog>
    </Panel>
  );
}

function FlowsUsingService({ flows, flowCount }: FlowsInUse) {
  const more = flowCount - flows.length;
  return (
    <>
      <p>
        {flowCount === 1
          ? 'The live version of an active flow uses this service. Publish a version without it, or deactivate the flow first.'
          : `The live versions of ${flowCount} active flows use this service. Publish versions without it, or deactivate the flows first.`}
      </p>
      {/* The height cuts a row in half, which shows that there is more to scroll to. */}
      <div className="mt-2 max-h-43 overflow-y-auto">
        <ul className="list-disc pl-5">
          {flows.map((flow) => (
            <li key={flow.id}>
              <Link
                to="/flows/$flowId"
                params={{ flowId: flow.id }}
                className={cn(textLink(), 'break-words')}
              >
                {flow.name}
              </Link>
            </li>
          ))}
        </ul>
        {more > 0 && <p>and {more} more</p>}
      </div>
    </>
  );
}

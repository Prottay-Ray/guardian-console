import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { ApiError, failureText } from '@/api/errors';
import type { Service } from '@/api/types';
import { FlowsInUseList } from '@/components/flows-in-use';
import { StillDeliveredList } from '@/components/still-delivered';
import { QueryPanel } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, SettingsSection } from '@/components/ui/page';
import { textLink } from '@/components/ui/text-link';
import { useIsAdmin } from '@/features/auth';
import {
  ConnectionsPanel,
  CredentialsPanel,
  GRACE_PERIOD_HINT,
  refreshServices,
  serviceQuery,
  serviceSettingsSchema,
} from '@/features/services';
import { showFieldErrors } from '@/lib/form-errors';
import { UsagePanel } from './usage-panel';

export function ServicePage() {
  const { serviceId } = useParams({ from: '/signed-in/layout/services/$serviceId' });
  const isAdmin = useIsAdmin();
  const service = useQuery(serviceQuery(serviceId));
  const back = (
    <Link to="/services" className={textLink({ variant: 'muted' })}>
      Services
    </Link>
  );
  if (!service.data) {
    return (
      <Page title="Service" back={back}>
        <QueryPanel query={service} what="service">
          {() => null}
        </QueryPanel>
      </Page>
    );
  }
  return (
    <Page
      title={service.data.name}
      back={back}
      actions={
        isAdmin && (
          <Link to="/audit" search={{ service: serviceId }} className={textLink()}>
            Audit log
          </Link>
        )
      }
      description={
        <span className="flex flex-wrap items-center gap-2">
          {service.data.status !== 'ACTIVE' && <StatusBadge status={service.data.status} />}
          {service.data.description}
        </span>
      }
    >
      <UsagePanel service={service.data} />
      {isAdmin ? (
        <>
          <CredentialsPanel service={service.data} />
          <SettingsPanel key={service.data.id} service={service.data} />
          <StatusPanel service={service.data} />
        </>
      ) : (
        <>
          <ConnectionsPanel service={service.data} />
          <Notice>Only administrators can see credentials and change a service.</Notice>
        </>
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
      await refreshServices(queryClient);
      toast.success('Service saved');
    },
  });
  const { errors, isDirty } = form.formState;
  return (
    <SettingsSection
      title="Settings"
      hint="The name cannot be changed, because the SDK signs in with it."
    >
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
    </SettingsSection>
  );
}

function StatusPanel({ service }: { service: Service }) {
  const queryClient = useQueryClient();
  const [isConfirming, setConfirming] = useState(false);
  const isActive = service.status === 'ACTIVE';
  const change = useMutation({
    mutationFn: (evenIfDelivered: boolean) =>
      servicesApi.update(service.id, {
        status: isActive ? 'INACTIVE' : 'ACTIVE',
        ...(evenIfDelivered && { evenIfDelivered }),
      }),
    onSuccess: async () => {
      setConfirming(false);
      await refreshServices(queryClient);
      toast.success(isActive ? 'Service deactivated' : 'Service activated');
    },
    onError: (error) => {
      if (!isActive) {
        toast.error(failureText(error));
      }
    },
  });
  const { error } = change;
  const delivered = error instanceof ApiError ? error.stillDelivered : null;
  const failure =
    error instanceof ApiError && error.flowsInUse ? (
      <FlowsInUseList {...error.flowsInUse}>
        {error.flowsInUse.flowCount === 1
          ? 'A flow runs with this service. Publish a version without it, or switch the flow off first.'
          : `${error.flowsInUse.flowCount} flows run with this service. Publish versions without it, or switch the flows off first.`}
      </FlowsInUseList>
    ) : delivered ? (
      <StillDeliveredList {...delivered} serviceName={service.name} />
    ) : (
      failureText(error)
    );
  return (
    <SettingsSection
      title={isActive ? 'Deactivate this service' : 'Activate this service'}
      hint={
        isActive
          ? 'Its SDK can no longer connect to Guardian, and new stages cannot use it.'
          : 'Its SDK can connect to Guardian again, and stages can use it.'
      }
    >
      <Button
        pending={change.isPending}
        onClick={() => (isActive ? setConfirming(true) : change.mutate(false))}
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
        confirmLabel={delivered ? 'Deactivate anyway' : 'Deactivate'}
        tone="danger"
        pending={change.isPending}
        error={failure}
        onConfirm={() => change.mutate(delivered !== null)}
      >
        <p>
          The SDK in this service can no longer connect to Guardian. You can activate the service
          again later.
        </p>
      </ConfirmDialog>
    </SettingsSection>
  );
}

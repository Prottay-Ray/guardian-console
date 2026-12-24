import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus, Server } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { servicesApi } from '@/api/endpoints';
import type { Service } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useHasRole } from '@/features/auth';
import { cn } from '@/lib/cn';
import { showFieldErrors } from '@/lib/form-errors';
import { formatDateTime } from '@/lib/format';
import { SERVICES_KEY, servicesQuery } from './queries';
import { DEFAULT_GRACE_PERIOD_MS, GRACE_PERIOD_HINT, newServiceSchema } from './service-form';

export function ServicesPage() {
  const isAdmin = useHasRole('ADMIN');
  const services = useQuery(servicesQuery);
  const [isAdding, setAdding] = useState(false);
  const addButton = isAdmin && (
    <Button variant="primary" onClick={() => setAdding(true)}>
      <Plus aria-hidden /> Add service
    </Button>
  );
  return (
    <Page
      title="Services"
      description="The backends that check requests with the Guardian SDK."
      actions={addButton}
    >
      <Panel>
        {services.isPending ? (
          <LoadingRows />
        ) : services.isLoadingError ? (
          <ErrorState error={services.error} onRetry={() => void services.refetch()} />
        ) : services.data.length === 0 ? (
          <EmptyState title="No services yet" icon={Server} action={addButton}>
            {isAdmin
              ? 'Add the backend whose requests you want to protect. Every stage of a flow belongs to one.'
              : 'An administrator has to add a service before flows can use it.'}
          </EmptyState>
        ) : (
          <ServiceTable services={services.data} />
        )}
      </Panel>
      {isAdding && <AddServiceDialog onClose={() => setAdding(false)} />}
    </Page>
  );
}

function ServiceTable({ services }: { services: Service[] }) {
  return (
    <Table
      label="Services"
      head={
        <>
          <Th>Name</Th>
          <Th>Status</Th>
          <Th>Added</Th>
        </>
      }
    >
      {services.map((service) => (
        <Tr key={service.id}>
          <Td className="max-w-md min-w-44">
            <Link
              to="/services/$serviceId"
              params={{ serviceId: service.id }}
              className={cn(textLink({ variant: 'title' }), 'break-all')}
            >
              {service.name}
            </Link>
            {service.description && (
              <p className="line-clamp-2 break-words text-muted">{service.description}</p>
            )}
          </Td>
          <Td>
            <StatusBadge status={service.status} />
          </Td>
          <Td className="whitespace-nowrap text-muted">{formatDateTime(service.createdAt)}</Td>
        </Tr>
      ))}
    </Table>
  );
}

function AddServiceDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(newServiceSchema),
    defaultValues: {
      name: '',
      description: '',
      credentialRotationGracePeriodMs: DEFAULT_GRACE_PERIOD_MS,
    },
  });
  const create = useMutation({
    mutationFn: servicesApi.create,
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: async (service) => {
      await queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
      await navigate({ to: '/services/$serviceId', params: { serviceId: service.id } });
    },
  });
  const { errors } = form.formState;
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Add a service"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-service" variant="primary" pending={create.isPending}>
            Add service
          </Button>
        </>
      }
    >
      <form
        id="add-service"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => create.mutate(values))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <Field
          label="Name"
          hint="The SDK uses this name, and it cannot be changed later."
          error={errors.name?.message}
        >
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              spellCheck={false}
              placeholder="payment-service"
              {...form.register('name')}
            />
          )}
        </Field>
        <Field label="Description (optional)" error={errors.description?.message}>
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
      </form>
    </Dialog>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus, Server } from 'lucide-react';
import { useState } from 'react';
import type { Service } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Page } from '@/components/ui/page';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useIsAdmin } from '@/features/auth';
import { cn } from '@/lib/cn';
import { AddServiceDialog } from './add-service-dialog';
import { servicesQuery } from './queries';
import { ServiceConnections } from './service-connections';

export function ServicesPage() {
  const isAdmin = useIsAdmin();
  const navigate = useNavigate();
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
      <QueryPanel query={services}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No services yet" icon={Server} action={addButton}>
              {isAdmin
                ? 'Add the backend whose requests you want to protect. Every stage of a flow belongs to one.'
                : 'An administrator has to add a service before flows can use it.'}
            </EmptyState>
          ) : (
            <ServiceTable services={items} />
          )
        }
      </QueryPanel>
      {isAdmin && (
        <Link
          to="/master-keys"
          className={cn(textLink({ variant: 'muted' }), 'self-start text-xs')}
        >
          Master keys
        </Link>
      )}
      {isAdding && (
        <AddServiceDialog
          onAdded={({ id }) => navigate({ to: '/services/$serviceId', params: { serviceId: id } })}
          onClose={() => setAdding(false)}
        />
      )}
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
          <Th>Connected</Th>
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
            {service.status !== 'ACTIVE' && (
              <span className="ml-2">
                <StatusBadge status={service.status} />
              </span>
            )}
            {service.description && (
              <p className="line-clamp-2 break-words text-muted">{service.description}</p>
            )}
          </Td>
          <Td label="Connected">
            <ServiceConnections service={service} />
          </Td>
          <Td label="Added" className="text-muted @2xl:whitespace-nowrap">
            <DateTime at={service.createdAt} />
          </Td>
        </Tr>
      ))}
    </Table>
  );
}

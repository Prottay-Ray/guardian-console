import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { environmentsApi } from '@/api/endpoints';
import type { Environment, EnvironmentType } from '@/api/types';
import { CreateDialog } from '@/components/details-form';
import { QueryPanel } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Page } from '@/components/ui/page';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { TextButton } from '@/components/ui/text-link';
import { textFor } from '@/lib/known';
import { EnvironmentDrawer } from './environment-drawer';
import { ProtectionSwitch } from './protection-switch';
import { environmentsQuery, refreshEnvironments } from './queries';

const TYPES: Record<EnvironmentType, string> = {
  DEVELOPMENT: 'Development',
  STAGING: 'Staging',
  PRODUCTION: 'Production',
};

export function EnvironmentsPage() {
  const environments = useQuery(environmentsQuery);
  const [isAdding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const open = environments.data?.find((it) => it.id === openId);
  return (
    <Page
      title="Environments"
      description="Where flows run. Every service signs in to each of them with its own credential."
      actions={
        <Button variant="primary" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> Add staging environment
        </Button>
      }
    >
      <QueryPanel query={environments}>
        {(items) => <EnvironmentTable environments={items} onOpen={setOpenId} />}
      </QueryPanel>
      {isAdding && <AddDialog onClose={() => setAdding(false)} />}
      {open && (
        <EnvironmentDrawer key={open.id} environment={open} onClose={() => setOpenId(null)} />
      )}
    </Page>
  );
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [isProtected, setProtected] = useState(false);
  return (
    <CreateDialog
      title="Add a staging environment"
      description="Teams try out flows here before they reach Production. Services need a credential for it."
      submitLabel="Add environment"
      placeholder="Staging EU"
      create={async (values) => {
        const added = await environmentsApi.create({ ...values, protected: isProtected });
        await refreshEnvironments(queryClient);
        toast.success(`${added.name} added`);
      }}
      onClose={onClose}
    >
      <ProtectionSwitch checked={isProtected} onChange={setProtected} />
    </CreateDialog>
  );
}

interface EnvironmentTableProps {
  environments: Environment[];
  onOpen: (id: number) => void;
}

function EnvironmentTable({ environments, onOpen }: EnvironmentTableProps) {
  return (
    <Table
      label="Environments"
      head={
        <>
          <Th>Name</Th>
          <Th>Type</Th>
          <Th>Status</Th>
        </>
      }
    >
      {environments.map((environment) => (
        <Tr key={environment.id}>
          <Td className="max-w-md min-w-44">
            <TextButton variant="title" onClick={() => onOpen(environment.id)}>
              {environment.name}
            </TextButton>
            {environment.description && (
              <p className="line-clamp-2 break-words text-muted">{environment.description}</p>
            )}
          </Td>
          <Td label="Type">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {textFor(TYPES, environment.type)}
              {environment.protected && <Badge>Protected</Badge>}
            </span>
          </Td>
          <Td label="Status">
            <StatusBadge status={environment.status} />
          </Td>
        </Tr>
      ))}
    </Table>
  );
}

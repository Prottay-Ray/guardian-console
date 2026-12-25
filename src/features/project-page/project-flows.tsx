import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Plus, Server, Workflow } from 'lucide-react';
import { useState } from 'react';
import { hasAccess } from '@/api/access';
import type { Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import {
  FlowResults,
  flowsQuery,
  NewFlowDialog,
  orderOf,
  sortBy,
  type FlowOrder,
} from '@/features/flows';
import { AssignServiceDialog, assignedServicesQuery } from '@/features/services';

export function ProjectFlows({ project }: { project: Project }) {
  const canEdit = hasAccess(project, 'EDITOR');
  const [isCreating, setCreating] = useState(false);
  const [order, setOrder] = useState<FlowOrder>(orderOf({}));
  const list = useInfiniteQuery(flowsQuery({ projectId: project.id, ...order }));
  const services = useQuery(assignedServicesQuery(project.id));
  const [isAssigning, setAssigning] = useState(false);
  // Without a service there is nothing to build a flow from.
  const needsService = hasAccess(project, 'MANAGER') && services.data?.length === 0;
  const newButton = canEdit && (
    <Button variant="primary" onClick={() => setCreating(true)}>
      <Plus aria-hidden /> New flow
    </Button>
  );
  const hasFlows = Boolean(list.data?.pages[0]?.items.length);
  return (
    <div className="flex flex-col gap-4">
      {hasFlows && newButton && <div className="self-end">{newButton}</div>}
      <FlowResults
        list={list}
        order={order}
        onSort={(column) => setOrder(orderOf(sortBy(column, order)))}
        hidesProject
        empty={
          needsService ? (
            <EmptyState
              title="Assign a service first"
              icon={Server}
              action={
                <Button variant="primary" onClick={() => setAssigning(true)}>
                  <Plus aria-hidden /> Assign a service
                </Button>
              }
            >
              Every stage of a flow belongs to a service, and this project has none yet.
            </EmptyState>
          ) : (
            <EmptyState title="No flows in this project yet" icon={Workflow} action={newButton}>
              {canEdit
                ? 'Describe the requests that belong together and the order they must come in.'
                : 'Someone with the access level Editor can add one.'}
            </EmptyState>
          )
        }
      />
      {isAssigning && <AssignServiceDialog project={project} onClose={() => setAssigning(false)} />}
      {isCreating && <NewFlowDialog projectId={project.id} onClose={() => setCreating(false)} />}
    </div>
  );
}

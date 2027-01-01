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
  NewFlowButtons,
  NewFlowDialogs,
  orderOf,
  sortBy,
  type FlowOrder,
  type NewFlowWay,
} from '@/features/flows';
import { useIsAdmin } from '@/features/auth';
import { AssignServicesDialog, assignedServicesQuery } from '@/features/services';

export function ProjectFlows({ project }: { project: Project }) {
  const isAdmin = useIsAdmin();
  const canEdit = hasAccess(project, 'EDITOR');
  const [way, setWay] = useState<NewFlowWay | null>(null);
  const [order, setOrder] = useState<FlowOrder>(orderOf({}));
  const list = useInfiniteQuery(flowsQuery({ projectId: project.id, ...order }));
  const services = useQuery(assignedServicesQuery(project.id));
  const [isAssigning, setAssigning] = useState(false);
  // Without a service there is nothing to build a flow from.
  const needsService = services.data?.length === 0;
  const newButtons = canEdit && <NewFlowButtons onChoose={setWay} />;
  const hasFlows = Boolean(list.data?.pages[0]?.items.length);
  return (
    <div className="flex flex-col gap-4">
      {hasFlows && newButtons && <div className="self-end">{newButtons}</div>}
      <FlowResults
        list={list}
        order={order}
        onSort={(column) => setOrder(orderOf(sortBy(column, order)))}
        hidesProject
        empty={
          needsService ? (
            <EmptyState
              title={isAdmin ? 'Assign a service first' : 'No service yet'}
              icon={Server}
              action={
                isAdmin && (
                  <Button variant="primary" onClick={() => setAssigning(true)}>
                    <Plus aria-hidden /> Assign services
                  </Button>
                )
              }
            >
              Every stage of a flow belongs to a service, and this project has none yet.
              {!isAdmin && ' An administrator can assign one.'}
            </EmptyState>
          ) : (
            <EmptyState title="No flows in this project yet" icon={Workflow} action={newButtons}>
              {canEdit
                ? 'Describe the requests that belong together and the order they must come in.'
                : 'Someone with the access level Editor can add one.'}
            </EmptyState>
          )
        }
      />
      {isAssigning && (
        <AssignServicesDialog project={project} onClose={() => setAssigning(false)} />
      )}
      <NewFlowDialogs way={way} projectId={project.id} onClose={() => setWay(null)} />
    </div>
  );
}

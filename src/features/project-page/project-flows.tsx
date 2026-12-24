import { useInfiniteQuery } from '@tanstack/react-query';
import { Plus, Workflow } from 'lucide-react';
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

export function ProjectFlows({ project }: { project: Project }) {
  const canEdit = hasAccess(project, 'EDITOR');
  const [isCreating, setCreating] = useState(false);
  const [order, setOrder] = useState<FlowOrder>(orderOf({}));
  const list = useInfiniteQuery(flowsQuery({ projectId: project.id, ...order }));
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
          <EmptyState title="No flows in this project yet" icon={Workflow} action={newButton}>
            {canEdit
              ? 'Assign the services first, because every stage of a flow belongs to one.'
              : 'Someone with the access level Editor can add one.'}
          </EmptyState>
        }
      />
      {isCreating && <NewFlowDialog projectId={project.id} onClose={() => setCreating(false)} />}
    </div>
  );
}

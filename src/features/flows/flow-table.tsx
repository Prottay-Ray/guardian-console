import { Link } from '@tanstack/react-router';
import type { Environment, FlowListItem } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { DateTime } from '@/components/ui/date-time';
import { Badge } from '@/components/ui/badge';
import { SortableTh, Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { textFor } from '@/lib/known';
import { EnvironmentStates } from './environment-states';
import type { FlowOrder, SortableColumn } from './flows-search';
import { ProjectName } from './project-name';

interface FlowTableProps {
  flows: FlowListItem[];
  /** `undefined` when they could not be loaded. */
  environments: Environment[] | undefined;
  order: FlowOrder;
  onSort: (column: SortableColumn) => void;
  /** For the page of a project, where all flows have the same one. */
  hidesProject?: boolean;
}

export function FlowTable({
  flows,
  environments,
  order,
  onSort,
  hidesProject = false,
}: FlowTableProps) {
  const sortable = (column: SortableColumn) => ({
    direction: order.sort === column ? order.direction : null,
    onSort: () => onSort(column),
  });
  return (
    <Table
      label="Flows"
      widths={hidesProject ? ['32%', 'auto', '13.5rem'] : ['26%', '12%', 'auto', '13.5rem']}
      head={
        <>
          <SortableTh {...sortable('NAME')}>Name</SortableTh>
          {!hidesProject && <Th>Project</Th>}
          <SortableTh {...sortable('PUBLISHED_AT')}>Runs in</SortableTh>
          <SortableTh {...sortable('NEWEST_VERSION_MODIFIED_AT')}>Newest</SortableTh>
        </>
      }
    >
      {flows.map((flow) => (
        <FlowRow key={flow.id} {...{ flow, environments, hidesProject }} />
      ))}
    </Table>
  );
}

interface FlowRowProps {
  flow: FlowListItem;
  environments: Environment[] | undefined;
  hidesProject: boolean;
}

function FlowRow({ flow, environments, hidesProject }: FlowRowProps) {
  const newest = flow.newestVersion;
  return (
    <Tr>
      <Td className="break-words">
        <Link
          to="/flows/$flowId"
          params={{ flowId: flow.id }}
          className={textLink({ variant: 'title' })}
        >
          {flow.name}
        </Link>{' '}
        {flow.status === 'ARCHIVED' && <StatusBadge status="ARCHIVED" />}
        {flow.description && (
          <p className="line-clamp-2 break-words text-muted">{flow.description}</p>
        )}
      </Td>
      {!hidesProject && (
        <Td label="Project" className="break-words">
          <ProjectName project={flow.project} />
        </Td>
      )}
      <Td label="Runs in">
        {flow.settings.length === 0 ? (
          <span className="whitespace-nowrap text-muted">Not published</span>
        ) : !environments ? (
          <span className="text-muted">Could not be loaded</span>
        ) : (
          <EnvironmentStates flow={flow} environments={environments} />
        )}
      </Td>
      <Td label="Newest">
        <span className="flex items-center gap-2">
          Version {newest.version}
          {newest.status !== 'FINALIZED' && (
            <Badge tone="warning">{textFor({ DRAFT: 'Draft' }, newest.status)}</Badge>
          )}
        </span>
        <div className="text-xs text-muted">
          edited <DateTime at={newest.modifiedAt} />
        </div>
      </Td>
    </Tr>
  );
}

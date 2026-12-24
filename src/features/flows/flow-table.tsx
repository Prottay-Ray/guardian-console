import { Link } from '@tanstack/react-router';
import type { Flow } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { SortableTh, Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { formatDateTime } from '@/lib/format';
import type { FlowOrder, SortableColumn } from './flows-search';

interface FlowTableProps {
  flows: Flow[];
  order: FlowOrder;
  onSort: (column: SortableColumn) => void;
}

export function FlowTable({ flows, order, onSort }: FlowTableProps) {
  const sortable = (column: SortableColumn) => ({
    direction: order.sort === column ? order.direction : null,
    onSort: () => onSort(column),
  });
  return (
    <Table
      label="Flows"
      head={
        <>
          <SortableTh {...sortable('NAME')}>Name</SortableTh>
          <SortableTh {...sortable('PUBLISHED_AT')}>Live</SortableTh>
          <SortableTh {...sortable('NEWEST_VERSION_MODIFIED_AT')}>Newest</SortableTh>
          <Th>Status</Th>
        </>
      }
    >
      {flows.map((flow) => (
        <FlowRow key={flow.id} flow={flow} />
      ))}
    </Table>
  );
}

function FlowRow({ flow }: { flow: Flow }) {
  const newest = flow.newestVersion;
  return (
    <Tr>
      <Td className="max-w-md min-w-44">
        <Link
          to="/flows/$flowId"
          params={{ flowId: flow.id }}
          className={textLink({ variant: 'title' })}
        >
          {flow.name}
        </Link>
        {flow.description && (
          <p className="line-clamp-2 break-words text-muted">{flow.description}</p>
        )}
      </Td>
      <Td className="whitespace-nowrap">
        {flow.publishedVersion === null ? (
          <span className="text-muted">Not published</span>
        ) : (
          <>
            Version {flow.publishedVersion}
            {flow.publishedAt && (
              <div className="text-xs text-muted">since {formatDateTime(flow.publishedAt)}</div>
            )}
          </>
        )}
      </Td>
      <Td className="whitespace-nowrap">
        <span className="flex items-center gap-2">
          Version {newest.version}
          {newest.status === 'DRAFT' && <Badge tone="warning">Draft</Badge>}
        </span>
        <div className="text-xs text-muted">edited {formatDateTime(newest.modifiedAt)}</div>
      </Td>
      <Td>
        <StatusBadge status={flow.status} />
      </Td>
    </Tr>
  );
}

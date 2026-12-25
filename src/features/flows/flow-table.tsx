import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Environment, Flow } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { SortableTh, Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { environmentsQuery } from '@/features/environments';
import { plural, formatDateTime } from '@/lib/format';
import { textFor } from '@/lib/known';
import type { FlowOrder, SortableColumn } from './flows-search';
import { ModeLabel } from './mode-label';
import { ProjectName } from './project-name';
import { settingsIn } from './settings';
import { TakesEffect } from './takes-effect';

interface FlowTableProps {
  flows: Flow[];
  order: FlowOrder;
  onSort: (column: SortableColumn) => void;
  /** For the page of a project, where all flows have the same one. */
  hidesProject?: boolean;
}

export function FlowTable({ flows, order, onSort, hidesProject = false }: FlowTableProps) {
  const environments = useQuery(environmentsQuery).data ?? [];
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
  flow: Flow;
  environments: Environment[];
  hidesProject: boolean;
}

function FlowRow({ flow, environments, hidesProject }: FlowRowProps) {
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
        </Link>{' '}
        {flow.status === 'ARCHIVED' && <StatusBadge status="ARCHIVED" />}
        {flow.description && (
          <p className="line-clamp-2 break-words text-muted">{flow.description}</p>
        )}
      </Td>
      {!hidesProject && (
        <Td label="Project" className="max-w-48 break-words">
          <ProjectName project={flow.project} />
        </Td>
      )}
      <Td label="Runs in">
        {flow.settings.length === 0 ? (
          <span className="whitespace-nowrap text-muted">Not published</span>
        ) : (
          <ul className="flex flex-col gap-1">
            {environments.map((environment) => (
              <EnvironmentState key={environment.id} flow={flow} environment={environment} />
            ))}
          </ul>
        )}
      </Td>
      <Td label="Newest" className="@2xl:whitespace-nowrap">
        <span className="flex items-center gap-2">
          Version {newest.version}
          {newest.status !== 'FINALIZED' && (
            <Badge tone="warning">{textFor({ DRAFT: 'Draft' }, newest.status)}</Badge>
          )}
        </span>
        <div className="text-xs text-muted">edited {formatDateTime(newest.modifiedAt)}</div>
      </Td>
    </Tr>
  );
}

/** One line for each environment, such as "Production v3 Enforce". */
function EnvironmentState({ flow, environment }: { flow: Flow; environment: Environment }) {
  const settings = settingsIn(flow, environment.id);
  const whole = settings.find((it) => it.audienceIds.length === 0);
  const running = settings.filter((it) => it !== whole && it.enabled).length;
  if (settings.length === 0) {
    return null;
  }
  return (
    <li className="flex flex-wrap items-center gap-x-2 whitespace-nowrap">
      <span className="text-muted">{environment.name}</span>
      {whole?.enabled ? (
        <>
          <span className="font-medium">v{whole.version}</span>
          <ModeLabel mode={whole.enforcementMode} />
          <TakesEffect at={whole.effectiveAt} />
        </>
      ) : (
        (whole ?? running === 0) && <span className="text-muted">Off</span>
      )}
      {running > 0 && (
        <span className="text-xs text-muted">
          {whole && '+'}
          {plural(running, 'setting')} for audiences
        </span>
      )}
    </li>
  );
}

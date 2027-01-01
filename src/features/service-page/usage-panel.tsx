import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Fragment, useState } from 'react';
import type { Environment, Service, ServiceUser } from '@/api/types';
import { Panel } from '@/components/ui/page';
import { SearchInput } from '@/components/ui/search-input';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Th } from '@/components/ui/table';
import { textLink, TextButton } from '@/components/ui/text-link';
import { environmentsQuery } from '@/features/environments';
import { usageQuery } from '@/features/services';
import { plural } from '@/lib/format';
import { isLong, matchingRows, mostImportant, usageRows } from './usage';
import { UsageTableRow } from './usage-row';
import { UsageSummary } from './usage-summary';

/** Who can block requests to a service, and whom to ask about it. */
export function UsagePanel({ service }: { service: Service }) {
  const usage = useQuery(usageQuery(service.id));
  const environments = useQuery(environmentsQuery);
  const failed = [usage, environments].find((it) => it.isLoadingError);
  return (
    <Panel>
      <h2 className="px-4 pt-5 text-base sm:px-5">Flows that use this service</h2>
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : !usage.data || !environments.data ? (
        <LoadingRows />
      ) : usage.data.length === 0 ? (
        <p className="px-4 pt-1 pb-5 text-muted sm:px-5">
          No project uses it yet. An administrator can assign it on the page of a project.
        </p>
      ) : (
        <Usage service={service} projects={usage.data} environments={environments.data} />
      )}
    </Panel>
  );
}

interface UsageProps {
  service: Service;
  projects: readonly ServiceUser[];
  environments: readonly Environment[];
}

function Usage({ service, projects, environments }: UsageProps) {
  const [search, setSearch] = useState('');
  const [showsAll, setShowsAll] = useState(false);
  const rows = usageRows(projects, environments);
  const important = mostImportant(rows);
  const folded = rows.length - important.length;
  const isSearching = search.trim() !== '';
  const shown = isSearching ? matchingRows(rows, search) : showsAll ? rows : important;
  const idle = projects.filter((it) => it.flows.length === 0);
  if (rows.length === 0) {
    return (
      <p className="px-4 pt-1 pb-5 break-words text-muted sm:px-5">
        No flow uses it yet. Flows in <ProjectLinks projects={idle} /> can use it.
      </p>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 px-4 pt-1 pb-4 sm:px-5">
        <UsageSummary service={service} rows={rows} />
        {isLong(rows) && (
          <SearchInput
            label="Filter by flow, ID or project"
            className="w-full sm:w-64"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        )}
      </div>
      {shown.length > 0 && (
        <div className="border-t border-line">
          <Table
            label="Flows that use this service"
            widths={['30%', '26%', 'auto']}
            head={
              <>
                <Th>Flow</Th>
                <Th>Project</Th>
                <Th>Runs in</Th>
              </>
            }
          >
            {shown.map((row) => (
              <UsageTableRow
                key={row.flow.id}
                row={row}
                environments={environments}
                serviceId={service.id}
              />
            ))}
          </Table>
        </div>
      )}
      {isSearching && shown.length === 0 && (
        <p className="border-t border-line px-4 py-4 text-muted sm:px-5">No flow matches</p>
      )}
      {!isSearching && folded > 0 && (
        <p className="border-t border-line px-4 py-3 sm:px-5">
          <TextButton aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? 'Show fewer flows' : `Show ${plural(folded, 'more flow')} not in Enforce`}
          </TextButton>
        </p>
      )}
      {idle.length > 0 && !isSearching && <IdleProjects projects={idle} />}
    </>
  );
}

function IdleProjects({ projects }: { projects: readonly ServiceUser[] }) {
  return (
    <p className="border-t border-line px-4 py-3 break-words text-muted sm:px-5">
      Also assigned to <ProjectLinks projects={projects} />, without a flow that checks its requests
    </p>
  );
}

function ProjectLinks({ projects }: { projects: readonly ServiceUser[] }) {
  return projects.map(({ id, name, visible }, index) => (
    <Fragment key={id}>
      {index > 0 && (index === projects.length - 1 ? ' and ' : ', ')}
      {visible ? (
        <Link to="/projects/$projectId" params={{ projectId: id }} className={textLink()}>
          {name}
        </Link>
      ) : (
        name
      )}
    </Fragment>
  ));
}

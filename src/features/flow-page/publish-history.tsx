import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { History } from 'lucide-react';
import type { Flow, Publication, PublicationState } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { Select, type SelectOption } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { ActorName, useIsAdmin } from '@/features/auth';
import { environmentsQuery, useEnvironmentName } from '@/features/environments';
import { audienceText, ModeLabel, publicationsQuery } from '@/features/flows';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';

interface PublishHistoryProps {
  flow: Flow;
  environmentId: number | undefined;
  onEnvironmentChange: (environmentId: number | undefined) => void;
}

export function PublishHistory({ flow, environmentId, onEnvironmentChange }: PublishHistoryProps) {
  const isAdmin = useIsAdmin();
  const publications = useQuery(publicationsQuery(flow.id, environmentId));
  const environments = useQuery(environmentsQuery).data ?? [];
  const options: SelectOption<number | undefined>[] = [
    { value: undefined, label: 'All environments' },
    ...environments.map(({ id, name }) => ({ value: id, label: name })),
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select
          aria-label="Environment"
          className="w-52"
          value={environmentId}
          options={options}
          placeholder="Unknown environment"
          onChange={onEnvironmentChange}
        />
        {isAdmin && (
          <Link
            to="/audit"
            search={{ flow: flow.id, environment: environmentId }}
            className={textLink()}
          >
            Everything about this flow in the audit log
          </Link>
        )}
      </div>
      <QueryPanel query={publications}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              title={environmentId === undefined ? 'Never published' : 'Never published here'}
              icon={History}
            >
              Every version that is published, switched on or off, or removed appears here.
            </EmptyState>
          ) : (
            <HistoryTable flow={flow} publications={items} />
          )
        }
      </QueryPanel>
    </div>
  );
}

function HistoryTable({ flow, publications }: { flow: Flow; publications: Publication[] }) {
  const environmentName = useEnvironmentName();
  return (
    <Table
      label="History"
      head={
        <>
          <Th>When</Th>
          <Th>Environment</Th>
          <Th>Before</Th>
          <Th>After</Th>
          <Th>Comment</Th>
        </>
      }
    >
      {publications.map(({ id, before, after, ...publication }) => (
        <Tr key={id} className="align-top">
          <Td label="When">
            <span className="@2xl:whitespace-nowrap">
              {formatDateTime(publication.publishedAt)}
            </span>
            <div className="text-xs text-muted">
              <ActorName
                id={publication.publishedBy}
                name={publication.publishedByName}
                agent={publication.publishedByAgent}
              />
            </div>
          </Td>
          <Td label="Environment" className="@2xl:whitespace-nowrap">
            {environmentName(publication.environmentId)}
          </Td>
          <Td label="Before">
            {before ? <State flow={flow} state={before} /> : <Nothing text="Nothing" />}
          </Td>
          <Td label="After">
            {after ? <State flow={flow} state={after} /> : <Nothing text="Removed" />}
          </Td>
          <Td
            label="Comment"
            className={cn(
              'min-w-40 break-words whitespace-pre-line',
              !publication.comment && '@max-2xl:hidden',
            )}
          >
            {publication.comment}
          </Td>
        </Tr>
      ))}
    </Table>
  );
}

function State({ flow, state }: { flow: Flow; state: PublicationState }) {
  return (
    <>
      <span className="flex items-center gap-2 whitespace-nowrap">
        <Link
          to="/flows/$flowId/versions/$versionId"
          params={{ flowId: flow.id, versionId: state.versionId }}
          className={textLink({ variant: 'title' })}
        >
          Version {state.version}
        </Link>
        <ModeLabel mode={state.enforcementMode} />
        {!state.enabled && <span className="text-muted">Off</span>}
      </span>
      {state.audienceIds.length > 0 && (
        <div className="font-mono text-xs break-words text-muted">{audienceText(state)}</div>
      )}
    </>
  );
}

function Nothing({ text }: { text: string }) {
  return <span className="text-muted">{text}</span>;
}

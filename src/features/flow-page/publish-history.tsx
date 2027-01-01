import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { History } from 'lucide-react';
import { useState } from 'react';
import type { Flow, FlowVersion, Publication, PublicationState } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { DateTime } from '@/components/ui/date-time';
import { Select, type SelectOption } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink, TextButton } from '@/components/ui/text-link';
import { ActorName, useIsAdmin } from '@/features/auth';
import { environmentsQuery, useEnvironmentName } from '@/features/environments';
import { audienceText, ModeLabel, publicationsQuery } from '@/features/flows';
import { canPublishTo, PublishDialog, type PublishStart } from '@/features/publishing';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/date-time';

interface PublishHistoryProps {
  flow: Flow;
  /** Newest first. */
  versions: readonly FlowVersion[];
  environmentId: number | undefined;
  onEnvironmentChange: (environmentId: number | undefined) => void;
}

export function PublishHistory(props: PublishHistoryProps) {
  const { flow, versions, environmentId, onEnvironmentChange } = props;
  const isAdmin = useIsAdmin();
  const publications = useQuery(publicationsQuery(flow.id, environmentId));
  const environments = useQuery(environmentsQuery).data ?? [];
  const [goingBack, setGoingBack] = useState<PublishStart | null>(null);
  const publishable = new Set(
    environments.filter((it) => canPublishTo(flow, it)).map(({ id }) => id),
  );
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
            <HistoryTable
              flow={flow}
              publications={items}
              publishable={publishable}
              onGoBack={setGoingBack}
            />
          )
        }
      </QueryPanel>
      {goingBack && (
        <PublishDialog
          flow={flow}
          versions={versions}
          start={goingBack}
          onClose={() => setGoingBack(null)}
        />
      )}
    </div>
  );
}

interface HistoryTableProps {
  flow: Flow;
  publications: Publication[];
  /** The environments that this person can publish to. */
  publishable: ReadonlySet<number>;
  onGoBack: (start: PublishStart) => void;
}

function HistoryTable({ flow, publications, publishable, onGoBack }: HistoryTableProps) {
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
          {publishable.size > 0 && (
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          )}
        </>
      }
    >
      {publications.map(({ id, before, after, ...publication }) => (
        <Tr key={id} className="align-top">
          <Td label="When">
            <span className="@2xl:whitespace-nowrap">
              <DateTime at={publication.publishedAt} />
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
          {publishable.size > 0 && (
            <Td className="text-right whitespace-nowrap">
              {publishable.has(publication.environmentId) && isGone(flow, publication, after) && (
                <TextButton
                  aria-label={`Go back to this: version ${after.version} in ${environmentName(publication.environmentId)}, ${formatDateTime(publication.publishedAt)}`}
                  onClick={() =>
                    onGoBack({ environmentId: publication.environmentId, restore: after })
                  }
                >
                  Go back to this
                </TextButton>
              )}
            </Td>
          )}
        </Tr>
      ))}
    </Table>
  );
}

/** Whether something else runs there now, so that going back to this would change something. */
function isGone(
  flow: Flow,
  { environmentId }: Pick<Publication, 'environmentId'>,
  state: PublicationState | null,
): state is PublicationState {
  const key = (ids: readonly string[]) => ids.toSorted().join();
  return (
    state !== null &&
    state.enabled &&
    !flow.settings.some(
      (it) =>
        it.environmentId === environmentId &&
        it.enabled &&
        it.versionId === state.versionId &&
        it.enforcementMode === state.enforcementMode &&
        key(it.audienceIds) === key(state.audienceIds),
    )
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

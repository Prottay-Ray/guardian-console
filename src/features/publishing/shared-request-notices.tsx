import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { EnforcementMode, Flow, FlowVersion, OtherFlow } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { summarizeMatcher } from '@/features/flow-graph';
import { listed, MODE_LABELS, versionQuery } from '@/features/flows';
import { plural } from '@/lib/format';
import { textFor } from '@/lib/known';
import { effectOnUsers, type SharedRequests } from './shared-requests';

const people = new Intl.ListFormat('en', { type: 'disjunction' });
/** A request that many flows use needs a talk and not a longer list. */
const SHOWN = 3;

interface SharedRequestNoticesProps {
  flow: Flow;
  version: FlowVersion;
  mode: EnforcementMode;
  /** The environment. */
  place: string;
  shared: readonly SharedRequests[];
}

/** Another flow checks the same request. It can be meant, so nothing keeps anybody from publishing. */
export function SharedRequestNotices(props: SharedRequestNoticesProps) {
  const { flow, version, mode, place, shared } = props;
  const graph = useQuery({
    ...versionQuery(flow.id, version.id),
    enabled: shared.length > 0,
  }).data?.graph;
  const requestOf = (stageKey: string | null) =>
    summarizeMatcher(
      graph?.stages.find((it) => it.stageKey === stageKey)?.identifier?.requestMatcher ?? null,
    );
  return (
    <>
      {shared.slice(0, SHOWN).map(({ other, stages }) => {
        const isStrong = mode === 'ENFORCE' && other?.enforcementMode === 'ENFORCE';
        return (
          <Notice key={other?.id ?? 'unknown'} tone={isStrong ? 'danger' : 'warning'}>
            <p className="font-medium">
              {other ? `“${other.name}”` : 'At least one other flow'} already checks{' '}
              {stages.length === 1 ? 'a request' : plural(stages.length, 'request')} of this flow in{' '}
              {place}
            </p>
            <ul className="mt-1">
              {stages.map(({ stageKey, stageName, serviceName }) => (
                <li key={stageKey}>
                  {stageName ?? 'A stage without a name'}:{' '}
                  <span className="font-mono text-xs">{requestOf(stageKey)}</span>{' '}
                  <span className="text-xs text-muted">{serviceName}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1">{effectOnUsers(mode, other)}</p>
            <p className="mt-1">
              {other ? <WhomToAsk other={other} /> : 'Ask an administrator which flow it is.'} If
              this is not meant, tell the two requests apart with a condition
              {other?.projectId === flow.project.id && ', or let both flows share their requests'}.
            </p>
          </Notice>
        );
      })}
      {shared.length > SHOWN && (
        <Notice tone="warning">
          {plural(shared.length - SHOWN, 'more flow')} already{' '}
          {shared.length - SHOWN === 1 ? 'checks' : 'check'} requests of this flow in {place}:{' '}
          {listed(
            shared.slice(SHOWN).map(({ other }) => other?.name ?? 'another flow'),
            10,
          )}
        </Notice>
      )}
    </>
  );
}

function WhomToAsk({ other }: { other: OtherFlow }) {
  const { id, name, projectName, enforcementMode, visible, managers } = other;
  const mode = textFor(MODE_LABELS, enforcementMode);
  if (visible) {
    return (
      <>
        <Link
          to="/flows/$flowId"
          params={{ flowId: id }}
          // The dialog keeps what was entered.
          target="_blank"
          className={textLink()}
        >
          {name}
        </Link>{' '}
        is in the project {projectName} and runs in {mode}. Its page says who changed it last.
      </>
    );
  }
  return `It is in the project ${projectName} and runs in ${mode}. Ask ${
    managers.length > 0 ? people.format(managers) : 'an administrator'
  } about it.`;
}

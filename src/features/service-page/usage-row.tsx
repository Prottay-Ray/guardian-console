import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Environment, FlowSetting, UsingSetting } from '@/api/types';
import { Td, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import {
  audienceText,
  doubtsOf,
  doubtSummary,
  flowQuery,
  HealthProblems,
  HealthSummaryLine,
  isWaiting,
  ModeLabel,
  RunsLine,
  useHealth,
  type Health,
} from '@/features/flows';
import { useWasSeen } from '@/lib/use-was-seen';
import type { UsageRow } from './usage';

const people = new Intl.ListFormat('en', { type: 'disjunction' });

interface UsageTableRowProps {
  row: UsageRow;
  environments: readonly Environment[];
  serviceId: number;
}

export function UsageTableRow({ row, environments, serviceId }: UsageTableRowProps) {
  const { project, flow } = row;
  const [watch, wasSeen] = useWasSeen();
  const details = useQuery({ ...flowQuery(flow.id), enabled: flow.visible && wasSeen });
  return (
    <Tr ref={watch} className="align-top">
      <Td className="break-words">
        {flow.visible ? (
          <Link
            to="/flows/$flowId"
            params={{ flowId: flow.id }}
            className={textLink({ variant: 'title' })}
          >
            {flow.name}
          </Link>
        ) : (
          <span className="font-medium">{flow.name}</span>
        )}
        <div className="text-xs text-muted">ID {flow.id}</div>
      </Td>
      <Td label="Project" className="break-words">
        {project.visible ? (
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className={textLink({ variant: 'plain' })}
          >
            {project.name}
          </Link>
        ) : (
          project.name
        )}
        {!flow.visible && (
          <div className="text-xs text-muted">
            Ask {flow.managers.length > 0 ? people.format(flow.managers) : 'an administrator'}
          </div>
        )}
        {!project.assigned && (
          <div className="text-xs text-muted">Does not have this service any more</div>
        )}
      </Td>
      <Td label="Runs in">
        <ul className="flex flex-col gap-1">
          {inOrder(flow.settings, environments).map(({ use, place }) => (
            <SettingUsage
              key={`${use.environmentId} ${use.audienceIds.join()}`}
              flowId={flow.id}
              use={use}
              place={place}
              setting={details.data?.settings.find((it) => it.enabled && isSame(it, use))}
              serviceId={serviceId}
            />
          ))}
        </ul>
        {details.isLoadingError && (
          <p className="text-xs text-muted">Whether it works could not be loaded</p>
        )}
      </Td>
    </Tr>
  );
}

/** In the order of the environments, and for the whole one before its audiences. */
function inOrder(settings: readonly UsingSetting[], environments: readonly Environment[]) {
  return settings
    .map((use) => {
      const index = environments.findIndex((it) => it.id === use.environmentId);
      return { use, index, place: environments[index]?.name ?? `Environment ${use.environmentId}` };
    })
    .toSorted(
      (a, b) =>
        a.index - b.index ||
        Number(a.use.audienceIds.length > 0) - Number(b.use.audienceIds.length > 0),
    );
}

const isSame = (setting: FlowSetting, use: UsingSetting) =>
  setting.environmentId === use.environmentId &&
  setting.audienceIds.toSorted().join() === use.audienceIds.toSorted().join();

interface SettingUsageProps {
  flowId: number;
  use: UsingSetting;
  place: string;
  /** What only those know who can open the flow. */
  setting: FlowSetting | undefined;
  serviceId: number;
}

function SettingUsage({ flowId, use, place, setting, serviceId }: SettingUsageProps) {
  return (
    <li>
      <span className="flex flex-wrap items-center gap-x-2">
        <span className="text-muted">{place}</span>
        {setting ? <RunsLine setting={setting} /> : <ModeLabel mode={use.enforcementMode} />}
        {use.audienceIds.length > 0 && (
          <span className="font-mono text-xs break-words">{audienceText(use)}</span>
        )}
      </span>
      {setting ? (
        <SettingHealth
          flowId={flowId}
          use={use}
          setting={setting}
          place={place}
          serviceId={serviceId}
        />
      ) : (
        <MonitoredUse use={use} />
      )}
    </li>
  );
}

/** What the usage itself says, also about a flow that the reader cannot open. */
function MonitoredUse({ use }: { use: UsingSetting }) {
  return (
    use.monitoredByService && (
      <HealthSummaryLine
        summary={{
          text: 'This service only monitors it, by its own configuration',
          tone: 'warning',
        }}
      />
    )
  );
}

interface SettingHealthProps {
  flowId: number;
  use: UsingSetting;
  setting: FlowSetting;
  place: string;
  serviceId: number;
}

function SettingHealth({ flowId, use, setting, place, serviceId }: SettingHealthProps) {
  const { health, hasFailed } = useHealth({ flowId, setting, serviceId });
  if (!health) {
    return (
      <>
        <MonitoredUse use={use} />
        {hasFailed && <p className="text-xs text-muted">Whether it works could not be loaded</p>}
      </>
    );
  }
  const waits = isWaiting(setting);
  const summary = summaryOf(health, waits);
  return (
    <>
      <HealthProblems
        problems={health.problems}
        mode={setting.enforcementMode}
        phase={waits ? 'waits' : 'now'}
        subject={`Version ${setting.version}`}
        where={` in ${place}`}
        className="my-1.5"
      />
      {summary && <HealthSummaryLine summary={summary} />}
    </>
  );
}

/** One line is enough for what the team of this service has decided itself. */
function summaryOf(health: Health, waits: boolean) {
  const [monitored] = health.monitoring;
  if (monitored) {
    const { instances, service } = monitored;
    const text =
      instances < service.connectedInstances
        ? `${instances} of ${service.connectedInstances} instances of this service only monitor it, by their own configuration`
        : 'This service only monitors it, by its own configuration, so nothing is blocked';
    return { text, tone: 'warning' as const };
  }
  if (health.problems.length > 0) {
    return null;
  }
  const doubts = doubtsOf(health);
  // No request can have come yet, and what an instance has not said is why the version waits.
  return doubtSummary(
    waits
      ? { ...doubts, silentInstances: 0, stagesWithoutRequest: { count: 0, names: [] } }
      : doubts,
  );
}

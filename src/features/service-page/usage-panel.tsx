import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Environment, Flow, FlowSetting, Service, ServiceUser } from '@/api/types';
import { SettingsSection } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { textLink } from '@/components/ui/text-link';
import { environmentsQuery } from '@/features/environments';
import {
  audienceText,
  doubtsOf,
  doubtSummary,
  flowQuery,
  HealthProblems,
  HealthSummaryLine,
  ModeLabel,
  settingsIn,
  TakesEffect,
  useHealth,
} from '@/features/flows';
import { usageQuery } from '@/features/services';
import { useWasSeen } from '@/lib/use-was-seen';

/** Who depends on a service, and whether it does there what the flows need. */
export function UsagePanel({ service }: { service: Service }) {
  const usage = useQuery(usageQuery(service.id));
  return (
    <SettingsSection
      title="Used by"
      hint="The projects and flows that need this service, and what does not work in it."
    >
      {!usage.data ? (
        usage.isPending ? (
          <LoadingRows />
        ) : (
          <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />
        )
      ) : usage.data.length === 0 ? (
        <p className="text-muted">
          No project uses it yet. An administrator can assign it on the page of a project.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {usage.data.map((project) => (
            <li key={project.id} className="py-3 first:pt-0 last:pb-0">
              <ProjectUsage project={project} serviceId={service.id} />
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

function ProjectUsage({ project, serviceId }: { project: ServiceUser; serviceId: number }) {
  const { id, name, visible, assigned, flows, hasHiddenFlows } = project;
  return (
    <>
      <h3 className="break-words">
        {visible ? (
          <Link
            to="/projects/$projectId"
            params={{ projectId: id }}
            className={textLink({ variant: 'title' })}
          >
            {name}
          </Link>
        ) : (
          name
        )}
      </h3>
      {!assigned && (
        <p className="text-muted">
          The project does not have this service any more. Only flows from before still use it.
        </p>
      )}
      {flows.length > 0 && (
        <ul className="mt-2 flex flex-col gap-3">
          {flows.map((flow) => (
            <FlowUsage key={flow.id} flow={flow} serviceId={serviceId} />
          ))}
        </ul>
      )}
      {hasHiddenFlows ? (
        <p className="mt-1 text-muted">
          {flows.length > 0 ? 'And others that you cannot see' : 'Its flows are not visible to you'}
        </p>
      ) : (
        flows.length === 0 && <p className="text-muted">No flow uses it yet</p>
      )}
    </>
  );
}

interface FlowUsageProps {
  flow: ServiceUser['flows'][number];
  serviceId: number;
}

function FlowUsage({ flow: { id, name }, serviceId }: FlowUsageProps) {
  const [watch, wasSeen] = useWasSeen();
  const flow = useQuery({ ...flowQuery(id), enabled: wasSeen });
  const environments = useQuery(environmentsQuery);
  return (
    <li ref={watch}>
      <Link to="/flows/$flowId" params={{ flowId: id }} className={textLink()}>
        {name}
      </Link>
      {flow.data && environments.data && (
        <WhereItIsOn flow={flow.data} environments={environments.data} serviceId={serviceId} />
      )}
      {flow.isLoadingError && (
        <p className="text-xs text-muted">Where it runs could not be loaded</p>
      )}
    </li>
  );
}

interface WhereItIsOnProps {
  flow: Flow;
  environments: readonly Environment[];
  serviceId: number;
}

function WhereItIsOn({ flow, environments, serviceId }: WhereItIsOnProps) {
  const running = environments.flatMap((environment) =>
    settingsIn(flow, environment.id)
      .filter((setting) => setting.enabled)
      .map((setting) => ({ environment, setting })),
  );
  if (running.length === 0) {
    return <p className="text-muted">Not switched on anywhere</p>;
  }
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {running.map(({ environment, setting }) => (
        <SettingUsage
          key={setting.id}
          flowId={flow.id}
          environment={environment}
          setting={setting}
          serviceId={serviceId}
        />
      ))}
    </ul>
  );
}

interface SettingUsageProps {
  flowId: number;
  environment: Environment;
  setting: FlowSetting;
  serviceId: number;
}

function SettingUsage({ flowId, environment, setting, serviceId }: SettingUsageProps) {
  const { health, hasFailed } = useHealth({ flowId, setting, serviceId });
  if (health && health.connected.length + health.missing.length === 0) {
    // This version has no stage of the service.
    return null;
  }
  const summary = health && doubtSummary(doubtsOf(health));
  return (
    <li>
      <span className="flex flex-wrap items-center gap-x-2">
        <span className="text-muted">{environment.name}</span>
        <span className="font-medium">v{setting.version}</span>
        <ModeLabel mode={setting.enforcementMode} />
        <TakesEffect at={setting.effectiveAt} />
        {setting.audienceIds.length > 0 && (
          <span className="font-mono text-xs break-words">{audienceText(setting)}</span>
        )}
      </span>
      {health && health.problems.length > 0 ? (
        <HealthProblems
          problems={health.problems}
          mode={setting.enforcementMode}
          title={`Version ${setting.version} does not work completely in ${environment.name}`}
          className="my-1.5"
        />
      ) : (
        summary && <HealthSummaryLine summary={summary} />
      )}
      {hasFailed && <p className="text-xs text-muted">Whether it works could not be loaded</p>}
    </li>
  );
}

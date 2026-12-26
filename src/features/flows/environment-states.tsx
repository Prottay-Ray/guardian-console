import { useQuery } from '@tanstack/react-query';
import type { Environment, Flow, FlowSetting } from '@/api/types';
import { plural } from '@/lib/format';
import { useWasSeen } from '@/lib/use-was-seen';
import { healthOf, healthSummary } from './health';
import { HealthSummaryLine } from './health-state';
import { ModeLabel } from './mode-label';
import { rolloutQuery } from './queries';
import { settingsIn } from './settings';
import { TakesEffect } from './takes-effect';

interface EnvironmentStatesProps {
  flow: Flow;
  environments: readonly Environment[];
}

/** One line for each environment, such as "Production v3 Enforce", and what does not work there. */
export function EnvironmentStates({ flow, environments }: EnvironmentStatesProps) {
  const [watch, wasSeen] = useWasSeen();
  return (
    <ul ref={watch} className="flex flex-col gap-1">
      {environments.map((environment) => (
        <EnvironmentState
          key={environment.id}
          flow={flow}
          environment={environment}
          asks={wasSeen}
        />
      ))}
    </ul>
  );
}

interface EnvironmentStateProps {
  flow: Flow;
  environment: Environment;
  /** Whether to ask what works. */
  asks: boolean;
}

function EnvironmentState({ flow, environment, asks }: EnvironmentStateProps) {
  const settings = settingsIn(flow, environment.id);
  const whole = settings.find((it) => it.audienceIds.length === 0);
  const running = settings.filter((it) => it !== whole && it.enabled).length;
  if (settings.length === 0) {
    return null;
  }
  return (
    <li>
      <span className="flex flex-wrap items-center gap-x-2 whitespace-nowrap">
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
      </span>
      {asks && (
        <HealthSummary flowId={flow.id} settings={settings.filter((setting) => setting.enabled)} />
      )}
    </li>
  );
}

const URGENCY = ['danger', 'warning', 'muted'] as const;

interface HealthSummaryProps {
  flowId: number;
  /** Those that are on in one environment. */
  settings: readonly FlowSetting[];
}

/** The most urgent thing about any of the settings. Nothing when all is well, so that a list stays calm. */
function HealthSummary({ flowId, settings }: HealthSummaryProps) {
  const [first] = settings;
  const rollout = useQuery({
    ...rolloutQuery(flowId, first?.environmentId ?? 0),
    enabled: first !== undefined,
  });
  if (!first) {
    return null;
  }
  if (rollout.isLoadingError) {
    return <p className="text-xs text-muted">Whether it works could not be loaded</p>;
  }
  const found = rollout.data
    ? settings.flatMap((it) => healthSummary(healthOf(it, rollout.data)) ?? [])
    : [];
  const worst = URGENCY.flatMap((tone) => found.filter((it) => it.tone === tone))[0];
  if (!worst) {
    return null;
  }
  return <HealthSummaryLine summary={worst} />;
}

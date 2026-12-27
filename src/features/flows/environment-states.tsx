import type { Environment, FlowListItem } from '@/api/types';
import { plural } from '@/lib/format';
import { useMoments } from '@/lib/use-moments';
import { HealthSummaryLine } from './health-state';
import { healthSummary } from './health-summary';
import { ModeLabel } from './mode-label';
import { settingsIn } from './settings';
import { TakesEffect } from './takes-effect';

interface EnvironmentStatesProps {
  flow: FlowListItem;
  environments: readonly Environment[];
}

/** One line for each environment, such as "Production v3 Enforce", and what does not work there. */
export function EnvironmentStates({ flow, environments }: EnvironmentStatesProps) {
  return (
    <ul className="flex flex-col gap-1">
      {environments.map((environment) => (
        <EnvironmentState key={environment.id} flow={flow} environment={environment} />
      ))}
    </ul>
  );
}

interface EnvironmentStateProps {
  flow: FlowListItem;
  environment: Environment;
}

function EnvironmentState({ flow, environment }: EnvironmentStateProps) {
  const settings = settingsIn(flow, environment.id);
  const now = useMoments(settings.map((it) => it.effectiveAt));
  const whole = settings.find((it) => it.audienceIds.length === 0);
  const running = settings.filter((it) => it !== whole && it.enabled).length;
  if (settings.length === 0) {
    return null;
  }
  const summary = healthSummary(flow, environment.id, now);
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
      {summary && <HealthSummaryLine summary={summary} />}
    </li>
  );
}

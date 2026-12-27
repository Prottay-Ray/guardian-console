import type { Environment, FlowListItem } from '@/api/types';
import { plural } from '@/lib/format';
import { HealthSummaryLine } from './health-state';
import { healthSummary } from './health-summary';
import { RunsLine, WaitsMark } from './runs-line';
import { isWaiting, settingsIn } from './settings';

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
  const whole = settings.find((it) => it.audienceIds.length === 0);
  const others = settings.filter((it) => it !== whole && it.enabled);
  // The one that has waited longest says most.
  const waiting = others.find((it) => isWaiting(it) && it.start.late) ?? others.find(isWaiting);
  if (settings.length === 0) {
    return null;
  }
  const summary = healthSummary(flow, environment.id);
  return (
    <li>
      <span className="flex flex-wrap items-center gap-x-2 whitespace-nowrap">
        <span className="text-muted">{environment.name}</span>
        {whole?.enabled ? (
          <RunsLine setting={whole} />
        ) : (
          (whole ?? others.length === 0) && <span className="text-muted">Off</span>
        )}
        {others.length > 0 && (
          <span className="text-xs text-muted">
            {whole && '+'}
            {plural(others.length, 'setting')} for audiences
          </span>
        )}
        {waiting && <WaitsMark start={waiting.start} />}
      </span>
      {summary && <HealthSummaryLine summary={summary} />}
    </li>
  );
}

import type { CountedNames, FlowHealth, FlowListItem } from '@/api/types';
import { plural } from '@/lib/format';
import { listed, stagesWithoutRequest, type Health } from './health';
import { settingsIn } from './settings';

export interface HealthSummary {
  text: string;
  tone: 'danger' | 'warning' | 'muted';
}

/** What a list says about a flow in one environment, or `null` when there is nothing to say. */
export function healthSummary(flow: FlowListItem, environmentId: number): HealthSummary | null {
  if (!settingsIn(flow, environmentId).some((it) => it.enabled)) {
    return null;
  }
  const health = flow.health?.find((it) => it.environmentId === environmentId);
  // Nobody can do anything about it here, and it is the same for every flow of the list.
  return health
    ? (failureSummary(health) ?? doubtSummary(health))
    : { text: 'Not known whether it works', tone: 'muted' };
}

function failureSummary({ failingStages, failingServices }: FlowHealth): HealthSummary | null {
  const count = failingStages.count + failingServices.count;
  if (count === 0) {
    return null;
  }
  const [name] = [...failingStages.names, ...failingServices.names];
  return {
    text:
      count === 1 && name
        ? `${name} does not work`
        : failingServices.count === 0
          ? count === 1
            ? 'A stage does not work'
            : `${count} stages do not work`
          : plural(count, 'problem'),
    tone: 'danger',
  };
}

type Doubts = Pick<
  FlowHealth,
  'missingServices' | 'silentInstances' | 'stages' | 'stagesWithoutRequest'
>;

/** What is not certain although nothing is known to be wrong. */
export function doubtSummary(doubts: Doubts): HealthSummary | null {
  const { missingServices, silentInstances, stages, stagesWithoutRequest: idle } = doubts;
  if (missingServices.count > 0) {
    return { text: `${countedText(missingServices, 'service')} not connected`, tone: 'warning' };
  }
  if (silentInstances > 0) {
    return { text: 'Not known whether it works', tone: 'warning' };
  }
  if (idle.count === 0) {
    return null;
  }
  return {
    text:
      idle.count === stages ? 'No request yet' : `No request yet at ${countedText(idle, 'stage')}`,
    tone: 'muted',
  };
}

/** The same of a single setting, whose rollout is known. */
export function doubtsOf(health: Health): Doubts {
  const idle = stagesWithoutRequest(health);
  return {
    missingServices: counted(health.missing.map((it) => it.serviceName)),
    silentInstances: health.silent.length,
    stages: health.stages.length,
    stagesWithoutRequest: counted(idle.map((it) => it.stageName)),
  };
}

const counted = (names: readonly (string | null)[]): CountedNames => ({
  count: names.length,
  names: names.filter((it) => it !== null).slice(0, 3),
});

/** The server names only the first ones, and none that has no name. */
function countedText({ count, names }: CountedNames, what: string): string {
  const others = count - names.length;
  if (names.length === 0) {
    return plural(count, what);
  }
  return others > 0 ? `${names.join(', ')} and ${others} more` : listed(names);
}

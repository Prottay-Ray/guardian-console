import type { CountedNames, FlowHealth, FlowListItem, FlowSetting } from '@/api/types';
import { plural } from '@/lib/format';
import { listed, stagesWithoutRequest, type Health } from './health';
import { isWaiting, settingsIn } from './settings';

export interface HealthSummary {
  text: string;
  tone: 'danger' | 'warning' | 'muted';
}

/** What a list says about a flow in one environment, or `null` when there is nothing to say. */
export function healthSummary(flow: FlowListItem, environmentId: number): HealthSummary | null {
  const running = settingsIn(flow, environmentId).filter((it) => it.enabled);
  if (running.length === 0) {
    return null;
  }
  const health = flow.health?.find((it) => it.environmentId === environmentId);
  if (running.every(isWaiting)) {
    return health ? waitingSummary(health) : null;
  }
  if (!health) {
    // Nobody can do anything about it here, and it is the same for every flow of the list.
    return { text: 'Not known whether it works', tone: 'muted' };
  }
  return (
    failureSummary(health, blockedText(running)) ?? monitoredSummary(health) ?? doubtSummary(health)
  );
}

/** No request has met the version yet, so only what somebody has to do is worth a line. */
function waitingSummary(health: FlowHealth): HealthSummary | null {
  const { failingStages: stages, failingServices: services } = health;
  return stages.count + services.count > 0
    ? { text: failureText(stages, services, { verb: 'would' }), tone: 'warning' }
    : doubtSummary({
        ...health,
        silentInstances: 0,
        stagesWithoutRequest: { count: 0, names: [] },
      });
}

/**
 * The list does not say which setting a problem is about, so nothing is claimed about users while one of
 * them waits.
 */
const blockedText = (running: readonly FlowSetting[]) =>
  running.some(isWaiting) ? '' : 'Users are blocked now: ';

function failureSummary(health: FlowHealth, blocked: string): HealthSummary | null {
  const { failingStages: stages, failingServices: services, usesOlderVersion } = health;
  if (stages.count + services.count === 0) {
    return null;
  }
  if (usesOlderVersion === true && stages.count === 0) {
    // It goes on with an older version or an older setting. The list does not say which.
    const verb = services.count === 1 ? 'is' : 'are';
    return {
      text: `${countedText(services, 'service')} ${verb} not up to date`,
      tone: 'warning',
    };
  }
  const before = usesOlderVersion === false ? blocked : '';
  return { text: failureText(stages, services, { before }), tone: 'danger' };
}

function failureText(
  stages: CountedNames,
  services: CountedNames,
  { verb, before = '' }: { verb?: 'would'; before?: string },
): string {
  if (stages.count > 0 && services.count > 0) {
    return before + plural(stages.count + services.count, 'problem');
  }
  if (services.count > 0) {
    return `${before}${countedText(services, 'service')} cannot use this version`;
  }
  if (stages.count > 1) {
    return `${before}${stages.count} stages ${verb ?? 'do'} not work`;
  }
  // Beside the name of a flow, a name alone could be that of the flow.
  const [name] = stages.names;
  const stage = name === undefined ? 'a stage' : `the stage ${name}`;
  const start = before === '' ? stage.replace(/^./, (it) => it.toUpperCase()) : before + stage;
  return `${start} ${verb ?? 'does'} not work`;
}

/** Never quiet, because "Enforce" stands right above it. */
function monitoredSummary({ monitoringServices: services }: FlowHealth): HealthSummary | null {
  return services.count === 0
    ? null
    : {
        text: `${countedText(services, 'service')} only ${services.count === 1 ? 'monitors' : 'monitor'} it`,
        tone: 'warning',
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
    text: idle.count === stages ? 'No request yet' : `No request yet at ${idleText(idle)}`,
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

/** Beside the name of a flow, a name alone could be that of the flow. */
function idleText(idle: CountedNames): string {
  const text = countedText(idle, 'stage');
  return idle.names.length === 0 ? text : `the ${idle.count === 1 ? 'stage' : 'stages'} ${text}`;
}

/** The server names only the first ones, and none that has no name. */
function countedText({ count, names }: CountedNames, what: string): string {
  const others = count - names.length;
  if (names.length === 0) {
    return plural(count, what);
  }
  return others > 0 ? `${names.join(', ')} and ${others} more` : listed(names);
}

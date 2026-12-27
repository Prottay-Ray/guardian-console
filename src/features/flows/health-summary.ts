import type { CountedNames, FlowHealth, FlowListItem, FlowSetting } from '@/api/types';
import { formatTime, plural } from '@/lib/format';
import { listed, stagesWithoutRequest, type Health } from './health';
import { settingsIn } from './settings';

export interface HealthSummary {
  text: string;
  tone: 'danger' | 'warning' | 'muted';
}

/** What a list says about a flow in one environment, or `null` when there is nothing to say. */
export function healthSummary(
  flow: FlowListItem,
  environmentId: number,
  now: number,
): HealthSummary | null {
  const running = settingsIn(flow, environmentId).filter((it) => it.enabled);
  if (running.length === 0) {
    return null;
  }
  const health = flow.health?.find((it) => it.environmentId === environmentId);
  // Nobody can do anything about it here, and it is the same for every flow of the list.
  return health
    ? (failureSummary(health, blockedText(running, now)) ??
        monitoredSummary(health) ??
        doubtSummary(health))
    : { text: 'Not known whether it works', tone: 'muted' };
}

/**
 * When requests are blocked, if a version cannot be used. The list does not say which setting it is about, so
 * nothing is claimed while only some of them wait for their time.
 */
function blockedText(running: readonly FlowSetting[], now: number): string {
  const times = running
    .filter((it) => it.enforcementMode === 'ENFORCE')
    .map((it) => it.effectiveAt)
    .toSorted((a, b) => Date.parse(a) - Date.parse(b));
  const ahead = times.filter((it) => Date.parse(it) > now);
  const [first] = ahead;
  if (first === undefined) {
    return 'Users are blocked now: ';
  }
  return ahead.length === times.length
    ? `Users will be blocked from ${formatTime(first)} on: `
    : '';
}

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
  const text = failureText(stages, services);
  return {
    text: usesOlderVersion === false ? blocked + text : text,
    tone: 'danger',
  };
}

function failureText(stages: CountedNames, services: CountedNames): string {
  if (stages.count > 0 && services.count > 0) {
    return plural(stages.count + services.count, 'problem');
  }
  if (services.count > 0) {
    return `${countedText(services, 'service')} cannot use this version`;
  }
  return stages.count === 1
    ? `${stages.names[0] ?? 'A stage'} does not work`
    : `${stages.count} stages do not work`;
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

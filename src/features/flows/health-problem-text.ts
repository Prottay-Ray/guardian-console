import type { EnforcementMode } from '@/api/types';
import { plural } from '@/lib/format';
import { inWords, known } from '@/lib/known';
import { isFault, MONITORED_FLOWS_PROPERTY, type HealthProblem } from './health';

/** What a problem means, and what to do about it. */
export interface ProblemText {
  /** The stage or the service that it is about. */
  subject: string;
  what: string;
  toDo: string;
  instances: string;
}

/** `waits` while the version has not started, so no request has met it yet. */
type Describe = (
  service: string,
  mode: EnforcementMode,
  waits: boolean,
) => { what: string; toDo: string };

/** The server starts no version that an instance cannot use. */
const NOBODY_NOTICES = 'The version waits until that has changed, so users notice nothing.';

const STAGE_PROBLEMS: Record<string, Describe> = {
  STAGE_UNHANDLED: (service) => ({
    what: `The method and the path fit nothing that ${service} handles, so Guardian never sees the requests.`,
    toDo: 'Look for a mistake in the method and the path, and publish a version without it.',
  }),
  SERVER_STORAGE_MISSING: (service, mode, waits) => ({
    what: `Server-side storage is needed here, and ${service} has none. ${
      waits
        ? NOBODY_NOTICES
        : mode === 'ENFORCE'
          ? 'Requests are answered with 503.'
          : 'With Enforce, requests would be answered with 503.'
    }`,
    toDo: `Set guardian.redis.url in the configuration of ${service}.`,
  }),
};

/** The SDK is too old to read how the flow is set, such as a mode that it does not know. */
const isUnreadable = ({ code }: HealthProblem) => code === 'SETTING_UNREADABLE';

/** Then no change in the console reaches the service, also not when somebody switches the flow off. */
export const usesOlderSetting = (problem: HealthProblem) =>
  isUnreadable(problem) && problem.usesOlderVersion === true;

/** Nothing is broken: the service goes on with what it had before, a version or a setting. */
export const usesOlderVersion = (problem: HealthProblem) =>
  problem.stageKey === null && problem.usesOlderVersion === true;

/** Whether requests are answered with 503 once the version is in use, so that somebody has to act at once. */
export function blocksEverybody(problem: HealthProblem, mode: EnforcementMode): boolean {
  return (
    modeAt(problem, mode) === 'ENFORCE' &&
    (problem.stageKey === null
      ? problem.usesOlderVersion === false && !isUnreadable(problem)
      : problem.code === 'SERVER_STORAGE_MISSING')
  );
}

/** A service that only monitors the flow blocks nothing, whatever the setting says. */
function modeAt({ service }: HealthProblem, mode: EnforcementMode): EnforcementMode {
  const monitors = service.problems.find((it) => !isFault(it));
  return monitors && monitors.instances >= service.connectedInstances ? 'MONITOR' : mode;
}

/** Also for a code that only a newer SDK knows. */
export function problemTextOf(
  problem: HealthProblem,
  mode: EnforcementMode,
  waits = false,
): ProblemText {
  const { code, stageKey, stageName, instances, service } = problem;
  const name = service.serviceName;
  const actual = modeAt(problem, mode);
  const { what, toDo } =
    stageKey === null
      ? isUnreadable(problem)
        ? unreadableText(problem)
        : unusableText(problem, actual, waits)
      : (known(STAGE_PROBLEMS, code)?.(name, actual, waits) ?? {
          what: `Something does not work here: ${inWords(code)}.`,
          toDo: `The log of ${name} says why.`,
        });
  return {
    subject: stageKey === null ? name : (stageName ?? 'A stage without a name'),
    what,
    toDo,
    instances: instancesText(instances, service.connectedInstances),
  };
}

/** Why a service cannot use a version matters less than what happens to its requests meanwhile. */
function unusableText(problem: HealthProblem, mode: EnforcementMode, waits: boolean) {
  const { code, instances, service, usesOlderVersion: goesOn } = problem;
  const name = service.serviceName;
  const isTooOld = code === 'RULE_UNKNOWN';
  const what = `It cannot use this version${isTooOld ? ', because its Guardian SDK is too old for it' : ''}.`;
  const update = isTooOld
    ? `Update the Guardian SDK in ${name}.`
    : `The log of ${name} says why. Usually its Guardian SDK has to be updated.`;
  if (waits) {
    return { what: `${what} ${NOBODY_NOTICES}`, toDo: update };
  }
  if (goesOn === true) {
    return {
      what: `${what} New runs go on with an older one, so the change has no effect there yet.`,
      toDo: update,
    };
  }
  const isEnforced = mode === 'ENFORCE';
  if (goesOn === false) {
    const missing = instances > 1 ? 'Not every instance has an older one' : 'It has no older one';
    return {
      what: isEnforced
        ? `${what} ${missing}, so requests to its stages are answered with 503.`
        : `${what} ${missing}, so nothing is checked there. With Enforce, requests would be answered with 503.`,
      toDo: isEnforced
        ? `Set the flow to Monitor now, which lets requests through. ${update}`
        : update,
    };
  }
  return {
    what: `${what} It is not known whether it goes on with an older one. Without one, ${
      isEnforced ? 'requests to its stages are answered with 503' : 'nothing is checked there'
    }.`,
    toDo: isEnforced ? `${update} Set the flow to Monitor until then.` : update,
  };
}

/** The mode in the console says nothing here, because the service does not know it. */
function unreadableText(problem: HealthProblem) {
  const name = problem.service.serviceName;
  const what = 'It cannot read the setting of this flow, because its Guardian SDK is too old.';
  const update = `Update the Guardian SDK in ${name}.`;
  if (usesOlderSetting(problem)) {
    return {
      what: `${what} It goes on with the last one that it could read, so no change in the console reaches it, not even Monitor or switching the flow off.`,
      toDo: `${update} If it blocks requests until then, put the ID of the flow into ${MONITORED_FLOWS_PROPERTY} in its configuration and restart it.`,
    };
  }
  const missing = problem.instances > 1 ? 'Not every instance has' : 'It does not have';
  return {
    what: `${what} ${missing} an earlier one, so the flow checks nothing there and requests pass.`,
    toDo: update,
  };
}

type GroupedText = Omit<ProblemText, 'subject'> & { subjects: string[] };

/** One cause can stop many stages, and is told once for all of them. */
export function problemTexts(
  problems: readonly HealthProblem[],
  mode: EnforcementMode,
  waits = false,
): GroupedText[] {
  const groups = new Map<string, GroupedText>();
  for (const { subject, ...text } of problems.map((it) => problemTextOf(it, mode, waits))) {
    const key = `${text.what} ${text.toDo} ${text.instances}`;
    const subjects = groups.get(key)?.subjects ?? [];
    groups.set(key, { ...text, subjects: [...new Set([...subjects, subject])] });
  }
  return [...groups.values()];
}

/** The server can count at two moments, so there may be more with the problem than are connected. */
function instancesText(count: number, connected: number): string {
  if (count < connected) {
    return `${count} of ${connected} instances`;
  }
  return count === 1 ? 'The connected instance' : `All ${plural(count, 'instance')}`;
}

/** Who only monitors a flow, such as "1 of 2 instances of payment-service only monitors this flow". */
export function monitoredText({ instances, service }: HealthProblem, where = ''): string {
  const { serviceName, connectedInstances } = service;
  const isPart = instances < connectedInstances;
  const who = isPart
    ? `${instances} of ${connectedInstances} instances of ${serviceName}`
    : serviceName;
  const verb = isPart && instances > 1 ? 'monitor' : 'monitors';
  return `${who} only ${verb} this flow${where}, by its own configuration`;
}

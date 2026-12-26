import type { EnforcementMode } from '@/api/types';
import { plural } from '@/lib/format';
import { inWords, known } from '@/lib/known';
import { isFault, type HealthProblem } from './health';

/** What a problem means, and what to do about it. */
export interface ProblemText {
  /** The stage or the service that it is about. */
  subject: string;
  what: string;
  toDo: string;
  instances: string;
}

type Describe = (service: string, mode: EnforcementMode) => { what: string; toDo: string };

const STAGE_PROBLEMS: Record<string, Describe> = {
  STAGE_UNHANDLED: (service) => ({
    what: `The method and the path fit nothing that ${service} handles, so Guardian never sees the requests.`,
    toDo: 'Look for a mistake in the method and the path, and publish a version without it.',
  }),
  SERVER_STORAGE_MISSING: (service, mode) => ({
    what:
      mode === 'ENFORCE'
        ? `Server-side storage is needed here, and ${service} has none. Requests are answered with 503.`
        : `Server-side storage is needed here, and ${service} has none. With Enforce, requests would be answered with 503.`,
    toDo: `Set guardian.redis.url in the configuration of ${service}.`,
  }),
};

/** Nothing is broken: the service goes on with the version from before. */
export const usesOlderVersion = (problem: HealthProblem) =>
  problem.stageKey === null && problem.usesOlderVersion === true;

/** Whether requests are answered with 503 now, so that somebody has to act at once. */
export function blocksEverybody(problem: HealthProblem, mode: EnforcementMode): boolean {
  return (
    modeAt(problem, mode) === 'ENFORCE' &&
    (problem.stageKey === null
      ? problem.usesOlderVersion === false
      : problem.code === 'SERVER_STORAGE_MISSING')
  );
}

/** A service that only monitors the flow blocks nothing, whatever the setting says. */
function modeAt({ service }: HealthProblem, mode: EnforcementMode): EnforcementMode {
  const monitors = service.problems.find((it) => !isFault(it));
  return monitors && monitors.instances >= service.connectedInstances ? 'MONITOR' : mode;
}

/** Also for a code that only a newer SDK knows. */
export function problemTextOf(problem: HealthProblem, mode: EnforcementMode): ProblemText {
  const { code, stageKey, stageName, instances, service } = problem;
  const name = service.serviceName;
  const actual = modeAt(problem, mode);
  const { what, toDo } =
    stageKey === null
      ? unusableText(problem, actual)
      : (known(STAGE_PROBLEMS, code)?.(name, actual) ?? {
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
function unusableText(problem: HealthProblem, mode: EnforcementMode) {
  const { code, instances, service, usesOlderVersion: goesOn } = problem;
  const name = service.serviceName;
  const isTooOld = code === 'RULE_UNKNOWN';
  const what = `It cannot use this version${isTooOld ? ', because its Guardian SDK is too old for it' : ''}.`;
  const update = isTooOld
    ? `Update the Guardian SDK in ${name}.`
    : `The log of ${name} says why. Usually its Guardian SDK has to be updated.`;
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

type GroupedText = Omit<ProblemText, 'subject'> & { subjects: string[] };

/** One cause can stop many stages, and is told once for all of them. */
export function problemTexts(
  problems: readonly HealthProblem[],
  mode: EnforcementMode,
): GroupedText[] {
  const groups = new Map<string, GroupedText>();
  for (const { subject, ...text } of problems.map((it) => problemTextOf(it, mode))) {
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

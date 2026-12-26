import type {
  EnforcementMode,
  FlowRollout,
  FlowSetting,
  InstanceProblem,
  ServiceRollout,
  StageActivity,
} from '@/api/types';
import { plural } from '@/lib/format';
import { inWords, known } from '@/lib/known';

/** Something that a service cannot do with the version of a setting. */
export interface HealthProblem extends InstanceProblem {
  service: ServiceRollout;
}

/** What is known about a setting that is on. */
export interface Health {
  problems: HealthProblem[];
  /** No instance of these is connected, so nothing is checked there. */
  missing: ServiceRollout[];
  /** Some instances of these are connected, but did not say whether the flow works. */
  silent: ServiceRollout[];
  /** These do not have the setting everywhere yet. */
  late: ServiceRollout[];
  connected: ServiceRollout[];
  /** In the order of the flow. */
  stages: StageActivity[];
  /** Whether the flow does everywhere what its mode promises. Nothing less may be called protected. */
  isWorking: boolean;
}

/** With a service, only what concerns that one. */
export function healthOf(
  setting: Pick<FlowSetting, 'id'>,
  rollout: FlowRollout,
  serviceId?: number,
): Health {
  const isMeant = (it: { settingId: number; serviceId: number }) =>
    it.settingId === setting.id && (serviceId === undefined || it.serviceId === serviceId);
  const services = rollout.items.filter(isMeant);
  const connected = services.filter((it) => it.connectedInstances > 0);
  const missing = services.filter((it) => it.connectedInstances === 0);
  const silent = connected.filter((it) => it.reportingInstances < it.connectedInstances);
  const late = connected.filter((it) => !hasArrived(it));
  const problems = connected.flatMap((service) =>
    service.problems.map((problem) => ({ ...problem, service })),
  );
  return {
    problems,
    missing,
    silent,
    late,
    connected,
    stages: rollout.stages.filter(isMeant),
    isWorking:
      connected.length > 0 && [problems, missing, silent, late].every((it) => it.length === 0),
  };
}

export const hasArrived = ({ connectedInstances, updatedInstances }: ServiceRollout) =>
  updatedInstances >= connectedInstances;

export const stagesWithoutRequest = ({ stages }: Health) =>
  stages.filter((it) => it.lastRequestAt === null);

/** What a problem means, and what to do about it. */
export interface ProblemText {
  /** The stage or the service that it is about. */
  subject: string;
  what: string;
  toDo: string;
  instances: string;
}

type Describe = (service: string, mode: EnforcementMode) => { what: string; toDo: string };

const cannotUse = 'New runs use the version before it. Without one, nothing is checked.';

const PROBLEMS: Record<string, Describe> = {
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
  RULE_UNKNOWN: (service) => ({
    what: `It cannot use this version, because its Guardian SDK is too old for it. ${cannotUse}`,
    toDo: `Update the Guardian SDK in ${service}.`,
  }),
};

/** Also for a code that only a newer SDK knows. */
export function problemTextOf(problem: HealthProblem, mode: EnforcementMode): ProblemText {
  const { code, stageKey, stageName, instances, service } = problem;
  const name = service.serviceName;
  const { what, toDo } = known(PROBLEMS, code)?.(name, mode) ?? {
    what: stageKey
      ? `Something does not work here: ${inWords(code)}.`
      : `It cannot use this version. ${cannotUse}`,
    toDo: `The log of ${name} says why.`,
  };
  return {
    subject: stageKey ? (stageName ?? 'A stage without a name') : name,
    what,
    toDo,
    instances: instancesText(instances, service.connectedInstances),
  };
}

/** One cause can stop many stages, and is told once for all of them. */
export function problemTexts(
  problems: readonly HealthProblem[],
  mode: EnforcementMode,
): (Omit<ProblemText, 'subject'> & { subjects: string[] })[] {
  const groups = new Map<string, Omit<ProblemText, 'subject'> & { subjects: string[] }>();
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

export interface HealthSummary {
  text: string;
  tone: 'danger' | 'warning' | 'muted';
}

/** What a list has room for, or `null` when there is nothing to say. */
export function healthSummary(health: Health): HealthSummary | null {
  const { problems, missing, silent, stages } = health;
  const [problem] = problems;
  if (problem) {
    const subjects = new Set(problems.map((it) => it.stageKey ?? it.service.serviceId));
    const subject = problem.stageKey ? problem.stageName : problem.service.serviceName;
    return {
      text:
        subjects.size === 1 && subject
          ? `${subject} does not work`
          : problems.every((it) => it.stageKey)
            ? `${subjects.size} stages do not work`
            : plural(subjects.size, 'problem'),
      tone: 'danger',
    };
  }
  if (missing.length > 0) {
    return { text: `${names(missing)} not connected`, tone: 'warning' };
  }
  if (silent.length > 0) {
    return { text: 'Not known whether it works', tone: 'warning' };
  }
  const idle = stagesWithoutRequest(health);
  if (idle.length === 0) {
    return null;
  }
  return {
    text:
      idle.length === stages.length ? 'No request yet' : `No request yet at ${stageNames(idle)}`,
    tone: 'muted',
  };
}

export const names = (services: readonly ServiceRollout[]) =>
  listed(services.map((it) => it.serviceName));

export const stageNames = (stages: readonly StageActivity[]) =>
  listed(stages.map((it) => it.stageName ?? 'a stage without a name'));

/** Names the first ones, because a flow can have many. */
export function listed(texts: readonly string[], shown = 3): string {
  if (texts.length > shown) {
    return `${texts.slice(0, shown).join(', ')} and ${texts.length - shown} more`;
  }
  const last = texts.at(-1) ?? '';
  return texts.length > 1 ? `${texts.slice(0, -1).join(', ')} and ${last}` : last;
}

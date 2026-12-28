import type {
  FlowRollout,
  FlowSetting,
  InstanceProblem,
  ServiceRollout,
  StageActivity,
} from '@/api/types';

/**
 * A service lets everything through although the setting says Enforce. Somebody decided that in the
 * configuration of the service, so it is no fault, but the flow is not protected there.
 */
const MONITORED_BY_SERVICE = 'MONITORED_BY_SERVICE';

/** The property of the SDK with which somebody decides it, for the flows with these IDs. */
export const MONITORED_FLOWS_PROPERTY = 'guardian.monitored-flows';
/** Spring has no underscore between the words. */
export const MONITORED_FLOWS_VARIABLE = 'GUARDIAN_MONITOREDFLOWS';

/** Something that a service cannot do with the version of a setting. */
export interface HealthProblem extends InstanceProblem {
  service: ServiceRollout;
}

/** What is known about a setting that is on. */
export interface Health {
  problems: HealthProblem[];
  /** The services that only monitor the flow by their own configuration, one entry for each. */
  monitoring: HealthProblem[];
  /** No instance of these is connected, so nothing is checked there. */
  missing: ServiceRollout[];
  /** Some instances of these are connected, but did not say whether the flow works. */
  silent: ServiceRollout[];
  /** These do not have the setting everywhere yet. */
  late: ServiceRollout[];
  connected: ServiceRollout[];
  /** In the order of the flow. */
  stages: StageActivity[];
  /**
   * Whether the flow does everywhere what its mode promises. Nothing less may be called protected. Many
   * applications cannot say that they handle no request of a stage, so only a request at each stage
   * shows it.
   */
  isWorking: boolean;
}

/** With a service, only what concerns that one. */
export function healthOf(
  setting: Pick<FlowSetting, 'id'>,
  rollout: Pick<FlowRollout, 'items' | 'stages'>,
  serviceId?: number,
): Health {
  const isMeant = (it: { settingId: number; serviceId: number }) =>
    it.settingId === setting.id && (serviceId === undefined || it.serviceId === serviceId);
  const services = rollout.items.filter(isMeant);
  const connected = services.filter((it) => it.connectedInstances > 0);
  const missing = services.filter((it) => it.connectedInstances === 0);
  const silent = connected.filter((it) => it.reportingInstances < it.connectedInstances);
  const late = connected.filter((it) => !hasArrived(it));
  const stages = rollout.stages.filter(isMeant);
  const reported = connected.flatMap((service) =>
    service.problems.map((problem) => ({ ...problem, service })),
  );
  const problems = reported.filter(isFault);
  const monitoring = reported.filter((it) => !isFault(it));
  return {
    problems,
    monitoring,
    missing,
    silent,
    late,
    connected,
    stages,
    isWorking:
      connected.length > 0 &&
      [problems, monitoring, missing, silent, late].every((it) => it.length === 0) &&
      stages.every(hasHadRequests),
  };
}

/** Whether something does not work, and was not decided by somebody. */
export const isFault = ({ code }: Pick<InstanceProblem, 'code'>) => code !== MONITORED_BY_SERVICE;

export const hasArrived = ({ connectedInstances, updatedInstances }: ServiceRollout) =>
  updatedInstances >= connectedInstances;

const hasHadRequests = ({ lastRequestAt }: StageActivity) => lastRequestAt !== null;

export const stagesWithoutRequest = ({ stages }: Health) =>
  stages.filter((it) => !hasHadRequests(it));

/**
 * Instances report it later, so nobody should look for a mistake too early. A change of the service or the
 * request of a stage begins anew, also while people still finish their runs in the older version.
 */
export const FIRST_REQUEST_DELAY =
  'A first request shows here within 5 minutes. Only requests to the stage as it is now count.';
/** While the version waits. */
export const FIRST_REQUEST_LATER = 'The first one can come once this version has started.';

export const names = (services: readonly ServiceRollout[]) =>
  listed(services.map((it) => it.serviceName));

/** Says that these are stages, because the first one often has the name of its flow. */
export function theStages(stages: readonly StageActivity[]): string {
  const [first] = stages;
  if (stages.length === 1 && first?.stageName === null) {
    return 'a stage without a name';
  }
  const names = listed(stages.map((it) => it.stageName ?? 'one without a name'));
  return `the ${stages.length === 1 ? 'stage' : 'stages'} ${names}`;
}

/** Names the first ones, because a flow can have many. */
export function listed(texts: readonly string[], shown = 3): string {
  if (texts.length > shown) {
    return `${texts.slice(0, shown).join(', ')} and ${texts.length - shown} more`;
  }
  const last = texts.at(-1) ?? '';
  return texts.length > 1 ? `${texts.slice(0, -1).join(', ')} and ${last}` : last;
}

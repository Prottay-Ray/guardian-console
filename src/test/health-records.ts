import type {
  CountedNames,
  FlowHealth,
  InstanceProblem,
  OtherFlow,
  PublicationWarning,
  ServiceReadiness,
  ServiceRollout,
  SettingRollout,
  StageActivity,
} from '@/api/types';
import { KEYS } from './booking-flow';
import { waits } from './start-records';

/*
 * What the running services say about a flow, the way Guardian sends it.
 */

/** How far one setting has arrived at one service. */
export function serviceRollout(changes: Partial<ServiceRollout> = {}): ServiceRollout {
  return {
    settingId: 11,
    serviceId: 5,
    serviceName: 'booking-service',
    connectedInstances: 2,
    updatedInstances: 2,
    reportingInstances: changes.connectedInstances ?? 2,
    problems: [],
    ...changes,
  };
}

/** Who is ready for a version that waits. One of two instances is not. */
export function readiness(changes: Partial<ServiceReadiness> = {}): ServiceReadiness {
  return {
    serviceId: 5,
    serviceName: 'booking-service',
    connectedInstances: 2,
    readyInstances: 1,
    missing: [{ reason: 'NOT_CONFIRMED', instances: 1, instanceIds: [] }],
    lostInstances: 0,
    lostInstanceIds: [],
    ...changes,
  };
}

export function settingRollout(changes: Partial<SettingRollout> = {}): SettingRollout {
  return {
    settingId: 11,
    start: waits(),
    instancesKnown: true,
    services: [readiness()],
    cancelRestores: null,
    ...changes,
  };
}

/** When a stage last got a request. */
export function stageActivity(changes: Partial<StageActivity> = {}): StageActivity {
  return {
    settingId: 11,
    serviceId: 5,
    stageKey: KEYS.create,
    stageName: 'Create booking',
    lastRequestAt: '2026-01-01T00:00:00Z',
    ...changes,
  };
}

/** One instance says that the path of a stage fits nothing in the application. */
export function instanceProblem(changes: Partial<InstanceProblem> = {}): InstanceProblem {
  return {
    code: 'STAGE_UNHANDLED',
    stageKey: KEYS.initiate,
    stageName: 'Initiate payment',
    instances: 1,
    usesOlderVersion: null,
    ...changes,
  };
}

/** A service that only monitors the flow, by its own configuration. */
export const onlyMonitors = (changes: Partial<InstanceProblem> = {}) =>
  instanceProblem({
    code: 'MONITORED_BY_SERVICE',
    stageKey: null,
    stageName: null,
    instances: 2,
    ...changes,
  });

export const counted = (...names: string[]): CountedNames => ({
  count: names.length,
  names: names.slice(0, 3),
});

/** What the list of flows says about one environment. Everything works there. */
export function flowHealth(changes: Partial<FlowHealth> = {}): FlowHealth {
  return {
    environmentId: 1,
    problems: [],
    failingStages: counted(),
    failingServices: counted(),
    monitoringServices: counted(),
    usesOlderVersion: null,
    missingServices: counted(),
    silentInstances: 0,
    stages: 4,
    stagesWithoutRequest: counted(),
    ...changes,
  };
}

/** A stage of the flow has a request that a flow of another team checks already. */
export function sharedRequest(
  other: Partial<OtherFlow> | null = {},
  changes: Partial<PublicationWarning> = {},
): PublicationWarning {
  return {
    code: 'REQUEST_IN_OTHER_FLOW',
    message: 'Another flow checks this request',
    serviceId: 6,
    serviceName: 'payment-service',
    instances: 0,
    stageKey: KEYS.initiate,
    stageName: 'Initiate payment',
    otherFlow: other && {
      id: 7,
      name: 'Gift cards',
      projectId: 2,
      projectName: 'Payments',
      enforcementMode: 'ENFORCE',
      visible: false,
      managers: ['Asha Rao', 'Ben Ode'],
      ...other,
    },
    ...changes,
  };
}

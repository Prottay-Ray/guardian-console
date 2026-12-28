import { useQuery } from '@tanstack/react-query';
import type { FlowRollout, FlowSetting, SettingRollout } from '@/api/types';
import { usePolling } from '@/lib/use-polling';
import { hasArrived, healthOf, isFault, type Health } from './health';
import { rolloutQuery } from './queries';

const WHILE_ARRIVING_MS = 5000;
/** A version that is late has waited for minutes, and somebody has to do something first. */
const WHILE_LATE_MS = 15_000;
/** Somebody may be starting a service, correcting it or sending the first requests. */
const WHILE_WAITING_MS = 10_000;
const AFTERWARDS_MS = 30_000;

function intervalFor(rollout: FlowRollout | undefined, isOn: boolean): number {
  // Where the flow is off, as in every archived one, nobody waits for a start.
  const waiting = isOn
    ? (rollout?.settings.filter((it) => it.start.state === 'WAITING') ?? [])
    : [];
  if (waiting.length > 0) {
    return waiting.every((it) => it.start.late) ? WHILE_LATE_MS : WHILE_ARRIVING_MS;
  }
  if (!rollout?.items.every(hasArrived)) {
    return WHILE_ARRIVING_MS;
  }
  const isSettled =
    rollout.items.every((it) => it.connectedInstances > 0 && !it.problems.some(isFault)) &&
    rollout.stages.every((it) => it.lastRequestAt !== null);
  return isSettled ? AFTERWARDS_MS : WHILE_WAITING_MS;
}

export interface HealthRequest {
  flowId: number;
  setting: FlowSetting;
  /** Only what concerns this service. */
  serviceId?: number | undefined;
}

/** What the running services say about a setting, kept up to date while the page is open. */
export function useHealth({ flowId, setting, serviceId }: HealthRequest): {
  /** `undefined` while nobody knows. */
  health: Health | undefined;
  /** Who is ready for the version, and who is missing. */
  readiness: SettingRollout | undefined;
  /** When the last answer arrived. */
  readAt: number;
  hasFailed: boolean;
  /** The last answer is missing, so what is known can be outdated. */
  isOutdated: boolean;
} {
  const isInUse = usePolling(WHILE_ARRIVING_MS) !== false;
  const rollout = useQuery({
    ...rolloutQuery(flowId, setting.environmentId),
    // It also stops by itself while the page is not visible.
    refetchInterval: ({ state }) => isInUse && intervalFor(state.data, setting.enabled),
  });
  return {
    health: rollout.data && healthOf(setting, rollout.data, serviceId),
    readiness: rollout.data?.settings.find((it) => it.settingId === setting.id),
    readAt: rollout.dataUpdatedAt,
    hasFailed: rollout.isLoadingError,
    // One failure can be chance. All attempts together take longer than anybody should read old numbers.
    isOutdated: rollout.isError || rollout.failureCount > 1,
  };
}

import { useQuery } from '@tanstack/react-query';
import type { FlowRollout, FlowSetting } from '@/api/types';
import { usePolling } from '@/lib/use-polling';
import { hasArrived, healthOf, isFault, type Health } from './health';
import { rolloutQuery } from './queries';

const WHILE_ARRIVING_MS = 5000;
/** Somebody may be starting a service, correcting it or sending the first requests. */
const WHILE_WAITING_MS = 10_000;
const AFTERWARDS_MS = 30_000;

function intervalFor(rollout: FlowRollout | undefined): number {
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
  hasFailed: boolean;
} {
  const isInUse = usePolling(WHILE_ARRIVING_MS) !== false;
  const rollout = useQuery({
    ...rolloutQuery(flowId, setting.environmentId),
    // It also stops by itself while the page is not visible.
    refetchInterval: ({ state }) => isInUse && intervalFor(state.data),
  });
  return {
    health: rollout.data && healthOf(setting, rollout.data, serviceId),
    hasFailed: rollout.isLoadingError,
  };
}

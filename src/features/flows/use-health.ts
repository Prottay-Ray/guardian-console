import { useQuery } from '@tanstack/react-query';
import type { FlowSetting } from '@/api/types';
import { usePolling } from '@/lib/use-polling';
import { hasArrived, healthOf, type Health } from './health';
import { rolloutQuery } from './queries';

const WHILE_ARRIVING_MS = 5000;
const AFTERWARDS_MS = 30_000;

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
  const whileArriving = usePolling(WHILE_ARRIVING_MS);
  const rollout = useQuery({
    ...rolloutQuery(flowId, setting.environmentId),
    refetchInterval: ({ state }) =>
      state.data?.items.every(hasArrived) ? whileArriving && AFTERWARDS_MS : whileArriving,
  });
  return {
    health: rollout.data && healthOf(setting, rollout.data, serviceId),
    hasFailed: rollout.isLoadingError,
  };
}

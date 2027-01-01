import { useQueries, useQuery } from '@tanstack/react-query';
import type { FlowHealth, FlowListItem, FlowRollout } from '@/api/types';
import { flowsOfServiceQuery, healthOf, rolloutQuery } from '@/features/flows';

/** Enough to see that something is wrong, without hundreds of requests when an old SDK breaks every flow. */
const CHECKED = 20;

const fails = ({ failingServices, failingStages }: FlowHealth) =>
  failingServices.count + failingStages.count > 0;

/**
 * How many flows do not work at a service. The list of flows says cheaply where anything is wrong, and only
 * the rollout says whether that is at this service.
 */
export function useFailingFlows(serviceId: number): number {
  const flows = useQuery(flowsOfServiceQuery(serviceId)).data ?? [];
  const suspects = flows
    .flatMap((flow) =>
      (flow.health ?? []).filter(fails).map(({ environmentId }) => ({ flow, environmentId })),
    )
    .slice(0, CHECKED);
  const rollouts = useQueries({
    queries: suspects.map(({ flow, environmentId }) => rolloutQuery(flow.id, environmentId)),
  });
  const failing = suspects.filter(({ flow }, index) =>
    failsAt(serviceId, flow, rollouts[index]?.data),
  );
  return new Set(failing.map(({ flow }) => flow.id)).size;
}

const failsAt = (serviceId: number, flow: FlowListItem, rollout: FlowRollout | undefined) =>
  rollout !== undefined &&
  flow.settings.some(
    (setting) => setting.enabled && healthOf(setting, rollout, serviceId).problems.length > 0,
  );

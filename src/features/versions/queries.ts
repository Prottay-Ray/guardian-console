import { queryOptions } from '@tanstack/react-query';
import { flowsApi } from '@/api/endpoints';
import type { VersionDetail } from '@/api/types';
import { withVisiblePositions } from '@/features/flow-graph';
import { flowKey, versionQuery } from '@/features/flows';

const placeStages = (detail: VersionDetail): VersionDetail => ({
  ...detail,
  graph: withVisiblePositions(detail.graph),
});

/** A version whose stages all have a place on the canvas. */
export const drawnVersionQuery = (flowId: number, versionId: number) => ({
  ...versionQuery(flowId, versionId),
  select: placeStages,
});

export const comparisonQuery = (flowId: number, from: number, to: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'compare', from, to],
    queryFn: () => flowsApi.compareVersions(flowId, from, to),
  });

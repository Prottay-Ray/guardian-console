import { queryOptions } from '@tanstack/react-query';
import { flowsApi } from '@/api/endpoints';
import { withVisiblePositions } from '@/features/flow-graph';
import { flowKey } from '@/features/flows';

export const versionQuery = (flowId: number, versionId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'version', versionId],
    queryFn: async () => {
      const detail = await flowsApi.getVersion(flowId, versionId);
      return { ...detail, graph: withVisiblePositions(detail.graph) };
    },
  });

export const comparisonQuery = (flowId: number, from: number, to: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'compare', from, to],
    queryFn: () => flowsApi.compareVersions(flowId, from, to),
  });

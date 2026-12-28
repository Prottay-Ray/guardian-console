import type { FlowGraph, Stage, ValidationIssue } from '@/api/types';
import { topologyOf, validatorOf } from '@/features/flow-graph';

/**
 * True for problems that only exist because the stages are not all connected yet. The server judges such a
 * flow as if it were complete, so it says of the very first stage that it is not the first one. Another
 * problem always says that something is not connected, so a flow never looks finished without them.
 */
export function isOnlyUnconnected(issue: ValidationIssue, graph: FlowGraph): boolean {
  const { roleOf, predecessorsOf } = topologyOf(graph);
  if (issue.code === 'NO_END') {
    // Then `START_COUNT` says it already.
    return !hasConnections(graph);
  }
  const stage = graph.stages.find((it) => it.stageKey === issue.stageKey);
  if (!stage) {
    return false;
  }
  const role = roleOf(stage.stageKey);
  const isAlone = role === 'unconnected';
  const canBeFirst = ({ stageKey }: Stage) =>
    predecessorsOf(stageKey).every((it) => it === stageKey);
  const isFirstOpen = canBeFirst(stage) && (isAlone || graph.stages.filter(canBeFirst).length > 1);
  switch (`${issue.code} ${issue.field ?? ''}`) {
    case 'INVALID_RESOLUTION identifier.resolutionPolicy': {
      // The answer can also be from before the last connector.
      const startsRun = stage.identifier?.resolutionPolicy === 'INITIALIZE';
      return isFirstOpen || startsRun === (role === 'start');
    }
    case 'INVALID_TIMING validator.delayMinMs':
      return isFirstOpen && role === 'start' && validatorOf(stage).delayMinMs >= 0;
    // Connecting it to a next stage fills these in, and a last stage must not have them.
    case 'REQUIRED storagePolicy':
    case 'REQUIRED ttlMs':
      return isAlone;
    case 'NO_PATH_TO_END connectors':
      // `UNREACHABLE` says it already, or `START_COUNT`.
      return isAlone;
    default:
      return false;
  }
}

const hasConnections = ({ connectors }: FlowGraph) =>
  connectors.some((it) => it.fromStageKey !== it.toStageKey);

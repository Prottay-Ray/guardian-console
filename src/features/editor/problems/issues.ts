import { CircleAlert, CircleDashed, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import type { FlowGraph, ValidationIssue, ValidationReport } from '@/api/types';
import { useEditorState } from '../editor-context';
import { unfinishedPart } from '@/features/flow-graph';
import { isOnlyUnconnected } from './unconnected';

export interface Issues {
  errors: ValidationIssue[];
  /** What a stage that was just added still needs. That is a next step and not a mistake. */
  missing: ValidationIssue[];
  warnings: ValidationIssue[];
}

export type IssueKind = 'error' | 'missing' | 'warning';

export const ISSUE_LOOKS = {
  error: { Icon: CircleAlert, color: 'text-danger', label: 'Problem' },
  missing: { Icon: CircleDashed, color: 'text-muted', label: 'Still missing' },
  warning: { Icon: TriangleAlert, color: 'text-warning', label: 'Warning' },
} as const;

/** These say that something is not there yet, never that something is wrong. */
const INCOMPLETE = new Set(['REQUIRED', 'START_COUNT', 'NO_END', 'UNREACHABLE']);

export function sortIssues(
  report: ValidationReport | null,
  newStageKeys: readonly string[],
  graph: FlowGraph,
): Issues {
  const isMissing = (issue: ValidationIssue) =>
    newStageKeys.length > 0 &&
    (INCOMPLETE.has(issue.code) || unfinishedPart(issue, graph) !== null) &&
    (issue.stageKey === null || newStageKeys.includes(issue.stageKey));
  const errors = (report?.errors ?? []).filter((issue) => !isOnlyUnconnected(issue, graph));
  return {
    errors: errors.filter((issue) => !isMissing(issue)),
    missing: errors.filter(isMissing),
    warnings: report?.warnings ?? [],
  };
}

export function useIssues(): Issues {
  const report = useEditorState((state) => state.validation.report);
  const newStageKeys = useEditorState((state) => state.newStageKeys);
  const graph = useEditorState((state) => state.graph);
  return useMemo(() => sortIssues(report, newStageKeys, graph), [report, newStageKeys, graph]);
}

import { CircleAlert, CircleDashed, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import type { FlowGraph, ValidationIssue, ValidationReport } from '@/api/types';
import { useEditorState } from '../editor-context';
import { unfinishedPart } from '@/features/flow-graph';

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
  newStageKey: string | null,
  graph: FlowGraph,
): Issues {
  const isMissing = (issue: ValidationIssue) =>
    newStageKey !== null &&
    (INCOMPLETE.has(issue.code) || unfinishedPart(issue, graph) !== null) &&
    (issue.stageKey === null || issue.stageKey === newStageKey);
  const errors = report?.errors ?? [];
  return {
    errors: errors.filter((issue) => !isMissing(issue)),
    missing: errors.filter(isMissing),
    warnings: report?.warnings ?? [],
  };
}

export function useIssues(): Issues {
  const report = useEditorState((state) => state.validation.report);
  const newStageKey = useEditorState((state) => state.newStageKey);
  const graph = useEditorState((state) => state.graph);
  return useMemo(() => sortIssues(report, newStageKey, graph), [report, newStageKey, graph]);
}

import type { ReactNode } from 'react';
import type { ValidationIssue } from '@/api/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useEditor, useEditorState } from '../editor-context';
import { ISSUE_LOOKS, useIssues, type IssueKind } from '../problems/issues';
import { problemText, unfinishedPart } from '@/features/flow-graph';
import { quickFix } from '../problems/quick-fixes';

interface FieldBlockProps {
  /** The names the server uses for this field in validation issues. */
  fields: readonly string[];
  stageKey: string | null;
  /** The rows of a form say themselves what they still need. */
  showsUnfinished?: boolean;
  className?: string;
  children: ReactNode;
}

/** One field with its problems. The problems list finds it through `data-field`. */
export function FieldBlock({
  fields,
  stageKey,
  showsUnfinished = false,
  className,
  children,
}: FieldBlockProps) {
  const graph = useEditorState((state) => state.graph);
  const { errors, missing, warnings } = useIssues();
  const isHere = (issue: ValidationIssue) =>
    issue.stageKey === stageKey &&
    issue.field !== null &&
    fields.includes(issue.field) &&
    !(showsUnfinished && unfinishedPart(issue, graph) !== null);
  return (
    <div data-field={fields.join(' ')} className={cn('flex flex-col gap-1.5', className)}>
      {children}
      {errors.filter(isHere).map((issue, index) => (
        <IssueLine key={index} issue={issue} kind="error" />
      ))}
      {missing.filter(isHere).map((issue, index) => (
        <IssueLine key={index} issue={issue} kind="missing" />
      ))}
      {warnings.filter(isHere).map((issue, index) => (
        <IssueLine key={index} issue={issue} kind="warning" />
      ))}
    </div>
  );
}

function IssueLine({ issue, kind }: { issue: ValidationIssue; kind: IssueKind }) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const fix = quickFix(issue, graph);
  const { Icon, color, label } = ISSUE_LOOKS[kind];
  return (
    <div data-issue className={cn('flex items-start gap-1.5 text-xs', color)}>
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-label={label} />
      <div className="min-w-0 flex-1 break-words whitespace-pre-line">
        {problemText(issue, graph, kind === 'warning' ? 'warning' : 'error')}
        {fix && (
          <div className="mt-1">
            <Button size="sm" onClick={() => editor.edit(fix.apply)}>
              {fix.label}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

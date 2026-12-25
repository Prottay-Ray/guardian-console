import { CircleAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ValidationIssue } from '@/api/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useEditor, useEditorState } from '../editor-context';
import { problemText } from '../problems/problem-text';
import { quickFix } from '../problems/quick-fixes';

interface FieldBlockProps {
  /** The names the server uses for this field in validation issues. */
  fields: readonly string[];
  stageKey: string | null;
  className?: string;
  children: ReactNode;
}

/** One field with its problems. The problems list finds it through `data-field`. */
export function FieldBlock({ fields, stageKey, className, children }: FieldBlockProps) {
  const report = useEditorState((state) => state.validation.report);
  const isHere = (issue: ValidationIssue) =>
    issue.stageKey === stageKey && issue.field !== null && fields.includes(issue.field);
  const errors = report?.errors.filter(isHere) ?? [];
  const warnings = report?.warnings.filter(isHere) ?? [];
  return (
    <div data-field={fields.join(' ')} className={cn('flex flex-col gap-1.5', className)}>
      {children}
      {errors.map((issue, index) => (
        <IssueLine key={index} issue={issue} isError />
      ))}
      {warnings.map((issue, index) => (
        <IssueLine key={index} issue={issue} isError={false} />
      ))}
    </div>
  );
}

function IssueLine({ issue, isError }: { issue: ValidationIssue; isError: boolean }) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const fix = isReadOnly ? null : quickFix(issue, graph);
  const Icon = isError ? CircleAlert : TriangleAlert;
  return (
    <div
      data-issue
      className={cn('flex items-start gap-1.5 text-xs', isError ? 'text-danger' : 'text-warning')}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-label={isError ? 'Problem' : 'Warning'} />
      <div className="min-w-0 flex-1 break-words">
        {problemText(issue)}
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

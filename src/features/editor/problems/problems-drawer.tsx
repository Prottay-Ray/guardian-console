import { CircleAlert, TriangleAlert, X } from 'lucide-react';
import type { ValidationIssue } from '@/api/types';
import { Button } from '@/components/ui/button';
import { TextButton } from '@/components/ui/text-link';
import { nameOf } from '@/features/flow-graph';
import { cn } from '@/lib/cn';
import { useEditor, useEditorState } from '../editor-context';
import { isBasic } from './basic-problems';
import { quickFix } from './quick-fixes';

export function ProblemsDrawer({ onClose }: { onClose: () => void }) {
  const editor = useEditor();
  const { kind, report } = useEditorState((state) => state.validation);
  const errors = report?.errors ?? [];
  const warnings = report?.warnings ?? [];
  const count = errors.length + warnings.length;
  const graph = useEditorState((state) => state.graph);
  return (
    <section
      id="problems"
      aria-label="Problems"
      className="flex h-60 shrink-0 animate-rise flex-col border-t border-line bg-surface"
    >
      <header className="flex items-center gap-2 border-b border-line py-1 pr-2 pl-4">
        <h2 className="flex-1">Problems</h2>
        <Button variant="ghost" size="icon" aria-label="Close problems" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {kind === 'failed' && (
          <p className="px-2 py-1.5">
            The flow could not be checked.{' '}
            <TextButton onClick={() => editor.checkAgain()}>Check again</TextButton>
          </p>
        )}
        {kind === 'checking' && count === 0 && (
          <p className="px-2 py-1.5 text-muted">Checking the flow</p>
        )}
        {kind === 'done' && count === 0 && (
          <p className="px-2 py-1.5">No problems. You can finalize this version.</p>
        )}
        <ul>
          {errors.map((issue, index) => (
            <IssueRow key={index} issue={issue} isError />
          ))}
          {warnings.map((issue, index) => (
            <IssueRow key={index} issue={issue} isError={false} />
          ))}
        </ul>
        {errors.some((issue) => isBasic(issue, graph)) && (
          <p className="px-2 py-1.5 text-xs text-muted">More checks run after these are fixed.</p>
        )}
      </div>
    </section>
  );
}

function IssueRow({ issue, isError }: { issue: ValidationIssue; isError: boolean }) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const stage = graph.stages.find((it) => it.stageKey === issue.stageKey);
  const fix = isReadOnly ? null : quickFix(issue, graph);
  const Icon = isError ? CircleAlert : TriangleAlert;
  return (
    <li className="flex items-center gap-2 rounded-md px-2 hover:bg-hover">
      <button
        type="button"
        onClick={() => editor.goTo(issue.stageKey, issue.field ?? undefined)}
        className="flex min-w-0 flex-1 items-start gap-2 py-1.5 text-left"
      >
        <Icon
          className={cn('mt-0.5 size-4 shrink-0', isError ? 'text-danger' : 'text-warning')}
          aria-label={isError ? 'Problem' : 'Warning'}
        />
        <span className="min-w-0 break-words">
          <span className="font-medium">{stage ? nameOf(stage) : 'Flow'}</span> {issue.message}
        </span>
      </button>
      {fix && (
        <Button size="sm" onClick={() => editor.edit(fix.apply)}>
          {fix.label}
        </Button>
      )}
    </li>
  );
}

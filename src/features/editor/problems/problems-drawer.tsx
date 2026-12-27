import { X } from 'lucide-react';
import { isServerBusy } from '@/api/errors';
import type { ValidationIssue } from '@/api/types';
import { BusyNotice } from '@/components/busy-notice';
import { Button } from '@/components/ui/button';
import { TextButton } from '@/components/ui/text-link';
import { nameOf } from '@/features/flow-graph';
import { bringIntoView } from '@/lib/bring-into-view';
import { cn } from '@/lib/cn';
import { useEditor, useEditorState } from '../editor-context';
import { AssignServiceFix } from './assign-service-fix';
import { isBasic } from './basic-problems';
import { ISSUE_LOOKS, useIssues, type IssueKind } from './issues';
import { problemText } from '@/features/flow-graph';
import { quickFix } from './quick-fixes';

interface ProblemsDrawerProps {
  /** Null shows the problems of the whole flow. */
  stageKey: string | null;
  onShowAll: () => void;
  onClose: () => void;
}

export function ProblemsDrawer({ stageKey, onShowAll, onClose }: ProblemsDrawerProps) {
  const graph = useEditorState((state) => state.graph);
  // A stage that was deleted meanwhile has no problems left to show.
  const stage = graph.stages.find((it) => it.stageKey === stageKey);
  const { kind, errors, missing, warnings, total } = useShownIssues(stage?.stageKey ?? null);
  const count = errors.length + missing.length + warnings.length;
  return (
    <section
      ref={bringIntoView}
      id="problems"
      aria-label="Problems"
      className="flex h-60 shrink-0 animate-rise flex-col border-t border-line bg-surface"
    >
      <header className="flex items-center gap-2 border-b border-line py-1 pr-2 pl-4">
        <h2 className="min-w-0 flex-1 truncate">
          {stage ? `Problems in ${nameOf(stage)}` : 'Problems'}
        </h2>
        {stage && (
          <Button variant="ghost" size="sm" onClick={onShowAll}>
            Show all{total > 0 && ` (${total})`}
          </Button>
        )}
        <Button variant="ghost" size="icon" aria-label="Close problems" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <CheckFailure />
        {kind === 'checking' && count === 0 && (
          <p className="px-2 py-1.5 text-muted">Checking the flow</p>
        )}
        {kind === 'done' && count === 0 && (
          <p className="px-2 py-1.5">
            {total === 0
              ? 'No problems. You can finalize this version.'
              : 'No problems in this stage.'}
          </p>
        )}
        <ul>
          {errors.map((issue, index) => (
            <IssueRow key={index} issue={issue} kind="error" />
          ))}
          {missing.map((issue, index) => (
            <IssueRow key={index} issue={issue} kind="missing" />
          ))}
          {warnings.map((issue, index) => (
            <IssueRow key={index} issue={issue} kind="warning" />
          ))}
        </ul>
        {[...errors, ...missing].some((issue) => isBasic(issue, graph)) && (
          <p className="px-2 py-1.5 text-xs text-muted">More checks run after these are fixed.</p>
        )}
      </div>
    </section>
  );
}

/** The problems below it are those of the last check that worked. */
function CheckFailure() {
  const editor = useEditor();
  const validation = useEditorState((state) => state.validation);
  if (validation.kind !== 'failed') {
    return null;
  }
  const again = () => editor.checkAgain();
  if (isServerBusy(validation.error)) {
    return (
      <div className="p-1">
        <BusyNotice error={validation.error} retry={{ label: 'Check again', onRetry: again }} />
      </div>
    );
  }
  return (
    <p className="px-2 py-1.5">
      The flow could not be checked. <TextButton onClick={again}>Check again</TextButton>
    </p>
  );
}

/** The problems of one stage, or of the whole flow without a stage. */
function useShownIssues(stageKey: string | null) {
  const kind = useEditorState((state) => state.validation.kind);
  const { errors, missing, warnings } = useIssues();
  const isShown = (issue: ValidationIssue) => stageKey === null || issue.stageKey === stageKey;
  return {
    kind,
    errors: errors.filter(isShown),
    missing: missing.filter(isShown),
    warnings: warnings.filter(isShown),
    total: errors.length + missing.length + warnings.length,
  };
}

function IssueRow({ issue, kind }: { issue: ValidationIssue; kind: IssueKind }) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const stage = graph.stages.find((it) => it.stageKey === issue.stageKey);
  const fix = quickFix(issue, graph);
  const { Icon, color, label } = ISSUE_LOOKS[kind];
  return (
    // On a phone the fix goes below the text.
    <li className="flex flex-wrap items-center gap-x-2 rounded-md px-2 pb-1 hover:bg-hover sm:pb-0">
      <button
        type="button"
        onClick={() => editor.goTo(issue.stageKey, issue.field ?? undefined)}
        className="flex min-w-0 flex-1 basis-60 items-start gap-2 py-1.5 text-left"
      >
        <Icon className={cn('mt-0.5 size-4 shrink-0', color)} aria-label={label} />
        <span className="min-w-0 break-words whitespace-pre-line">
          <span className="font-medium">{stage ? nameOf(stage) : 'Flow'}</span>{' '}
          {problemText(issue, graph, kind === 'warning' ? 'warning' : 'error')}
        </span>
      </button>
      {fix && (
        <Button size="sm" onClick={() => editor.edit(fix.apply)}>
          {fix.label}
        </Button>
      )}
      {issue.code === 'SERVICE_NOT_IN_PROJECT' && stage?.serviceId && (
        <AssignServiceFix serviceId={stage.serviceId} />
      )}
    </li>
  );
}

import { CircleAlert, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TextButton } from '@/components/ui/text-link';
import {
  factsOf,
  nameOf,
  STAGE_MARKS,
  StageFacts,
  stagesInOrder,
  type HealthMark,
  type IssueCounts,
  type TryMark,
} from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { AddStageButton } from '../add-stage-menu';
import { useEditor, useEditorState } from '../editor-context';
import { FirstStage } from '../first-stage';
import { useRemoveSelection } from '../use-remove-selection';

interface OutlineViewProps {
  issues: ReadonlyMap<string, IssueCounts>;
  tries: ReadonlyMap<string, TryMark>;
  health: ReadonlyMap<string, HealthMark>;
  onShowIssues: (stageKey: string) => void;
}

/** The same flow as a list. Together with the settings panel it needs no mouse and no canvas. */
export function OutlineView({ issues, tries, health, onShowIssues }: OutlineViewProps) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const selected = useEditorState((state) => state.selection.stageKeys);
  const serviceNames = useServiceNames();
  const removeSelection = useRemoveSelection();
  const facts = factsOf(graph, serviceNames);
  if (graph.stages.length === 0) {
    return (
      <div className="flex justify-center p-6">
        <FirstStage />
      </div>
    );
  }
  return (
    <div className="p-5 lg:h-full lg:overflow-y-auto">
      <div className="mx-auto mb-3 flex max-w-3xl flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          Select a stage to change its settings. Escape brings you back to it here.
        </p>
        <AddStageButton isFirst={false} />
      </div>
      <ol aria-label="Stages" className="mx-auto flex max-w-3xl flex-col gap-2">
        {stagesInOrder(graph).map((stage) => {
          const { stageKey } = stage;
          const name = nameOf(stage);
          const issueCounts = issues.get(stageKey);
          const mark = tries.get(stageKey) ?? health.get(stageKey);
          const isSelected = selected.includes(stageKey);
          return (
            <li
              key={stageKey}
              className={cn(
                'flex items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-raised',
                isSelected && 'border-accent ring-1 ring-accent',
              )}
            >
              <div className="min-w-0 flex-1">
                <TextButton
                  variant="title"
                  aria-pressed={isSelected}
                  data-id={stageKey}
                  onClick={() => editor.goTo(stageKey)}
                  className="block max-w-full truncate"
                >
                  {name}
                </TextButton>
                <StageFacts stage={stage} facts={facts} />
                {issueCounts && (
                  <Issues
                    counts={issueCounts}
                    stageName={name}
                    onShow={() => onShowIssues(stageKey)}
                  />
                )}
              </div>
              {mark && <Badge tone={STAGE_MARKS[mark].tone}>{STAGE_MARKS[mark].label}</Badge>}
              <div className="flex">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Add a stage after ${name}`}
                  onClick={() => editor.addAfter(stageKey)}
                >
                  <Plus aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${name}`}
                  onClick={() => {
                    editor.select([stageKey]);
                    removeSelection();
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface IssuesProps {
  counts: IssueCounts;
  stageName: string;
  onShow: () => void;
}

function Issues({ counts: { errors, warnings }, stageName, onShow }: IssuesProps) {
  const Icon = errors > 0 ? CircleAlert : TriangleAlert;
  return (
    <TextButton
      variant="plain"
      title="Show them"
      onClick={onShow}
      className={cn(
        'mt-1.5 flex min-h-6 items-center gap-1 text-xs',
        errors > 0 ? 'text-danger' : 'text-warning',
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {[errors > 0 && plural(errors, 'problem'), warnings > 0 && plural(warnings, 'warning')]
        .filter(Boolean)
        .join(', ')}
      <span className="sr-only"> in {stageName}</span>
    </TextButton>
  );
}

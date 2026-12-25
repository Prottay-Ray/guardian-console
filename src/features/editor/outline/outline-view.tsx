import { ArrowDown, CircleAlert, Plus, Repeat, Trash2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextButton } from '@/components/ui/text-link';
import {
  countingOf,
  countingText,
  nameOf,
  repetitionLabel,
  RequestLine,
  serviceNameOf,
  stagesInOrder,
  timeWindowLabel,
  topologyOf,
  type IssueCounts,
} from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { AddStageButton } from '../add-stage-menu';
import { useEditor, useEditorState } from '../editor-context';
import { FirstStage } from '../first-stage';
import { useRemoveSelection } from '../use-remove-selection';

const ROLE_TEXT = {
  start: 'Start',
  middle: '',
  end: 'End',
  unconnected: 'Not connected',
} as const;

const KEPT_IN = { CLIENT: 'the cookie', SERVER: 'Redis' } as const;

interface OutlineViewProps {
  issues: ReadonlyMap<string, IssueCounts>;
  onShowIssues: (stageKey: string) => void;
}

/** The same flow as a list. Together with the settings panel it needs no mouse and no canvas. */
export function OutlineView({ issues, onShowIssues }: OutlineViewProps) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const selected = useEditorState((state) => state.selection.stageKeys);
  const serviceNames = useServiceNames();
  const removeSelection = useRemoveSelection();
  const topology = topologyOf(graph);
  const counting = countingOf(graph);
  const byKey = new Map(graph.stages.map((stage) => [stage.stageKey, stage]));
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
          const next = topology.successorsOf(stageKey).filter((key) => key !== stageKey);
          const issueCounts = issues.get(stageKey);
          const isSelected = selected.includes(stageKey);
          const counts = counting.get(stageKey);
          const role = ROLE_TEXT[topology.roleOf(stageKey)];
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
                <RequestLine
                  matcher={stage.identifier?.requestMatcher ?? null}
                  className="mt-0.5"
                />
                <div className="mt-0.5 text-xs text-muted">
                  {[role, serviceNameOf({ serviceNames }, stage.serviceId)]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                {counts && counts !== 'start' && (
                  <div className="mt-0.5 text-xs text-muted">
                    {countingText(counts, topology.repeats(stageKey))}
                  </div>
                )}
                {(next.length > 0 || topology.repeats(stageKey)) && (
                  <ul className="mt-2 flex flex-col gap-0.5 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted">
                    {topology.repeats(stageKey) && (
                      <li className="flex items-center gap-1.5">
                        <Repeat aria-hidden /> Repeats {repetitionLabel(stage)}
                      </li>
                    )}
                    {next.map((key) => {
                      const target = byKey.get(key);
                      const window = target && timeWindowLabel(stage, target);
                      return (
                        target && (
                          <li key={key} className="flex items-start gap-1.5">
                            <ArrowDown aria-hidden />
                            <span className="min-w-0 break-words">
                              Then {nameOf(target)}
                              <span className="text-muted">
                                {window && ` ${window}`}
                                {stage.storagePolicy &&
                                  `, run kept in ${KEPT_IN[stage.storagePolicy]}`}
                              </span>
                            </span>
                          </li>
                        )
                      );
                    })}
                  </ul>
                )}
                {issueCounts && (
                  <Issues
                    counts={issueCounts}
                    stageName={name}
                    onShow={() => onShowIssues(stageKey)}
                  />
                )}
              </div>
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

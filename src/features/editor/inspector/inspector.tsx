import { CopyPlus, PanelRightClose, PanelRightOpen, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Connector, FlowGraph, Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { TextButton } from '@/components/ui/text-link';
import { connectorId, nameOf, STORAGE_LABELS, timeWindowLabel } from '@/features/flow-graph';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { textFor } from '@/lib/known';
import { useEditor, useEditorState } from '../editor-context';
import { useRemoveSelection } from '../use-remove-selection';
import { CountingNote } from './counting-note';
import { FlowInspector } from './flow-inspector';
import { StageInspector } from './stage-inspector';

export function Inspector() {
  const graph = useEditorState((state) => state.graph);
  const selection = useEditorState((state) => state.selection);
  const root = useRequestedField();
  const [isOpen, setOpen] = useOpenSettings();
  const onKeyDown = useWayBack();
  const ToggleIcon = isOpen ? PanelRightClose : PanelRightOpen;
  return (
    <aside
      aria-label="Settings"
      className={cn(
        'relative flex min-h-12 shrink-0 flex-col border-t border-line bg-surface transition-[width] duration-200 lg:min-h-0 lg:overflow-hidden lg:border-t-0 lg:border-l',
        isOpen ? 'lg:w-90' : 'lg:w-12',
      )}
    >
      {isOpen && (
        // Keeps its width while the panel opens, so that no text wraps on the way.
        <div
          ref={root}
          role="presentation"
          onKeyDown={onKeyDown}
          className="min-h-0 flex-1 animate-appear lg:w-90 lg:scroll-pt-16 lg:overflow-x-hidden lg:overflow-y-auto"
        >
          <Content graph={graph} selection={selection} />
        </div>
      )}
      {/* One button for both, so that it stays under the pointer and keeps the focus. */}
      <Button
        variant="ghost"
        size="icon"
        aria-label={isOpen ? 'Hide settings' : 'Show settings'}
        title={isOpen ? 'Hide settings' : 'Show settings'}
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
        className="absolute top-2 right-2 z-20"
      >
        <ToggleIcon aria-hidden />
      </Button>
    </aside>
  );
}

/** Escape leads back to the stage, on the canvas or in the outline. */
function useWayBack() {
  const editor = useEditor();
  return (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    // A list that is open uses Escape itself. It can be a part of the page elsewhere.
    const isFree =
      !event.defaultPrevented &&
      event.currentTarget.contains(target) &&
      target.getAttribute('aria-expanded') !== 'true';
    const [stageKey] = editor.store.getState().selection.stageKeys;
    if (event.key === 'Escape' && isFree && stageKey !== undefined) {
      document.querySelector<HTMLElement>(`main [data-id="${CSS.escape(stageKey)}"]`)?.focus();
    }
  };
}

/** Hidden settings come back when something points at one of them. */
function useOpenSettings() {
  const [isOpen, setOpen] = useState(true);
  const request = useEditorState((state) => state.fieldRequest);
  const [seen, setSeen] = useState(request);
  if (request !== seen) {
    setSeen(request);
    if (request?.opensSettings) {
      setOpen(true);
    }
  }
  return [isOpen, setOpen] as const;
}

interface ContentProps {
  graph: FlowGraph;
  selection: { stageKeys: readonly string[]; connectorIds: readonly string[] };
}

function Content({ graph, selection }: ContentProps) {
  const editor = useEditor();
  const removeSelection = useRemoveSelection();
  const count = selection.stageKeys.length;
  const stage = graph.stages.find((it) => it.stageKey === selection.stageKeys[0]);
  if (count > 1) {
    return (
      <>
        <Header title={plural(count, 'stage')} />
        <div className="flex flex-wrap gap-2 px-4">
          <Button
            onClick={() => {
              editor.copy();
              editor.paste();
            }}
          >
            <CopyPlus aria-hidden /> Duplicate
          </Button>
          <Button onClick={removeSelection}>
            <Trash2 aria-hidden /> Delete
          </Button>
        </div>
      </>
    );
  }
  if (stage) {
    return (
      <>
        <Header title={nameOf(stage)}>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Duplicate stage"
            title="Duplicate"
            onClick={() => {
              editor.copy();
              editor.paste();
            }}
          >
            <CopyPlus aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete stage"
            title="Delete"
            onClick={removeSelection}
          >
            <Trash2 aria-hidden />
          </Button>
        </Header>
        <StageInspector key={stage.stageKey} stage={stage} />
      </>
    );
  }
  const connector = graph.connectors.find((it) => connectorId(it) === selection.connectorIds[0]);
  if (connector) {
    return <ConnectorPanel graph={graph} connector={connector} />;
  }
  return (
    <>
      <Header title="Flow settings" />
      <FlowInspector />
    </>
  );
}

function Header({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="top-0 z-10 mb-4 flex min-h-12 items-center border-b border-line bg-surface py-2 pr-11 pl-4 lg:sticky">
      <h2 className="min-w-0 flex-1 truncate text-base">{title}</h2>
      {children}
    </header>
  );
}

interface ConnectorPanelProps {
  graph: FlowGraph;
  connector: Connector;
}

function ConnectorPanel({ graph, connector }: ConnectorPanelProps) {
  const editor = useEditor();
  const removeSelection = useRemoveSelection();
  const from = graph.stages.find((it) => it.stageKey === connector.fromStageKey);
  const to = graph.stages.find((it) => it.stageKey === connector.toStageKey);
  if (!from || !to) {
    return null;
  }
  const isLoop = from === to;
  const stageLink = (stage: Stage) => (
    <TextButton className="max-w-full truncate" onClick={() => editor.goTo(stage.stageKey)}>
      {nameOf(stage)}
    </TextButton>
  );
  return (
    <>
      <Header title={isLoop ? 'Repeat' : 'Connector'} />
      <div className="flex flex-col gap-4 px-4">
        <dl className="grid grid-cols-[4rem_1fr] gap-y-2">
          <dt className="text-muted">{isLoop ? 'Stage' : 'From'}</dt>
          <dd className="min-w-0">{stageLink(from)}</dd>
          {!isLoop && (
            <>
              <dt className="text-muted">To</dt>
              <dd className="min-w-0">{stageLink(to)}</dd>
              <dt className="text-muted">Time</dt>
              <dd>{timeWindowLabel(from, to) ?? 'No limit set'}</dd>
            </>
          )}
          <dt className="text-muted">Kept</dt>
          <dd className="min-w-0">
            {from.storagePolicy ? textFor(STORAGE_LABELS, from.storagePolicy) : 'Not set'}
          </dd>
        </dl>
        {!isLoop && (
          <p className="text-xs text-muted">
            The first stage says where and for how long the run is kept. The second one can add its
            own time limits.
          </p>
        )}
        <CountingNote stage={to} />
        <div className="flex flex-wrap gap-2">
          {!isLoop && (
            <Button onClick={() => editor.insert(connector)}>
              <Plus aria-hidden /> Add a stage here
            </Button>
          )}
          <Button onClick={removeSelection}>
            <Trash2 aria-hidden /> {isLoop ? 'Stop repeating' : 'Delete'}
          </Button>
        </div>
      </div>
    </>
  );
}

const VALUE_CONTROL =
  'input:not(:disabled, [type=radio]:not(:checked)), [role=combobox]:not(:disabled), .cm-content';
const ADD_BUTTON = 'button:not(:disabled, [role=radio], [data-issue] *)';
const CHOICE = '[role=radio][aria-checked=true]';

/** The part of a form that somebody did not finish. */
const unfinishedIn = (block: HTMLElement) =>
  block.querySelector<HTMLElement>('[aria-invalid=true]');

/** The control that changes the value. An empty list has none yet, only a button that adds to it. */
function controlIn(block: HTMLElement): HTMLElement | undefined {
  return (
    block.querySelector<HTMLElement>(VALUE_CONTROL) ??
    [...block.querySelectorAll<HTMLElement>(ADD_BUTTON)].at(-1) ??
    block.querySelector<HTMLElement>(CHOICE) ??
    undefined
  );
}

/** Puts the cursor into the field that a problem or a new stage points at. */
function useRequestedField() {
  const editor = useEditor();
  const root = useRef<HTMLDivElement>(null);
  const request = useEditorState((state) => state.fieldRequest);
  const selected = useEditorState(
    ({ selection }) => selection.stageKeys[0] ?? selection.connectorIds[0],
  );
  useEffect(() => {
    root.current?.scrollTo({ top: 0 });
  }, [selected]);
  useEffect(() => {
    if (!request || !root.current) {
      return;
    }
    const blocks = root.current.querySelectorAll<HTMLElement>(
      `[data-field~="${CSS.escape(request.field)}"]`,
    );
    // The innermost match is the most specific one.
    const block = [...blocks].at(-1);
    block?.scrollIntoView({ block: 'center' });
    const control = block && (unfinishedIn(block) ?? controlIn(block));
    control?.focus();
    // Typing replaces the name of a new stage, but never one that somebody chose.
    const isChosenName =
      request.field === 'name' && editor.store.getState().newStageKeys.at(-1) !== request.stageKey;
    if (control instanceof HTMLInputElement && control.type === 'text' && !isChosenName) {
      control.select();
    }
  }, [request, editor]);
  return root;
}

import { Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Connector, FlowGraph, Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextButton } from '@/components/ui/text-link';
import {
  connectorId,
  nameOf,
  serviceNameOf,
  StageDetails,
  timeWindowLabel,
} from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { plural } from '@/lib/format';
import { useEditor, useEditorState } from '../editor-context';
import { useRemoveSelection } from '../use-remove-selection';
import { FlowInspector } from './flow-inspector';
import { StageInspector } from './stage-inspector';

export function Inspector() {
  const graph = useEditorState((state) => state.graph);
  const selection = useEditorState((state) => state.selection);
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const root = useRequestedField();
  return (
    <aside
      ref={root}
      aria-label="Settings"
      className="max-h-[45dvh] shrink-0 scroll-pt-16 overflow-y-auto border-t border-line bg-surface lg:max-h-none lg:w-90 lg:border-t-0 lg:border-l"
    >
      {isReadOnly && (
        <Notice className="m-4 mb-0">
          This window is too narrow for editing. Use one that is at least 1024 pixels wide.
        </Notice>
      )}
      <Content graph={graph} selection={selection} isReadOnly={isReadOnly} />
    </aside>
  );
}

interface ContentProps {
  graph: FlowGraph;
  selection: { stageKeys: readonly string[]; connectorIds: readonly string[] };
  isReadOnly: boolean;
}

function Content({ graph, selection, isReadOnly }: ContentProps) {
  const editor = useEditor();
  const removeSelection = useRemoveSelection();
  const serviceNames = useServiceNames();
  const count = selection.stageKeys.length;
  const stage = graph.stages.find((it) => it.stageKey === selection.stageKeys[0]);
  if (count > 1) {
    return (
      <>
        <Header title={plural(count, 'stage')} />
        <div className="flex flex-wrap gap-2 px-4">
          <Button
            disabled={isReadOnly}
            onClick={() => {
              editor.copy();
              editor.paste();
            }}
          >
            <Copy aria-hidden /> Duplicate
          </Button>
          <Button disabled={isReadOnly} onClick={removeSelection}>
            <Trash2 aria-hidden /> Delete
          </Button>
        </div>
      </>
    );
  }
  if (stage && isReadOnly) {
    return (
      <div className="p-4">
        <StageDetails
          graph={graph}
          stage={stage}
          serviceName={serviceNameOf({ serviceNames }, stage.serviceId)}
        />
      </div>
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
            <Copy aria-hidden />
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
    return <ConnectorPanel graph={graph} connector={connector} isReadOnly={isReadOnly} />;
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
    <header className="sticky top-0 z-10 mb-4 flex min-h-12 items-center border-b border-line bg-surface py-2 pr-2 pl-4">
      <h2 className="min-w-0 flex-1 truncate text-base">{title}</h2>
      {children}
    </header>
  );
}

interface ConnectorPanelProps {
  graph: FlowGraph;
  connector: Connector;
  isReadOnly: boolean;
}

function ConnectorPanel({ graph, connector, isReadOnly }: ConnectorPanelProps) {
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
        </dl>
        {!isLoop && (
          <p className="text-xs text-muted">
            The time comes from “Keep it for” of the first stage and the limits of the second one.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {!isLoop && (
            <Button disabled={isReadOnly} onClick={() => editor.insert(connector)}>
              <Plus aria-hidden /> Add a stage here
            </Button>
          )}
          <Button disabled={isReadOnly} onClick={removeSelection}>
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
  const root = useRef<HTMLElement>(null);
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
    const control = block && controlIn(block);
    control?.focus();
    if (control instanceof HTMLInputElement && control.type === 'text') {
      control.select();
    }
  }, [request]);
  return root;
}

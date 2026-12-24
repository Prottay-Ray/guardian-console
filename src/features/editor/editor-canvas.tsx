import { MousePointerClick } from 'lucide-react';
import { useMemo } from 'react';
import {
  FlowCanvas,
  type CanvasEditing,
  type IssueCounts,
  type Selection,
} from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { useEditor, useEditorState } from './editor-context';
import { useRemoveSelection } from './use-remove-selection';

export function EditorCanvas({ issues }: { issues: ReadonlyMap<string, IssueCounts> }) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const selection = useEditorState((state) => state.selection);
  const focus = useEditorState((state) => state.canvasFocus);
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const serviceNames = useServiceNames();
  const removeSelection = useRemoveSelection();
  const editing = useMemo<CanvasEditing>(
    () => ({
      onMove: (positions, isDrag) => editor.move(positions, isDrag),
      onConnect: (from, to) => editor.connect(from, to),
      onAddAfter: (stageKey) => editor.addAfter(stageKey),
      onInsert: (connector) => editor.insert(connector),
      onDropService: (serviceId, position) => editor.drop(serviceId, position),
    }),
    [editor],
  );
  return (
    <div
      className="relative h-full"
      role="presentation"
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        const isControl = target.closest('button, input, textarea, select, a') !== null;
        if (!isControl && (event.key === 'Delete' || event.key === 'Backspace')) {
          event.preventDefault();
          removeSelection();
        }
      }}
    >
      <FlowCanvas
        label="Flow canvas"
        graph={graph}
        serviceNames={serviceNames}
        issues={issues}
        selection={selection}
        onSelectionChange={(update: (previous: Selection) => Selection) =>
          editor.store.setState((state) => ({
            selection: update(state.selection),
            fieldRequest: null,
          }))
        }
        editing={isReadOnly ? null : editing}
        focus={focus}
      />
      {graph.stages.length === 0 && <EmptyCanvas />}
    </div>
  );
}

function EmptyCanvas() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <div className="max-w-md rounded-xl border-2 border-dashed border-line-medium bg-surface px-10 py-9 text-center">
        <MousePointerClick className="mx-auto mb-3 size-6 text-muted" aria-hidden />
        <h2 className="text-base">Start with the first request</h2>
        <p className="mt-1 text-muted">
          Drag the service that receives it onto the canvas. Then add the requests that may follow,
          each connected to the one before.
        </p>
      </div>
    </div>
  );
}

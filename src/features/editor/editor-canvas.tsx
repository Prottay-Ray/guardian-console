import { MousePointerClick } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  FlowCanvas,
  type CanvasEditing,
  type IssueCounts,
  type Point,
  type Selection,
} from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { AddStageButton, AddStageHere } from './add-stage-menu';
import { AssignServiceButton } from './assign-service';
import { useEditor, useEditorState } from './editor-context';
import { offerUndo } from './offer-undo';
import { NO_SERVICE_HINT, useActiveServices, useProjectServices } from './project-services';
import { serviceOptions } from './service-options';
import { useRemoveSelection } from './use-remove-selection';

interface EditorCanvasProps {
  issues: ReadonlyMap<string, IssueCounts>;
  onShowIssues: (stageKey: string) => void;
}

export function EditorCanvas({ issues, onShowIssues }: EditorCanvasProps) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const selection = useEditorState((state) => state.selection);
  const focus = useEditorState((state) => state.canvasFocus);
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const serviceNames = useServiceNames();
  const removeSelection = useRemoveSelection();
  const services = useActiveServices();
  const allServices = useProjectServices().data;
  const board = useRef<HTMLDivElement>(null);
  /** Where a stage goes once its service is chosen: on the canvas, and on the screen. */
  const [place, setPlace] = useState<{ position: Point; at: Point } | null>(null);
  const editing = useMemo<CanvasEditing>(
    () => ({
      onMove: (positions, isDrag) => editor.move(positions, isDrag),
      onConnect: (from, to) => editor.connect(from, to),
      onAddAfter: (stageKey, position) => editor.addAfter(stageKey, { position }),
      onAddAt: (position, screen) => {
        const [only] = services;
        const area = board.current?.getBoundingClientRect();
        if (only && services.length === 1) {
          editor.drop(only.id, position);
        } else if (area) {
          setPlace({ position, at: { x: screen.x - area.left, y: screen.y - area.top } });
        }
      },
      onRename: (stageKey, name) => editor.editStage(stageKey, (stage) => ({ ...stage, name })),
      onRemove: (stageKey) => {
        editor.remove([stageKey], []);
        offerUndo(editor, '1 stage deleted');
      },
      serviceOptions: (current) => serviceOptions(allServices, current, serviceNames),
      onChangeService: (stageKey, serviceId) =>
        editor.editStage(stageKey, (stage) => ({ ...stage, serviceId })),
      onShowIssues,
      onInsert: (connector) => editor.insert(connector),
      onDropService: (serviceId, position) => editor.drop(serviceId, position),
    }),
    [editor, services, allServices, serviceNames, onShowIssues],
  );
  return (
    <div
      ref={board}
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
      {graph.stages.length === 0 ? (
        <EmptyCanvas isReadOnly={isReadOnly} />
      ) : (
        !isReadOnly && (
          <div className="absolute top-3 left-3 z-10">
            <AddStageButton isFirst={false} />
          </div>
        )
      )}
      {place && !isReadOnly && (
        <AddStageHere
          at={place.at}
          services={services}
          onPick={(serviceId) => editor.drop(serviceId, place.position)}
          onClose={() => setPlace(null)}
        />
      )}
    </div>
  );
}

function EmptyCanvas({ isReadOnly }: { isReadOnly: boolean }) {
  const services = useProjectServices().data;
  const hasService = !services || services.some((service) => service.status === 'ACTIVE');
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <div className="max-w-md rounded-xl border-2 border-dashed border-line-medium bg-surface px-10 py-9 text-center">
        <MousePointerClick className="mx-auto mb-3 size-6 text-muted" aria-hidden />
        <h2 className="text-base">Start with the first request</h2>
        <p className="mt-1 text-muted">
          Then add the requests that may follow, each connected to the one before.
        </p>
        {!isReadOnly && !hasService && (
          <>
            <p className="mt-3">{NO_SERVICE_HINT}</p>
            <div className="pointer-events-auto mx-auto mt-4 w-fit">
              <AssignServiceButton />
            </div>
          </>
        )}
        {!isReadOnly && hasService && (
          <>
            {/* The rest of the card lets the pointer through to the canvas below it. */}
            <div className="pointer-events-auto mx-auto mt-4 w-fit">
              <AddStageButton isFirst />
            </div>
            <p className="mt-3 text-xs text-muted">
              You can also double-click the canvas, or drag a service onto it.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

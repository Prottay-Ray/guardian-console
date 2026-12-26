import { useMemo, useRef, useState } from 'react';
import {
  FlowCanvas,
  type CanvasEditing,
  type HealthMark,
  type IssueCounts,
  type Point,
  type Selection,
  type TryMark,
} from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { AddStageButton, AddStageHere } from './add-stage-menu';
import { useEditor, useEditorState } from './editor-context';
import { FirstStage } from './first-stage';
import { MoveButtons } from './move-buttons';
import { offerUndo } from './offer-undo';
import { useActiveServices, useProjectServices } from './project-services';
import { serviceOptions } from './service-options';
import { useRemoveSelection } from './use-remove-selection';

interface EditorCanvasProps {
  issues: ReadonlyMap<string, IssueCounts>;
  tries: ReadonlyMap<string, TryMark>;
  health: ReadonlyMap<string, HealthMark>;
  /** While the panel that tries the flow out is below it. */
  sharesSpace: boolean;
  onShowIssues: (stageKey: string) => void;
}

export function EditorCanvas({
  issues,
  tries,
  health,
  sharesSpace,
  onShowIssues,
}: EditorCanvasProps) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const selection = useEditorState((state) => state.selection);
  const focus = useEditorState((state) => state.canvasFocus);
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
      {/* Before the canvas, so that the keyboard gets here first. */}
      {graph.stages.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
          <FirstStage hint="You can also double-click the canvas, or drag a service onto it." />
        </div>
      ) : (
        <div className="absolute top-3 left-3 z-10">
          <AddStageButton isFirst={false} />
        </div>
      )}
      <FlowCanvas
        label="Flow canvas"
        graph={graph}
        serviceNames={serviceNames}
        issues={issues}
        tries={tries}
        health={health}
        selection={selection}
        onSelectionChange={(update: (previous: Selection) => Selection) =>
          editor.store.setState((state) => ({
            selection: update(state.selection),
            fieldRequest: null,
          }))
        }
        editing={editing}
        focus={focus}
        sharesSpace={sharesSpace}
      >
        {selection.stageKeys.length > 0 && <MoveButtons />}
      </FlowCanvas>
      {place && (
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

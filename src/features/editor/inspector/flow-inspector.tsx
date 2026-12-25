import { Switch } from '@/components/ui/switch';
import { useEditor, useEditorState } from '../editor-context';
import { FieldBlock } from './field-issues';

/** Settings of the whole flow, shown while nothing is selected. */
export function FlowInspector() {
  const editor = useEditor();
  const passesContext = useEditorState((state) => state.graph.contextPropagationEnabled);
  // An empty canvas is a beginning, not a mistake.
  const hasStages = useEditorState((state) => state.graph.stages.length > 0);
  const disabled = useEditorState((state) => state.isReadOnly);
  return (
    <div className="flex flex-col gap-5 px-4 pb-4">
      {hasStages && <p className="text-muted">Select a stage to change it.</p>}
      <FieldBlock stageKey={null} fields={['contextPropagationEnabled']}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <span id="passes-context" className="font-medium">
              Pass context between stages
            </span>
            <p className="text-xs text-muted">
              Later stages can use values from earlier ones, such as the booking ID. Looking up a
              run needs this too.
            </p>
          </div>
          <Switch
            aria-labelledby="passes-context"
            checked={passesContext}
            disabled={disabled}
            onCheckedChange={(on) =>
              editor.edit((graph) => ({ ...graph, contextPropagationEnabled: on }))
            }
          />
        </div>
      </FieldBlock>
      {hasStages && (
        <FieldBlock stageKey={null} fields={['connectors']}>
          {null}
        </FieldBlock>
      )}
    </div>
  );
}

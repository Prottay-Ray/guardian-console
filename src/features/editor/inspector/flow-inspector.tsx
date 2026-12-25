import { Switch } from '@/components/ui/switch';
import { useEditor, useEditorState } from '../editor-context';
import { FieldBlock } from './field-issues';

/** Settings of the whole flow, shown while nothing is selected. */
export function FlowInspector() {
  const editor = useEditor();
  const passesContext = useEditorState((state) => state.graph.contextPropagationEnabled);
  // An empty canvas is a beginning, not a mistake.
  const hasStages = useEditorState((state) => state.graph.stages.length > 0);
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
              Later stages can use values that a service kept earlier, such as the booking ID with{' '}
              <code className="font-mono">flowContext.put("bookingId", id)</code>. Looking up a run
              needs this too.
            </p>
          </div>
          <Switch
            aria-labelledby="passes-context"
            checked={passesContext}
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

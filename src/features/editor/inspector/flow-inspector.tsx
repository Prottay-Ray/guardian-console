import { Switch } from '@/components/ui/switch';
import { useEditor, useEditorState } from '../editor-context';
import { FieldBlock } from './field-issues';

/** Settings of the whole flow, shown while nothing is selected. */
export function FlowInspector() {
  const editor = useEditor();
  const passesContext = useEditorState((state) => state.graph.contextPropagationEnabled);
  const sharesRequests = useEditorState((state) => state.graph.sharesRequests);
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
      <FieldBlock stageKey={null} fields={['sharesRequests']}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <span id="shares-requests" className="font-medium">
              Share requests with other flows
            </span>
            <div className="flex flex-col gap-1 text-xs text-muted">
              <p>
                For a request that is a stage of two flows. The better way is a condition in the
                matcher that tells their requests apart, such as a field of the body. Then each flow
                decides alone.
              </p>
              <p>
                If nothing tells them apart: with this, another flow of this project can allow a
                request for which this flow has no run. Such a request is only as safe as the weaker
                one of the two flows.
              </p>
            </div>
          </div>
          <Switch
            aria-labelledby="shares-requests"
            checked={sharesRequests}
            onCheckedChange={(on) => editor.edit((graph) => ({ ...graph, sharesRequests: on }))}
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

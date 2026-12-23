import type { EnforcementMode } from '@/api/types';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { Switch } from '@/components/ui/switch';
import { MODE_EFFECTS, MODE_LABELS } from '@/features/flows';
import { useEditor, useEditorState } from '../editor-context';
import { FieldBlock } from './field-issues';

const MODES: readonly EnforcementMode[] = ['DISABLED', 'MONITOR', 'ENFORCE'];

/** Settings of the whole flow, shown while nothing is selected. */
export function FlowInspector() {
  const editor = useEditor();
  const mode = useEditorState((state) => state.graph.enforcementMode);
  const passesContext = useEditorState((state) => state.graph.contextPropagationEnabled);
  // An empty canvas is a beginning, not a mistake.
  const hasStages = useEditorState((state) => state.graph.stages.length > 0);
  const disabled = useEditorState((state) => state.isReadOnly);
  return (
    <div className="flex flex-col gap-5 px-4 pb-4">
      {hasStages && <p className="text-muted">Select a stage to change it.</p>}
      <FieldBlock stageKey={null} fields={['enforcementMode']}>
        <RadioGroup legend="Mode" disabled={disabled}>
          {MODES.map((it) => (
            <Radio
              key={it}
              name="mode"
              label={MODE_LABELS[it]}
              hint={MODE_EFFECTS[it]}
              checked={it === mode}
              onChange={() => editor.edit((graph) => ({ ...graph, enforcementMode: it }))}
            />
          ))}
        </RadioGroup>
      </FieldBlock>
      <FieldBlock stageKey={null} fields={['contextPropagationEnabled']}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <span id="passes-context" className="font-medium">
              Pass context between stages
            </span>
            <p className="text-xs text-muted">
              Later stages can use values from earlier ones, such as the booking ID.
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

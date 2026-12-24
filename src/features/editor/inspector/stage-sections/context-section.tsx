import { Forward } from 'lucide-react';
import type { ContextStoragePolicy, Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { DurationInput } from '@/components/ui/duration-input';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/segmented';
import {
  hasStorageSettings,
  STORAGE_LABELS,
  topologyOf,
  withIdentifier,
  withoutStorage,
  withStorage,
} from '@/features/flow-graph';
import { offerUndo } from '../../offer-undo';
import { ExpressionField } from '../expression-field';
import { FieldBlock } from '../field-issues';
import { GroupsForm, groupsFit } from '../groups-form';
import { WhitelistField } from '../whitelist-field';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

export function ContextSection({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const { stageKey, contextStoragePolicy: storage } = stage;
  const index = stage.identifier?.indexParams ?? null;
  if (topologyOf(graph).roleOf(stageKey) === 'end') {
    return (
      <Section
        icon={Forward}
        title="Carry context forward"
        hint="The run ends here, so nothing is kept. Add a next stage to carry context to it."
      >
        <FieldBlock
          stageKey={stageKey}
          fields={['contextStoragePolicy', 'ttlMs', 'contextWhitelist', 'identifier.indexParams']}
        >
          {hasStorageSettings(stage) && (
            <Notice
              tone="warning"
              action={
                <Button
                  size="sm"
                  disabled={disabled}
                  onClick={() => edit((it) => withoutStorage(graph, it))}
                >
                  Clear storage settings
                </Button>
              }
            >
              This stage still has storage settings from before. Clear them, or connect it to a next
              stage.
            </Notice>
          )}
        </FieldBlock>
      </Section>
    );
  }
  const changeStorage = (policy: ContextStoragePolicy) => {
    edit((it) => withStorage(graph, it, policy));
    if (policy === 'CLIENT' && index !== null) {
      offerUndo(editor, 'The index was removed, because a run in a cookie cannot be looked up');
    }
  };
  const changeIndex = (indexParams: string | null) =>
    edit((it) => withIdentifier(graph, it, { indexParams }), 'indexParams');
  return (
    <Section
      icon={Forward}
      title="Carry context forward"
      hint="What does the next stage get, and for how long?"
    >
      <FieldBlock stageKey={stageKey} fields={['contextStoragePolicy']}>
        <span className="font-medium">Keep it in</span>
        <Segmented
          label="Keep context in"
          value={storage}
          disabled={disabled}
          options={[
            { value: 'CLIENT', label: STORAGE_LABELS.CLIENT },
            { value: 'SERVER', label: STORAGE_LABELS.SERVER },
          ]}
          onChange={changeStorage}
        />
        <p className="text-xs text-muted">
          {storage === 'SERVER'
            ? 'Stays in your systems, and later stages can look up the run.'
            : 'The browser carries it, so nothing has to be stored.'}
        </p>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['ttlMs']}>
        <Field
          label="Keep it for"
          hint="The run expires if the next stage does not follow in time."
        >
          {(control) => (
            <DurationInput
              {...control}
              label="Keep it for"
              value={stage.ttlMs}
              placeholder="For example 15"
              disabled={disabled}
              onChange={(ttlMs) => edit((it) => ({ ...it, ttlMs }), 'ttlMs')}
            />
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['contextWhitelist']}>
        <WhitelistField
          value={stage.contextWhitelist}
          disabled={disabled}
          onChange={(contextWhitelist) =>
            edit((it) => ({ ...it, contextWhitelist }), 'contextWhitelist')
          }
        />
      </FieldBlock>
      {(storage === 'SERVER' || index !== null) && (
        <ExpressionField
          kind="indexParams"
          stageKey={stageKey}
          field="identifier.indexParams"
          label="Make the run findable by"
          hint="Later stages can look up the run with these values."
          value={index}
          onChange={changeIndex}
          fitsForm={(source) => groupsFit(source, 'context')}
          example={'{"booking": [context.bookingId]}'}
        >
          <GroupsForm value={index} onChange={changeIndex} disabled={disabled} variable="context" />
        </ExpressionField>
      )}
    </Section>
  );
}

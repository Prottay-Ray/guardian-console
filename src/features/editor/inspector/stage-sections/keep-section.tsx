import { Archive } from 'lucide-react';
import type { ContextStoragePolicy, Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { DurationInput } from '@/components/ui/duration-input';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import {
  hasStorageSettings,
  STORAGE_HINTS,
  STORAGE_LABELS,
  topologyOf,
  withIdentifier,
  withoutStorage,
  withStorage,
} from '@/features/flow-graph';
import { offerUndo } from '../../offer-undo';
import { ExpressionField } from '../expression-field';
import { CountingNote } from '../counting-note';
import { FieldBlock } from '../field-issues';
import { GroupsForm, groupsFit } from '../groups-form';
import { WhitelistField } from '../whitelist-field';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

const STORAGES = ['CLIENT', 'SERVER'] as const;

export function KeepSection({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const { stageKey, contextStoragePolicy: storage } = stage;
  const index = stage.identifier?.indexParams ?? null;
  if (topologyOf(graph).roleOf(stageKey) === 'end') {
    return (
      <Section icon={Archive} title="Keep the run" hint="The run ends here, so nothing is kept.">
        <CountingNote stage={stage} />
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
      icon={Archive}
      title="Keep the run"
      hint="Where is the run until the next stage, and for how long?"
    >
      <FieldBlock stageKey={stageKey} fields={['contextStoragePolicy']}>
        <RadioGroup legend="Keep it in" disabled={disabled}>
          {STORAGES.map((policy) => (
            <Radio
              key={policy}
              name={`storage-${stageKey}`}
              label={STORAGE_LABELS[policy]}
              hint={STORAGE_HINTS[policy]}
              checked={policy === storage}
              onChange={() => changeStorage(policy)}
            />
          ))}
        </RadioGroup>
      </FieldBlock>
      <CountingNote stage={stage} />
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

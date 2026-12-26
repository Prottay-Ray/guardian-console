import { Archive } from 'lucide-react';
import type { StoragePolicy, Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { DurationInput } from '@/components/ui/duration-input';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import {
  CLIENT_SIDE_AFTER_LOOKUP_HINT,
  hasStorageSettings,
  LIMITS,
  looksUpRun,
  parseGroups,
  SERVER_SIDE_AT_START_HINT,
  STORAGE_HINTS,
  STORAGE_LABELS,
  suggestedPolicy,
  topologyOf,
  withIdentifier,
  withoutStorage,
  withStorage,
} from '@/features/flow-graph';
import { offerUndo } from '../../offer-undo';
import { ExpressionField } from '../expression-field';
import { CountingNote } from '../counting-note';
import { FieldBlock } from '../field-issues';
import { GroupsForm } from '../groups-form';
import { WhitelistField } from '../whitelist-field';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

const STORAGES = ['CLIENT', 'SERVER'] as const;

export function KeepSection({ stage }: { stage: Stage }) {
  const { editor, graph, edit } = useStageEditing(stage);
  const { stageKey, storagePolicy: storage } = stage;
  const index = stage.identifier?.indexParams ?? null;
  if (topologyOf(graph).roleOf(stageKey) === 'end') {
    return (
      <Section icon={Archive} title="Keep the run" hint="The run ends here, so nothing is kept.">
        <CountingNote stage={stage} />
        <FieldBlock
          stageKey={stageKey}
          fields={['storagePolicy', 'ttlMs', 'contextWhitelist', 'identifier.indexParams']}
        >
          {hasStorageSettings(stage) && (
            <Notice
              tone="warning"
              action={
                <Button size="sm" onClick={() => edit((it) => withoutStorage(graph, it))}>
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
  const isFirst = suggestedPolicy(graph, stageKey) === 'INITIALIZE';
  // A flow from before can still be client-side. That stays visible, with the problem below it.
  const isClientSideRefused = looksUpRun(stage) && storage !== 'CLIENT';
  const hintFor = (policy: StoragePolicy) => {
    if (policy === 'CLIENT' && isClientSideRefused) {
      return CLIENT_SIDE_AFTER_LOOKUP_HINT;
    }
    return policy === 'SERVER' && isFirst
      ? `${STORAGE_HINTS.SERVER} ${SERVER_SIDE_AT_START_HINT}`
      : STORAGE_HINTS[policy];
  };
  const changeStorage = (policy: StoragePolicy) => {
    const next = withStorage(graph, stage, policy);
    const lost = [
      index !== null && 'it cannot be looked up any more',
      next.ttlMs !== stage.ttlMs && 'it is kept for 24 hours at most',
    ].filter((it) => it !== false);
    edit((it) => withStorage(graph, it, policy));
    if (lost.length > 0) {
      offerUndo(editor, `The run is kept client-side now, so ${lost.join(' and ')}`);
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
      <FieldBlock stageKey={stageKey} fields={['storagePolicy']}>
        <RadioGroup legend="Where to keep it">
          {STORAGES.map((policy) => (
            <Radio
              key={policy}
              name={`storage-${stageKey}`}
              label={STORAGE_LABELS[policy]}
              hint={hintFor(policy)}
              checked={policy === storage}
              disabled={policy === 'CLIENT' && isClientSideRefused}
              onChange={() => changeStorage(policy)}
            />
          ))}
        </RadioGroup>
      </FieldBlock>
      <CountingNote stage={stage} />
      <FieldBlock stageKey={stageKey} fields={['ttlMs']}>
        <Field
          label="Keep it for"
          hint={
            storage === 'CLIENT'
              ? 'The run expires if the next stage does not follow in time. Client-side, that is at most 24 hours, so that an old or stolen state ends for certain. Server-side, it can be up to 30 days.'
              : 'The run expires if the next stage does not follow in time. At most 30 days, because every run ends 30 days after it started.'
          }
        >
          {(control) => (
            <DurationInput
              {...control}
              label="Keep it for"
              value={stage.ttlMs}
              max={storage === 'CLIENT' ? LIMITS.clientSideTtlMs : LIMITS.runMs}
              placeholder="For example 15"
              onChange={(ttlMs) => edit((it) => ({ ...it, ttlMs }), 'ttlMs')}
            />
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['contextWhitelist']}>
        <WhitelistField
          value={stage.contextWhitelist}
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
          hint={
            <>
              Later stages can look up the run with these values. Use a value that is new for every
              run and hard to guess, such as a payment ID. When two runs have the same one, neither
              is found. The service keeps the value in the context, for example with{' '}
              <code className="font-mono">flowContext.put("paymentId", id)</code>.
            </>
          }
          value={index}
          onChange={changeIndex}
          fitsForm={(source) => parseGroups(source) !== null}
          example={'{"payment": [context.paymentId]}'}
        >
          <GroupsForm value={index} onChange={changeIndex} variable="context" />
        </ExpressionField>
      )}
    </Section>
  );
}

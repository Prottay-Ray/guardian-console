import { ListChecks } from 'lucide-react';
import type { Stage } from '@/api/types';
import { DurationInput } from '@/components/ui/duration-input';
import { Field } from '@/components/ui/field';
import { LIMITS, topologyOf, validatorOf, withValidator } from '@/features/flow-graph';
import { FieldBlock } from '../field-issues';
import { RequestCheck, ResponseCheckField } from './check-fields';
import { Repetition } from './repetition';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

export function CheckSection({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const { stageKey } = stage;
  const role = topologyOf(graph).roleOf(stageKey);
  const validator = validatorOf(stage);
  const isStart = role === 'start';
  const hasDelays = validator.delayMinMs > 0 || validator.delayMaxMs !== null;
  return (
    <Section icon={ListChecks} title="Check it" hint="Is the request allowed now?">
      {isStart && !hasDelays ? (
        <p className="text-xs text-muted">
          Time limits count from the previous stage, so the first stage has none.
        </p>
      ) : (
        <>
          <FieldBlock stageKey={stageKey} fields={['validator.delayMinMs']}>
            <Field label="Earliest after the previous stage">
              {(control) => (
                <DurationInput
                  {...control}
                  label="Earliest"
                  value={validator.delayMinMs === 0 ? null : validator.delayMinMs}
                  placeholder="At once"
                  disabled={disabled}
                  onChange={(ms) =>
                    edit((it) => withValidator(it, { delayMinMs: ms ?? 0 }), 'delayMinMs')
                  }
                />
              )}
            </Field>
          </FieldBlock>
          <FieldBlock stageKey={stageKey} fields={['validator.delayMaxMs']}>
            <Field label="Latest after the previous stage">
              {(control) => (
                <DurationInput
                  {...control}
                  label="Latest"
                  value={validator.delayMaxMs}
                  max={LIMITS.runMs}
                  placeholder="No limit"
                  disabled={disabled}
                  onChange={(ms) =>
                    edit((it) => withValidator(it, { delayMaxMs: ms }), 'delayMaxMs')
                  }
                />
              )}
            </Field>
          </FieldBlock>
        </>
      )}
      <Repetition key={stageKey} stage={stage} canRepeat={role === 'middle'} />
      <RequestCheck
        stageKey={stageKey}
        value={validator.requestValidator}
        disabled={disabled}
        onChange={(requestValidator) =>
          editor.editStage(
            stageKey,
            (it) => withValidator(it, { requestValidator }),
            'requestValidator',
          )
        }
      />
      <ResponseCheckField
        stageKey={stageKey}
        value={validator.responseValidator}
        disabled={disabled}
        onChange={(responseValidator) =>
          editor.editStage(
            stageKey,
            (it) => withValidator(it, { responseValidator }),
            'responseValidator',
          )
        }
      />
    </Section>
  );
}

import { ListChecks } from 'lucide-react';
import type { FlowGraph, Stage } from '@/api/types';
import { DurationInput } from '@/components/ui/duration-input';
import { Field } from '@/components/ui/field';
import {
  LIMITS,
  nameOf,
  stagesBefore,
  suggestedPolicy,
  topologyOf,
  validatorOf,
  withValidator,
} from '@/features/flow-graph';
import { formatDuration } from '@/lib/format';
import { FieldBlock } from '../field-issues';
import { RequestCheck, ResponseCheckField } from './check-fields';
import { Repetition } from './repetition';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

export function CheckSection({ stage }: { stage: Stage }) {
  const { editor, graph, edit } = useStageEditing(stage);
  const { stageKey } = stage;
  const role = topologyOf(graph).roleOf(stageKey);
  const validator = validatorOf(stage);
  // Also before another stage is connected to it.
  const isFirst = suggestedPolicy(graph, stageKey) === 'INITIALIZE';
  const hasDelays = validator.delayMinMs > 0 || validator.delayMaxMs !== null;
  return (
    <Section icon={ListChecks} title="Check it" hint="Is the request allowed now?">
      {isFirst && !hasDelays ? (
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
                  onChange={(ms) =>
                    edit((it) => withValidator(it, { delayMinMs: ms ?? 0 }), 'delayMinMs')
                  }
                />
              )}
            </Field>
          </FieldBlock>
          <FieldBlock stageKey={stageKey} fields={['validator.delayMaxMs']}>
            <Field
              label="Latest after the previous stage"
              hint={validator.delayMaxMs === null && whileTheRunIsKept(graph, stageKey)}
            >
              {(control) => (
                <DurationInput
                  {...control}
                  label="Latest"
                  value={validator.delayMaxMs}
                  max={LIMITS.runMs}
                  placeholder="Not set"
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
        stage={stage}
        canBeOfRun={(role === 'middle' || role === 'end') && graph.contextPropagationEnabled}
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

/** Without a time of its own, a stage still has the one for which the stage before keeps the run. */
function whileTheRunIsKept(graph: FlowGraph, stageKey: string): string | null {
  const limits = stagesBefore(graph, stageKey).flatMap((it) =>
    it.ttlMs === null ? [] : { name: nameOf(it), time: formatDuration(it.ttlMs) },
  );
  const [first, ...others] = limits;
  if (!first) {
    return null;
  }
  return others.length === 0
    ? `Now it is ${first.time}, because ${first.name} keeps the run that long.`
    : `As long as the stage before keeps the run: ${limits.map((it) => `${it.time} after ${it.name}`).join(', ')}.`;
}

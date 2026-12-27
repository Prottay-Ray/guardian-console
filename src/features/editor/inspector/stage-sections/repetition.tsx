import { useState } from 'react';
import type { Stage } from '@/api/types';
import { Field } from '@/components/ui/field';
import { NumberInput } from '@/components/ui/number-input';
import { SwitchField } from '@/components/ui/switch';
import { repetitionOf, setRepetition, topologyOf } from '@/features/flow-graph';
import { FieldBlock } from '../field-issues';
import { useStageEditing } from './use-stage-editing';

export function Repetition({ stage, canRepeat }: { stage: Stage; canRepeat: boolean }) {
  const { editor, graph } = useStageEditing(stage);
  const { stageKey } = stage;
  const repeats = topologyOf(graph).repeats(stageKey);
  const { min, max } = repetitionOf(stage);
  const change = (next: { min: number; max: number | null } | null, key?: string) =>
    editor.edit((current) => setRepetition(current, stageKey, next), {
      key: key && `${stageKey} ${key}`,
    });
  return (
    <FieldBlock stageKey={stageKey} fields={['validator.repeatMin', 'validator.repeatMax']}>
      <SwitchField
        label="Can repeat"
        hint={
          canRepeat || repeats
            ? 'The same request may come several times in a row.'
            : 'Only a stage between two others can repeat.'
        }
        checked={repeats}
        disabled={!canRepeat && !repeats}
        onCheckedChange={(on) => change(on ? { min: 1, max: 3 } : null)}
      />
      {repeats && (
        <div className="grid animate-appear grid-cols-2 gap-2">
          <Field label="At least" className="min-w-0">
            {(control) => (
              <CountInput
                {...control}
                value={min}
                placeholder="1"
                onChange={(next) => change({ min: next ?? 1, max }, 'repeatMin')}
              />
            )}
          </Field>
          <div data-field="validator.repeatMax" className="min-w-0">
            <Field label="At most">
              {(control) => (
                <CountInput
                  {...control}
                  value={max}
                  placeholder="No limit"
                  onChange={(next) => change({ min, max: next }, 'repeatMax')}
                />
              )}
            </Field>
          </div>
        </div>
      )}
    </FieldBlock>
  );
}

interface CountInputProps {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** What an empty field means. */
  placeholder: string;
}

/** Stores what is typed, also a number that makes no sense, because the server says so then. */
function CountInput({ value, onChange, ...props }: CountInputProps) {
  const [typed, setTyped] = useState<{ text: string; stored: number | null } | null>(null);
  const stored = value === null ? '' : String(value);
  return (
    <NumberInput
      {...props}
      min={1}
      step={1}
      inputMode="numeric"
      // A number that changed elsewhere, for example through undo, replaces what was typed.
      value={typed?.stored === value ? typed.text : stored}
      onBlur={() => setTyped(null)}
      onChange={(text) => {
        const next = text === '' ? null : Math.trunc(Number(text));
        onChange(next);
        setTyped({ text, stored: next });
      }}
    />
  );
}

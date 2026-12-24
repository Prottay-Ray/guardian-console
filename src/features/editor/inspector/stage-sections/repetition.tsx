import { useState } from 'react';
import type { Stage } from '@/api/types';
import { Field } from '@/components/ui/field';
import { NumberInput } from '@/components/ui/number-input';
import { Switch } from '@/components/ui/switch';
import { repetitionOf, setRepetition, topologyOf } from '@/features/flow-graph';
import { FieldBlock } from '../field-issues';
import { useStageEditing } from './use-stage-editing';

export function Repetition({ stage, canRepeat }: { stage: Stage; canRepeat: boolean }) {
  const { editor, graph, disabled } = useStageEditing(stage);
  const { stageKey } = stage;
  const repeats = topologyOf(graph).repeats(stageKey);
  const { min, max } = repetitionOf(stage);
  const change = (next: { min: number; max: number | null } | null, key?: string) =>
    editor.edit((current) => setRepetition(current, stageKey, next), {
      key: key && `${stageKey} ${key}`,
    });
  const label = `repeat-${stageKey}`;
  return (
    <FieldBlock stageKey={stageKey} fields={['validator.repeatMin', 'validator.repeatMax']}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <span id={label} className="font-medium">
            Can repeat
          </span>
          <p className="text-xs text-muted">
            {canRepeat || repeats
              ? 'The same request may come several times in a row.'
              : 'Only a stage between two others can repeat.'}
          </p>
        </div>
        <Switch
          aria-labelledby={label}
          checked={repeats}
          disabled={disabled || (!canRepeat && !repeats)}
          onCheckedChange={(on) => change(on ? { min: 1, max: 3 } : null)}
        />
      </div>
      {repeats && (
        <div className="grid animate-appear grid-cols-2 gap-2">
          <Field label="At least" className="min-w-0">
            {(control) => (
              <CountInput
                {...control}
                value={min}
                disabled={disabled}
                onChange={(next) => next !== null && change({ min: next, max }, 'repeatMin')}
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
                  disabled={disabled}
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
  placeholder?: string;
  disabled: boolean;
}

/** Shows what is typed, and goes back to the stored number when the text is left unusable. */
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
        const isUsable = next === null ? props.placeholder !== undefined : next >= 1;
        setTyped({ text, stored: isUsable ? next : value });
        if (isUsable) {
          onChange(next);
        }
      }}
    />
  );
}

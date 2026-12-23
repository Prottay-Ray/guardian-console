import {
  parseComparisons,
  parseResponseCheck,
  writeComparisons,
  writeResponseCheck,
  type ResponseCheck,
} from '@/features/flow-graph';
import { ComparisonsForm, comparisonsFit } from '../comparisons-form';
import { ExpressionField } from '../expression-field';

interface CheckFieldProps {
  stageKey: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
}

export function RequestCheck({ stageKey, value, onChange, disabled }: CheckFieldProps) {
  return (
    <ExpressionField
      kind="requestValidator"
      stageKey={stageKey}
      field="validator.requestValidator"
      label="Request check"
      hint="All conditions must be true before the request is handled."
      value={value}
      onChange={onChange}
      fitsForm={(source) => comparisonsFit(parseComparisons(source), 'requestValidator')}
      example="request.body.amount == context.amount"
    >
      <ComparisonsForm
        kind="requestValidator"
        comparisons={parseComparisons(value ?? '') ?? []}
        onChange={(comparisons) => onChange(writeComparisons(comparisons) || null)}
        disabled={disabled}
      />
    </ExpressionField>
  );
}

const NO_CHECK: ResponseCheck = { requiresSuccess: false, comparisons: [] };

export function ResponseCheckField({ stageKey, value, onChange, disabled }: CheckFieldProps) {
  const check = parseResponseCheck(value ?? '') ?? NO_CHECK;
  const update = (changes: Partial<ResponseCheck>) =>
    onChange(writeResponseCheck({ ...check, ...changes }) || null);
  return (
    <ExpressionField
      kind="responseValidator"
      stageKey={stageKey}
      field="validator.responseValidator"
      label="Response check"
      hint="The run only moves on when this is true. It cannot undo what the service has done."
      value={value}
      onChange={onChange}
      fitsForm={(source) =>
        comparisonsFit(parseResponseCheck(source)?.comparisons ?? null, 'responseValidator')
      }
      example='response.body.status == "CONFIRMED"'
    >
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={check.requiresSuccess}
          disabled={disabled}
          onChange={(event) => update({ requiresSuccess: event.target.checked })}
          className="size-4 accent-accent"
        />
        The status is 2xx
      </label>
      <ComparisonsForm
        kind="responseValidator"
        comparisons={check.comparisons}
        onChange={(comparisons) => update({ comparisons })}
        disabled={disabled}
      />
    </ExpressionField>
  );
}

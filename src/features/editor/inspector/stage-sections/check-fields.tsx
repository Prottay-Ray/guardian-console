import { Checkbox } from '@/components/ui/choice';
import {
  parseComparisons,
  parseResponseCheck,
  writeComparisons,
  writeResponseCheck,
  type ResponseCheck,
} from '@/features/flow-graph';
import { ComparisonsForm } from '../comparisons-form';
import { ExpressionField } from '../expression-field';

interface CheckFieldProps {
  stageKey: string;
  value: string | null;
  onChange: (value: string | null) => void;
}

export function RequestCheck({ stageKey, value, onChange }: CheckFieldProps) {
  return (
    <ExpressionField
      kind="requestValidator"
      stageKey={stageKey}
      field="validator.requestValidator"
      label="Request check"
      hint="All conditions must be true before the request is handled."
      value={value}
      onChange={onChange}
      fitsForm={(source) => parseComparisons(source) !== null}
      example="request.body.amount == context.amount"
    >
      <ComparisonsForm
        kind="requestValidator"
        comparisons={parseComparisons(value ?? '') ?? []}
        onChange={(comparisons) => onChange(writeComparisons(comparisons) || null)}
        emptyText="Every request passes."
      />
    </ExpressionField>
  );
}

/** What the SDK does as long as the box for the status is empty. */
function whatCountsWithoutIt({ requiresSuccess, comparisons }: ResponseCheck): string | null {
  if (requiresSuccess) {
    return null;
  }
  return comparisons.length === 0
    ? 'Without a check, every status below 400 counts.'
    : 'Now only the conditions decide, so an error status can count too.';
}

const NO_CHECK: ResponseCheck = { requiresSuccess: false, comparisons: [] };

export function ResponseCheckField({ stageKey, value, onChange }: CheckFieldProps) {
  const check = parseResponseCheck(value ?? '') ?? NO_CHECK;
  const update = (changes: Partial<ResponseCheck>) =>
    onChange(writeResponseCheck({ ...check, ...changes }) || null);
  return (
    <ExpressionField
      kind="responseValidator"
      stageKey={stageKey}
      field="validator.responseValidator"
      label="Response check"
      hint="The stage only counts when this is true. It cannot undo what the service has done."
      value={value}
      onChange={onChange}
      fitsForm={(source) => parseResponseCheck(source) !== null}
      example='response.body.status == "CONFIRMED"'
    >
      <Checkbox
        label="The status is from 200 to 299"
        hint={whatCountsWithoutIt(check)}
        checked={check.requiresSuccess}
        onChange={(event) => update({ requiresSuccess: event.target.checked })}
      />
      <ComparisonsForm
        kind="responseValidator"
        comparisons={check.comparisons}
        onChange={(comparisons) => update({ comparisons })}
      />
    </ExpressionField>
  );
}

import type { Stage } from '@/api/types';
import { Checkbox } from '@/components/ui/choice';
import {
  changingParts,
  parseComparisons,
  parseResponseCheck,
  uncheckedParts,
  validatorOf,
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

interface RequestCheckProps {
  stage: Stage;
  /** Whether an earlier stage can have kept what this request is about. */
  canBeOfRun: boolean;
  onChange: (value: string | null) => void;
}

export function RequestCheck({ stage, canBeOfRun, onChange }: RequestCheckProps) {
  const { stageKey } = stage;
  const value = validatorOf(stage).requestValidator;
  const unchecked = canBeOfRun ? uncheckedParts(stage) : [];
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
        parts={changingParts(stage)}
        unchecked={unchecked}
      />
      {unchecked.length > 0 && (
        <p className="text-xs text-muted">
          Nothing checks that {unchecked.map((it) => it.upTo).join(' and ')} belongs to this run, so
          a request with another ID passes too. Compare it with a value of the context.
        </p>
      )}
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
        onChange={(comparisons) => {
          // A condition takes away that only a status below 400 counts, which nobody would notice.
          const isFirst = check.comparisons.length === 0 && comparisons.length > 0;
          update({ comparisons, ...(isFirst && { requiresSuccess: true }) });
        }}
      />
    </ExpressionField>
  );
}

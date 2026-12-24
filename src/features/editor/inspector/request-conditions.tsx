import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import {
  conditionProblem,
  needsValue,
  REQUEST_PART_LABELS,
  REQUEST_PARTS,
  REQUEST_TEST_LABELS,
  REQUEST_TESTS,
  type RequestCondition,
} from '@/features/flow-graph';
import { useFormRows, type FormRow } from './use-form-rows';

const NEW_CONDITION: RequestCondition = { part: 'query', name: '', test: 'equals', value: '' };

const PART_OPTIONS = REQUEST_PARTS.map((part) => ({
  value: part,
  label: REQUEST_PART_LABELS[part],
}));

const TEST_OPTIONS = REQUEST_TESTS.map((test) => ({
  value: test,
  label: REQUEST_TEST_LABELS[test],
}));

const NAME_EXAMPLES = {
  query: 'type',
  header: 'x-channel',
  cookie: 'session',
  body: 'payment.type',
} as const;

const NAME_PROBLEMS = {
  query: 'Enter the name of the parameter.',
  header: 'Enter the name of the header.',
  cookie: 'Enter the name of the cookie.',
  body: 'Enter a field, with dots for one inside another, such as payment.type.',
} as const;

interface RequestConditionsProps {
  conditions: readonly RequestCondition[];
  onChange: (conditions: RequestCondition[]) => void;
  disabled: boolean;
}

/** What else a request must have, for requests that share a method and path. */
export function RequestConditions({ conditions, onChange, disabled }: RequestConditionsProps) {
  const { rows, add, change, remove } = useFormRows<RequestCondition>({
    stored: conditions,
    isComplete: (condition) => conditionProblem(condition) === null,
    write: (complete) => JSON.stringify(complete),
    onChange,
  });
  return (
    <div className="flex flex-col gap-2">
      <div>
        <h5 className="font-medium">Conditions</h5>
        <p className="text-xs text-muted">
          {rows.length > 1
            ? 'All of them must be true.'
            : 'For requests that share a method and path.'}
        </p>
      </div>
      {rows.map((row, index) => (
        <ConditionRow
          key={row.id}
          row={row}
          label={`Condition ${index + 1}`}
          disabled={disabled}
          onChange={(condition) => change(row.id, condition)}
          onRemove={() => remove(row.id)}
        />
      ))}
      <Button
        size="sm"
        className="self-start"
        disabled={disabled}
        onClick={() => add(NEW_CONDITION)}
      >
        <Plus aria-hidden /> Add a condition
      </Button>
    </div>
  );
}

interface ConditionRowProps {
  row: FormRow<RequestCondition>;
  label: string;
  disabled: boolean;
  onChange: (condition: RequestCondition) => void;
  onRemove: () => void;
}

function ConditionRow({
  row: { draft, stored },
  label,
  disabled,
  onChange,
  onRemove,
}: ConditionRowProps) {
  const { part, name, test, value } = draft;
  const problem = problemText(draft);
  return (
    <div role="group" aria-label={label} className="rounded-md bg-hover p-2">
      <div className="flex gap-1.5">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
          <Select
            aria-label={`${label}, part of the request`}
            value={part}
            options={PART_OPTIONS}
            disabled={disabled}
            onChange={(next) => onChange({ ...draft, part: next, name: '' })}
          />
          <Input
            aria-label={`${label}, name`}
            value={name}
            disabled={disabled}
            placeholder={NAME_EXAMPLES[part]}
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-xs"
            onChange={(event) => onChange({ ...draft, name: event.target.value.trim() })}
          />
          <Select
            aria-label={`${label}, comparison`}
            value={test}
            options={TEST_OPTIONS}
            disabled={disabled}
            onChange={(next) => onChange({ ...draft, test: next })}
          />
          {needsValue(test) && (
            <Input
              aria-label={`${label}, value`}
              value={value}
              disabled={disabled}
              placeholder={test === 'matches' ? '[0-9]+' : 'card'}
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-xs"
              onChange={(event) => onChange({ ...draft, value: event.target.value })}
            />
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={`Remove ${label.toLowerCase()}`}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </div>
      {problem ? (
        <p className="mt-1.5 text-xs break-words text-warning">
          {problem}{' '}
          {stored && conditionProblem(draft) !== null
            ? 'Until then the last complete version stays in use.'
            : 'Until then this is not used.'}
        </p>
      ) : (
        part === 'body' &&
        needsValue(test) &&
        test !== 'matches' && (
          <p className="mt-1.5 text-xs text-muted">Put a number in quotes to compare it as text.</p>
        )
      )}
    </div>
  );
}

function problemText(condition: RequestCondition): string | null {
  switch (conditionProblem(condition)) {
    case 'name':
      return NAME_PROBLEMS[condition.part];
    case 'value':
      return 'Enter a value.';
    case 'pattern':
      return 'This is not a pattern Guardian can read.';
    case null:
      return null;
  }
}

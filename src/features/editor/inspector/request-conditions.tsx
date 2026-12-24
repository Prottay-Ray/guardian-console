import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import {
  conditionProblem,
  needsValue,
  pathVariables,
  REQUEST_PART_LABELS,
  REQUEST_PARTS,
  REQUEST_TEST_LABELS,
  testsFor,
  type RequestCondition,
} from '@/features/flow-graph';
import { useFormRows, type FormRow } from './use-form-rows';

const NEW_CONDITION: RequestCondition = { part: 'query', name: '', test: 'equals', value: '' };

const PART_OPTIONS = REQUEST_PARTS.map((part) => ({
  value: part,
  label: REQUEST_PART_LABELS[part],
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
  path: 'Choose a variable of the path.',
} as const;

interface RequestConditionsProps {
  conditions: readonly RequestCondition[];
  path: string;
  onChange: (conditions: RequestCondition[]) => void;
  disabled: boolean;
}

/** What else a request must have, for requests that share a method and path. */
export function RequestConditions(props: RequestConditionsProps) {
  const { conditions, path, onChange, disabled } = props;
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
          variables={pathVariables(path)}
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
  variables: readonly string[];
  disabled: boolean;
  onChange: (condition: RequestCondition) => void;
  onRemove: () => void;
}

function ConditionRow({
  row: { draft, stored },
  label,
  variables,
  disabled,
  onChange,
  onRemove,
}: ConditionRowProps) {
  const { part, name, test, value } = draft;
  const problem = problemText(draft, variables.length);
  const changePart = (next: RequestCondition['part']) =>
    onChange({
      ...draft,
      part: next,
      name: next === 'path' ? '1' : '',
      test: testsFor(next).includes(test) ? test : 'equals',
    });
  return (
    <div role="group" aria-label={label} className="rounded-md bg-hover p-2">
      <div className="flex gap-1.5">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
          <Select
            aria-label={`${label}, part of the request`}
            value={part}
            options={PART_OPTIONS}
            disabled={disabled}
            onChange={changePart}
          />
          {part === 'path' ? (
            <Select
              aria-label={`${label}, variable`}
              value={name}
              options={variables.map((text, index) => ({
                value: String(index + 1),
                label: `${index + 1}. ${text}`,
              }))}
              placeholder="Not in the path"
              disabled={disabled}
              onChange={(next) => onChange({ ...draft, name: next })}
            />
          ) : (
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
          )}
          <Select
            aria-label={`${label}, comparison`}
            value={test}
            options={testsFor(part).map((it) => ({ value: it, label: REQUEST_TEST_LABELS[it] }))}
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

function problemText(condition: RequestCondition, variableCount: number): string | null {
  const { part, name } = condition;
  if (part === 'path' && Number(name) > variableCount) {
    return variableCount === 0
      ? 'Write {} in the path for the part that changes.'
      : `The path has no variable ${name}.`;
  }
  switch (conditionProblem(condition)) {
    case 'name':
      return NAME_PROBLEMS[part];
    case 'value':
      return part === 'path' && condition.value !== ''
        ? 'A path variable cannot contain a slash.'
        : 'Enter a value.';
    case 'pattern':
      return 'This is not a pattern Guardian can read.';
    case null:
      return null;
  }
}

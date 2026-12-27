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
  type ConditionProblem,
  type RequestCondition,
} from '@/features/flow-graph';
import { ROW_STYLES, UnfinishedText } from './unfinished-row';
import { useFormRows } from './use-form-rows';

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
}

/** What else a request must have, for requests that share a method and path. */
export function RequestConditions({ conditions, onChange }: RequestConditionsProps) {
  const { form, rows, add, change, remove } = useFormRows<RequestCondition>({
    stored: conditions,
    write: (all) => JSON.stringify(all),
    onChange,
  });
  return (
    <div ref={form} className="flex flex-col gap-2">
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
          condition={row.value}
          id={row.id}
          label={`Condition ${index + 1}`}
          onChange={(condition) => change(row.id, condition)}
          onRemove={() => remove(row.id)}
        />
      ))}
      <Button size="sm" className="self-start" onClick={() => add(NEW_CONDITION)}>
        <Plus aria-hidden /> Add a condition
      </Button>
    </div>
  );
}

interface ConditionRowProps {
  condition: RequestCondition;
  id: number;
  label: string;
  onChange: (condition: RequestCondition) => void;
  onRemove: () => void;
}

function ConditionRow({ condition, id, label, onChange, onRemove }: ConditionRowProps) {
  const { part, name, test, value } = condition;
  const problem = conditionProblem(condition);
  return (
    <div role="group" data-row={id} aria-label={label} className={ROW_STYLES}>
      <div className="flex gap-1.5">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
          <Select
            aria-label={`${label}, part of the request`}
            value={part}
            options={PART_OPTIONS}
            onChange={(next) => onChange({ ...condition, part: next, name: '' })}
          />
          <Input
            aria-label={`${label}, name`}
            aria-invalid={problem === 'name' || undefined}
            value={name}
            placeholder={NAME_EXAMPLES[part]}
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-xs"
            onChange={(event) => onChange({ ...condition, name: event.target.value.trim() })}
          />
          <Select
            aria-label={`${label}, comparison`}
            value={test}
            options={TEST_OPTIONS}
            onChange={(next) => onChange({ ...condition, test: next })}
          />
          {needsValue(test) && (
            <Input
              aria-label={`${label}, value`}
              aria-invalid={problem === 'value' || problem === 'pattern' || undefined}
              value={value}
              placeholder={test === 'matches' ? 'card|wallet' : 'card'}
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-xs"
              onChange={(event) => onChange({ ...condition, value: event.target.value })}
            />
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remove ${label.toLowerCase()}`}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </div>
      {problem ? (
        <UnfinishedText className="mt-1.5">{problemText(problem, part)}</UnfinishedText>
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

function problemText(problem: ConditionProblem, part: RequestCondition['part']): string {
  switch (problem) {
    case 'name':
      return NAME_PROBLEMS[part];
    case 'value':
      return 'Enter a value.';
    case 'pattern':
      return 'This is not a pattern Guardian can read.';
  }
}

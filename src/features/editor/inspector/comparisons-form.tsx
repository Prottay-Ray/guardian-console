import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { SuggestInput } from '@/components/ui/suggest-input';
import {
  LITERAL_PATTERN,
  OPERATORS,
  PATH_PATTERN,
  VARIABLES,
  writeComparisons,
  type Comparison,
  type ExpressionKind,
  type Operator,
} from '@/features/flow-graph';
import { EmptyBox } from './empty-box';
import { useFormRows } from './use-form-rows';

const SUGGESTIONS = {
  request: ['request.body.', 'request.headers.', 'request.query.', 'request.route.'],
  response: ['response.body.', 'response.statusCode', 'response.headers.'],
  context: ['context.'],
} as const;

const OPERATOR_NAMES: Record<Operator, string> = {
  '==': 'equals',
  '!=': 'is not',
  '>=': 'at least',
  '<=': 'at most',
  '>': 'more than',
  '<': 'less than',
};

const OPERATOR_OPTIONS = OPERATORS.map((operator) => ({
  value: operator,
  label: OPERATOR_NAMES[operator],
}));

const NEW_COMPARISON: Comparison = { left: '', operator: '==', right: '' };

function isOperand(value: string, kind: ExpressionKind): boolean {
  if (LITERAL_PATTERN.test(value)) {
    return true;
  }
  const variable = value.split(/[.[]/, 1)[0] ?? '';
  return PATH_PATTERN.test(value) && (VARIABLES[kind] as readonly string[]).includes(variable);
}

function isComplete(comparison: Comparison, kind: ExpressionKind): boolean {
  return isOperand(comparison.left, kind) && isOperand(comparison.right, kind);
}

/** False when the form cannot show every condition, or would call one of them incomplete. */
export function comparisonsFit(rows: readonly Comparison[] | null, kind: ExpressionKind): boolean {
  return rows?.every((row) => isComplete(row, kind)) ?? false;
}

interface ComparisonsFormProps {
  kind: ExpressionKind;
  comparisons: readonly Comparison[];
  onChange: (comparisons: Comparison[]) => void;
  disabled: boolean;
  /** What it means that there is no condition. */
  emptyText?: string;
}

export function ComparisonsForm({
  kind,
  comparisons,
  onChange,
  disabled,
  emptyText,
}: ComparisonsFormProps) {
  const suggestions = VARIABLES[kind].flatMap((variable) => SUGGESTIONS[variable]);
  const { rows, add, change, remove } = useFormRows({
    stored: comparisons,
    isComplete: (row) => isComplete(row, kind),
    write: writeComparisons,
    onChange,
  });
  const addButton = (
    <Button size="sm" disabled={disabled} onClick={() => add(NEW_COMPARISON)}>
      <Plus aria-hidden /> Add a condition
    </Button>
  );
  if (emptyText !== undefined && rows.length === 0) {
    return (
      <EmptyBox>
        {emptyText}
        {addButton}
      </EmptyBox>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map(({ id, draft: comparison, stored }, index) => {
        const position = `Condition ${index + 1}`;
        const operand = (side: 'left' | 'right', name: string, placeholder: string) => {
          const value = comparison[side];
          return (
            <SuggestInput
              aria-label={`${position}, ${name}`}
              aria-invalid={(value !== '' && !isOperand(value, kind)) || undefined}
              suggestions={suggestions}
              value={value}
              disabled={disabled}
              placeholder={placeholder}
              spellCheck={false}
              className="font-mono text-xs"
              onChange={(text) => change(id, { ...comparison, [side]: text })}
            />
          );
        };
        return (
          <div key={id} className="rounded-md bg-hover p-2">
            <div className="flex gap-1.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {operand('left', 'first value', 'request.body.amount')}
                <Select
                  aria-label={`${position}, comparison`}
                  value={comparison.operator}
                  options={OPERATOR_OPTIONS}
                  disabled={disabled}
                  onChange={(operator) => change(id, { ...comparison, operator })}
                />
                {operand('right', 'second value', 'context.amount')}
              </div>
              <Button
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={`Remove ${position.toLowerCase()}`}
                onClick={() => remove(id)}
              >
                <X aria-hidden />
              </Button>
            </div>
            {!isComplete(comparison, kind) && (
              <p className="mt-1.5 text-xs break-words text-warning">
                Each side needs a field, a number, or text in double quotes.{' '}
                {stored ? (
                  <>
                    Until then this stays in use: <code>{writeComparisons([stored])}</code>
                  </>
                ) : (
                  'Until then this is not used.'
                )}
              </p>
            )}
          </div>
        );
      })}
      <div>{addButton}</div>
    </div>
  );
}

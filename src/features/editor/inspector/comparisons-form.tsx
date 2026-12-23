import { Plus, X } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/field';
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
}

export function ComparisonsForm({ kind, comparisons, onChange, disabled }: ComparisonsFormProps) {
  const listId = useId();
  const { rows, add, change, remove } = useFormRows({
    stored: comparisons,
    isComplete: (row) => isComplete(row, kind),
    write: writeComparisons,
    onChange,
  });
  return (
    <div className="flex flex-col gap-2">
      <datalist id={listId}>
        {VARIABLES[kind]
          .flatMap((variable) => SUGGESTIONS[variable])
          .map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
      </datalist>
      {rows.map(({ id, draft: comparison, stored }, index) => {
        const position = `Condition ${index + 1}`;
        const operand = (side: 'left' | 'right', name: string, placeholder: string) => {
          const value = comparison[side];
          return (
            <Input
              aria-label={`${position}, ${name}`}
              aria-invalid={(value !== '' && !isOperand(value, kind)) || undefined}
              list={listId}
              value={value}
              disabled={disabled}
              placeholder={placeholder}
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-xs"
              onChange={(event) => change(id, { ...comparison, [side]: event.target.value })}
            />
          );
        };
        return (
          <div key={id} className="rounded-md border border-line p-2">
            <div className="flex gap-1.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {operand('left', 'first value', 'request.body.amount')}
                <NativeSelect
                  aria-label={`${position}, comparison`}
                  value={comparison.operator}
                  disabled={disabled}
                  onChange={(event) =>
                    change(id, { ...comparison, operator: event.target.value as Operator })
                  }
                >
                  {OPERATORS.map((operator) => (
                    <option key={operator} value={operator}>
                      {OPERATOR_NAMES[operator]}
                    </option>
                  ))}
                </NativeSelect>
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
      <Button
        size="sm"
        className="self-start"
        disabled={disabled}
        onClick={() => add(NEW_COMPARISON)}
      >
        <Plus aria-hidden /> Add a condition
      </Button>
    </div>
  );
}

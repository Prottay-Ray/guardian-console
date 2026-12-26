import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { SuggestInput } from '@/components/ui/suggest-input';
import {
  comparisonProblem,
  comparedAsText,
  isOperand,
  shownOperand,
  OPERATORS,
  VARIABLES,
  writeComparisons,
  type Comparison,
  type ComparisonProblem,
  type ExpressionKind,
  type Operator,
  type PathPart,
} from '@/features/flow-graph';
import { EmptyBox } from './empty-box';
import { ROW_STYLES, UnfinishedText } from './unfinished-row';
import { useFormRows } from './use-form-rows';

const SUGGESTIONS = {
  request: ['request.body.', 'request.headers.', 'request.query.'],
  response: ['response.body.', 'response.statusCode', 'response.headers.'],
  context: ['context.'],
} as const;

const EXAMPLES: Partial<Record<ExpressionKind, { left: string; right: string }>> = {
  requestValidator: { left: 'request.body.amount', right: 'context.amount' },
  responseValidator: { left: 'response.body.status', right: '"CONFIRMED"' },
};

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

const PROBLEMS: Record<ComparisonProblem, string> = {
  operand: 'Each side needs a field, a number, or text in double quotes.',
  variable: 'There is no response yet. Compare the request with the context.',
};

interface ComparisonsFormProps {
  kind: ExpressionKind;
  comparisons: readonly Comparison[];
  onChange: (comparisons: Comparison[]) => void;
  /** What it means that there is no condition. */
  emptyText?: string;
  /** The changing parts of the path. */
  parts?: readonly PathPart[];
  /** Those of them that nothing checks yet. */
  unchecked?: readonly PathPart[];
}

export function ComparisonsForm({
  kind,
  comparisons,
  onChange,
  emptyText,
  parts = [],
  unchecked = [],
}: ComparisonsFormProps) {
  const suggestions = [
    ...parts.map((it) => it.operand),
    ...VARIABLES[kind].flatMap((variable) => SUGGESTIONS[variable]),
  ];
  const { form, rows, add, change, remove } = useFormRows({
    stored: comparisons,
    write: writeComparisons,
    onChange,
  });
  const addButtons = (
    <div className="flex flex-wrap gap-1.5">
      {unchecked.map(({ operand, upTo }) => (
        <Button
          key={operand}
          size="sm"
          className="h-auto min-h-7 max-w-full py-1 text-left wrap-anywhere whitespace-normal"
          onClick={() => add({ ...NEW_COMPARISON, left: operand })}
        >
          <Plus aria-hidden /> Check {upTo}
        </Button>
      ))}
      <Button size="sm" onClick={() => add(NEW_COMPARISON)}>
        <Plus aria-hidden /> Add a condition
      </Button>
    </div>
  );
  if (emptyText !== undefined && rows.length === 0) {
    return (
      <EmptyBox>
        {emptyText}
        {addButtons}
      </EmptyBox>
    );
  }
  return (
    <div ref={form} className="flex flex-col gap-2">
      {rows.map(({ id, value: comparison }, index) => {
        const problem = comparisonProblem(comparison, kind);
        const part = parts.find((it) => [comparison.left, comparison.right].includes(it.operand));
        const position = `Condition ${index + 1}`;
        const operand = (side: 'left' | 'right', name: string) => {
          const value = shownOperand(comparison, side);
          return (
            <SuggestInput
              aria-label={`${position}, ${name}`}
              aria-invalid={!isOperand(value) || undefined}
              suggestions={suggestions}
              value={value}
              placeholder={EXAMPLES[kind]?.[side]}
              spellCheck={false}
              className="font-mono text-xs"
              onChange={(text) => change(id, comparedAsText({ ...comparison, [side]: text }))}
            />
          );
        };
        return (
          <div key={id} data-row={id} className={ROW_STYLES}>
            <div className="flex gap-1.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {operand('left', 'first value')}
                <Select
                  aria-label={`${position}, comparison`}
                  value={comparison.operator}
                  options={OPERATOR_OPTIONS}
                  onChange={(operator) => change(id, { ...comparison, operator })}
                />
                {operand('right', 'second value')}
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${position.toLowerCase()}`}
                onClick={() => remove(id)}
              >
                <X aria-hidden />
              </Button>
            </div>
            {part && !problem && (
              <p className="mt-1.5 text-xs text-muted">
                The last part of <code className="font-mono">{part.upTo}</code>, compared as a text
              </p>
            )}
            {problem && <UnfinishedText className="mt-1.5">{PROBLEMS[problem]}</UnfinishedText>}
          </div>
        );
      })}
      {addButtons}
    </div>
  );
}

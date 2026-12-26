import {
  exactly,
  LITERAL_PATTERN,
  PATH_PATTERN,
  readPart,
  TOKENS,
  VARIABLES,
  withoutText,
  writeUnfinished,
  type CelVariable,
  type ExpressionKind,
} from './syntax';

export const OPERATORS = ['==', '!=', '>=', '<=', '>', '<'] as const;
export type Operator = (typeof OPERATORS)[number];

/** One comparison. All comparisons of a check must hold. */
export interface Comparison {
  left: string;
  operator: Operator;
  right: string;
}

export interface ResponseCheck {
  requiresSuccess: boolean;
  comparisons: Comparison[];
}

const SEPARATOR = ' && ';
const OPERAND = `${TOKENS.AS_TEXT}|${TOKENS.PATH}|${TOKENS.STRING}|${TOKENS.NUMBER}|true|false|null|${TOKENS.UNFINISHED}`;
const COMPARISON = new RegExp(
  String.raw`(${OPERAND}) (==|!=|>=|<=|>|<) (${OPERAND})(${SEPARATOR}|$)`,
  'y',
);
const SUCCESS = 'response.statusCode >= 200 && response.statusCode < 300';

export type ComparisonProblem = 'operand' | 'variable';

/** What keeps a comparison from being finished. */
export function comparisonProblem(
  { left, right }: Comparison,
  kind: ExpressionKind,
): ComparisonProblem | null {
  if (!isOperand(left) || !isOperand(right)) {
    return 'operand';
  }
  const canRead = (side: string) =>
    LITERAL_PATTERN.test(side) ||
    VARIABLES[kind].includes(withoutText(side).split(/[.[]/, 1)[0] as CelVariable);
  return canRead(left) && canRead(right) ? null : 'variable';
}

export function isOperand(text: string): boolean {
  return LITERAL_PATTERN.test(text) || PATH_PATTERN.test(withoutText(text));
}

const writeOperand = (text: string) => (isOperand(text) ? text : writeUnfinished(text));

/** Contains every row, also one that is not finished. */
export function writeComparisons(comparisons: readonly Comparison[]): string {
  return comparisons
    .map((it) => `${writeOperand(it.left)} ${it.operator} ${writeOperand(it.right)}`)
    .join(SEPARATOR);
}

/** Returns null for an expression that comparison rows cannot show. */
export function parseComparisons(source: string): Comparison[] | null {
  const comparisons: Comparison[] = [];
  COMPARISON.lastIndex = 0;
  while (COMPARISON.lastIndex < source.length) {
    const match = COMPARISON.exec(source);
    if (!match?.[1] || !match[2] || !match[3]) {
      return null;
    }
    comparisons.push({
      left: readPart(match[1]),
      operator: match[2] as Operator,
      right: readPart(match[3]),
    });
  }
  return exactly(source, comparisons, writeComparisons);
}

export function writeResponseCheck(check: ResponseCheck): string {
  const rest = writeComparisons(check.comparisons);
  if (!check.requiresSuccess) {
    return rest;
  }
  return rest ? `${SUCCESS}${SEPARATOR}${rest}` : SUCCESS;
}

export function parseResponseCheck(source: string): ResponseCheck | null {
  const requiresSuccess = source === SUCCESS || source.startsWith(SUCCESS + SEPARATOR);
  const rest = requiresSuccess ? source.slice(SUCCESS.length + SEPARATOR.length) : source;
  const comparisons = parseComparisons(rest);
  return exactly(source, comparisons && { requiresSuccess, comparisons }, writeResponseCheck);
}

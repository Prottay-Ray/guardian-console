import { exactly, TOKENS } from './syntax';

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
const OPERAND = `${TOKENS.PATH}|${TOKENS.STRING}|${TOKENS.NUMBER}|true|false|null`;
const COMPARISON = new RegExp(
  String.raw`(${OPERAND}) (==|!=|>=|<=|>|<) (${OPERAND})(${SEPARATOR}|$)`,
  'y',
);
const SUCCESS = 'response.statusCode >= 200 && response.statusCode < 300';

export function writeComparisons(comparisons: readonly Comparison[]): string {
  return comparisons.map((it) => `${it.left} ${it.operator} ${it.right}`).join(SEPARATOR);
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
    comparisons.push({ left: match[1], operator: match[2] as Operator, right: match[3] });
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

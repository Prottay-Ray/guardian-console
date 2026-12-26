import type { Stage } from '@/api/types';
import { validatorOf } from '../model/stage';
import {
  comparisonProblem,
  parseComparisons,
  parseResponseCheck,
  type Comparison,
  type Operator,
} from './rules';
import { PATH_PART } from './path-parts';
import { LITERAL_PATTERN, withoutText, type ExpressionKind } from './syntax';

const SYMBOLS: Record<Operator, string> = {
  '==': '=',
  '!=': '≠',
  '>=': '≥',
  '<=': '≤',
  '>': '>',
  '<': '<',
};

/**
 * What makes a stage more than a step in an order: how it finds its run, when the client does
 * not send it, and what it checks. It has room on a card, so everything else is in the details.
 */
export function summarizeStage(stage: Stage): string[] {
  return [lookupText(stage), checksText(stage)].filter((it) => it !== null);
}

function lookupText({ identifier }: Stage): string | null {
  switch (identifier?.resolutionPolicy) {
    case 'IDENTIFIER_ONLY':
      return 'By lookup';
    case 'COOKIE_OR_IDENTIFIER':
      return 'By client or lookup';
    default:
      return null;
  }
}

function checksText(stage: Stage): string | null {
  const { requestValidator, responseValidator } = validatorOf(stage);
  // `null` stands for a check that has no short text.
  const checks = [
    ...(requestValidator ? textsOf(parseComparisons(requestValidator), 'requestValidator') : []),
    ...(responseValidator ? responseTexts(responseValidator) : []),
  ];
  const [only] = checks;
  if (checks.length === 1 && only) {
    return `Checks ${only}`;
  }
  return checks.length === 0
    ? null
    : `${checks.length} ${checks.length === 1 ? 'check' : 'checks'}`;
}

function responseTexts(source: string): (string | null)[] {
  const check = parseResponseCheck(source);
  const rest = textsOf(check?.comparisons ?? null, 'responseValidator');
  return check?.requiresSuccess ? ['the response status', ...rest] : rest;
}

function textsOf(comparisons: Comparison[] | null, kind: ExpressionKind): (string | null)[] {
  // An expression that somebody wrote by hand counts as one.
  return comparisons?.map((it) => comparisonText(it, kind)) ?? [null];
}

function comparisonText(comparison: Comparison, kind: ExpressionKind): string | null {
  if (comparisonProblem(comparison, kind)) {
    return null;
  }
  const { left, operator, right } = comparison;
  const [first, second] = [shortName(left), shortName(right)];
  // Both sides often have the same name, and then the place is what differs.
  return `${first} ${SYMBOLS[operator]} ${first === second ? right : second}`;
}

/** `request.body.amount` is `amount`. A response is named, because most checks are about requests. */
function shortName(text: string): string {
  const operand = withoutText(text);
  if (LITERAL_PATTERN.test(operand)) {
    return operand;
  }
  if (PATH_PART.test(operand)) {
    return 'path';
  }
  const name = operand.split('.').at(-1) ?? operand;
  return operand.startsWith('response.') ? `response ${name}` : name;
}

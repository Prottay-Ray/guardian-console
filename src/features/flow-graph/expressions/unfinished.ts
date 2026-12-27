import { isGroupComplete, parseGroups } from './groups';
import { parseMatcher } from './matcher';
import { describePathProblem, pathProblem } from './path';
import { conditionProblem } from './request-conditions';
import { comparisonProblem, parseComparisons, parseResponseCheck, type Comparison } from './rules';
import type { ExpressionKind } from './syntax';

/** Says what somebody began in a form and did not finish. Null when there is nothing of that kind. */
export function unfinishedText(kind: ExpressionKind, source: string): string | null {
  switch (kind) {
    case 'requestMatcher': {
      const match = parseMatcher(source);
      const problem = match && pathProblem(match);
      if (match && problem) {
        return describePathProblem(problem, match.path);
      }
      return explain('Condition', 'of the request', match?.conditions, conditionProblem);
    }
    case 'requestValidator':
      return explain(
        'Condition',
        'of the request check',
        parseComparisons(source),
        problemIn(kind),
      );
    case 'responseValidator':
      return explain(
        'Condition',
        'of the response check',
        parseResponseCheck(source)?.comparisons,
        problemIn(kind),
      );
    case 'lookupParams':
      return explain('Group', 'of the lookup', parseGroups(source), (group) =>
        isGroupComplete(group, 'request') ? null : 'incomplete',
      );
    case 'indexParams':
      return explain('Group', 'to find the run by', parseGroups(source), (group) =>
        isGroupComplete(group, 'context') ? null : 'incomplete',
      );
  }
}

const problemIn = (kind: ExpressionKind) => (row: Comparison) => comparisonProblem(row, kind);

function explain<T>(
  name: string,
  place: string,
  rows: readonly T[] | null | undefined,
  problemOf: (row: T) => string | null,
): string | null {
  const numbers = (rows ?? []).flatMap((row, index) =>
    problemOf(row) === null ? [] : [index + 1],
  );
  if (numbers.length === 0) {
    return null;
  }
  return numbers.length === 1
    ? `${name} ${numbers.join()} ${place} is not finished. Complete or remove it`
    : `${name}s ${numbers.join(', ')} ${place} are not finished. Complete or remove them`;
}

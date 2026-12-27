import { plural } from '@/lib/format';
import { pathProblem, readPath, writePath, type RequestPath } from './path';
import { parseConditions, writeCondition, type RequestCondition } from './request-conditions';
import { exactly, quote, splitClauses, TOKENS, unquote } from './syntax';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

export interface RequestMatch extends RequestPath {
  method: string;
  /** All of them must be true. */
  conditions: readonly RequestCondition[];
}

const { STRING } = TOKENS;
const METHOD = new RegExp(`^request\\.method == (${STRING})$`);

export function writeMatcher({ method, conditions, ...path }: RequestMatch): string {
  return [
    `request.method == ${quote(method)}`,
    writePath(path),
    ...conditions.map(writeCondition),
  ].join(' && ');
}

/** Returns null for an expression that the form cannot show. */
export function parseMatcher(source: string): RequestMatch | null {
  const [first = '', second = '', ...others] = splitClauses(source);
  const method = METHOD.exec(first)?.[1];
  const path = readPath(second);
  const conditions = parseConditions(others);
  if (method === undefined || path === null || conditions === null) {
    return null;
  }
  return exactly(source, { method: unquote(method), ...path, conditions }, writeMatcher);
}

/**
 * Lets any value fit where the path has a part such as `:id` that the expression takes as it stands.
 * Everything else stays as it was written, also what the form cannot show. Returns null when there is
 * no such part.
 */
export function letAnyValueFit(source: string): string | null {
  const clauses = splitClauses(source).map((clause) => {
    const path = readPath(clause);
    return path && pathProblem(path)?.kind === 'literal' ? writePath({ path: path.path }) : clause;
  });
  const changed = clauses.join(' && ');
  return changed === source ? null : changed;
}

export interface RequestSummary {
  method: string;
  path: string;
  /** What else the request must have. Null when that cannot be counted. */
  conditionCount: number | null;
}

/** Returns null when an expression has no single method and path. */
export function summarizeRequest(source: string): RequestSummary | null {
  const match = parseMatcher(source);
  if (match) {
    return { ...match, conditionCount: match.conditions.length };
  }
  // With an "or" the request may be something else entirely, so a short text would mislead.
  if (/\|\||\?/.test(source.replace(new RegExp(STRING, 'g'), ''))) {
    return null;
  }
  const clauses = splitClauses(source);
  const request = parseMatcher(clauses.slice(0, 2).join(' && '));
  return request && { ...request, conditionCount: null };
}

/** A short text for the canvas, such as "POST /payments". */
export function summarizeMatcher(source: string | null): string | null {
  const summary = source === null ? null : summarizeRequest(source);
  if (!summary) {
    return source;
  }
  const { method, path, conditionCount: count } = summary;
  const request = `${method} ${path || '(no path yet)'}`;
  if (count === 0) {
    return request;
  }
  return `${request} + ${count === null ? 'conditions' : plural(count, 'condition')}`;
}

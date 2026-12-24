import { plural } from '@/lib/format';
import {
  parseConditions,
  pathOfPattern,
  pathPattern,
  pathVariables,
  writeCondition,
  type RequestCondition,
} from './request-conditions';
import { exactly, quote, splitClauses, TOKENS, unquote } from './syntax';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

export interface RequestMatch {
  method: string;
  /** Braces, such as {} or {id}, stand for any text within one segment. */
  path: string;
  /** All of them must be true. */
  conditions: readonly RequestCondition[];
}

const { STRING } = TOKENS;
const METHOD = new RegExp(`^request\\.method == (${STRING})$`);
const PATH = new RegExp(String.raw`^request\.path(?: == (${STRING})|\.matches\((${STRING})\))$`);

export function writeMatcher({ method, path, conditions }: RequestMatch): string {
  const pathRule =
    pathVariables(path).length === 0
      ? `request.path == ${quote(path)}`
      : `request.path.matches(${quote(pathPattern(path))})`;
  const rest = conditions
    .map((condition) => writeCondition(condition, path))
    .filter((written) => written !== null);
  return [`request.method == ${quote(method)}`, pathRule, ...rest].join(' && ');
}

/** Returns null for an expression that the form cannot show. */
export function parseMatcher(source: string): RequestMatch | null {
  const clauses = splitClauses(source);
  const request = parseRequest(clauses);
  const conditions = request && parseConditions(clauses.slice(2), request.path);
  return exactly(source, conditions && { ...request, conditions }, writeMatcher);
}

/** Reads the method and path at the start. Names of variables are not part of an expression. */
function parseRequest([first = '', second = '']: readonly string[]) {
  const method = METHOD.exec(first)?.[1];
  const [, exact, pattern] = PATH.exec(second) ?? [];
  const path = exact === undefined ? pathOfPattern(unquote(pattern ?? '""')) : unquote(exact);
  return method === undefined || path === null ? null : { method: unquote(method), path };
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
  if (count === 0) {
    return `${method} ${path}`;
  }
  return `${method} ${path} + ${count === null ? 'conditions' : plural(count, 'condition')}`;
}

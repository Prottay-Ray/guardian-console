import { plural } from '@/lib/format';
import { parseConditions, writeCondition, type RequestCondition } from './request-conditions';
import {
  escapePattern,
  exactly,
  quote,
  readPart,
  splitClauses,
  TOKENS,
  unescapePattern,
  unquote,
  writeUnfinished,
} from './syntax';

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
const UNFINISHED_PATH = new RegExp(`^request\\.path == (${TOKENS.UNFINISHED})$`);
const PATH = new RegExp(String.raw`^request\.path(?: == (${STRING})|\.matches\((${STRING})\))$`);
const VARIABLE = /\{[^{}/]*\}/g;
const ANY_SEGMENT = '[^/]+';

export function writeMatcher({ method, path, conditions }: RequestMatch): string {
  return [
    `request.method == ${quote(method)}`,
    writePath(path),
    ...conditions.map(writeCondition),
  ].join(' && ');
}

export function isPathComplete(path: string): boolean {
  return path.startsWith('/');
}

function writePath(path: string): string {
  if (!isPathComplete(path)) {
    return `request.path == ${writeUnfinished(path)}`;
  }
  const literals = path.split(VARIABLE);
  if (literals.length === 1) {
    return `request.path == ${quote(path)}`;
  }
  // CEL's matches() looks for the pattern anywhere, so it is anchored to cover the whole path.
  return `request.path.matches(${quote(`^${literals.map(escapePattern).join(ANY_SEGMENT)}$`)})`;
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
  return exactly(source, { method: unquote(method), path, conditions }, writeMatcher);
}

/** The names of variables are not part of an expression, so they come back as {}. */
function readPath(clause: string): string | null {
  const unfinished = UNFINISHED_PATH.exec(clause)?.[1];
  if (unfinished !== undefined) {
    return readPart(unfinished);
  }
  const [, exact, pattern] = PATH.exec(clause) ?? [];
  if (exact !== undefined) {
    return unquote(exact);
  }
  return pattern === undefined
    ? null
    : unquote(pattern).slice(1, -1).split(ANY_SEGMENT).map(unescapePattern).join('{}');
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

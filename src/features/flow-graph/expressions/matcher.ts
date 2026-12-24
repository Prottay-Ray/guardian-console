import { plural } from '@/lib/format';
import { pathPattern, pathVariables, readPathPattern } from './path-pattern';
import {
  conditionProblem,
  parseConditions,
  readVariablePattern,
  writeCondition,
  writeVariablePattern,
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

/** The path is tested once: what a variable must be is part of the pattern of the path. */
export function writeMatcher({ method, path, conditions }: RequestMatch): string {
  const variables = new Map<number, string>();
  const others: RequestCondition[] = [];
  for (const condition of conditions) {
    const position = Number(condition.name);
    const pattern = writeVariablePattern(condition);
    if (pattern === null || variables.has(position)) {
      others.push(condition);
    } else {
      variables.set(position, pattern);
    }
  }
  return join(method, writePath(path, variables), path, others);
}

/** How the form wrote it before: with a second test of the path for every variable. */
function writeMatcherApart({ method, path, conditions }: RequestMatch): string {
  return join(method, writePath(path), path, conditions);
}

function writePath(path: string, variables?: ReadonlyMap<number, string>): string {
  return pathVariables(path).length === 0
    ? `request.path == ${quote(path)}`
    : `request.path.matches(${quote(pathPattern(path, variables))})`;
}

function join(
  method: string,
  pathRule: string,
  path: string,
  conditions: readonly RequestCondition[],
): string {
  const rest = conditions
    .map((condition) => writeCondition(condition, path))
    .filter((written) => written !== null);
  return [`request.method == ${quote(method)}`, pathRule, ...rest].join(' && ');
}

/** Returns null for an expression that the form cannot show. */
export function parseMatcher(source: string): RequestMatch | null {
  const clauses = splitClauses(source);
  const request = parseRequest(clauses);
  const others = request && parseConditions(clauses.slice(2), request.path);
  const match = others && { ...request, conditions: [...request.conditions, ...others] };
  // Both ways of writing mean the same, so a form may show either. It writes the shorter one.
  return exactly(source, match, writeMatcher) ?? exactly(source, match, writeMatcherApart);
}

/** Reads the method and path at the start. Names of variables are not part of an expression. */
function parseRequest([first = '', second = '']: readonly string[]): RequestMatch | null {
  const method = METHOD.exec(first)?.[1];
  const [, exact, pattern] = PATH.exec(second) ?? [];
  const read =
    exact === undefined
      ? readPathPattern(unquote(pattern ?? '""'))
      : { path: unquote(exact), variables: new Map<number, string>() };
  if (method === undefined || read === null) {
    return null;
  }
  const conditions = [...read.variables].map(([position, text]) =>
    readVariablePattern(position, text),
  );
  const isComplete = conditions.every((condition) => conditionProblem(condition) === null);
  return isComplete ? { method: unquote(method), path: read.path, conditions } : null;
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

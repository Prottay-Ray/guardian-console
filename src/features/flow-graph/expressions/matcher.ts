import { exactly, quote, TOKENS, unquote } from './syntax';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

export interface RequestMatch {
  method: string;
  /** Segments in braces, such as {id}, match any single path segment. */
  path: string;
}

const SOURCE = new RegExp(
  String.raw`^request\.method == (${TOKENS.STRING}) && request\.path(?: == (${TOKENS.STRING})|\.matches\((${TOKENS.STRING})\))$`,
);
const PARAMETER = /\{[^{}/]*\}/g;
const ANY_SEGMENT = '[^/]+';
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

export function writeMatcher({ method, path }: RequestMatch): string {
  const methodRule = `request.method == ${quote(method)}`;
  if (path.search(PARAMETER) === -1) {
    return `${methodRule} && request.path == ${quote(path)}`;
  }
  const literals = path.split(PARAMETER).map((text) => text.replace(REGEX_SPECIAL, '\\$&'));
  // CEL's matches() looks for the pattern anywhere, so it is anchored to cover the whole path.
  return `${methodRule} && request.path.matches(${quote(`^${literals.join(ANY_SEGMENT)}$`)})`;
}

/** Returns null for an expression that the method and path form cannot show. */
export function parseMatcher(source: string): RequestMatch | null {
  const match = SOURCE.exec(source);
  if (!match?.[1]) {
    return null;
  }
  const method = unquote(match[1]);
  const path =
    match[2] !== undefined ? unquote(match[2]) : pathOfPattern(unquote(match[3] ?? '""'));
  return exactly(source, path === null ? null : { method, path }, writeMatcher);
}

function pathOfPattern(pattern: string): string | null {
  if (!pattern.startsWith('^') || !pattern.endsWith('$')) {
    return null;
  }
  const parts = pattern.slice(1, -1).split(ANY_SEGMENT);
  const literals = parts.map((part) => part.replace(/\\([.*+?^${}()|[\]\\])/g, '$1'));
  // Parameter names are not part of the expression, so they are numbered when it is read back.
  return literals.reduce((path, literal, index) =>
    parts.length === 2 ? `${path}{id}${literal}` : `${path}{id${index}}${literal}`,
  );
}

/** A short text for the canvas, such as "POST /payments". */
export function summarizeMatcher(source: string | null): string | null {
  if (source === null) {
    return null;
  }
  const match = parseMatcher(source);
  if (match) {
    return `${match.method} ${match.path}`;
  }
  const narrowed = narrowedMatcher(source);
  return narrowed ? `${narrowed.method} ${narrowed.path} + condition` : source;
}

/** Reads a method and path that are followed by more conditions, all of which must be true. */
function narrowedMatcher(source: string): RequestMatch | null {
  // With an "or" the request may be something else entirely, so a short text would mislead.
  if (/\|\||\?/.test(source)) {
    return null;
  }
  const rules = source.split(' && ');
  for (let count = 2; count < rules.length; count += 1) {
    const match = parseMatcher(rules.slice(0, count).join(' && '));
    if (match) {
      return match;
    }
  }
  return null;
}

import {
  escapePattern,
  quote,
  readPart,
  TOKENS,
  unescapePattern,
  unquote,
  writeUnfinished,
} from './syntax';

/** A part in braces, also inside of a segment, such as `/trip-{id}`. */
const VARIABLE = /\{[^{}/]*\}/g;
const ANY_SEGMENT = '[^/]+';
/** Whole segments that other tools fill in. Nobody means one of them as it stands. */
const CHANGING = /^(?::[A-Za-z_][\w-]*|\*|\{(?!\*)(?:[^{}]|\{[^{}]*\})*\}|<[^<>]+>)$/;
/** These also fit several segments, or none, and a form has no way to say that. */
const SEVERAL = /^(?::[A-Za-z_][\w-]*[*+]|\*\*|\*[A-Za-z_][\w-]*|\{\*[^{}]*\})$/;
const OPTIONAL = /^:[A-Za-z_][\w-]*\?$/;

const { STRING, UNFINISHED } = TOKENS;
const CLAUSE = new RegExp(
  String.raw`^request\.path(?: == (${STRING}|${UNFINISHED})|\.matches\((${STRING})\))$`,
);

export interface RequestPath {
  /** As people type it. Parts such as {}, {id}, :id, <id> and * stand for any text of one segment. */
  path: string;
  /**
   * The stored expression, when it takes such a part as it stands. It stays like this until somebody
   * changes the path, so that opening a flow never changes what it does.
   */
  storedPath?: string | undefined;
}

export interface PathProblem {
  /** `literal` when an expression takes a part as it stands that was surely meant to change. */
  kind: 'empty' | 'slash' | 'several' | 'optional' | 'literal';
  /** The part that it is about. */
  part: string;
}

const segmentsOf = (path: string) => path.split('/').slice(1);
const isPlaceholder = (segment: string) =>
  CHANGING.test(segment) || SEVERAL.test(segment) || OPTIONAL.test(segment);

/** What keeps the path from being finished. */
export function pathProblem({ path, storedPath }: RequestPath): PathProblem | null {
  if (path === '') {
    return { kind: 'empty', part: '' };
  }
  if (!path.startsWith('/')) {
    return { kind: 'slash', part: '' };
  }
  const several = segmentsOf(path).find((it) => SEVERAL.test(it));
  if (several !== undefined) {
    return { kind: 'several', part: several };
  }
  const optional = segmentsOf(path).find((it) => OPTIONAL.test(it));
  if (optional !== undefined) {
    return { kind: 'optional', part: optional };
  }
  const literal = storedPath === undefined ? undefined : literalPart(path, storedPath);
  return literal === undefined ? null : { kind: 'literal', part: literal };
}

/** The first part that a stored expression takes as it stands. A pattern stores the others as `{}`. */
function literalPart(path: string, storedPath: string): string | undefined {
  const isPattern = storedPath.startsWith('request.path.matches');
  return segmentsOf(path).find((it) => isPlaceholder(it) && !(isPattern && it === '{}'));
}

export function describePathProblem({ kind, part }: PathProblem, path: string): string {
  switch (kind) {
    case 'empty':
      return 'Enter the path of the request';
    case 'slash':
      return 'The path starts with a slash';
    case 'several':
      return `“${part}” can stand for several parts of the path. Use {} for each part that changes, or an expression: request.path.matches(${quote(patternOf(path))})`;
    case 'optional':
      return `“${part}” can be missing in a request. Use {} for a part that is always there, and another stage for the path without it`;
    case 'literal':
      return `Only a request with exactly “${part}” in its path fits here, so all others pass unchecked. Let any value fit there instead`;
  }
}

/** The parts that fit any value, as they were typed. */
export function changingSegments(path: string): string[] {
  return segmentsOf(path).flatMap((it) => (CHANGING.test(it) ? it : (it.match(VARIABLE) ?? [])));
}

/** A path of a real request, such as `/orders/123/payment`. A segment can have a value of its own. */
export function examplePath(
  path: string,
  value: string,
  valueAt: (index: number) => string = () => value,
): string {
  const example = segmentsOf(path).map((it, index) =>
    CHANGING.test(it) ? valueAt(index) : it.replace(VARIABLE, () => value),
  );
  return `/${example.join('/')}`;
}

function patternOf(path: string): string {
  const segments = path.split('/').map((it) => {
    if (SEVERAL.test(it)) {
      return '.+';
    }
    return CHANGING.test(it)
      ? ANY_SEGMENT
      : it.split(VARIABLE).map(escapePattern).join(ANY_SEGMENT);
  });
  return `^${segments.join('/')}$`;
}

export function writePath({ path, storedPath }: RequestPath): string {
  if (storedPath !== undefined) {
    return storedPath;
  }
  if (pathProblem({ path }) !== null) {
    return `request.path == ${writeUnfinished(path)}`;
  }
  // CEL's matches() looks for the pattern anywhere, so it is anchored to cover the whole path.
  return changingSegments(path).length === 0
    ? `request.path == ${quote(path)}`
    : `request.path.matches(${quote(patternOf(path))})`;
}

/**
 * Returns null for an expression that the form cannot show. The names of variables are not part of an
 * expression, so they come back as {}.
 */
export function readPath(clause: string): RequestPath | null {
  const [, text, pattern] = CLAUSE.exec(clause) ?? [];
  let path: string;
  if (text !== undefined) {
    path = text.startsWith('<') ? readPart(text) : unquote(text);
  } else if (pattern !== undefined) {
    path = unquote(pattern).slice(1, -1).split(ANY_SEGMENT).map(unescapePattern).join('{}');
    const literals = path.split('{}').map(escapePattern).join(ANY_SEGMENT);
    if (`^${literals}$` !== unquote(pattern)) {
      return null;
    }
  } else {
    return null;
  }
  if (writePath({ path }) === clause) {
    return { path };
  }
  const isShown = !text?.startsWith('<') && literalPart(path, clause) !== undefined;
  return isShown ? { path, storedPath: clause } : null;
}

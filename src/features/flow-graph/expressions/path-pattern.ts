const VARIABLE = /\{[^{}/]*\}/g;
export const ANY_SEGMENT = '[^/]+';

/** The variables of a path, each with the text before it, such as "payment/{}". */
export function pathVariables(path: string): string[] {
  return path
    .split(VARIABLE)
    .slice(0, -1)
    .map((before) => `${before.split('/').slice(-2).join('/')}{}`);
}

/** Matches the whole path. A variable, known by its position, can have a pattern of its own. */
export function pathPattern(path: string, variables?: ReadonlyMap<number, string>): string {
  const [first = '', ...rest] = path.split(VARIABLE).map(escapePattern);
  const text = rest.reduce(
    (before, literal, index) => before + (variables?.get(index + 1) ?? ANY_SEGMENT) + literal,
    first,
  );
  // CEL's matches() looks for the pattern anywhere, so it is anchored to cover the whole path.
  return `^${text}$`;
}

/**
 * Reads a pattern back into a path and the variables that have a pattern of their own, which is
 * always in brackets. Returns null for a pattern that the path field cannot show.
 */
export function readPathPattern(
  pattern: string,
): { path: string; variables: ReadonlyMap<number, string> } | null {
  if (!pattern.startsWith('^') || !pattern.endsWith('$')) {
    return null;
  }
  const text = pattern.slice(1, -1);
  const variables = new Map<number, string>();
  let path = '';
  let position = 0;
  let at = 0;
  while (at < text.length) {
    const isGroup = text[at] === '(';
    if (isGroup || text.startsWith(ANY_SEGMENT, at)) {
      const end = isGroup ? endOfGroup(text, at) : at + ANY_SEGMENT.length;
      position += 1;
      path += '{}';
      if (isGroup) {
        variables.set(position, text.slice(at, end));
      }
      at = end;
    } else {
      at += text[at] === '\\' ? 1 : 0;
      path += text[at] ?? '';
      at += 1;
    }
  }
  return { path, variables };
}

/** Looks past brackets that are escaped or in a character class. */
function endOfGroup(text: string, start: number): number {
  let depth = 0;
  let isInClass = false;
  for (let at = start; at < text.length; at += 1) {
    const char = text[at];
    if (char === '\\') {
      at += 1;
    } else if (isInClass) {
      isInClass = char !== ']';
    } else if (char === '[') {
      isInClass = true;
    } else if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      depth -= 1;
      if (depth === 0) {
        return at + 1;
      }
    }
  }
  return text.length;
}

export function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function unescapePattern(text: string): string {
  return text.replace(/\\([.*+?^${}()|[\]\\])/g, '$1');
}

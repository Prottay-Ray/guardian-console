import { exactly, quote, TOKENS, unquote } from './syntax';

/** A named list of values. A lookup finds a run when all values of one group match its index. */
export interface ValueGroup {
  name: string;
  values: string[];
}

const GROUP = new RegExp(
  String.raw`(${TOKENS.STRING}): \[((?:${TOKENS.PATH})?(?:, (?:${TOKENS.PATH}))*)\](, |$)`,
  'y',
);

// A name in brackets may contain a comma, so the list cannot simply be split at commas.
const PATHS = new RegExp(TOKENS.PATH, 'g');

export function writeGroups(groups: readonly ValueGroup[]): string {
  if (groups.length === 0) {
    return '';
  }
  const entries = groups.map((group) => `${quote(group.name)}: [${group.values.join(', ')}]`);
  return `{${entries.join(', ')}}`;
}

/** Returns null for an expression that the group form cannot show. */
export function parseGroups(source: string): ValueGroup[] | null {
  if (!source.startsWith('{') || !source.endsWith('}')) {
    return null;
  }
  const body = source.slice(1, -1);
  const groups: ValueGroup[] = [];
  GROUP.lastIndex = 0;
  while (GROUP.lastIndex < body.length) {
    const match = GROUP.exec(body);
    if (!match?.[1]) {
      return null;
    }
    groups.push({ name: unquote(match[1]), values: match[2]?.match(PATHS) ?? [] });
  }
  return exactly(source, groups, writeGroups);
}

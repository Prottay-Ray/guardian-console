import {
  exactly,
  PATH_PATTERN,
  quote,
  readPart,
  TOKENS,
  unquote,
  withoutText,
  writeUnfinished,
  type CelVariable,
} from './syntax';

/** A named list of values. A lookup finds a run when all values of one group match its index. */
export interface ValueGroup {
  name: string;
  values: string[];
}

const VALUE = `${TOKENS.AS_TEXT}|${TOKENS.PATH}|${TOKENS.UNFINISHED}`;
const GROUP = new RegExp(
  String.raw`(${TOKENS.STRING}): \[((?:${VALUE})?(?:, (?:${VALUE}))*)\](, |$)`,
  'y',
);

// A name in brackets may contain a comma, so the list cannot simply be split at commas.
const VALUES = new RegExp(VALUE, 'g');

const writeValue = (text: string) =>
  PATH_PATTERN.test(withoutText(text)) ? text : writeUnfinished(text);

/** The server refuses a group without a name or a value, so only its values need a mark. */

export function writeGroups(groups: readonly ValueGroup[]): string {
  if (groups.length === 0) {
    return '';
  }
  const entries = groups.map(
    (group) => `${quote(group.name)}: [${group.values.map(writeValue).join(', ')}]`,
  );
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
    groups.push({ name: unquote(match[1]), values: (match[2]?.match(VALUES) ?? []).map(readPart) });
  }
  return exactly(source, groups, writeGroups);
}

/** The value can be written as `string(…)`, because a lookup never finds the number 7 by the text 7. */
export function isGroupValue(value: string, variable: CelVariable): boolean {
  const path = withoutText(value);
  return PATH_PATTERN.test(path) && path.startsWith(variable);
}

/** False when the group needs a name, or a value that this kind of expression can read. */
export function isGroupComplete({ name, values }: ValueGroup, variable: CelVariable): boolean {
  return (
    name.trim() !== '' &&
    values.length > 0 &&
    values.every((value) => isGroupValue(value, variable))
  );
}

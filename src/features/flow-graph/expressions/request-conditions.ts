import {
  escapePattern,
  exactly,
  LITERAL_PATTERN,
  quote,
  readPart,
  splitClauses,
  TOKENS,
  unescapePattern,
  unquote,
  writeUnfinished,
} from './syntax';

export const REQUEST_PARTS = ['query', 'header', 'cookie', 'body'] as const;
export type RequestPart = (typeof REQUEST_PARTS)[number];

export const REQUEST_TESTS = ['equals', 'differs', 'matches', 'present', 'missing'] as const;
export type RequestTest = (typeof REQUEST_TESTS)[number];

/** Something else a request must have, next to its method and path. */
export interface RequestCondition {
  part: RequestPart;
  /** The key within that part. */
  name: string;
  test: RequestTest;
  /** What it is compared with. Not used by `present` and `missing`. */
  value: string;
}

export type ConditionProblem = 'name' | 'value' | 'pattern';

const COOKIE_START = '(^|; ?)';
const COOKIE_END = '(;|$)';
const TOKEN_NAME = /^[\w!#$%&'*+.^`|~-]+$/;
const BODY_NAME = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/;
/** CEL does not allow these as field names. */
const RESERVED = /(?:^|\.)(?:in|true|false|null)(?:\.|$)/;
/** Guardian uses RE2, which has no lookaround and no back references. */
const NOT_IN_RE2 = /\(\?(?:[=!]|<)|\\[1-9]/;

export function conditionProblem(condition: RequestCondition): ConditionProblem | null {
  const { part, name, test, value } = condition;
  if (!isName(part, name)) {
    return 'name';
  }
  if (!needsValue(test)) {
    return null;
  }
  if (value === '') {
    return 'value';
  }
  return test === 'matches' && !isPattern(value) ? 'pattern' : null;
}

export function needsValue(test: RequestTest): boolean {
  return test !== 'present' && test !== 'missing';
}

function isName(part: RequestPart, name: string): boolean {
  switch (part) {
    case 'query':
      return name !== '';
    case 'header':
    case 'cookie':
      return TOKEN_NAME.test(name);
    case 'body':
      return BODY_NAME.test(name) && !RESERVED.test(name);
  }
}

function isPattern(text: string): boolean {
  try {
    new RegExp(text);
    return !NOT_IN_RE2.test(text);
  } catch {
    return false;
  }
}

export function writeCondition(condition: RequestCondition): string {
  if (conditionProblem(condition) !== null) {
    return writeUnfinishedCondition(condition);
  }
  // The opposite covers a request without the value too, so two stages can share one path and
  // every request still belongs to exactly one of them.
  if (condition.test === 'differs') {
    return `!(${writeClauses({ ...condition, test: 'equals' })})`;
  }
  if (condition.test === 'missing') {
    return `!(${writeClauses({ ...condition, test: 'present' })})`;
  }
  return writeClauses(condition);
}

/**
 * Reading a value that a request does not have is an error in CEL, and Guardian does not let a
 * request pass on an error. So every condition first asks whether the value is there.
 */
function writeClauses({ part, name, test, value }: RequestCondition): string {
  const pattern = test === 'matches' ? `(?:${value})` : escapePattern(value);
  if (part === 'cookie') {
    const end = test === 'present' ? '' : pattern + COOKIE_END;
    const cookie = quote(`${COOKIE_START}${escapePattern(name)}=${end}`);
    return `"cookie" in request.headers && request.headers["cookie"].matches(${cookie})`;
  }
  const { guards, read, text } = part === 'body' ? bodyField(name) : mapEntry(part, name);
  if (test === 'present') {
    return guards.join(' && ');
  }
  const check =
    test === 'matches'
      ? `${text}.matches(${quote(`^${pattern}$`)})`
      : `${read} == ${part === 'body' ? bodyLiteral(value) : quote(value)}`;
  return [...guards, check].join(' && ');
}

const MAPS: Record<RequestPart, string> = {
  query: 'query',
  header: 'headers',
  cookie: 'cookies',
  body: 'body',
};

/** Only the form reads this again. The mark is on the part that is not finished. */
function writeUnfinishedCondition(condition: RequestCondition): string {
  const { part, name, test, value } = condition;
  const isNameWrong = conditionProblem(condition) === 'name';
  const field = `request.${MAPS[part]}[${isNameWrong ? writeUnfinished(name) : quote(name)}]`;
  const compared = isNameWrong ? quote(value) : writeUnfinished(value);
  switch (test) {
    case 'equals':
      return `${field} == ${compared}`;
    case 'differs':
      return `${field} != ${compared}`;
    case 'matches':
      return `${field}.matches(${compared})`;
    case 'present':
      return `has(${field})`;
    case 'missing':
      return `!has(${field})`;
  }
}

function mapEntry(part: 'query' | 'header', name: string) {
  // Header names are not case-sensitive, and Guardian sees them in lower case.
  const key = quote(part === 'header' ? name.toLowerCase() : name);
  const map = part === 'header' ? 'request.headers' : 'request.query';
  const read = `${map}[${key}]`;
  return { guards: [`${key} in ${map}`], read, text: read };
}

function bodyField(name: string) {
  const keys = name.split('.');
  const guards = keys.map((_, index) => `has(request.body.${keys.slice(0, index + 1).join('.')})`);
  const read = `request.body.${name}`;
  return { guards, read, text: `string(${read})` };
}

/** A body has numbers and text. Quotes turn a number into text, and other text needs none. */
function bodyLiteral(value: string): string {
  return LITERAL_PATTERN.test(value) ? value : quote(value);
}

function bodyValue(literal: string): string {
  if (!literal.startsWith('"')) {
    return literal;
  }
  const text = unquote(literal);
  return text === '' || LITERAL_PATTERN.test(text) ? literal : text;
}

/** Returns null when a clause is not one that the form writes. */
export function parseConditions(clauses: readonly string[]): RequestCondition[] | null {
  const conditions: RequestCondition[] = [];
  let start = 0;
  while (start < clauses.length) {
    let end = clauses.length;
    let condition: RequestCondition | null = null;
    // Asking whether a value is there is a condition of its own or the start of a longer one.
    while (condition === null && end > start) {
      condition = parseCondition(clauses.slice(start, end));
      end -= condition === null ? 1 : 0;
    }
    if (condition === null) {
      return null;
    }
    conditions.push(condition);
    start = end;
  }
  return conditions;
}

function parseCondition(clauses: readonly string[]): RequestCondition | null {
  const source = clauses.join(' && ');
  const unfinished = readUnfinishedCondition(source);
  if (unfinished !== null) {
    return unfinished;
  }
  const isOpposite = source.startsWith('!(') && source.endsWith(')') && clauses.length === 1;
  const inner = isOpposite ? splitClauses(source.slice(2, -1)) : clauses;
  const read = readClause(inner.at(-1) ?? '');
  if (read === null) {
    return null;
  }
  const condition = isOpposite ? oppositeOf(read) : read;
  const isSame =
    condition !== null &&
    conditionProblem(condition) === null &&
    writeCondition(condition) === source;
  return isSame ? condition : null;
}

function oppositeOf(condition: RequestCondition): RequestCondition | null {
  if (condition.test === 'equals') {
    return { ...condition, test: 'differs' };
  }
  return condition.test === 'present' ? { ...condition, test: 'missing' } : null;
}

const { STRING, NUMBER } = TOKENS;
const PART = `${TOKENS.UNFINISHED}|${STRING}`;
const UNFINISHED_FIELD = String.raw`request\.(query|headers|cookies|body)\[(${PART})\]`;
const UNFINISHED_VALUE = new RegExp(
  String.raw`^${UNFINISHED_FIELD}(?: (==|!=) (${PART})|\.matches\((${PART})\))$`,
);
const UNFINISHED_PRESENCE = new RegExp(String.raw`^(!?)has\(${UNFINISHED_FIELD}\)$`);

function readUnfinishedCondition(source: string): RequestCondition | null {
  const read = (map = '', name = '', test: RequestTest = 'equals', value = '""') => {
    const part = REQUEST_PARTS.find((it) => MAPS[it] === map);
    const text = (it: string) => (it.startsWith('<') ? readPart(it) : unquote(it));
    return part ? { part, name: text(name), test, value: text(value) } : null;
  };
  const compared = UNFINISHED_VALUE.exec(source);
  const asked = UNFINISHED_PRESENCE.exec(source);
  let condition: RequestCondition | null = null;
  if (compared) {
    const [, map, name, operator, value, pattern] = compared;
    const test = pattern ? 'matches' : operator === '!=' ? 'differs' : 'equals';
    condition = read(map, name, test, pattern ?? value);
  } else if (asked) {
    condition = read(asked[2], asked[3], asked[1] ? 'missing' : 'present');
  }
  const isUnfinished = condition !== null && conditionProblem(condition) !== null;
  return isUnfinished ? exactly(source, condition, writeCondition) : null;
}

const FIELD = String.raw`request\.body\.([\w.]+)`;
const ENTRY = String.raw`request\.(query|headers)\[(${STRING})\]`;
const CLAUSES = {
  isIn: new RegExp(String.raw`^(${STRING}) in request\.(query|headers)$`),
  isEqual: new RegExp(`^${ENTRY} == (${STRING})$`),
  isMatching: new RegExp(String.raw`^${ENTRY}\.matches\((${STRING})\)$`),
  bodyHas: new RegExp(String.raw`^has\(${FIELD}\)$`),
  bodyIsEqual: new RegExp(`^${FIELD} == (${STRING}|${NUMBER}|true|false|null)$`),
  bodyIsMatching: new RegExp(String.raw`^string\(${FIELD}\)\.matches\((${STRING})\)$`),
};

/** Reads the last clause of a condition, which has all of it. The clauses before only guard it. */
function readClause(clause: string): RequestCondition | null {
  const read = <T>(pattern: RegExp, build: (a: string, b: string, c: string) => T) => {
    const match = pattern.exec(clause);
    return match ? build(match[1] ?? '', match[2] ?? '', match[3] ?? '') : null;
  };
  const partOf = (map: string) => (map === 'headers' ? 'header' : 'query');
  return (
    read(CLAUSES.isIn, (key, map) => present(partOf(map), unquote(key))) ??
    read(CLAUSES.isEqual, (map, key, value) => ({
      part: partOf(map),
      name: unquote(key),
      test: 'equals',
      value: unquote(value),
    })) ??
    read(CLAUSES.isMatching, (map, key, literal) => {
      const pattern = unquote(literal);
      return pattern.startsWith(COOKIE_START)
        ? readCookie(pattern.slice(COOKIE_START.length))
        : { part: partOf(map), name: unquote(key), ...readPattern(pattern.slice(1, -1)) };
    }) ??
    read(CLAUSES.bodyHas, (name) => present('body', name)) ??
    read(CLAUSES.bodyIsEqual, (name, literal) => ({
      part: 'body',
      name,
      test: 'equals',
      value: bodyValue(literal),
    })) ??
    read(CLAUSES.bodyIsMatching, (name, literal) => ({
      part: 'body',
      name,
      ...readPattern(unquote(literal).slice(1, -1)),
    }))
  );
}

function present(part: RequestPart, name: string): RequestCondition {
  return { part, name, test: 'present', value: '' };
}

function readPattern(pattern: string): Pick<RequestCondition, 'test' | 'value'> {
  return pattern.startsWith('(?:') && pattern.endsWith(')')
    ? { test: 'matches', value: pattern.slice(3, -1) }
    : { test: 'equals', value: unescapePattern(pattern) };
}

function readCookie(pattern: string): RequestCondition {
  const at = pattern.indexOf('=');
  const name = unescapePattern(pattern.slice(0, at));
  const rest = pattern.slice(at + 1);
  return rest === ''
    ? present('cookie', name)
    : { part: 'cookie', name, ...readPattern(rest.slice(0, -COOKIE_END.length)) };
}

export const REQUEST_PART_LABELS: Record<RequestPart, string> = {
  query: 'Query parameter',
  header: 'Header',
  cookie: 'Cookie',
  body: 'Body field',
};

export const REQUEST_TEST_LABELS: Record<RequestTest, string> = {
  equals: 'equals',
  differs: 'is not',
  matches: 'matches',
  present: 'is present',
  missing: 'is missing',
};

/** For example "Header x-channel equals web". */
export function describeCondition({ part, name, test, value }: RequestCondition): string {
  const text = `${REQUEST_PART_LABELS[part]} ${name} ${REQUEST_TEST_LABELS[test]}`;
  return needsValue(test) ? `${text} ${value}` : text;
}

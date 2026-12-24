import { LITERAL_PATTERN, quote, splitClauses, TOKENS, unquote } from './syntax';

export const REQUEST_PARTS = ['query', 'header', 'cookie', 'body', 'path'] as const;
export type RequestPart = (typeof REQUEST_PARTS)[number];

export const REQUEST_TESTS = ['equals', 'differs', 'matches', 'present', 'missing'] as const;
export type RequestTest = (typeof REQUEST_TESTS)[number];

/** Something else a request must have, next to its method and path. */
export interface RequestCondition {
  part: RequestPart;
  /** The key within that part. For the path it is the position of the variable, from 1. */
  name: string;
  test: RequestTest;
  /** What it is compared with. Not used by `present` and `missing`. */
  value: string;
}

export type ConditionProblem = 'name' | 'value' | 'pattern';

const VARIABLE = /\{[^{}/]*\}/g;
const ANY_SEGMENT = '[^/]+';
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
  if (value === '' || (part === 'path' && test !== 'matches' && value.includes('/'))) {
    return 'value';
  }
  return test === 'matches' && !isPattern(value) ? 'pattern' : null;
}

export function needsValue(test: RequestTest): boolean {
  return test !== 'present' && test !== 'missing';
}

/** A path variable is always there, so only its value can be tested. */
export function testsFor(part: RequestPart): readonly RequestTest[] {
  return part === 'path' ? REQUEST_TESTS.filter(needsValue) : REQUEST_TESTS;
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
    case 'path':
      return /^[1-9]\d*$/.test(name);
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

/** The variables of a path, each with the text before it, such as "payment/{}". */
export function pathVariables(path: string): string[] {
  return path
    .split(VARIABLE)
    .slice(0, -1)
    .map((before) => `${before.split('/').slice(-2).join('/')}{}`);
}

/** Matches the whole path. One variable can be given a pattern of its own. */
export function pathPattern(path: string, position?: number, inner = ANY_SEGMENT): string {
  const [first = '', ...rest] = path.split(VARIABLE).map(escapePattern);
  const text = rest.reduce(
    (before, literal, index) => before + (index + 1 === position ? inner : ANY_SEGMENT) + literal,
    first,
  );
  // CEL's matches() looks for the pattern anywhere, so it is anchored to cover the whole path.
  return `^${text}$`;
}

/** Returns null for a pattern that the path field cannot show. */
export function pathOfPattern(pattern: string): string | null {
  if (!pattern.startsWith('^') || !pattern.endsWith('$')) {
    return null;
  }
  return pattern.slice(1, -1).split(ANY_SEGMENT).map(unescapePattern).join('{}');
}

/** Null when the path does not have the variable that the condition is about. */
export function writeCondition(condition: RequestCondition, path: string): string | null {
  if (condition.part === 'path' && Number(condition.name) > pathVariables(path).length) {
    return null;
  }
  // The opposite covers a request without the value too, so two stages can share one path and
  // every request still belongs to exactly one of them.
  if (condition.test === 'differs') {
    return `!(${writeClauses({ ...condition, test: 'equals' }, path)})`;
  }
  if (condition.test === 'missing') {
    return `!(${writeClauses({ ...condition, test: 'present' }, path)})`;
  }
  return writeClauses(condition, path);
}

/**
 * Reading a value that a request does not have is an error in CEL, and Guardian does not let a
 * request pass on an error. So every condition first asks whether the value is there.
 */
function writeClauses({ part, name, test, value }: RequestCondition, path: string): string {
  const pattern = test === 'matches' ? `(?:${value})` : escapePattern(value);
  if (part === 'path') {
    return `request.path.matches(${quote(pathPattern(path, Number(name), pattern))})`;
  }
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
export function parseConditions(
  clauses: readonly string[],
  path: string,
): RequestCondition[] | null {
  const conditions: RequestCondition[] = [];
  let start = 0;
  while (start < clauses.length) {
    let end = clauses.length;
    let condition: RequestCondition | null = null;
    // Asking whether a value is there is a condition of its own or the start of a longer one.
    while (condition === null && end > start) {
      condition = parseCondition(clauses.slice(start, end), path);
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

function parseCondition(clauses: readonly string[], path: string): RequestCondition | null {
  const source = clauses.join(' && ');
  const isOpposite = source.startsWith('!(') && source.endsWith(')') && clauses.length === 1;
  const inner = isOpposite ? splitClauses(source.slice(2, -1)) : clauses;
  const read = readClause(inner.at(-1) ?? '', path);
  if (read === null) {
    return null;
  }
  const condition = isOpposite ? oppositeOf(read) : read;
  const isSame =
    condition !== null &&
    conditionProblem(condition) === null &&
    writeCondition(condition, path) === source;
  return isSame ? condition : null;
}

function oppositeOf(condition: RequestCondition): RequestCondition | null {
  if (condition.test === 'equals') {
    return { ...condition, test: 'differs' };
  }
  return condition.test === 'present' ? { ...condition, test: 'missing' } : null;
}

const { STRING, NUMBER } = TOKENS;
const FIELD = String.raw`request\.body\.([\w.]+)`;
const ENTRY = String.raw`request\.(query|headers)\[(${STRING})\]`;
const CLAUSES = {
  isIn: new RegExp(String.raw`^(${STRING}) in request\.(query|headers)$`),
  isEqual: new RegExp(`^${ENTRY} == (${STRING})$`),
  isMatching: new RegExp(String.raw`^${ENTRY}\.matches\((${STRING})\)$`),
  bodyHas: new RegExp(String.raw`^has\(${FIELD}\)$`),
  bodyIsEqual: new RegExp(`^${FIELD} == (${STRING}|${NUMBER}|true|false|null)$`),
  bodyIsMatching: new RegExp(String.raw`^string\(${FIELD}\)\.matches\((${STRING})\)$`),
  pathIsMatching: new RegExp(String.raw`^request\.path\.matches\((${STRING})\)$`),
};

/** Reads the last clause of a condition, which has all of it. The clauses before only guard it. */
function readClause(clause: string, path: string): RequestCondition | null {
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
    })) ??
    read(CLAUSES.pathIsMatching, (literal) => readVariable(unquote(literal), path))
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

function readVariable(pattern: string, path: string): RequestCondition | null {
  // It cannot be part of a path, so it shows where the variable is.
  const hole = '\n';
  for (let position = 1; position <= pathVariables(path).length; position += 1) {
    const [before = '', after = ''] = pathPattern(path, position, hole).split(hole);
    if (
      pattern.length > before.length + after.length &&
      pattern.startsWith(before) &&
      pattern.endsWith(after)
    ) {
      const inner = pattern.slice(before.length, pattern.length - after.length);
      if (inner !== ANY_SEGMENT) {
        return { part: 'path', name: String(position), ...readPattern(inner) };
      }
    }
  }
  return null;
}

function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function unescapePattern(text: string): string {
  return text.replace(/\\([.*+?^${}()|[\]\\])/g, '$1');
}

export const REQUEST_PART_LABELS: Record<RequestPart, string> = {
  query: 'Query parameter',
  header: 'Header',
  cookie: 'Cookie',
  body: 'Body field',
  path: 'Path variable',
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

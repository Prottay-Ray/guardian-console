/** Fields the server knows. It rejects any other field of request and response. */
export const REQUEST_FIELDS = ['method', 'path', 'headers', 'query', 'body', 'segments'] as const;
export const RESPONSE_FIELDS = ['statusCode', 'headers', 'body'] as const;

export type ExpressionKind =
  'requestMatcher' | 'lookupParams' | 'indexParams' | 'requestValidator' | 'responseValidator';

export type CelVariable = 'request' | 'response' | 'context';

export const VARIABLES: Record<ExpressionKind, readonly CelVariable[]> = {
  requestMatcher: ['request'],
  lookupParams: ['request'],
  indexParams: ['context'],
  requestValidator: ['request', 'context'],
  responseValidator: ['request', 'response', 'context'],
};

const STRING = String.raw`"(?:[^"\\\n]|\\["\\nrt])*"`;
const PATH = String.raw`(?:request|response|context)(?:\.[A-Za-z_]\w*|\[${STRING}\]|\[\d+\])+`;
/** A value as a text, to compare a number with a text. */
const AS_TEXT = String.raw`string\(${PATH}\)`;
const NUMBER = String.raw`-?\d+(?:\.\d+)?`;

export const PATH_PATTERN = new RegExp(`^${PATH}$`);
export const AS_TEXT_PATTERN = new RegExp(`^string\\((${PATH})\\)$`);
export const LITERAL_PATTERN = new RegExp(`^(?:${STRING}|${NUMBER}|true|false|null)$`);
/** What is inside of `string(…)`. Anything else stays as it is. */
export function withoutText(operand: string): string {
  return AS_TEXT_PATTERN.exec(operand)?.[1] ?? operand;
}

/** See `writeUnfinished`. */
const UNFINISHED = `<${STRING}>`;
const UNFINISHED_PATTERN = new RegExp(`^${UNFINISHED}$`);
export const TOKENS = { STRING, PATH, AS_TEXT, NUMBER, UNFINISHED } as const;

const AND = ' && ';
const CLAUSE_TOKEN = new RegExp(`${STRING}|[()]|${AND}`, 'g');

const ESCAPES: Record<string, string> = {
  '\\': '\\\\',
  '"': '\\"',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
};

export function quote(value: string): string {
  return `"${value.replace(/[\\"\n\r\t]/g, (char) => ESCAPES[char] ?? char)}"`;
}

export function unquote(literal: string): string {
  return literal.slice(1, -1).replace(/\\(.)/g, (_, char: string) => {
    const control: Record<string, string> = { n: '\n', r: '\r', t: '\t' };
    return control[char] ?? char;
  });
}

/**
 * Puts something that is not finished into an expression, such as a field with half of its name. No
 * expression can contain this, so the server refuses the flow until it is finished. If a form kept
 * it to itself, the check would be missing without anyone noticing.
 */
export function writeUnfinished(text: string): string {
  return `<${quote(text)}>`;
}

/** What was typed, for an unfinished part as well as for any other one. */
export function readPart(source: string): string {
  return UNFINISHED_PATTERN.test(source) ? unquote(source.slice(1, -1)) : source;
}

/**
 * A form may only show an expression that it would write back character for character. Anything
 * else stays an expression, so opening a form never rewrites what someone typed.
 */
export function exactly<T>(
  source: string,
  parsed: T | null,
  write: (value: T) => string,
): T | null {
  return parsed !== null && write(parsed) === source ? parsed : null;
}

/** The parts of an expression that must all be true. Looks past text and brackets. */
export function splitClauses(source: string): string[] {
  const clauses: string[] = [];
  let depth = 0;
  let start = 0;
  for (const { 0: token, index } of source.matchAll(CLAUSE_TOKEN)) {
    if (token === '(') {
      depth += 1;
    } else if (token === ')') {
      depth -= 1;
    } else if (token === AND && depth === 0) {
      clauses.push(source.slice(start, index));
      start = index + AND.length;
    }
  }
  return [...clauses, source.slice(start)];
}

/** Makes a text match only itself within a pattern. */
export function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function unescapePattern(text: string): string {
  return text.replace(/\\([.*+?^${}()|[\]\\])/g, '$1');
}

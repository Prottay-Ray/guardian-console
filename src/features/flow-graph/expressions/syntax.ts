/** Fields the server knows. It rejects any other field of request and response. */
export const REQUEST_FIELDS = ['method', 'path', 'headers', 'query', 'body', 'route'] as const;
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
const PATH = String.raw`(?:request|response|context)(?:\.[A-Za-z_]\w*|\[${STRING}\])+`;
const NUMBER = String.raw`-?\d+(?:\.\d+)?`;

export const PATH_PATTERN = new RegExp(`^${PATH}$`);
export const LITERAL_PATTERN = new RegExp(`^(?:${STRING}|${NUMBER}|true|false|null)$`);
export const TOKENS = { STRING, PATH, NUMBER } as const;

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

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseMatcher, summarizeMatcher, writeMatcher } from './matcher';
import { pathVariables } from './path-pattern';
import {
  conditionProblem,
  REQUEST_PARTS,
  testsFor,
  type RequestCondition,
} from './request-conditions';

const PATH = '/api/v1/payment/{}/details/{}';

function write(condition: Partial<RequestCondition>, path = '/a'): string {
  const full: RequestCondition = {
    part: 'query',
    name: 'type',
    test: 'equals',
    value: 'card',
    ...condition,
  };
  const source = writeMatcher({ method: 'GET', path, conditions: [full] });
  return source.split(' && ').slice(2).join(' && ');
}

const anyCondition = fc
  .record({
    part: fc.constantFrom(...REQUEST_PARTS),
    test: fc.nat(),
    text: fc.string({ minLength: 1, maxLength: 12 }),
    name: fc.stringMatching(/^[a-z_][a-z0-9_]{0,6}(\.[a-z_][a-z0-9_]{0,6})?$/),
    position: fc.constantFrom('1', '2'),
    value: fc.oneof(
      fc.string({ maxLength: 12 }),
      fc.constantFrom(
        '12',
        '"12"',
        'true',
        '[0-9]+',
        '(a|b)',
        '[()]',
        '[^/]+',
        '\\)',
        'a && b',
        '; ',
        '$',
        ')',
      ),
    ),
  })
  .map(({ part, test, text, name, position, value }): RequestCondition => {
    const tests = testsFor(part);
    const names = { query: text, header: name, cookie: name, body: name, path: position };
    return {
      part,
      name: names[part],
      test: tests[test % tests.length] ?? 'equals',
      value,
    };
  })
  .filter((condition) => conditionProblem(condition) === null);

describe('conditions of a request', () => {
  it('asks whether a value is there before it reads the value', () => {
    expect(write({})).toBe('"type" in request.query && request.query["type"] == "card"');
    expect(write({ part: 'header', name: 'X-Channel', value: 'web' })).toBe(
      '"x-channel" in request.headers && request.headers["x-channel"] == "web"',
    );
    expect(write({ part: 'body', name: 'payment.type' })).toBe(
      'has(request.body.payment) && has(request.body.payment.type) && request.body.payment.type == "card"',
    );
  });

  it('finds a cookie by its whole name and value', () => {
    const source = write({ part: 'cookie', name: 'plan', value: 'a.b' });
    const [, literal = '""'] = /matches\((".*")\)/.exec(source) ?? [];
    const pattern = new RegExp(JSON.parse(literal) as string);
    expect(pattern.test('x=1; plan=a.b; y=2')).toBe(true);
    expect(pattern.test('plan=a.b')).toBe(true);
    expect(pattern.test('my-plan=a.b')).toBe(false);
    expect(pattern.test('plan=a.bc')).toBe(false);
    expect(pattern.test('plan=axb')).toBe(false);
  });

  it('tests the path only once', () => {
    const request = (...conditions: RequestCondition[]) =>
      writeMatcher({ method: 'GET', path: PATH, conditions }).split(' && ').slice(1);
    const first: RequestCondition = { part: 'path', name: '1', test: 'equals', value: '4.2' };
    const second: RequestCondition = { part: 'path', name: '2', test: 'matches', value: '[0-9]+' };
    expect(request(second, first)).toEqual([
      String.raw`request.path.matches("^/api/v1/payment/(4\\.2)/details/(?:[0-9]+)$")`,
    ]);
    expect(pathVariables(PATH)).toEqual(['payment/{}', 'details/{}']);
  });

  it('gives a path variable a test of its own when one pattern cannot say it', () => {
    expect(write({ part: 'path', name: '1', test: 'differs', value: '42' }, PATH)).toBe(
      '!(request.path.matches("^/api/v1/payment/42/details/[^/]+$"))',
    );
  });

  it('still shows what the form wrote with a second test of the path', () => {
    const start = 'request.method == "POST" && request.path.matches("^/payment/[^/]+/details$")';
    const old = `${start} && request.path.matches("^/payment/1234/details$")`;
    const match = parseMatcher(old);
    expect(match).toEqual({
      method: 'POST',
      path: '/payment/{}/details',
      conditions: [{ part: 'path', name: '1', test: 'equals', value: '1234' }],
    });
    expect(match && writeMatcher(match)).toBe(
      'request.method == "POST" && request.path.matches("^/payment/(1234)/details$")',
    );
  });

  it('leaves out a variable that the path does not have', () => {
    expect(write({ part: 'path', name: '3', value: '42' }, PATH)).toBe('');
  });

  it('makes "is not" the exact opposite of "equals"', () => {
    expect(write({ test: 'differs' })).toBe(`!(${write({ test: 'equals' })})`);
    expect(write({ test: 'missing' })).toBe(`!(${write({ test: 'present' })})`);
  });

  it('compares a body field as a number unless it is in quotes', () => {
    const last = (value: string) => write({ part: 'body', name: 'n', value }).split(' == ')[1];
    expect(['5', 'true', '"5"', 'five'].map(last)).toEqual(['5', 'true', '"5"', '"five"']);
  });

  it.each<[string, Partial<RequestCondition>]>([
    ['a name', { name: '' }],
    ['a header without spaces', { part: 'header', name: 'x y' }],
    ['a field with dots', { part: 'body', name: 'a-b' }],
    ['a field that CEL can read', { part: 'body', name: 'a.in' }],
    ['a value', { value: '' }],
    ['a value within one segment', { part: 'path', name: '1', value: 'a/b' }],
    ['a pattern that closes', { test: 'matches', value: 'a)|(b' }],
    ['a pattern that RE2 has', { test: 'matches', value: '(?=a)' }],
  ])('needs %s', (_, change) => {
    const condition: RequestCondition = { part: 'query', name: 'n', test: 'equals', value: 'v' };
    expect(conditionProblem(condition)).toBeNull();
    expect(conditionProblem({ ...condition, ...change })).not.toBeNull();
  });

  it('reads back every form it wrote', async () => {
    await fc.assert(
      fc.property(fc.array(anyCondition, { maxLength: 4 }), (conditions) => {
        const source = writeMatcher({ method: 'POST', path: PATH, conditions });
        const parsed = parseMatcher(source);
        expect(parsed?.path, source).toBe(PATH);
        expect(parsed?.conditions).toHaveLength(conditions.length);
        expect(parsed && writeMatcher(parsed)).toBe(source);
      }),
    );
  });

  it('keeps each condition apart', () => {
    const conditions: RequestCondition[] = [
      { part: 'body', name: 'a', test: 'present', value: '' },
      { part: 'body', name: 'a', test: 'equals', value: '5' },
      { part: 'path', name: '2', test: 'differs', value: 'x' },
      { part: 'cookie', name: 'plan', test: 'present', value: '' },
      { part: 'cookie', name: 'plan', test: 'matches', value: 'a|b' },
      { part: 'header', name: 'x-a', test: 'missing', value: '' },
      { part: 'query', name: 'q', test: 'equals', value: ' && ' },
    ];
    const source = writeMatcher({ method: 'POST', path: PATH, conditions });
    expect(parseMatcher(source)?.conditions).toEqual(conditions);
    expect(summarizeMatcher(source)).toBe(`POST ${PATH} + 7 conditions`);
  });

  it.each([
    'request.query["a"] == "b"',
    'request.body.a > 5',
    '"X-Channel" in request.headers',
    '("a" in request.query)',
    '!("a" in request.query && request.query["a"] == "")',
  ])('leaves %s to the expression editor', (clause) => {
    expect(parseMatcher(`request.method == "GET" && request.path == "/a" && ${clause}`)).toBeNull();
  });
});

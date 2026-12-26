import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseMatcher, summarizeMatcher, writeMatcher } from './matcher';
import {
  conditionProblem,
  needsValue,
  REQUEST_PARTS,
  REQUEST_TESTS,
  type RequestCondition,
} from './request-conditions';

const PATH = '/api/v1/payment/{}/details';

function write(condition: Partial<RequestCondition>): string {
  const full: RequestCondition = {
    part: 'query',
    name: 'type',
    test: 'equals',
    value: 'card',
    ...condition,
  };
  const source = writeMatcher({ method: 'GET', path: '/a', conditions: [full] });
  return source.split(' && ').slice(2).join(' && ');
}

const anyCondition = fc
  .record({
    part: fc.constantFrom(...REQUEST_PARTS),
    test: fc.constantFrom(...REQUEST_TESTS),
    text: fc.string({ minLength: 1, maxLength: 12 }),
    name: fc.stringMatching(/^[a-z_][a-z0-9_]{0,6}(\.[a-z_][a-z0-9_]{0,6})?$/),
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
  .map(({ part, test, text, name, value }): RequestCondition => ({
    part,
    name: part === 'query' ? text : name,
    test,
    value,
  }))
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

  it('reads back conditions that are not finished', async () => {
    const condition = fc
      .record({
        part: fc.constantFrom(...REQUEST_PARTS),
        test: fc.constantFrom(...REQUEST_TESTS),
        name: fc.oneof(fc.string(), fc.constantFrom('', 'a', 'x y', 'a.b')),
        value: fc.oneof(fc.string(), fc.constantFrom('', '(', 'a && b')),
      })
      .filter((it) => conditionProblem(it) !== null)
      // Without a comparison there is no value to keep.
      .map((it) => (needsValue(it.test) ? it : { ...it, value: '' }));
    await fc.assert(
      fc.property(fc.array(condition, { maxLength: 3 }), anyCondition, (conditions, finished) => {
        const source = writeMatcher({ method: 'POST', path: '/a', conditions });
        expect(parseMatcher(source)?.conditions).toEqual(conditions);
        const mixed = [finished, ...conditions];
        const both = writeMatcher({ method: 'POST', path: '/a', conditions: mixed });
        expect(parseMatcher(both)?.conditions).toHaveLength(mixed.length);
      }),
    );
  });

  it('keeps each condition apart', () => {
    const conditions: RequestCondition[] = [
      { part: 'body', name: 'a', test: 'present', value: '' },
      { part: 'body', name: 'a', test: 'equals', value: '5' },
      { part: 'cookie', name: 'plan', test: 'present', value: '' },
      { part: 'cookie', name: 'plan', test: 'matches', value: 'a|b' },
      { part: 'header', name: 'x-a', test: 'missing', value: '' },
      { part: 'query', name: 'q', test: 'equals', value: ' && ' },
    ];
    const source = writeMatcher({ method: 'POST', path: PATH, conditions });
    expect(parseMatcher(source)?.conditions).toEqual(conditions);
    expect(summarizeMatcher(source)).toBe(`POST ${PATH} + 6 conditions`);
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

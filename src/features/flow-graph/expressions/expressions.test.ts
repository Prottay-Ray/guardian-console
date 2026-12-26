import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseGroups, writeGroups } from './groups';
import { METHODS, parseMatcher, summarizeMatcher, writeMatcher } from './matcher';
import {
  OPERATORS,
  parseComparisons,
  parseResponseCheck,
  writeComparisons,
  writeResponseCheck,
} from './rules';
import { quote, unquote } from './syntax';
import { unfinishedText } from './unfinished';

const identifier = fc.stringMatching(/^[A-Za-z_]\w{0,8}$/);
const path = fc
  .tuple(
    fc.constantFrom('request', 'response', 'context'),
    fc.array(
      fc.oneof(
        identifier.map((name) => `.${name}`),
        fc.string().map((key) => `[${quote(key)}]`),
      ),
      { minLength: 1, maxLength: 3 },
    ),
  )
  .map(([root, rest]) => root + rest.join(''));
const literal = fc.oneof(
  fc.string().map(quote),
  fc.integer().map(String),
  fc.constantFrom('true', 'false', 'null'),
);
const comparison = fc.record({
  left: path,
  operator: fc.constantFrom(...OPERATORS),
  right: fc.oneof(path, literal),
});

describe('quoting', () => {
  it('reads back any text', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (text) => unquote(quote(text)) === text),
    );
  });
});

describe('request matcher', () => {
  it('writes an exact path', () => {
    expect(writeMatcher({ method: 'POST', path: '/payments', conditions: [] })).toBe(
      'request.method == "POST" && request.path == "/payments"',
    );
  });

  it('anchors a path with parameters and escapes its literal parts', () => {
    expect(writeMatcher({ method: 'GET', path: '/v1.0/bookings/{id}', conditions: [] })).toBe(
      String.raw`request.method == "GET" && request.path.matches("^/v1\\.0/bookings/[^/]+$")`,
    );
  });

  it('reads back every path it wrote', async () => {
    const segment = fc.oneof(fc.stringMatching(/^[\w.~+*()$-]{1,8}$/), fc.constant('{id}'));
    await fc.assert(
      fc.property(fc.constantFrom(...METHODS), fc.array(segment), (method, segments) => {
        const source = writeMatcher({ method, path: `/${segments.join('/')}`, conditions: [] });
        const parsed = parseMatcher(source);
        expect(parsed).not.toBeNull();
        expect(parsed && writeMatcher(parsed)).toBe(source);
      }),
    );
  });

  it.each([
    'request.path == "/payments"',
    'request.method == "POST"  && request.path == "/payments"',
    'request.method == "POST" && request.path == "/a" || true',
    'request.method == "POST" && request.path.matches("/payments")',
    'request.method == "POST" && request.path.matches("^/(a|b)$")',
    'request.method == "POST" && request.path.matches("^/payment/(1234)/[^/]+$")',
    'request.method == "POST" && request.path.matches("/payment/[^/]+")',
    "request.method == 'POST' && request.path == '/payments'",
  ])('leaves %s to the expression editor', (source) => {
    expect(parseMatcher(source)).toBeNull();
  });

  it('summarizes for the canvas', () => {
    expect(summarizeMatcher('request.method == "POST" && request.path == "/a"')).toBe('POST /a');
    const post = 'request.method == "POST" && request.path == "/a"';
    expect(summarizeMatcher(`${post} && request.body.amount > 5`)).toBe('POST /a + conditions');
    expect(summarizeMatcher(`${post} || true`)).toBe(`${post} || true`);
    expect(summarizeMatcher('request.path == "/a"')).toBe('request.path == "/a"');
    expect(summarizeMatcher(null)).toBeNull();
  });
});

describe('groups', () => {
  it('does not split a header name that contains a comma', () => {
    const source = '{"a": [request.headers["x, y"], request.body.id]}';
    expect(parseGroups(source)?.[0]?.values).toEqual([
      'request.headers["x, y"]',
      'request.body.id',
    ]);
  });

  it('reads the example from the specification', () => {
    expect(parseGroups('{"booking_user": [request.body.bookingId, request.body.userId]}')).toEqual([
      { name: 'booking_user', values: ['request.body.bookingId', 'request.body.userId'] },
    ]);
  });

  it('reads back every form it wrote', async () => {
    const simplePath = fc
      .tuple(fc.constantFrom('request.body', 'context'), identifier)
      .map(([root, name]) => `${root}.${name}`);
    const group = fc.record({ name: fc.string(), values: fc.array(simplePath, { maxLength: 4 }) });
    await fc.assert(
      fc.property(fc.array(group, { minLength: 1, maxLength: 4 }), (groups) => {
        expect(parseGroups(writeGroups(groups))).toEqual(groups);
      }),
    );
  });

  it.each([
    'has(request.body.id) ? {"a": [request.body.id]} : {"b": [request.body.x]}',
    '{"a": [string(request.body.id)]}',
    '{"a":[request.body.id]}',
    '{request.body.name: [request.body.id]}',
  ])('leaves %s to the expression editor', (source) => {
    expect(parseGroups(source)).toBeNull();
  });
});

describe('comparisons', () => {
  it('reads back every form it wrote', async () => {
    await fc.assert(
      fc.property(fc.array(comparison, { minLength: 1, maxLength: 4 }), (comparisons) => {
        expect(parseComparisons(writeComparisons(comparisons))).toEqual(comparisons);
      }),
    );
  });

  it('never changes an expression it accepts', async () => {
    const noise = fc.array(
      fc.constantFrom(' && ', ' || ', ' == ', ' ', '(', ')', '!', 'request.body.a', '"x"', '1'),
    );
    await fc.assert(
      fc.property(noise, (parts) => {
        const source = parts.join('');
        const parsed = parseComparisons(source);
        return parsed === null || writeComparisons(parsed) === source;
      }),
    );
  });

  it('recognizes the success check', async () => {
    const success = 'response.statusCode >= 200 && response.statusCode < 300';
    expect(parseResponseCheck(success)).toEqual({ requiresSuccess: true, comparisons: [] });
    await fc.assert(
      fc.property(fc.boolean(), fc.array(comparison, { maxLength: 3 }), (requiresSuccess, rows) => {
        const source = writeResponseCheck({ requiresSuccess, comparisons: rows });
        const parsed = parseResponseCheck(source);
        expect(parsed && writeResponseCheck(parsed)).toBe(source);
      }),
    );
  });
});

describe('unfinished parts', () => {
  const anything = fc.oneof(
    fc.string(),
    fc.constantFrom('', 'request.', 'EUR', '2026-01-01', 'size(x)', '"a', 'a && b', '<"">', ' > '),
  );

  it('come back as they were typed', async () => {
    const row = fc.record({
      left: anything,
      operator: fc.constantFrom(...OPERATORS),
      right: anything,
    });
    const group = fc.record({ name: anything, values: fc.array(anything, { maxLength: 3 }) });
    await fc.assert(
      fc.property(
        fc.array(row, { minLength: 1, maxLength: 3 }),
        fc.array(group, { minLength: 1, maxLength: 3 }),
        (rows, groups) => {
          expect(parseComparisons(writeComparisons(rows))).toEqual(rows);
          expect(parseGroups(writeGroups(groups))).toEqual(groups);
        },
      ),
    );
  });

  it('are marked, also when CEL could read them as something else', () => {
    // CEL would subtract, and the check would never be true.
    const rows = [{ left: 'request.body.date', operator: '==', right: '2026-01-01' }] as const;
    expect(writeComparisons(rows)).toBe('request.body.date == <"2026-01-01">');
  });

  it('are named by their place', () => {
    const post = 'request.method == "POST"';
    expect(unfinishedText('requestValidator', 'request.body.a == 1')).toBeNull();
    expect(unfinishedText('requestValidator', 'request.body.a == 1 && context.b == <"">')).toBe(
      'Condition 2 of the request check is not finished. Complete or remove it',
    );
    expect(unfinishedText('responseValidator', '<""> == <""> && <""> == 1')).toBe(
      'Conditions 1, 2 of the response check are not finished. Complete or remove them',
    );
    expect(unfinishedText('requestMatcher', `${post} && request.path == <"">`)).toMatch(/^Enter/);
    expect(unfinishedText('requestMatcher', `${post} && request.path == <"a">`)).toMatch(/slash/);
    expect(
      unfinishedText(
        'requestMatcher',
        `${post} && request.path == "/a" && has(request.body[<"">])`,
      ),
    ).toMatch(/^Condition 1 of the request is/);
    expect(unfinishedText('lookupParams', '{"": [request.body.a]}')).toMatch(/^Group 1 of the/);
    expect(unfinishedText('indexParams', '{"a": [context.a]}')).toBeNull();
    expect(unfinishedText('requestValidator', 'this is not a form')).toBeNull();
  });
});

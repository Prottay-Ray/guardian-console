import { describe, expect, it } from 'vitest';
import { parseMatcher, summarizeMatcher, writeMatcher } from './matcher';
import { changingSegments, examplePath, pathProblem, readPath, writePath } from './path';
import { unfinishedText } from './unfinished';

const PATTERN = 'request.path.matches("^/orders/[^/]+/payment$")';

describe('a part that changes', () => {
  it.each([
    '{}',
    '{id}',
    ':id',
    ':order-id',
    '*',
    '<id>',
    '<int:id>',
    '{id:[0-9]+}',
    '{id:[0-9]{3}}',
  ])('can be written as %s', (part) => {
    const path = `/orders/${part}/payment`;
    expect(pathProblem({ path })).toBeNull();
    expect(writePath({ path })).toBe(PATTERN);
    expect(changingSegments(path)).toEqual([part]);
    expect(examplePath(path, '123')).toBe('/orders/123/payment');
  });

  it('reads each of them back as {}', () => {
    expect(readPath(PATTERN)).toEqual({ path: '/orders/{}/payment' });
  });

  it.each(['/v1/users:search', '/files/*.json', '/a<b>c', '/a:id', '/:', '/orders/1*'])(
    'is not in %s, which only contains such a character',
    (path) => {
      expect(writePath({ path })).toBe(`request.path == "${path}"`);
      expect(readPath(`request.path == "${path}"`)).toEqual({ path });
      expect(changingSegments(path)).toEqual([]);
    },
  );

  it('can be inside of a segment in braces, also twice', () => {
    expect(writePath({ path: '/{a}-{b}/trip-{id}' })).toBe(
      'request.path.matches("^/[^/]+-[^/]+/trip-[^/]+$")',
    );
  });
});

describe('a part that a form cannot say', () => {
  it.each(['**', '*rest', '{*rest}', ':rest*', ':rest+'])('refuses %s for several', (part) => {
    const path = `/files/${part}`;
    expect(pathProblem({ path })).toEqual({ kind: 'several', part });
    const source = writeMatcher({ method: 'GET', path, conditions: [] });
    // The server refuses this until somebody finishes it.
    expect(source).toContain(`request.path == <"${path}">`);
    expect(parseMatcher(source)).toEqual({ method: 'GET', path, conditions: [] });
    expect(unfinishedText('requestMatcher', source)).toMatch(
      /can stand for several parts.*Use \{\}.*request\.path\.matches\("\^\/files\/\.\+\$"\)/,
    );
  });

  it('refuses a part that can be missing', () => {
    expect(pathProblem({ path: '/orders/:id?' })).toEqual({ kind: 'optional', part: ':id?' });
  });
});

describe('a stored path that takes such a part as it stands', () => {
  it.each([
    ['request.path == "/orders/:id/payment"', '/orders/:id/payment', ':id'],
    ['request.path == "/orders/{}/payment"', '/orders/{}/payment', '{}'],
    ['request.path == "/files/**"', '/files/**', '**'],
    // The form wrote this before it knew the names of other tools.
    ['request.path.matches("^/orders/:id/items/[^/]+$")', '/orders/:id/items/{}', ':id'],
  ])('stays %s, and says so', (clause, path, part) => {
    const source = `request.method == "POST" && ${clause}`;
    const match = parseMatcher(source);
    expect(match).toMatchObject({ path, storedPath: clause });
    expect(match && pathProblem(match)?.part).toBe(part);
    expect(match && writeMatcher(match)).toBe(source);
    // Another change of the request does not touch it either.
    expect(match && writeMatcher({ ...match, method: 'PUT' })).toBe(
      `request.method == "PUT" && ${clause}`,
    );
    expect(summarizeMatcher(source)).toBe(`POST ${path}`);
  });

  it('fits any value once somebody wants that', () => {
    const match = parseMatcher('request.method == "POST" && request.path == "/orders/:id/payment"');
    expect(match && writeMatcher({ ...match, storedPath: undefined })).toBe(
      `request.method == "POST" && ${PATTERN}`,
    );
  });

  it('leaves everything else to the expression', () => {
    expect(readPath('request.path == "/trip-{id}"')).toBeNull();
    expect(readPath('request.path.matches("^/files/.+$")')).toBeNull();
    expect(readPath('request.path.matches("/orders/:id")')).toBeNull();
  });
});

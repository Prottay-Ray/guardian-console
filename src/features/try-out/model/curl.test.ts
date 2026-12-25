import { describe, expect, it } from 'vitest';
import { readCurl } from './curl';

function read(source: string) {
  const pasted = readCurl(source);
  if (typeof pasted === 'string') {
    throw new Error(pasted);
  }
  return pasted;
}

function first(source: string) {
  const [step] = read(source).steps;
  if (!step) {
    throw new Error('No step');
  }
  return step;
}

describe('a command from the network tab of a browser', () => {
  const pasted = read(`curl 'https://shop.example.com/payments?type=card' \\
  -H 'accept: application/json' \\
  -H 'authorization: Bearer eyJhbGciOi' \\
  -H 'content-type: application/json' \\
  -H 'x-api-key: 12345' \\
  -b 'session=abc; theme=dark' \\
  --data-raw $'{"note":"it\\'s \\u0021","amount":500}' \\
  --compressed`);

  it('becomes a request without the host', () => {
    expect(pasted.steps).toHaveLength(1);
    expect(pasted.steps[0]).toMatchObject({
      method: 'POST',
      target: '/payments?type=card',
      body: `{"note":"it's !","amount":500}`,
    });
  });

  it('loses its secrets', () => {
    expect(pasted.removed).toEqual(['authorization', 'x-api-key', 'Cookie']);
    expect(pasted.steps[0]?.headers).toBe(
      [
        'accept: application/json',
        'authorization: removed',
        'content-type: application/json',
        'x-api-key: removed',
        'Cookie: removed',
      ].join('\n'),
    );
  });
});

describe('the options of curl', () => {
  it.each([
    ['curl localhost:8080/bookings', 'GET', '/bookings'],
    ['curl http://localhost:8080', 'GET', '/'],
    ['curl https://user:pass@host.test/a#part', 'GET', '/a'],
    ['curl -XDELETE host.test/bookings/1', 'DELETE', '/bookings/1'],
    ['curl -sSLX put host.test/a', 'PUT', '/a'],
    ['curl -I host.test/a', 'HEAD', '/a'],
    [
      'curl -G -d a=1 --data-urlencode "q=x y&z" host.test/find?b=2',
      'GET',
      '/find?b=2&a=1&q=x%20y%26z',
    ],
    ['curl -U me:hunter2 --pass hunter2 host.test/a', 'GET', '/a'],
    ['curl -o out.json --max-time 5 --url host.test/a', 'GET', '/a'],
  ])('%s', (source, method, target) => {
    expect(first(source)).toMatchObject({ method, target, body: '' });
  });

  it('sends data as a form, unless told otherwise', () => {
    expect(first('curl host.test/a -d a=1 -d b=2')).toMatchObject({
      method: 'POST',
      body: 'a=1&b=2',
      headers: 'Content-Type: application/x-www-form-urlencoded',
    });
    expect(first(`curl host.test/a --json '{"a":1}'`)).toMatchObject({
      body: '{"a":1}',
      headers: 'Content-Type: application/json\nAccept: application/json',
    });
  });

  it('never keeps a password, in whatever way it is given', () => {
    const { steps, removed } = read('curl -u me:hunter2 host.test/a');
    expect(JSON.stringify(steps)).not.toContain('hunter2');
    expect(removed).toEqual(['Authorization']);
  });

  it('names files and forms that it cannot read', () => {
    const { files, ignored, steps } = read(
      'curl host.test/a -d @body.json; curl host.test/b -F a=@b',
    );
    expect(files).toEqual(['body.json']);
    expect(ignored).toEqual(['-F']);
    expect(steps).toHaveLength(2);
  });
});

it('reads several commands as several requests', () => {
  expect(
    read('curl host.test/a\n\ncurl host.test/b && curl host.test/c | jq .').steps.map(
      ({ target }) => target,
    ),
  ).toEqual(['/a', '/b', '/c']);
});

it.each([
  ['curl "https://host.test/a" ^\n  -H ^"accept: a^"', 'other-shell'],
  ['curl.exe https://host.test/a', 'other-shell'],
  ['Invoke-WebRequest -Uri "https://host.test/a"', 'other-shell'],
  ['GET /bookings', 'no-curl'],
  ['', 'no-curl'],
  ['curl -s', 'no-address'],
])('says what is wrong with %j', (source, problem) => {
  expect(readCurl(source)).toBe(problem);
});

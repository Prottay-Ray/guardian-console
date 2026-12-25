import { expect, it, vi } from 'vitest';
import { ApiError, isServerBusy } from './errors';
import { inTurn } from './in-turn';

const busy = (retryAfterSeconds: number) =>
  new ApiError({ code: 'SERVER_BUSY', status: 429, message: 'Busy', retryAfterSeconds });
const { signal } = new AbortController();

/** Something that ends when the test says so. */
function pending() {
  let finish: (value: string) => void = () => undefined;
  const run = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
  return { run, finish: (value: string) => finish(value) };
}

it('starts nothing before the last one has ended, even when nobody needs that any more', async () => {
  const outdated = new AbortController();
  const first = pending();
  const second = pending();
  const one = inTurn(first.run, outdated.signal);
  const two = inTurn(second.run, signal);
  await vi.waitFor(() => expect(first.run).toHaveBeenCalled());
  outdated.abort();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(second.run).not.toHaveBeenCalled();
  first.finish('one');
  await vi.waitFor(() => expect(second.run).toHaveBeenCalled());
  second.finish('two');
  expect(await Promise.all([one, two])).toEqual(['one', 'two']);
});

it('leaves out what became outdated while it waited', async () => {
  const outdated = new AbortController();
  const first = pending();
  const skipped = vi.fn(() => Promise.resolve());
  const one = inTurn(first.run, signal);
  const two = inTurn(skipped, outdated.signal);
  outdated.abort();
  await vi.waitFor(() => expect(first.run).toHaveBeenCalled());
  first.finish('one');
  await one;
  await expect(two).rejects.toMatchObject({ name: 'AbortError' });
  expect(skipped).not.toHaveBeenCalled();
});

it('asks a busy server a second time, after the time that it names', async () => {
  const run = vi.fn<() => Promise<string>>();
  run.mockRejectedValueOnce(busy(0.05)).mockResolvedValueOnce('done');
  const begin = Date.now();
  expect(await inTurn(run, signal)).toBe('done');
  expect(Date.now() - begin).toBeGreaterThanOrEqual(45);
});

it('asks it only twice, and then goes on with the next one', async () => {
  const run = vi.fn(() => Promise.reject(busy(0.01)));
  await expect(inTurn(run, signal)).rejects.toSatisfy(isServerBusy);
  expect(run).toHaveBeenCalledTimes(2);
  expect(await inTurn(() => Promise.resolve('next'), signal)).toBe('next');
});

it('repeats nothing else', async () => {
  const run = vi.fn(() => Promise.reject(new Error('Broken')));
  await expect(inTurn(run, signal)).rejects.toThrow('Broken');
  expect(run).toHaveBeenCalledOnce();
});

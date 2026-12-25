import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, csrfTokens, problem, startMockServer } from '@/test/server';
import { configureClient } from './client';
import { authApi, flowsApi, loadAll } from './endpoints';
import { ActionCancelledError, ApiError, hasCode, messageOf } from './errors';

const server = startMockServer();
const onUnauthenticated = vi.fn();
const onNetworkNotAllowed = vi.fn();
const confirmIdentity = vi.fn<() => Promise<boolean>>();

beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  onUnauthenticated.mockReset();
  onNetworkNotAllowed.mockReset();
  confirmIdentity.mockReset();
  configureClient({
    onAnswer: () => undefined,
    onUnauthenticated,
    onNetworkNotAllowed,
    confirmIdentity,
  });
  server.use(csrfTokens());
});

const failureOf = async (action: Promise<unknown>): Promise<unknown> =>
  action.then(
    () => null,
    (error: unknown) => error,
  );
const write = () => flowsApi.update(1, { name: 'Refunds' });
const flow = api('/flows/1');

it('tells when the network is refused, also before anyone signs in', async () => {
  server.use(http.get(api('/auth/csrf'), () => problem(403, 'NETWORK_NOT_ALLOWED')));
  expect(hasCode(await failureOf(authApi.signIn('a@b.test', 'x')), 'NETWORK_NOT_ALLOWED')).toBe(
    true,
  );
  expect(onNetworkNotAllowed).toHaveBeenCalled();
  expect(onUnauthenticated).not.toHaveBeenCalled();
});

describe('CSRF', () => {
  it('fetches a token before the first write and repeats once when it is outdated', async () => {
    const tokens: (string | null)[] = [];
    server.use(
      http.patch(flow, ({ request: sent }) => {
        const token = sent.headers.get('X-XSRF-TOKEN');
        tokens.push(token);
        return token === 'token-2' ? HttpResponse.json({}) : problem(403, 'ACCESS_DENIED');
      }),
    );
    await write();
    expect(tokens).toEqual(['token-1', 'token-2']);
  });

  it('gives up after one repetition, because the role may be missing', async () => {
    let calls = 0;
    server.use(
      http.patch(flow, () => {
        calls += 1;
        return problem(403, 'ACCESS_DENIED');
      }),
    );
    expect(hasCode(await failureOf(write()), 'ACCESS_DENIED')).toBe(true);
    expect(calls).toBe(2);
  });
});

describe('401', () => {
  it('reports a session that ended', async () => {
    server.use(http.patch(flow, () => problem(401, 'UNAUTHENTICATED')));
    await failureOf(write());
    expect(onUnauthenticated).toHaveBeenCalledOnce();
  });

  it('does not mistake a wrong password for a session that ended', async () => {
    server.use(http.post(api('/auth/login'), () => problem(401, 'INVALID_CREDENTIALS')));
    const error = await failureOf(authApi.signIn('a@example.test', 'wrong'));
    expect(hasCode(error, 'INVALID_CREDENTIALS')).toBe(true);
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });
});

describe('sensitive actions', () => {
  const guarded = () => {
    let isConfirmed = false;
    confirmIdentity.mockImplementation(() => {
      isConfirmed = true;
      return Promise.resolve(true);
    });
    server.use(
      http.patch(flow, () =>
        isConfirmed ? HttpResponse.json({ done: true }) : problem(403, 'REAUTHENTICATION_REQUIRED'),
      ),
    );
  };

  it('repeats the action once the password is confirmed', async () => {
    guarded();
    await expect(write()).resolves.toEqual({ done: true });
    expect(confirmIdentity).toHaveBeenCalledOnce();
  });

  it('stops without an error message when the user cancels', async () => {
    guarded();
    confirmIdentity.mockResolvedValue(false);
    expect(await failureOf(write())).toBeInstanceOf(ActionCancelledError);
  });
});

describe('error bodies', () => {
  const failWith = async (response: () => Response) => {
    server.use(http.patch(flow, response));
    const error = await failureOf(write());
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  };

  it('reads field messages of an invalid request', async () => {
    const errors = [{ field: 'name', message: 'is required' }];
    const error = await failWith(() => problem(400, 'INVALID_REQUEST', { errors }));
    expect(error.fieldErrors).toEqual(errors);
    expect(error.flowIssues).toBeNull();
    expect(error.requestId).toBe('request-1');
  });

  it('reads validation issues of an invalid flow from the same property', async () => {
    const errors = [{ code: 'NO_END', message: 'No end', stageKey: null, field: 'connectors' }];
    const error = await failWith(() => problem(422, 'FLOW_INVALID', { errors, warnings: [] }));
    expect(error.fieldErrors).toEqual([]);
    expect(error.flowIssues).toEqual({ errors, warnings: [] });
  });

  it('reads the flows that use a service', async () => {
    const inUse = { flows: [{ id: 3, name: 'Booking checkout' }], flowCount: 21 };
    const error = await failWith(() => problem(409, 'SERVICE_IN_USE', inUse));
    expect(error.flowsInUse).toEqual(inUse);
    expect((await failWith(() => problem(409, 'CONFLICT'))).flowsInUse).toBeNull();
  });

  it('says which access is missing, and what else is in the way', async () => {
    let requests = 0;
    const denied = await failWith(() => {
      requests += 1;
      return problem(403, 'ACCESS_DENIED', { requiredLevel: 'MANAGER' });
    });
    // A new token would not help.
    expect(requests).toBe(1);
    expect(denied.requiredLevel).toBe('MANAGER');
    expect(messageOf(denied)).toContain('Manager');
    const taken = await failWith(() => problem(409, 'SETTING_EXISTS', { audienceIds: ['team-a'] }));
    expect(taken.audienceIds).toEqual(['team-a']);
    const missing = await failWith(() =>
      problem(409, 'SERVICE_NOT_IN_PROJECT', { services: ['payments'] }),
    );
    expect(missing.services).toEqual(['payments']);
  });

  it('copes with an answer that did not come from Guardian', async () => {
    const error = await failWith(() => new HttpResponse('<h1>Bad gateway</h1>', { status: 502 }));
    expect(error.code).toBe('UNKNOWN');
    expect(error.isTransient).toBe(true);
    expect(error.message).not.toContain('<h1>');
  });

  it('says that the server cannot be reached', async () => {
    const error = await failWith(() => HttpResponse.error());
    expect(error.code).toBe('NETWORK');
    expect(error.isTransient).toBe(true);
  });
});

it('loads every page of a list', async () => {
  server.use(
    http.get(api('/flows'), ({ request: sent }) => {
      const cursor = new URL(sent.url).searchParams.get('cursor');
      return HttpResponse.json(
        cursor === null
          ? { items: [{ id: 1 }], nextCursor: 'next' }
          : { items: [{ id: 2 }], nextCursor: null },
      );
    }),
  );
  expect(await loadAll(flowsApi.list)).toEqual([{ id: 1 }, { id: 2 }]);
});

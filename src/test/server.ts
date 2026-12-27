import { cleanup } from '@testing-library/react';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { inWords } from '@/lib/known';

/**
 * Starts a mocked Guardian server for one test file. A test fails when a screen asks for something that
 * the test did not prepare, because a real server might not know it either.
 */
export function startMockServer() {
  const server = setupServer();
  const unknown = new Set<string>();
  server.events.on('request:unhandled', ({ request }) => {
    const { pathname, search } = new URL(request.url);
    unknown.add(`${request.method} ${pathname}${search}`);
  });
  beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' });
    // Browsers resolve relative addresses against the page. Node does not.
    const { fetch } = globalThis;
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      fetch(new URL(input, window.location.href), init),
    );
  });
  // What a page still asks for while it closes says nothing about the next test.
  beforeEach(() => unknown.clear());
  afterEach(() => {
    cleanup();
    server.resetHandlers();
    expect([...unknown], 'requests that the mocked server does not know').toEqual([]);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    server.close();
  });
  return server;
}

export function api(path: string): string {
  return new URL(`/api/v1${path}`, window.location.href).href;
}

/** An error the way Guardian sends it. */
export function problem(status: number, code: string, extra: Record<string, unknown> = {}) {
  const body: JsonBodyType = {
    status,
    code,
    title: code,
    detail: `Detail of ${inWords(code).toLowerCase()}`,
    ...extra,
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json', 'X-Request-ID': 'request-1' },
  });
}

/** Hands out a new CSRF token with every call, as Guardian does after a sign-in. */
export function csrfTokens() {
  let count = 0;
  return http.get(api('/auth/csrf'), () => {
    count += 1;
    document.cookie = `XSRF-TOKEN=token-${count}; path=/`;
    return new HttpResponse(null, { status: 204 });
  });
}

/** Guardian has too much to check at the moment. */
export function serverBusy(retryAfterSeconds: number) {
  const response = problem(429, 'SERVER_BUSY');
  response.headers.set('Retry-After', String(retryAfterSeconds));
  return response;
}

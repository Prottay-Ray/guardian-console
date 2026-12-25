import { ActionCancelledError, ApiError, hasCode, toApiError } from './errors';
import type { paths } from './schema.gen';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Path = keyof paths;

export interface RequestOptions {
  path?: Record<string, string | number>;
  /** A list repeats the parameter, once for each value. */
  query?: Record<string, string | number | boolean | string[] | null | undefined>;
  json?: unknown;
  form?: Record<string, string>;
  signal?: AbortSignal;
}

interface ClientHandlers {
  /** The server answered, which keeps the session for longer. */
  onAnswer: () => void;
  /** The session ended on the server. */
  onUnauthenticated: () => void;
  /** Guardian refuses everything that comes from the network of this browser. */
  onNetworkNotAllowed: () => void;
  /** Resolves to true once the user has confirmed who they are and wants to go on. */
  confirmIdentity: () => Promise<boolean>;
}

const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_PATH = '/api/v1/auth/csrf';

let handlers: ClientHandlers = {
  onAnswer: () => undefined,
  onUnauthenticated: () => undefined,
  onNetworkNotAllowed: () => undefined,
  confirmIdentity: () => Promise.resolve(false),
};

export function configureClient(next: ClientHandlers): void {
  handlers = next;
}

export async function request<T>(
  method: Method,
  path: Path,
  options: RequestOptions = {},
): Promise<T> {
  try {
    return await sendWithCsrf<T>(method, path, options);
  } catch (error) {
    if (hasCode(error, 'REAUTHENTICATION_REQUIRED')) {
      if (!(await handlers.confirmIdentity())) {
        throw new ActionCancelledError();
      }
      // Not only once, because a confirmation can be too old again when the person goes on.
      return request<T>(method, path, options);
    }
    if (hasCode(error, 'UNAUTHENTICATED')) {
      handlers.onUnauthenticated();
    }
    throw error;
  }
}

export async function refreshCsrfToken(): Promise<void> {
  await send('GET', CSRF_PATH, {});
}

async function sendWithCsrf<T>(method: Method, path: Path, options: RequestOptions): Promise<T> {
  if (method === 'GET') {
    return send<T>(method, path, options);
  }
  if (readCsrfToken() === null) {
    await refreshCsrfToken();
  }
  const token = readCsrfToken();
  try {
    return await send<T>(method, path, options);
  } catch (error) {
    // An outdated token is refused before anything happens, so repeating the request with a new one is
    // safe. When a level is named, the access is missing and not the token.
    if (!hasCode(error, 'ACCESS_DENIED') || error.requiredLevel !== null) {
      throw error;
    }
    await refreshCsrfToken();
    if (readCsrfToken() === token) {
      throw error;
    }
    return send<T>(method, path, options);
  }
}

async function send<T>(method: Method, path: Path, options: RequestOptions): Promise<T> {
  const headers = new Headers({ Accept: 'application/json, application/problem+json' });
  const token = readCsrfToken();
  if (method !== 'GET' && token !== null) {
    headers.set('X-XSRF-TOKEN', token);
  }
  let body: BodyInit | undefined;
  if (options.form) {
    body = new URLSearchParams(options.form);
  } else if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.json);
  }

  const response = await fetchOrFail(buildUrl(path, options), {
    method,
    headers,
    body,
    signal: options.signal,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    const error = await toApiError(response);
    if (error.code === 'NETWORK_NOT_ALLOWED') {
      handlers.onNetworkNotAllowed();
    }
    throw error;
  }
  handlers.onAnswer();
  const text = await response.text();
  return (text === '' ? undefined : JSON.parse(text)) as T;
}

async function fetchOrFail(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (init.signal?.aborted) {
      throw error;
    }
    throw new ApiError({
      code: 'NETWORK',
      status: 0,
      message: 'Guardian cannot be reached. Check your connection and try again.',
    });
  }
}

function buildUrl(path: Path, options: RequestOptions): string {
  const filled = path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = options.path?.[name];
    if (value === undefined) {
      throw new Error(`Missing path parameter ${name} for ${path}`);
    }
    return encodeURIComponent(value);
  });
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(options.query ?? {})) {
    for (const single of Array.isArray(value) ? value : [value]) {
      if (single !== null && single !== undefined) {
        query.append(name, String(single));
      }
    }
  }
  const search = query.toString();
  return search ? `${filled}?${search}` : filled;
}

function readCsrfToken(): string | null {
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(`${CSRF_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1)) : null;
}

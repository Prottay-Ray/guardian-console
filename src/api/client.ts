import { ActionCancelledError, ApiError, hasCode, toApiError } from './errors';
import type { paths } from './schema.gen';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
// Spring Security handles sign-out, so it is missing from the OpenAPI document.
type Path = keyof paths | '/api/v1/auth/logout';

export interface RequestOptions {
  path?: Record<string, string | number>;
  query?: Record<string, string | number | boolean | null | undefined>;
  json?: unknown;
  form?: Record<string, string>;
  signal?: AbortSignal;
}

interface ClientHandlers {
  /** The session ended on the server. */
  onUnauthenticated: () => void;
  /** Resolves to true once the user has confirmed their password. */
  confirmPassword: () => Promise<boolean>;
}

const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_PATH = '/api/v1/auth/csrf';

let handlers: ClientHandlers = {
  onUnauthenticated: () => undefined,
  confirmPassword: () => Promise.resolve(false),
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
      if (!(await handlers.confirmPassword())) {
        throw new ActionCancelledError();
      }
      return sendWithCsrf<T>(method, path, options);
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
    throw await toApiError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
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
    if (value !== null && value !== undefined) {
      query.set(name, String(value));
    }
  }
  const search = query.toString();
  return search ? `${filled}?${search}` : filled;
}

function readCsrfToken(): string | null {
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(`${CSRF_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1)) : null;
}

import type { HeaderLine, TryRequest, TryStep } from '@/api/types';

/** A name with the text that somebody typed as its value. */
export interface NamedText {
  id: string;
  name: string;
  text: string;
}

/** One request as it is written in the form. */
export interface StepDraft {
  id: string;
  method: string;
  target: string;
  /** One line for each header, such as "Accept: text/html". */
  headers: string;
  body: string;
  /** As typed, so that it can be empty for a moment. */
  status: string;
  responseHeaders: string;
  responseBody: string;
  stores: NamedText[];
  afterMs: number;
  serviceId: number | null;
  isFromClient: boolean;
}

export interface Attempt {
  /** The run is at this stage already when the first request arrives. */
  startAfter: { stageKey: string; context: NamedText[] } | null;
  steps: StepDraft[];
}

export const EMPTY_ATTEMPT: Attempt = { startAfter: null, steps: [] };

/** The server refuses more. */
export const MAX_STEPS = 20;

const JSON_HEADER = 'Content-Type: application/json';

export function createStep(changes: Partial<StepDraft> = {}): StepDraft {
  return {
    id: crypto.randomUUID(),
    method: 'GET',
    target: '/',
    headers: '',
    body: '',
    status: '200',
    responseHeaders: JSON_HEADER,
    responseBody: '',
    stores: [],
    afterMs: 0,
    serviceId: null,
    isFromClient: true,
    ...changes,
  };
}

export function createNamedText(name = '', text = ''): NamedText {
  return { id: crypto.randomUUID(), name, text };
}

/** How a step is called in the list. */
export function titleOf({ method, target }: StepDraft): string {
  return `${method} ${target.replace(/\?.*$/, '')}`;
}

export function toRequest({ startAfter, steps }: Attempt): TryRequest {
  return {
    ...(startAfter && {
      startAfter: { stageKey: startAfter.stageKey, context: toValues(startAfter.context) },
    }),
    steps: steps.map(toStep),
  };
}

function toStep(draft: StepDraft): TryStep {
  return {
    afterMs: draft.afterMs,
    // Without it, the server finds the service.
    ...(draft.serviceId !== null && { serviceId: draft.serviceId }),
    sendsCookie: draft.isFromClient,
    request: {
      method: draft.method,
      target: targetOf(draft),
      headers: readHeaders(draft.headers),
      body: draft.body,
    },
    response: {
      status: statusOf(draft),
      headers: readHeaders(draft.responseHeaders),
      body: draft.responseBody,
    },
    stores: toValues(draft.stores),
  };
}

/** As a browser sends it: from the slash on, without the part after "#", and with encoded spaces. */
function targetOf({ target }: StepDraft): string {
  const sent = target.replace(/#.*$/, '').replace(/\s/g, encodeURIComponent);
  return sent.startsWith('/') ? sent : `/${sent}`;
}

/** What is not a status that ends a request yet counts as a success. */
export function statusOf({ status }: StepDraft): number {
  return /^[2-5]\d\d$/.test(status) ? Number(status) : 200;
}

export function readHeaders(text: string): HeaderLine[] {
  return text.split('\n').flatMap((line) => {
    const at = line.indexOf(':');
    const name = line.slice(0, at).trim();
    return at < 1 || name === '' ? [] : [{ name, value: line.slice(at + 1).trim() }];
  });
}

export function writeHeaders(headers: readonly HeaderLine[]): string {
  return headers.map(({ name, value }) => `${name}: ${value}`).join('\n');
}

function toValues(entries: readonly NamedText[]): Record<string, unknown> {
  return Object.fromEntries(
    entries
      .filter(({ name }) => name.trim() !== '')
      .map(({ name, text }) => [name.trim(), readValue(text)]),
  );
}

/** Numbers, true, false, lists and objects are read as such. Quotes keep a number as text. */
function readValue(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

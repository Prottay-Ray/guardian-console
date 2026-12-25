import { request } from '../client';
import type { paths } from '../schema.gen';
import type { TryRequest, TryResponse } from '../types';

// Agreed with guardian-server, whose OpenAPI document does not have them yet.
const IN_EDITOR = '/api/v1/editor-sessions/{id}/try' as string as keyof paths;
const IN_VERSION = '/api/v1/flows/{flowId}/versions/{versionId}/try' as string as keyof paths;

/** Asks what Guardian would do with requests. Nothing is stored, and no application is called. */
export const tryOutApi = {
  inEditor: (id: string, attempt: TryRequest, signal: AbortSignal) =>
    request<TryResponse>('POST', IN_EDITOR, { path: { id }, json: attempt, signal }),
  inVersion: (flowId: number, versionId: number, attempt: TryRequest, signal: AbortSignal) =>
    request<TryResponse>('POST', IN_VERSION, {
      path: { flowId, versionId },
      json: attempt,
      signal,
    }),
};

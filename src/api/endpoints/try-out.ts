import { request } from '../client';
import { inTurn } from '../in-turn';
import type { TryRequest, TryResponse } from '../types';

/** Asks what Guardian would do with requests. Nothing is stored, and no application is called. */
export const tryOutApi = {
  inEditor: (id: string, attempt: TryRequest, signal: AbortSignal) =>
    inTurn(
      () =>
        request<TryResponse>('POST', '/api/v1/editor-sessions/{id}/try', {
          path: { id },
          json: attempt,
        }),
      signal,
    ),
  inVersion: (flowId: number, versionId: number, attempt: TryRequest, signal: AbortSignal) =>
    inTurn(
      () =>
        request<TryResponse>('POST', '/api/v1/flows/{flowId}/versions/{versionId}/try', {
          path: { flowId, versionId },
          json: attempt,
        }),
      signal,
    ),
};

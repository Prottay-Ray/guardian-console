import { request } from '../client';
import { inTurn } from '../in-turn';
import type {
  EditorSession,
  EditorSessionSummary,
  FlowGraph,
  FlowVersion,
  ValidationReport,
} from '../types';

export type OpenSessionRequest =
  | { name: string; description: string; projectId: number }
  | { flowId: number; baseVersionId?: number };

export const editorApi = {
  /** The caller's own sessions, most recently changed first. */
  list: () => request<{ items: EditorSessionSummary[] }>('GET', '/api/v1/editor-sessions'),
  open: (target: OpenSessionRequest) =>
    request<EditorSession>('POST', '/api/v1/editor-sessions', { json: target }),
  get: (id: string) =>
    request<EditorSession>('GET', '/api/v1/editor-sessions/{id}', { path: { id } }),
  replaceGraph: (id: string, editRevision: number, graph: FlowGraph) =>
    request<EditorSession>('PUT', '/api/v1/editor-sessions/{id}/graph', {
      path: { id },
      json: { editRevision, graph },
    }),
  validate: (id: string, signal: AbortSignal) =>
    inTurn(
      () =>
        request<ValidationReport>('POST', '/api/v1/editor-sessions/{id}/validate', {
          path: { id },
        }),
      signal,
    ),
  save: (id: string, editRevision: number) =>
    request<FlowVersion>('POST', '/api/v1/editor-sessions/{id}/save', {
      path: { id },
      json: { editRevision },
    }),
  finalize: (id: string, editRevision: number) =>
    request<FlowVersion>('POST', '/api/v1/editor-sessions/{id}/finalize', {
      path: { id },
      json: { editRevision },
    }),
  discard: (id: string) =>
    request<unknown>('DELETE', '/api/v1/editor-sessions/{id}', { path: { id } }),
};

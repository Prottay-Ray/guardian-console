import { editorApi, flowsApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { EditorSession, FlowGraph, FlowVersion } from '@/api/types';

export interface EditorSource {
  session: EditorSession;
  /** The version the session started from, or null for a new flow. */
  base: { version: FlowVersion; graph: FlowGraph } | null;
}

export async function loadEditorSource(sessionId: string): Promise<EditorSource> {
  const session = await editorApi.get(sessionId);
  if (session.flowId === null || session.baseVersionId === null) {
    return { session, base: null };
  }
  try {
    return { session, base: await flowsApi.getVersion(session.flowId, session.baseVersionId) };
  } catch (error) {
    // The base was deleted. The session is stale then, and the editor says so.
    if (hasCode(error, 'NOT_FOUND')) {
      return { session, base: null };
    }
    throw error;
  }
}

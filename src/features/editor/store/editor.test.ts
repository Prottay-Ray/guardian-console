import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorSession, FlowGraph, FlowVersion, ValidationIssue } from '@/api/types';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession } from '@/test/records';
import { api, csrfTokens, problem, startMockServer } from '@/test/server';
import { sortIssues } from '../problems/issues';
import { Editor } from './editor';
import { hasUnsavedDraft } from './editor-store';

const server = startMockServer();
let editor: Editor;
let session: EditorSession;

const version: FlowVersion = {
  id: 7,
  flowId: 3,
  version: 1,
  revision: 0,
  status: 'DRAFT',
  contextPropagationEnabled: true,
  sharesRequests: false,
  randomId: null,
  createdBy: 1,
  createdByName: 'Asha Admin',
  modifiedBy: 1,
  modifiedByName: 'Asha Admin',
  modifiedByAgent: null,
  createdAt: '2026-01-01T00:00:00Z',
  modifiedAt: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  session = {
    ...editorSession(bookingFlow()),
    flowId: null,
    baseVersionId: null,
    baseRevision: null,
    editRevision: 0,
  };
  server.use(
    csrfTokens(),
    http.get(api('/editor-sessions/session-1'), () => HttpResponse.json(session)),
    http.put(api('/editor-sessions/session-1/graph'), async ({ request }) => {
      const { graph } = (await request.json()) as { graph: FlowGraph };
      session = { ...session, graph, editRevision: session.editRevision + 1 };
      return HttpResponse.json(session);
    }),
    http.post(api('/editor-sessions/session-1/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    ),
    http.post(api('/editor-sessions/session-1/save'), () => HttpResponse.json(version)),
  );
  editor = new Editor({ session, base: null });
  editor.start();
});

afterEach(() => {
  editor.stop();
  vi.useRealTimers();
});

const state = () => editor.store.getState();
const nameOfFirst = () => state().graph.stages[0]?.name;
const rename = (name: string) =>
  editor.editStage(KEYS.create, (stage) => ({ ...stage, name }), 'name');

describe('undo', () => {
  it('takes back typing in one step and other edits one by one', () => {
    rename('A');
    rename('AB');
    rename('ABC');
    editor.edit((graph) => ({ ...graph, contextPropagationEnabled: false }));
    editor.history.undo();
    expect(state().graph.contextPropagationEnabled).toBe(true);
    expect(nameOfFirst()).toBe('ABC');
    editor.history.undo();
    expect(nameOfFirst()).toBe('Create booking');
    editor.history.redo();
    expect(nameOfFirst()).toBe('ABC');
  });

  it('starts a new step after a pause', () => {
    vi.useFakeTimers();
    rename('A');
    vi.advanceTimersByTime(2000);
    rename('AB');
    editor.history.undo();
    expect(nameOfFirst()).toBe('A');
  });

  it('does not keep a deleted stage selected', () => {
    editor.addAfter(KEYS.create);
    expect(state().selection.stageKeys).toHaveLength(1);
    editor.history.undo();
    expect(state().selection.stageKeys).toEqual([]);
  });
});

describe('building', () => {
  it('connects an added stage and puts the cursor into its name', () => {
    editor.addAfter(KEYS.complete);
    const [added] = state().selection.stageKeys;
    expect(state().graph.connectors).toContainEqual({
      fromStageKey: KEYS.complete,
      toStageKey: added,
    });
    expect(state().fieldRequest).toMatchObject({ stageKey: added, field: 'name' });
  });

  it('gives pasted stages their own keys and places them apart', () => {
    editor.select([KEYS.create, KEYS.initiate]);
    editor.copy();
    editor.paste();
    editor.paste();
    const { stages } = state().graph;
    expect(new Set(stages.map((stage) => stage.stageKey)).size).toBe(stages.length);
    const places = stages.slice(-4).map((stage) => `${stage.positionX} ${stage.positionY}`);
    expect(new Set(places).size).toBe(4);
  });
});

describe('a new stage', () => {
  const incomplete = (stageKey: string | null, code: ValidationIssue['code']) => ({
    code,
    message: '',
    stageKey,
    field: null,
  });
  const sorted = (...errors: ValidationIssue[]) => {
    const { missing, errors: problems } = sortIssues(
      { valid: false, errors, warnings: [] },
      state().newStageKeys,
      state().graph,
    );
    return { missing: missing.length, problems: problems.length };
  };

  it('has no problems before someone leaves it, only things that are missing', () => {
    editor.addAfter(KEYS.complete);
    const [added] = state().selection.stageKeys;
    const issues = [incomplete(added ?? null, 'REQUIRED'), incomplete(null, 'NO_END')];
    expect(sorted(...issues)).toEqual({ missing: 2, problems: 0 });
    // What is wrong stays a problem, and so does everything at the other stages.
    expect(sorted(incomplete(added ?? null, 'INVALID_EXPRESSION'))).toMatchObject({ problems: 1 });
    expect(sorted(incomplete(KEYS.create, 'REQUIRED'))).toMatchObject({ problems: 1 });
    editor.select([KEYS.create]);
    editor.select([added ?? '']);
    expect(sorted(...issues)).toEqual({ missing: 0, problems: 2 });
  });

  it('does not turn the stage before into a problem while the next one is added', () => {
    editor.addAfter(KEYS.complete);
    const [first = ''] = state().selection.stageKeys;
    // The last answer of the server is still about this one.
    const issues = [incomplete(first, 'REQUIRED'), incomplete(null, 'NO_END')];
    editor.addAfter(first);
    const [second = ''] = state().selection.stageKeys;
    expect(second).not.toBe(first);
    expect(sorted(...issues, incomplete(second, 'REQUIRED'))).toEqual({ missing: 3, problems: 0 });
    editor.select([first]);
    expect(sorted(...issues)).toEqual({ missing: 0, problems: 2 });
  });
});

describe('moving', () => {
  const moveTo = (x: number, isDrag: boolean) =>
    editor.move(new Map([[KEYS.create, { x, y: 0 }]]), isDrag);
  const place = () => state().graph.stages[0]?.positionX;

  it('undoes every drag on its own, but arrow key steps together', () => {
    moveTo(100, true);
    moveTo(200, true);
    moveTo(210, false);
    moveTo(220, false);
    editor.history.undo();
    expect(place()).toBe(200);
    editor.history.undo();
    expect(place()).toBe(100);
  });
});

describe('saving', () => {
  it('checks the flow again after a sign-in when nothing had to be saved', async () => {
    server.use(
      http.post(api('/editor-sessions/session-1/validate'), () => problem(401, 'UNAUTHENTICATED'), {
        once: true,
      }),
    );
    editor.checkAgain();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(state().validation.kind).toBe('checking');
    editor.resume();
    await vi.waitFor(() => expect(state().validation.kind).toBe('done'));
  });

  it('stores the latest edit before it saves the draft', async () => {
    rename('Latest');
    await editor.saveDraft();
    expect(session.graph.stages[0]?.name).toBe('Latest');
    expect(state().draftVersion).toBe(1);
    expect(hasUnsavedDraft(state())).toBe(false);
    rename('Again');
    expect(hasUnsavedDraft(state())).toBe(true);
  });

  it('shows the issues that stopped a save', async () => {
    const errors = [{ code: 'REQUIRED', message: 'Name', stageKey: KEYS.create, field: 'name' }];
    server.use(
      http.post(api('/editor-sessions/session-1/save'), () =>
        problem(422, 'FLOW_INVALID', { errors, warnings: [] }),
      ),
    );
    await expect(editor.saveDraft()).rejects.toMatchObject({ code: 'FLOW_INVALID' });
    expect(state().validation).toMatchObject({ kind: 'done', report: { valid: false, errors } });
  });

  it('goes on after access came back, without calling its own arrangement another copy', async () => {
    server.use(
      http.post(
        api('/editor-sessions/session-1/save'),
        () => problem(403, 'ACCESS_DENIED', { requiredLevel: 'EDITOR' }),
        { once: true },
      ),
      http.get(
        api('/editor-sessions/session-1'),
        () => problem(403, 'ACCESS_DENIED', { requiredLevel: 'EDITOR' }),
        { once: true },
      ),
    );
    // The server has no positions for these stages, so the editor arranged them.
    expect(new Set(session.graph.stages.map((it) => it.positionY)).size).toBe(1);
    await expect(editor.saveDraft()).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await vi.waitFor(() => expect(state().save.kind).toBe('denied'));
    rename('Kept');
    editor.resume();
    await vi.waitFor(() => expect(state().save.kind).not.toBe('saving'));
    expect(state().save.kind).toBe('saved');
    expect(session.graph.stages[0]?.name).toBe('Kept');
  });

  it('notices that the session is gone', async () => {
    server.use(
      http.post(api('/editor-sessions/session-1/save'), () => problem(404, 'NOT_FOUND')),
      http.get(api('/editor-sessions/session-1'), () => problem(404, 'NOT_FOUND')),
    );
    await expect(editor.saveDraft()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(state().save.kind).toBe('gone');
  });
});

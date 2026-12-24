import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type ErrorCode } from '@/api/errors';
import type { EditorSession, FlowGraph } from '@/api/types';
import { sameGraph } from '@/features/flow-graph';
import { bookingFlow } from '@/test/booking-flow';
import { Autosave, NotSavedError, type SaveState } from './autosave';

const failure = (code: ErrorCode, status = 400) => new ApiError({ code, status, message: code });

function renamed(graph: FlowGraph, name: string): FlowGraph {
  return {
    ...graph,
    stages: graph.stages.map((it, index) => (index === 0 ? { ...it, name } : it)),
  };
}

/** Behaves like the server: it checks the revision and stores the graph. */
class FakeServer {
  revision = 0;
  readonly initial = bookingFlow();
  graph = this.initial;
  stale = false;
  sent: string[] = [];
  /** Consumed one per update. `lose` stores the graph but breaks the connection afterwards. */
  script: (ApiError | 'lose' | Promise<void> | null)[] = [];

  session = (): EditorSession => ({
    id: 'session',
    projectId: 1,
    flowId: 1,
    flowName: 'Booking',
    flowDescription: null,
    baseVersionId: 1,
    baseRevision: 0,
    editRevision: this.revision,
    stale: this.stale,
    graph: structuredClone(this.graph),
    createdAt: '',
    expiresAt: '',
  });

  replaceGraph = async (revision: number, graph: FlowGraph) => {
    this.sent.push(graph.stages[0]?.name ?? '');
    const step = this.script.shift() ?? null;
    if (step instanceof Promise) {
      await step;
    }
    if (step instanceof ApiError) {
      throw step;
    }
    if (revision !== this.revision) {
      throw failure('STALE_EDIT', 409);
    }
    this.revision += 1;
    this.graph = structuredClone(graph);
    if (step === 'lose') {
      throw failure('NETWORK', 0);
    }
    return this.session();
  };

  /** Consumed one per load. */
  loadFailures: ApiError[] = [];

  load = () => {
    const failed = this.loadFailures.shift();
    return failed ? Promise.reject(failed) : Promise.resolve(this.session());
  };
}

function setUp() {
  const server = new FakeServer();
  let graph = server.graph;
  const states: SaveState[] = [];
  const autosave = new Autosave({
    session: server.session(),
    api: server,
    getGraph: () => graph,
    isSame: sameGraph,
    onState: (state) => states.push(state),
    onStored: () => undefined,
  });
  autosave.start();
  const edit = (name: string) => {
    graph = renamed(graph, name);
    autosave.changed();
  };
  const now = () => states.at(-1)?.kind;
  const restore = () => {
    graph = server.initial;
  };
  return { server, autosave, edit, states, now, restore, local: () => graph };
}

const settle = () => vi.advanceTimersByTimeAsync(5000);

describe('autosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for a pause and sends only the latest graph', async () => {
    const { server, edit, now } = setUp();
    edit('A');
    await vi.advanceTimersByTimeAsync(300);
    edit('B');
    expect(now()).toBe('saving');
    await settle();
    expect(server.sent).toEqual(['B']);
    expect(now()).toBe('saved');
  });

  it('sends one update at a time and keeps edits made meanwhile', async () => {
    const { server, edit, now, local } = setUp();
    let finish: () => void = () => undefined;
    server.script = [new Promise((resolve) => (finish = resolve))];
    edit('A');
    await settle();
    edit('B');
    await settle();
    expect(server.sent).toEqual(['A']);
    finish();
    await settle();
    expect(server.sent).toEqual(['A', 'B']);
    expect(local().stages[0]?.name).toBe('B');
    expect(server.graph.stages[0]?.name).toBe('B');
    expect(now()).toBe('saved');
  });

  it('retries after a broken connection', async () => {
    const { server, edit, now } = setUp();
    server.script = [failure('NETWORK', 0), failure('DEPENDENCY_UNAVAILABLE', 503)];
    edit('A');
    await vi.advanceTimersByTimeAsync(800);
    expect(now()).toBe('retrying');
    await settle();
    expect(now()).toBe('saved');
    expect(server.graph.stages[0]?.name).toBe('A');
  });

  it('continues when an update was stored but its answer got lost', async () => {
    const { server, edit, now } = setUp();
    server.script = ['lose'];
    edit('A');
    await settle();
    expect(now()).toBe('saved');
  });

  it('does not report a conflict when edits follow a lost answer', async () => {
    const { server, edit, states, now } = setUp();
    server.script = ['lose'];
    edit('A');
    await vi.advanceTimersByTimeAsync(800);
    expect(now()).toBe('retrying');
    edit('B');
    await settle();
    expect(states.map((it) => it.kind)).not.toContain('conflict');
    expect(server.graph.stages[0]?.name).toBe('B');
    expect(now()).toBe('saved');
  });

  it('sends an undone change again when it may have been stored', async () => {
    const { server, autosave, edit, now, restore } = setUp();
    server.script = ['lose'];
    edit('A');
    await vi.advanceTimersByTimeAsync(800);
    restore();
    autosave.changed();
    await settle();
    expect(server.graph.stages[0]?.name).toBe('Create booking');
    expect(now()).toBe('saved');
  });

  it('stops at a conflict and can keep the local copy', async () => {
    const { server, autosave, edit, now } = setUp();
    server.graph = renamed(server.graph, 'Other tab');
    server.revision = 3;
    edit('Mine');
    await settle();
    expect(now()).toBe('conflict');
    edit('Mine 2');
    await settle();
    expect(server.graph.stages[0]?.name).toBe('Other tab');
    autosave.keepMine();
    await settle();
    expect(server.graph.stages[0]?.name).toBe('Mine 2');
    expect(now()).toBe('saved');
  });

  it('stops for good when the flow was changed somewhere else', async () => {
    const { server, autosave, edit, now } = setUp();
    server.script = [failure('STALE_EDIT', 409)];
    server.stale = true;
    edit('A');
    await settle();
    expect(now()).toBe('stale');
    const sent = server.sent.length;
    edit('B');
    autosave.resume();
    await settle();
    expect(server.sent).toHaveLength(sent);
  });

  it('keeps asking when it cannot find out why the session is outdated', async () => {
    const { server, autosave, edit, now } = setUp();
    server.loadFailures = [failure('NETWORK', 0)];
    await autosave.investigate();
    expect(now()).toBe('retrying');
    edit('A');
    await settle();
    expect(server.graph.stages[0]?.name).toBe('A');
    expect(now()).toBe('saved');
  });

  it('does not call a session saved before it knows what the server holds', async () => {
    const { server, autosave, now } = setUp();
    server.graph = renamed(server.graph, 'Other tab');
    server.revision = 3;
    server.loadFailures = [failure('NETWORK', 0)];
    await autosave.investigate();
    expect(now()).toBe('retrying');
    await settle();
    expect(now()).toBe('conflict');
  });

  it('pauses while signed out and continues afterwards', async () => {
    const { server, autosave, edit, now } = setUp();
    server.script = [failure('UNAUTHENTICATED', 401)];
    edit('A');
    await settle();
    expect(now()).toBe('signed-out');
    edit('B');
    await settle();
    expect(server.sent).toEqual(['A']);
    autosave.resume();
    await settle();
    expect(server.graph.stages[0]?.name).toBe('B');
    expect(now()).toBe('saved');
  });

  it('reports a session that no longer exists', async () => {
    const { server, edit, now } = setUp();
    server.script = [failure('NOT_FOUND', 404)];
    edit('A');
    await settle();
    expect(now()).toBe('gone');
  });

  it('stops when the user may only view the flow, and goes on once they can edit it again', async () => {
    const { server, edit, autosave, now } = setUp();
    server.script = [failure('ACCESS_DENIED', 403)];
    edit('A');
    await settle();
    expect(now()).toBe('denied');
    edit('B');
    await settle();
    expect(server.sent).toEqual(['A']);
    autosave.resume();
    await settle();
    expect(now()).toBe('saved');
    expect(server.sent).toEqual(['A', 'B']);
  });

  it('tries again with the next change after the server refused a graph', async () => {
    const { server, edit, now } = setUp();
    server.script = [failure('INVALID_REQUEST', 400)];
    edit('A');
    await settle();
    expect(now()).toBe('rejected');
    edit('B');
    await settle();
    expect(server.sent).toEqual(['A', 'B']);
    expect(now()).toBe('saved');
  });

  it('stores everything before an action and sends nothing while it runs', async () => {
    const { server, autosave, edit } = setUp();
    edit('A');
    const seen: string[] = [];
    const action = autosave.withStored(async (revision, graph) => {
      seen.push(`${revision} ${graph.stages[0]?.name}`);
      edit('B');
      await new Promise((resolve) => setTimeout(resolve, 3000));
      seen.push(`${server.revision}`);
      return 'done';
    });
    await settle();
    await expect(action).resolves.toBe('done');
    expect(seen).toEqual(['1 A', '1']);
    await settle();
    expect(server.graph.stages[0]?.name).toBe('B');
  });

  it('does not run an action when the changes cannot be stored', async () => {
    const { server, autosave, edit } = setUp();
    server.script = [failure('NETWORK', 0)];
    edit('A');
    const action = vi.fn();
    const result = expect(autosave.withStored(action)).rejects.toBeInstanceOf(NotSavedError);
    await settle();
    await result;
    expect(action).not.toHaveBeenCalled();
  });
});

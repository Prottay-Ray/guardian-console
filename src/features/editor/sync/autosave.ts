import { ApiError, hasCode, messageOf } from '@/api/errors';
import type { EditorSession, FlowGraph } from '@/api/types';

/** Where the working copy stands compared with the server. */
export type SaveState =
  | { kind: 'saved' }
  | { kind: 'saving' }
  /** The last attempt failed for a reason that can pass. It is repeated automatically. */
  | { kind: 'retrying'; message: string }
  /** The sign-in ended. Saving continues after the user signed in again. */
  | { kind: 'signed-out' }
  /** The server refuses this graph. The next change is tried again. */
  | { kind: 'rejected'; message: string }
  /** The same session was changed somewhere else, for example in another tab. */
  | { kind: 'conflict'; theirs: EditorSession }
  /** The flow was changed or deleted somewhere else, so this session can never be saved again. */
  | { kind: 'stale' }
  /** The user may only view the flow now. */
  | { kind: 'denied' }
  /** The session expired, was finalized or discarded, or the user cannot see the flow any more. */
  | { kind: 'gone' };

export interface AutosaveOptions {
  session: EditorSession;
  api: {
    replaceGraph: (revision: number, graph: FlowGraph) => Promise<EditorSession>;
    load: () => Promise<EditorSession>;
  };
  getGraph: () => FlowGraph;
  /** Whether two graphs mean the same, however the server wrote them back. */
  isSame: (one: FlowGraph, other: FlowGraph) => boolean;
  onState: (state: SaveState) => void;
  /** The server holds this graph now. */
  onStored: (session: EditorSession) => void;
}

const PAUSE_MS = 700;
const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 30_000;

/** Thrown to whoever waits for a save that cannot finish now. The save state says why. */
export class NotSavedError extends Error {
  constructor() {
    super('Your latest changes are not saved yet');
    this.name = 'NotSavedError';
  }
}

interface Waiter {
  resolve: () => void;
  reject: (error: Error) => void;
}

/**
 * Keeps the server's working copy equal to the local graph. It sends one update at a time, always
 * with the latest revision, and never writes a server answer over local changes.
 */
export class Autosave {
  private readonly options: AutosaveOptions;
  private revision: number;
  /** The graph the server is known to hold. */
  private stored: FlowGraph;
  /** Graphs that were sent without getting an answer. The server may hold any one of them. */
  private unconfirmed: FlowGraph[] = [];
  private state: SaveState = { kind: 'saved' };
  private waiters: Waiter[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  /** The server may hold something else than this browser knows. It is asked before anything is sent. */
  private isUncertain = false;
  private isRunning = false;
  private isHeld = false;
  private isActive = false;

  constructor(options: AutosaveOptions) {
    this.options = options;
    this.revision = options.session.editRevision;
    this.stored = options.getGraph();
    if (options.session.stale) {
      this.state = { kind: 'stale' };
    }
  }

  start(): void {
    this.isActive = true;
    this.options.onState(this.state);
    this.schedule(PAUSE_MS);
  }

  stop(): void {
    this.isActive = false;
    clearTimeout(this.timer);
    this.rejectWaiters();
  }

  /** Call this after every local change. */
  changed(): void {
    if (this.state.kind === 'rejected') {
      this.setState({ kind: 'saving' });
    }
    if (this.state.kind !== 'retrying') {
      this.schedule(PAUSE_MS);
    }
  }

  /** Tries again at once, for example after a new sign-in or when the network is back. */
  resume(): void {
    if (this.state.kind === 'signed-out' || this.state.kind === 'denied') {
      this.setState({ kind: 'saving' });
    }
    this.schedule(0);
  }

  /**
   * Stores all changes, then runs an action that depends on them. No update is sent while the
   * action runs, because the server refuses an action whose revision has moved on.
   */
  async withStored<T>(action: (revision: number, graph: FlowGraph) => Promise<T>): Promise<T> {
    await this.flush();
    this.isHeld = true;
    try {
      return await action(this.revision, this.stored);
    } finally {
      this.isHeld = false;
      this.schedule(0);
    }
  }

  /** Call this when the server refused an action, because the session is outdated or gone. */
  async investigate(): Promise<void> {
    this.isUncertain = true;
    if (!this.isRunning) {
      clearTimeout(this.timer);
      await this.run();
    }
  }

  /** Resolves a conflict in favour of the local graph. */
  keepMine(): void {
    if (this.state.kind === 'conflict') {
      this.revision = this.state.theirs.editRevision;
      this.stored = this.state.theirs.graph;
      this.setState({ kind: 'saving' });
      this.schedule(0);
    }
  }

  /** Resolves a conflict in favour of the server. The caller puts `stored` on the canvas. */
  takeTheirs(stored: FlowGraph): void {
    if (this.state.kind === 'conflict') {
      this.revision = this.state.theirs.editRevision;
      this.stored = stored;
      this.unconfirmed = [];
      this.setState({ kind: 'saved' });
    }
  }

  private flush(): Promise<void> {
    if (this.isBlocked()) {
      return Promise.reject(new NotSavedError());
    }
    if (!this.isRunning && this.isInSync()) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      this.waiters.push({ resolve, reject });
      this.schedule(0);
    });
  }

  private schedule(delay: number): void {
    if (!this.isActive || this.isRunning || this.isHeld || this.isBlocked()) {
      return;
    }
    clearTimeout(this.timer);
    if (this.isInSync()) {
      this.settle();
      return;
    }
    if (this.state.kind === 'saved') {
      this.setState({ kind: 'saving' });
    }
    this.timer = setTimeout(() => void this.run(), delay);
  }

  private async run(): Promise<void> {
    this.isRunning = true;
    while (this.isActive && !this.isInSync()) {
      const canGoOn = this.isUncertain
        ? await this.check()
        : await this.send(this.options.getGraph());
      if (!canGoOn) {
        break;
      }
    }
    this.isRunning = false;
    if (this.isBlocked()) {
      this.rejectWaiters();
    } else if (this.state.kind === 'retrying') {
      this.rejectWaiters();
      const delay = Math.min(FIRST_RETRY_MS * 2 ** (this.failures - 1), LAST_RETRY_MS);
      this.schedule(delay);
    } else {
      this.schedule(0);
    }
  }

  /** Returns true when the loop may go on. */
  private async send(graph: FlowGraph): Promise<boolean> {
    if (this.unconfirmed.at(-1) !== graph) {
      this.unconfirmed.push(graph);
    }
    try {
      const session = await this.options.api.replaceGraph(this.revision, graph);
      this.accept(session, graph);
      return !this.isBlocked();
    } catch (error) {
      if (hasCode(error, 'STALE_EDIT')) {
        this.isUncertain = true;
        return true;
      }
      this.fail(error);
      if (this.state.kind === 'rejected') {
        // Refused, so the server does not hold it.
        this.unconfirmed.pop();
      }
      return false;
    }
  }

  /** Asks the server what it holds. Returns true when the loop may go on. */
  private async check(): Promise<boolean> {
    try {
      const theirs = await this.options.api.load();
      this.isUncertain = false;
      this.compare(theirs);
      return !this.isBlocked();
    } catch (error) {
      this.fail(error);
      return false;
    }
  }

  private accept(session: EditorSession, graph: FlowGraph): void {
    this.revision = session.editRevision;
    this.stored = graph;
    this.unconfirmed = [];
    this.failures = 0;
    this.options.onStored(session);
    if (session.stale) {
      this.setState({ kind: 'stale' });
    } else if (this.state.kind === 'retrying') {
      this.setState({ kind: 'saving' });
    }
  }

  private compare(theirs: EditorSession): void {
    if (theirs.stale) {
      this.setState({ kind: 'stale' });
      return;
    }
    // An update can arrive although its answer got lost. Then the server is ahead of what this
    // browser knows, but nobody else changed anything.
    const mine = [...this.unconfirmed, this.stored].find((graph) =>
      this.options.isSame(graph, theirs.graph),
    );
    if (mine) {
      this.accept(theirs, mine);
    } else {
      this.setState({ kind: 'conflict', theirs });
    }
  }

  private fail(error: unknown): void {
    if (hasCode(error, 'UNAUTHENTICATED', 'NETWORK_NOT_ALLOWED')) {
      this.setState({ kind: 'signed-out' });
    } else if (hasCode(error, 'ACCESS_DENIED')) {
      this.setState({ kind: 'denied' });
    } else if (hasCode(error, 'NOT_FOUND')) {
      this.setState({ kind: 'gone' });
    } else if (error instanceof ApiError && error.isTransient) {
      this.failures += 1;
      this.setState({ kind: 'retrying', message: messageOf(error) });
    } else {
      this.setState({ kind: 'rejected', message: messageOf(error) });
    }
  }

  /** While an answer is missing, the server may hold something else than `stored`. */
  private isInSync(): boolean {
    return (
      !this.isUncertain && this.unconfirmed.length === 0 && this.options.getGraph() === this.stored
    );
  }

  /** True when trying again cannot help until something else happens. */
  private isBlocked(): boolean {
    return !['saved', 'saving', 'retrying'].includes(this.state.kind);
  }

  private settle(): void {
    this.setState({ kind: 'saved' });
    this.waiters.splice(0).forEach((waiter) => waiter.resolve());
  }

  private rejectWaiters(): void {
    this.waiters.splice(0).forEach((waiter) => waiter.reject(new NotSavedError()));
  }

  private setState(state: SaveState): void {
    if (state.kind !== this.state.kind || state.kind === 'retrying' || state.kind === 'rejected') {
      this.state = state;
      this.options.onState(state);
    }
  }
}

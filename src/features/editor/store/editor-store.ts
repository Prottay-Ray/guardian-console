import { createStore, type StoreApi } from 'zustand/vanilla';
import type { FlowGraph, ValidationReport } from '@/api/types';
import {
  NO_SELECTION,
  sameGraph,
  type FocusRequest,
  type Selection,
  type StageClip,
} from '@/features/flow-graph';
import type { SaveState } from '../sync/autosave';

export interface FieldRequest {
  /** Null points at a setting of the whole flow. */
  stageKey: string | null;
  field: string;
  /** Whether it is worth opening the settings when they are hidden. */
  opensSettings: boolean;
  nonce: number;
}

export type Validation =
  | { kind: 'checking'; report: ValidationReport | null }
  | { kind: 'done'; report: ValidationReport }
  | { kind: 'failed'; report: ValidationReport | null };

export interface EditorState {
  sessionId: string;
  flowId: number | null;
  flowName: string;
  /** The flow can move while it is edited. */
  projectId: number;
  /** The version that Save draft writes to, or null before the first save. */
  draftVersion: number | null;
  expiresAt: string;
  graph: FlowGraph;
  /** What the saved draft contains, or null when nothing was saved yet. */
  draftGraph: FlowGraph | null;
  past: FlowGraph[];
  future: FlowGraph[];
  selection: Selection;
  /** The stage that was just added, until someone leaves it or tries to finalize. */
  newStageKey: string | null;
  canvasFocus: FocusRequest | null;
  fieldRequest: FieldRequest | null;
  clip: StageClip | null;
  save: SaveState;
  validation: Validation;
  isReadOnly: boolean;
}

export type EditorStore = StoreApi<EditorState>;

const HISTORY_LENGTH = 100;
const SAME_EDIT_MS = 1500;

export interface EditOptions {
  /** Edits with the same key in quick succession, such as typing, undo in one step. */
  key?: string;
  select?: Selection;
}

type InitialState = Pick<
  EditorState,
  | 'sessionId'
  | 'flowId'
  | 'flowName'
  | 'projectId'
  | 'draftVersion'
  | 'expiresAt'
  | 'graph'
  | 'draftGraph'
>;

export function createEditorStore(initial: InitialState): EditorStore {
  const store = createStore<EditorState>(() => ({
    ...initial,
    past: [],
    future: [],
    selection: NO_SELECTION,
    newStageKey: null,
    canvasFocus: null,
    fieldRequest: null,
    clip: null,
    save: { kind: 'saved' },
    validation: { kind: 'checking', report: null },
    isReadOnly: false,
  }));
  store.subscribe(({ newStageKey, selection }) => {
    if (newStageKey !== null && !selection.stageKeys.includes(newStageKey)) {
      store.setState({ newStageKey: null });
    }
  });
  return store;
}

/** True when leaving now would lose something that is not in a draft. */
export function hasUnsavedDraft({ graph, draftGraph }: EditorState): boolean {
  return draftGraph === null ? graph.stages.length > 0 : !sameGraph(graph, draftGraph);
}

/** All changes to the graph go through this class, so every one of them can be undone. */
export class EditHistory {
  private lastKey: string | null = null;
  private lastEditAt = 0;

  constructor(
    private readonly store: EditorStore,
    private readonly onChange: () => void,
  ) {}

  edit(change: (graph: FlowGraph) => FlowGraph, { key, select }: EditOptions = {}): void {
    const { graph, past, isReadOnly } = this.store.getState();
    if (isReadOnly) {
      return;
    }
    const next = change(graph);
    if (next === graph) {
      return;
    }
    const now = Date.now();
    const continues =
      key !== undefined && key === this.lastKey && now - this.lastEditAt < SAME_EDIT_MS;
    this.lastKey = key ?? null;
    this.lastEditAt = now;
    this.store.setState((state) => ({
      graph: next,
      past: continues ? past : [...past, graph].slice(-HISTORY_LENGTH),
      future: [],
      selection: select ?? existing(state.selection, next),
    }));
    this.onChange();
  }

  undo(): void {
    const { graph, past, future, isReadOnly } = this.store.getState();
    const previous = past.at(-1);
    if (previous && !isReadOnly) {
      this.restore(previous, past.slice(0, -1), [graph, ...future]);
    }
  }

  redo(): void {
    const { graph, past, future, isReadOnly } = this.store.getState();
    const [next, ...rest] = future;
    if (next && !isReadOnly) {
      this.restore(next, [...past, graph], rest);
    }
  }

  /**
   * Replaces everything with the copy from another tab. This also works while the editor is
   * read-only, because the canvas must never show something else than what is saved next.
   */
  reset(graph: FlowGraph): void {
    this.restore(graph, [], []);
  }

  private restore(graph: FlowGraph, past: FlowGraph[], future: FlowGraph[]): void {
    this.lastKey = null;
    this.store.setState((state) => ({
      graph,
      past,
      future,
      selection: existing(state.selection, graph),
    }));
    this.onChange();
  }
}

/** Drops selected stages and connectors that are no longer in the graph. */
function existing(selection: Selection, graph: FlowGraph): Selection {
  const stages = new Set(graph.stages.map((it) => it.stageKey));
  const connectors = new Set(graph.connectors.map((it) => `${it.fromStageKey}>${it.toStageKey}`));
  const stageKeys = selection.stageKeys.filter((key) => stages.has(key));
  const connectorIds = selection.connectorIds.filter((id) => connectors.has(id));
  const isSame =
    stageKeys.length === selection.stageKeys.length &&
    connectorIds.length === selection.connectorIds.length;
  return isSame ? selection : { stageKeys, connectorIds };
}

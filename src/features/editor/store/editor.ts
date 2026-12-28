import { editorApi, tryOutApi } from '@/api/endpoints';
import { ApiError, hasCode } from '@/api/errors';
import type {
  Connector,
  FlowGraph,
  FlowVersion,
  Stage,
  TryRequest,
  TryResponse,
} from '@/api/types';
import {
  addStage,
  addStageAfter,
  connect,
  connectorId,
  copyStages,
  createStage,
  freeStageName,
  disconnect,
  insertStage,
  moveStages,
  NODE_SIZE,
  pasteStages,
  positionBelow,
  removeStages,
  sameGraph,
  stagesInOrder,
  tidyPositions,
  updateStage,
  withVisiblePositions,
  type Point,
  type Positions,
} from '@/features/flow-graph';
import { discardSession } from '@/features/flows';
import { Autosave } from '../sync/autosave';
import type { EditorSource } from './editor-source';
import { createEditorStore, EditHistory, type EditOptions, type EditorStore } from './editor-store';
import { ValidationRunner } from './validation';

/** One open editing session: its state, its saving and every action on the canvas. */
export class Editor {
  readonly store: EditorStore;
  readonly history: EditHistory;
  private readonly autosave: Autosave;
  private readonly validation: ValidationRunner;
  private readonly sessionId: string;
  private isDiscarding = false;

  constructor({ session, base }: EditorSource) {
    this.sessionId = session.id;
    this.store = createEditorStore({
      sessionId: session.id,
      flowId: session.flowId,
      flowName: session.flowName,
      projectId: session.projectId,
      draftVersion: base?.version.status === 'DRAFT' ? base.version.version : null,
      expiresAt: session.expiresAt,
      editRevision: session.editRevision,
      graph: withVisiblePositions(session.graph),
      draftGraph: base ? withVisiblePositions(base.graph) : null,
    });
    this.history = new EditHistory(this.store, () => {
      this.validation.invalidate();
      this.autosave.changed();
    });
    this.autosave = new Autosave({
      session,
      api: {
        replaceGraph: (revision, graph) => editorApi.replaceGraph(session.id, revision, graph),
        load: async () => {
          const theirs = await editorApi.get(session.id);
          // Arranged like the local copy, or a flow without positions would seem to be changed.
          return { ...theirs, graph: withVisiblePositions(theirs.graph) };
        },
      },
      getGraph: () => this.store.getState().graph,
      isSame: sameGraph,
      onState: (save) => {
        // An update that was still on its way finds no session, which is no surprise then.
        if (this.isDiscarding) {
          return;
        }
        this.store.setState({ save });
        if (save.kind === 'saved') {
          this.validation.request();
        }
      },
      onStored: ({ expiresAt, projectId, editRevision }) =>
        this.store.setState({ expiresAt, projectId, editRevision }),
    });
    this.validation = new ValidationRunner({
      validate: (signal) => editorApi.validate(session.id, signal),
      getLast: () => this.store.getState().validation.report,
      onResult: (validation) => this.store.setState({ validation }),
      onRefused: () => void this.autosave.investigate(),
    });
  }

  start(): void {
    this.autosave.start();
  }

  stop(): void {
    this.autosave.stop();
    this.validation.stop();
  }

  /** Deletes the working copy. Whatever is not in a draft is lost. */
  async discard(): Promise<void> {
    this.stop();
    this.isDiscarding = true;
    try {
      await discardSession(this.sessionId);
    } catch (error) {
      this.isDiscarding = false;
      this.start();
      throw error;
    }
  }

  resume(): void {
    this.autosave.resume();
    const { save, validation } = this.store.getState();
    // A check that was stopped by the sign-out is not repeated by saving when nothing changed.
    if (save.kind === 'saved' && validation.kind !== 'done') {
      this.validation.request();
    }
  }

  checkAgain(): void {
    this.validation.request(0);
  }

  /** Asks what Guardian would do with requests. */
  async tryOut(attempt: TryRequest, signal: AbortSignal): Promise<TryResponse> {
    const response = await tryOutApi.inEditor(this.sessionId, attempt, signal);
    if (response.editRevision !== this.store.getState().editRevision) {
      // Another window changed the flow, so the result is about one that is not on the screen.
      void this.autosave.investigate();
    }
    return response;
  }

  keepMine(): void {
    this.autosave.keepMine();
  }

  takeTheirs(): void {
    const { save } = this.store.getState();
    if (save.kind === 'conflict') {
      this.history.reset(save.theirs.graph);
      this.store.setState({ editRevision: save.theirs.editRevision });
      this.autosave.takeTheirs(save.theirs.graph);
    }
  }

  async saveDraft(): Promise<FlowVersion> {
    return this.write((revision) => editorApi.save(this.sessionId, revision), 'draft');
  }

  async finalize(): Promise<FlowVersion> {
    return this.write((revision) => editorApi.finalize(this.sessionId, revision), 'final');
  }

  private async write(
    send: (revision: number) => Promise<FlowVersion>,
    target: 'draft' | 'final',
  ): Promise<FlowVersion> {
    try {
      return await this.autosave.withStored(async (revision, graph) => {
        const version = await send(revision);
        this.store.setState({
          flowId: version.flowId,
          draftGraph: graph,
          draftVersion: target === 'draft' ? version.version : null,
        });
        return version;
      });
    } catch (error) {
      if (hasCode(error, 'STALE_EDIT', 'NOT_FOUND', 'ACCESS_DENIED')) {
        await this.autosave.investigate();
      }
      if (error instanceof ApiError && error.flowIssues) {
        this.store.setState({
          validation: { kind: 'done', report: { ...error.flowIssues, valid: false } },
        });
      }
      throw error;
    }
  }

  edit(change: (graph: FlowGraph) => FlowGraph, options?: EditOptions): void {
    this.history.edit(change, options);
  }

  editStage(stageKey: string, change: (stage: Stage) => Stage, key?: string): void {
    this.edit((graph) => updateStage(graph, stageKey, change), {
      key: key && `${stageKey} ${key}`,
    });
  }

  select(stageKeys: string[], connectorIds: string[] = []): void {
    this.store.setState({ selection: { stageKeys, connectorIds } });
  }

  /** Selects a stage, moves the canvas to it and puts the cursor into one of its fields. */
  goTo(stageKey: string | null, field = 'name', { opensSettings = true } = {}): void {
    const nonce = Date.now();
    this.select(stageKey === null ? [] : [stageKey]);
    this.store.setState({
      canvasFocus: stageKey === null ? null : { stageKey, nonce },
      fieldRequest: { stageKey, field, opensSettings, nonce },
    });
  }

  /** Adds a stage below the selected one, or below everything when none is selected. */
  addForService(serviceId: number): void {
    const { graph, selection } = this.store.getState();
    const [selected] = selection.stageKeys;
    if (selection.stageKeys.length === 1 && selected !== undefined) {
      this.addAfter(selected, { serviceId });
      return;
    }
    const lowest = graph.stages.reduce<Stage | null>(
      (low, stage) => (low === null || stage.positionY > low.positionY ? stage : low),
      null,
    );
    this.add(serviceId, lowest ? positionBelow(graph, lowest) : { x: 0, y: 0 });
  }

  /** Uses the service of the source and the place below it, unless others are given. */
  addAfter(
    sourceKey: string,
    { serviceId, position }: { serviceId?: number; position?: Point | undefined } = {},
  ): void {
    const { graph } = this.store.getState();
    const source = graph.stages.find((it) => it.stageKey === sourceKey);
    if (source) {
      const stage = createStage({
        serviceId: serviceId ?? source.serviceId,
        name: freeStageName(graph.stages),
        position: position ?? positionBelow(graph, source),
      });
      this.put(stage, (current) => addStageAfter(current, sourceKey, stage));
    }
  }

  drop(serviceId: number, point: Point): void {
    this.add(serviceId, {
      x: point.x - NODE_SIZE.width / 2,
      y: point.y - NODE_SIZE.height / 2,
    });
  }

  insert(connector: Connector): void {
    const { graph } = this.store.getState();
    const source = graph.stages.find((it) => it.stageKey === connector.fromStageKey);
    const target = graph.stages.find((it) => it.stageKey === connector.toStageKey);
    if (source && target) {
      const stage = createStage({
        serviceId: source.serviceId,
        name: freeStageName(graph.stages),
        position: { x: target.positionX, y: target.positionY },
      });
      this.put(stage, (current) => insertStage(current, connector, stage));
    }
  }

  connect(from: string, to: string): void {
    this.edit((graph) => connect(graph, from, to));
  }

  disconnect(connector: Connector): void {
    this.edit((graph) => disconnect(graph, connector));
  }

  remove(stageKeys: readonly string[], connectors: readonly Connector[]): void {
    this.edit((graph) =>
      removeStages(
        connectors.reduce((current, connector) => disconnect(current, connector), graph),
        stageKeys,
      ),
    );
  }

  /** Returns how many stages and connectors were removed. */
  removeSelection(): { stages: number; connectors: number } {
    const { graph, selection } = this.store.getState();
    const connectors = graph.connectors.filter((it) =>
      selection.connectorIds.includes(connectorId(it)),
    );
    if (selection.stageKeys.length + connectors.length > 0) {
      this.remove(selection.stageKeys, connectors);
    }
    return { stages: selection.stageKeys.length, connectors: connectors.length };
  }

  /** Steps with the arrow keys undo together. Every drag is an edit of its own. */
  move(positions: Positions, isDrag: boolean): void {
    this.edit((graph) => moveStages(graph, positions), isDrag ? {} : { key: 'move' });
  }

  tidy(): void {
    this.edit((graph) => moveStages(graph, tidyPositions(graph)));
  }

  copy(): boolean {
    const { graph, selection } = this.store.getState();
    if (selection.stageKeys.length === 0) {
      return false;
    }
    this.store.setState({ clip: copyStages(graph, selection.stageKeys) });
    return true;
  }

  paste(): void {
    const { graph, clip } = this.store.getState();
    if (clip) {
      const pasted = pasteStages(graph, clip);
      this.edit(() => pasted.graph, {
        select: { stageKeys: pasted.stageKeys, connectorIds: [] },
      });
      // The next paste goes next to this one instead of on top of it.
      this.store.setState({ clip: copyStages(pasted.graph, pasted.stageKeys) });
    }
  }

  selectAll(): void {
    this.select(stagesInOrder(this.store.getState().graph).map((stage) => stage.stageKey));
  }

  private add(serviceId: number, position: Point): void {
    const { graph } = this.store.getState();
    const stage = createStage({ serviceId, name: freeStageName(graph.stages), position });
    this.put(stage, (current) => addStage(current, stage));
  }

  private put(stage: Stage, change: (graph: FlowGraph) => FlowGraph): void {
    // Adding the next stage is no reason to complain about the one before. Until the server has checked the
    // flow again, its last answer is about that one, too.
    const { newStageKeys } = this.store.getState();
    this.edit(change, { select: { stageKeys: [stage.stageKey], connectorIds: [] } });
    this.store.setState({ newStageKeys: [...newStageKeys, stage.stageKey] });
    // Someone who hid the settings to have room for the canvas wants to go on adding stages.
    this.goTo(stage.stageKey, 'name', { opensSettings: false });
  }
}

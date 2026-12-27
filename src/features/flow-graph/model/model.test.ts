import { describe, expect, it } from 'vitest';
import type { FlowGraph } from '@/api/types';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import {
  addStageAfter,
  connect,
  copyStages,
  createStage,
  disconnect,
  insertStage,
  NODE_SIZE,
  pasteStages,
  removeStages,
  setRepetition,
  updateStage,
} from './edits';
import { tidyPositions, withVisiblePositions } from './layout';
import { lookupSources, matchingStages } from './lookup';
import {
  sameBehavior,
  sameGraph,
  withIdentifier,
  withPolicy,
  withStorage,
  withValidator,
  freeStageName,
} from './stage';
import { repetitionLabel, timeWindowLabel } from './timing';
import { stagesInOrder, topologyOf } from './topology';

function stageOf(graph: FlowGraph, key: string) {
  const stage = graph.stages.find((it) => it.stageKey === key);
  if (!stage) {
    throw new Error(`No stage ${key}`);
  }
  return stage;
}

describe('topology', () => {
  it('derives start, middle and end from the connectors', () => {
    const { roleOf } = topologyOf(bookingFlow());
    expect(Object.values(KEYS).map(roleOf)).toEqual(['start', 'middle', 'middle', 'middle', 'end']);
  });

  it('treats a stage without connectors as unconnected', () => {
    const graph = { ...bookingFlow(), connectors: [] };
    expect(topologyOf(graph).roleOf(KEYS.create)).toBe('unconnected');
  });

  it('lists stages in reading order and survives cycles', () => {
    const graph = bookingFlow();
    const cyclic = connect(
      { ...graph, stages: graph.stages.toReversed() },
      KEYS.verify,
      KEYS.initiate,
    );
    expect(stagesInOrder(cyclic).map((it) => it.stageKey)).toEqual(Object.values(KEYS));
  });
});

describe('repetition', () => {
  it('adds the loop and raises the limit together', () => {
    const graph = setRepetition(bookingFlow(), KEYS.process, { min: 1, max: 3 });
    expect(topologyOf(graph).repeats(KEYS.process)).toBe(true);
    expect(stageOf(graph, KEYS.process).validator).toMatchObject({ repeatMin: 1, repeatMax: 3 });
  });

  it('removes both together and returns to the original graph', () => {
    const original = bookingFlow();
    const repeated = connect(original, KEYS.process, KEYS.process);
    const loop = { fromStageKey: KEYS.process, toStageKey: KEYS.process };
    expect(sameGraph(disconnect(repeated, loop), original)).toBe(true);
  });
});

describe('payload rules', () => {
  it('always sends the repeat limit, because the server reads a missing one as unlimited', () => {
    const stage = stageOf(bookingFlow(), KEYS.verify);
    expect(withValidator(stage, { delayMinMs: 10_000 }).validator).toMatchObject({ repeatMax: 1 });
  });

  it('drops a validator that only holds defaults', () => {
    const stage = stageOf(bookingFlow(), KEYS.verify);
    const changed = withValidator(stage, { delayMinMs: 10_000 });
    expect(withValidator(changed, { delayMinMs: 0 }).validator).toBeNull();
  });

  it('does not store a suggested run policy before there is a matcher', () => {
    const graph = bookingFlow();
    const stage = { ...stageOf(graph, KEYS.create), identifier: null };
    expect(withIdentifier(graph, stage, { resolutionPolicy: 'INITIALIZE' }).identifier).toBeNull();
    expect(withIdentifier(graph, stage, { requestMatcher: 'true' }).identifier).toEqual({
      requestMatcher: 'true',
      resolutionPolicy: 'INITIALIZE',
      lookupParams: null,
      indexParams: null,
    });
  });
});

describe('edits', () => {
  it('removes a stage with its connectors and reconnects nothing', () => {
    const graph = removeStages(bookingFlow(), [KEYS.process]);
    expect(graph.stages).toHaveLength(4);
    expect(graph.connectors).toHaveLength(2);
  });

  it('inserts a stage between two connected stages', () => {
    const stage = createStage({ serviceId: 1, name: 'New', position: { x: 0, y: 0 } });
    const link = { fromStageKey: KEYS.create, toStageKey: KEYS.initiate };
    const { successorsOf } = topologyOf(insertStage(bookingFlow(), link, stage));
    expect(successorsOf(KEYS.create)).toEqual([stage.stageKey]);
    expect(successorsOf(stage.stageKey)).toEqual([KEYS.initiate]);
  });

  it('keep the run server-side after a lookup, because client-side it would go to whoever asks', () => {
    const graph = bookingFlow();
    const stage = { ...stageOf(graph, KEYS.initiate), storagePolicy: 'CLIENT' as const };
    expect(withPolicy(graph, stage, 'COOKIE_ONLY').storagePolicy).toBe('CLIENT');
    expect(withPolicy(graph, stage, 'COOKIE_OR_IDENTIFIER').storagePolicy).toBe('SERVER');
  });

  it('begin with Redis when a stage follows a lookup, and clear that again', () => {
    const last = createStage({ serviceId: 1, name: 'Last', position: { x: 0, y: 0 } });
    const next = createStage({ serviceId: 1, name: 'Next', position: { x: 0, y: 0 } });
    const alone = { ...bookingFlow(), connectors: [], stages: [last, next] };
    const graph = updateStage(alone, last.stageKey, (it) =>
      withIdentifier(alone, it, { requestMatcher: 'true', resolutionPolicy: 'IDENTIFIER_ONLY' }),
    );
    const connected = connect(graph, last.stageKey, next.stageKey);
    expect(stageOf(connected, last.stageKey).storagePolicy).toBe('SERVER');
    const [connector] = connected.connectors;
    expect(connector && sameGraph(disconnect(connected, connector), graph)).toBe(true);
  });

  it('shorten the time when a run moves to client-side, and never otherwise', () => {
    const days = { ...stageOf(bookingFlow(), KEYS.create), ttlMs: 3 * 86_400_000 };
    expect(withStorage(bookingFlow(), days, 'SERVER').ttlMs).toBe(3 * 86_400_000);
    expect(withStorage(bookingFlow(), days, 'CLIENT').ttlMs).toBe(86_400_000);
    const short = { ...days, ttlMs: 60_000 };
    expect(withStorage(bookingFlow(), short, 'CLIENT').ttlMs).toBe(60_000);
  });

  describe('the place for the context', () => {
    const add = (graph: FlowGraph, name: string) => {
      const stage = createStage({ serviceId: 1, name, position: { x: 0, y: 0 } });
      return { graph: { ...graph, stages: [...graph.stages, stage] }, key: stage.stageKey };
    };
    const first = add({ ...bookingFlow(), stages: [], connectors: [] }, 'First');
    const second = add(first.graph, 'Second');
    const link = { fromStageKey: first.key, toStageKey: second.key };
    const connected = connect(second.graph, first.key, second.key);

    it('is the browser cookie as soon as something follows', () => {
      expect(stageOf(connected, first.key)).toMatchObject({
        storagePolicy: 'CLIENT',
        ttlMs: 1_800_000,
      });
      expect(stageOf(connected, second.key).storagePolicy).toBeNull();
    });

    it('goes away again when nothing follows any more', () => {
      expect(disconnect(connected, link).stages).toEqual(second.graph.stages);
      expect(removeStages(connected, [second.key]).stages).toEqual(first.graph.stages);
    });

    it('stays when somebody chose it', () => {
      const chosen = updateStage(connected, first.key, (stage) => ({ ...stage, ttlMs: 60_000 }));
      expect(stageOf(connect(chosen, second.key, first.key), first.key).ttlMs).toBe(60_000);
      expect(stageOf(disconnect(chosen, link), first.key).ttlMs).toBe(60_000);
    });
  });

  it('give a last stage that counts exactly once a time as soon as something follows', () => {
    const exact = updateStage(bookingFlow(), KEYS.complete, (it) => ({
      ...it,
      storagePolicy: 'SERVER',
    }));
    const next = createStage({ serviceId: 1, name: 'Next', position: { x: 0, y: 900 } });
    const longer = addStageAfter(exact, KEYS.complete, next);
    expect(stageOf(longer, KEYS.complete)).toMatchObject({
      storagePolicy: 'SERVER',
      ttlMs: 1_800_000,
    });
    const link = { fromStageKey: KEYS.complete, toStageKey: next.stageKey };
    expect(stageOf(disconnect(longer, link), KEYS.complete)).toEqual(stageOf(exact, KEYS.complete));
  });

  it('ignores a connector that already exists', () => {
    const graph = bookingFlow();
    expect(connect(graph, KEYS.create, KEYS.initiate)).toBe(graph);
  });

  it('keeps the limits of a stage that already repeats', () => {
    const graph = setRepetition(bookingFlow(), KEYS.process, { min: 2, max: 3 });
    expect(connect(graph, KEYS.process, KEYS.process)).toBe(graph);
  });

  it.each([0, 10, 100, 164, 250, 400, 900])(
    'never puts an inserted stage on top of another one, %i pixels apart',
    (distance) => {
      const base = bookingFlow();
      const places = [0, distance, distance + 164, distance + 328, distance + 492];
      const graph = {
        ...base,
        stages: base.stages.map((it, index) => ({
          ...it,
          positionX: distance < 100 ? index * 300 : 0,
          positionY: places[index] ?? 0,
        })),
      };
      const stage = createStage({ serviceId: 1, name: 'New', position: { x: 0, y: 0 } });
      const link = { fromStageKey: KEYS.create, toStageKey: KEYS.initiate };
      const { stages } = insertStage(graph, link, stage);
      stages.forEach((a, index) =>
        stages.slice(index + 1).forEach((b) => {
          const isApart =
            Math.abs(a.positionX - b.positionX) >= NODE_SIZE.width ||
            Math.abs(a.positionY - b.positionY) >= NODE_SIZE.height;
          expect(isApart, `${a.name} and ${b.name}`).toBe(true);
        }),
      );
    },
  );

  it('never gives a new or a copied stage a name that another one has', () => {
    const graph = bookingFlow();
    const once = pasteStages(graph, copyStages(graph, [KEYS.create]));
    const twice = pasteStages(once.graph, copyStages(graph, [KEYS.create]));
    const again = pasteStages(twice.graph, copyStages(twice.graph, twice.stageKeys));
    expect(again.graph.stages.slice(-3).map(({ name }) => name)).toEqual([
      'Create booking copy',
      'Create booking copy 2',
      'Create booking copy 3',
    ]);
    const named = (name: string) => ({ ...stageOf(graph, KEYS.create), name });
    expect(freeStageName([named(' new STAGE ')])).toBe('New stage 2');
    expect(freeStageName([named('x'.repeat(128))], 'x'.repeat(128))).toHaveLength(128);
  });

  it('gives pasted stages new keys and keeps the connectors between them', () => {
    const graph = bookingFlow();
    const clip = copyStages(graph, [KEYS.create, KEYS.initiate]);
    const pasted = pasteStages(graph, clip);
    const [first = '', second = ''] = pasted.stageKeys;
    expect(new Set(pasted.graph.stages.map((it) => it.stageKey)).size).toBe(7);
    expect(topologyOf(pasted.graph).successorsOf(first)).toEqual([second]);
  });

  it('leaves the original graph untouched', () => {
    const graph = bookingFlow();
    updateStage(graph, KEYS.create, (stage) => ({ ...stage, name: 'Changed' }));
    setRepetition(graph, KEYS.process, { min: 1, max: 2 });
    expect(graph).toEqual(bookingFlow());
  });
});

describe('sameGraph', () => {
  it('ignores defaults the server fills in and the order of rows', () => {
    const graph = bookingFlow();
    const stored = {
      ...graph,
      stages: graph.stages.toReversed().map((stage) => ({
        ...stage,
        validator: {
          delayMinMs: 0,
          delayMaxMs: null,
          repeatMin: 1,
          repeatMax: 1,
          requestValidator: null,
          responseValidator: null,
        },
      })),
    };
    expect(sameGraph(graph, stored)).toBe(true);
  });

  it('tells a stage that only moved from one that does something else', () => {
    const graph = bookingFlow();
    const moved = updateStage(graph, KEYS.create, (it) => ({ ...it, positionX: 999 }));
    const other = updateStage(graph, KEYS.create, (it) => ({ ...it, ttlMs: 999 }));
    expect(sameGraph(graph, moved)).toBe(false);
    expect(sameBehavior(graph, moved)).toBe(true);
    expect(sameBehavior(graph, other)).toBe(false);
  });

  it('notices that requests are shared', () => {
    expect(sameGraph(bookingFlow(), { ...bookingFlow(), sharesRequests: true })).toBe(false);
  });

  it('tells keeping all context from keeping none', () => {
    const graph = bookingFlow();
    const none = updateStage(graph, KEYS.create, (it) => ({ ...it, contextWhitelist: [] }));
    expect(sameGraph(graph, none)).toBe(false);
  });
});

describe('time windows', () => {
  const graph = bookingFlow();
  const source = stageOf(graph, KEYS.process);
  const target = stageOf(graph, KEYS.verify);

  it('uses the time limit of the previous stage', () => {
    expect(timeWindowLabel(source, target)).toBe('within 30 min');
  });

  it('combines the delay with the shorter limit', () => {
    const delayed = withValidator(target, { delayMinMs: 10_000, delayMaxMs: 60_000 });
    expect(timeWindowLabel(source, delayed)).toBe('after 10 s, within 1 min');
    const tooLong = withValidator(target, { delayMaxMs: 3_600_000 });
    expect(timeWindowLabel(source, tooLong)).toBe('within 30 min');
  });

  it('describes repetition', () => {
    expect(repetitionLabel(withValidator(target, { repeatMax: null }))).toBe('any number of times');
    expect(repetitionLabel(withValidator(target, { repeatMax: 3 }))).toBe('1 to 3 times');
  });
});

describe('lookup pairing', () => {
  it('offers the groups that preceding stages index', () => {
    const { offered } = lookupSources(bookingFlow(), KEYS.process);
    expect(offered).toEqual([
      {
        stageName: 'Initiate payment',
        group: { name: 'booking_user', values: ['context.bookingId', 'context.userId'] },
      },
    ]);
    const pair = { name: 'booking_user', values: ['request.body.a', 'request.body.b'] };
    expect(matchingStages(pair, offered)).toEqual(['Initiate payment']);
    expect(matchingStages({ ...pair, values: ['request.body.a'] }, offered)).toEqual([]);
  });

  it('names stages that a lookup cannot find', () => {
    const { withoutIndex } = lookupSources(bookingFlow(), KEYS.initiate);
    expect(withoutIndex.map((it) => it.name)).toEqual(['Create booking']);
  });
});

describe('layout', () => {
  it('places each stage below the one before it', () => {
    const positions = tidyPositions(bookingFlow());
    const rows = Object.values(KEYS).map((key) => positions.get(key)?.y ?? NaN);
    expect(rows).toEqual(rows.toSorted((a, b) => a - b));
    expect(new Set(rows).size).toBe(5);
  });

  it('only arranges flows whose stages all share one spot', () => {
    const arranged = withVisiblePositions(bookingFlow());
    expect(arranged.stages[1]?.positionY).toBeGreaterThan(0);
    expect(withVisiblePositions(arranged)).toBe(arranged);
  });
});

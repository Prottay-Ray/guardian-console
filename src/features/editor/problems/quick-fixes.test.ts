import { describe, expect, it } from 'vitest';
import type { FlowGraph, IssueCode } from '@/api/types';
import { connect, setRepetition, topologyOf, updateStage } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { isBasic } from './basic-problems';
import { quickFix } from './quick-fixes';

const issue = (code: IssueCode, field: string, stageKey: string | null) => ({
  code,
  field,
  stageKey,
  message: 'Any text',
});
const stageOf = (graph: FlowGraph, key: string) => {
  const stage = graph.stages.find((it) => it.stageKey === key);
  if (!stage) {
    throw new Error('The stage is missing');
  }
  return stage;
};
const apply = (graph: FlowGraph, found: ReturnType<typeof issue>) => {
  const fix = quickFix(found, graph);
  if (!fix) {
    throw new Error('There is no fix');
  }
  return fix.apply(graph);
};

describe('quick fixes', () => {
  it('lets any value fit where a path has a part of another tool, and guesses nothing else', () => {
    const withPath = (path: string) =>
      updateStage(bookingFlow(), KEYS.create, (stage) => ({
        ...stage,
        identifier: stage.identifier && {
          ...stage.identifier,
          requestMatcher: `request.method == "POST" && request.path == "${path}"`,
        },
      }));
    const refused = issue('INVALID_EXPRESSION', 'identifier.requestMatcher', KEYS.create);
    const fixed = apply(withPath('/orders/:id'), refused);
    expect(stageOf(fixed, KEYS.create).identifier?.requestMatcher).toBe(
      'request.method == "POST" && request.path.matches("^/orders/[^/]+$")',
    );
    expect(quickFix(refused, withPath('/orders/**'))).toBeNull();
    expect(quickFix(refused, withPath('/orders'))).toBeNull();
  });

  it.each([
    [String.raw`^/orders/:id/items/[^/]+$`, '^/orders/[^/]+/items/[^/]+$'],
    [String.raw`^/orders/<id>$`, '^/orders/[^/]+$'],
    [String.raw`^/orders/\\*/payment$`, '^/orders/[^/]+/payment$'],
    [String.raw`^/orders/\\{id\\}$`, '^/orders/[^/]+$'],
  ])('lets any value fit also in the pattern %s, and keeps the rest of it', (pattern, expected) => {
    const matcher = (it: string) =>
      `request.method == "POST" && request.path.matches("${it}") && request.body.amount > 5`;
    const graph = updateStage(bookingFlow(), KEYS.create, (stage) => ({
      ...stage,
      identifier: stage.identifier && { ...stage.identifier, requestMatcher: matcher(pattern) },
    }));
    const refused = issue('INVALID_EXPRESSION', 'identifier.requestMatcher', KEYS.create);
    expect(stageOf(apply(graph, refused), KEYS.create).identifier?.requestMatcher).toBe(
      matcher(expected),
    );
  });

  it('clears everything about storage on an end stage', () => {
    const graph = updateStage(bookingFlow(), KEYS.complete, (stage) => ({
      ...stage,
      storagePolicy: 'SERVER',
      ttlMs: 1000,
      contextWhitelist: [],
    }));
    const fixed = apply(graph, issue('INVALID_STORAGE', 'storagePolicy', KEYS.complete));
    expect(stageOf(fixed, KEYS.complete)).toMatchObject({
      // It counts exactly once, which somebody may have wanted.
      storagePolicy: 'SERVER',
      ttlMs: null,
      contextWhitelist: null,
    });
  });

  it('gives one of two stages with the same name another one', () => {
    const graph = updateStage(bookingFlow(), KEYS.verify, (stage) => ({
      ...stage,
      name: 'create booking ',
    }));
    const problem = issue('DUPLICATE_NAME', 'name', KEYS.create);
    expect(quickFix(problem, graph)?.label).toBe('Call this one “Create booking 2”');
    expect(stageOf(apply(graph, problem), KEYS.create).name).toBe('Create booking 2');
  });

  it('keeps an index by moving its context to Redis', () => {
    const graph = updateStage(bookingFlow(), KEYS.initiate, (stage) => ({
      ...stage,
      storagePolicy: 'CLIENT',
    }));
    const fixed = apply(graph, issue('INVALID_STORAGE', 'identifier.indexParams', KEYS.initiate));
    const stage = stageOf(fixed, KEYS.initiate);
    expect(stage.storagePolicy).toBe('SERVER');
    expect(stage.identifier?.indexParams).toContain('booking_user');
  });

  it('makes the first stage start the run and removes the lookup it cannot have', () => {
    const graph = updateStage(bookingFlow(), KEYS.create, (stage) => ({
      ...stage,
      identifier: {
        requestMatcher: 'true',
        resolutionPolicy: 'IDENTIFIER_ONLY',
        lookupParams: '{"a": [request.body.a]}',
        indexParams: null,
      },
    }));
    const fixed = apply(
      graph,
      issue('INVALID_RESOLUTION', 'identifier.resolutionPolicy', KEYS.create),
    );
    expect(stageOf(fixed, KEYS.create).identifier).toMatchObject({
      resolutionPolicy: 'INITIALIZE',
      lookupParams: null,
    });
  });

  it('keeps the run server-side when client-side cannot do what somebody chose', () => {
    const graph = bookingFlow();
    for (const wrong of [
      issue('INVALID_STORAGE', 'ttlMs', KEYS.create),
      issue('INEXACT_REPETITION', 'validator.repeatMax', KEYS.create),
    ]) {
      expect(stageOf(apply(graph, wrong), KEYS.create).storagePolicy).toBe('SERVER');
    }
  });

  it('lets every next stage count exactly once when only one of them may be taken', () => {
    const graph = connect(bookingFlow(), KEYS.create, KEYS.complete);
    const fixed = apply(graph, issue('INEXACT_BRANCH', 'storagePolicy', KEYS.create));
    expect(stageOf(fixed, KEYS.create).storagePolicy).toBe('CLIENT');
    expect(stageOf(fixed, KEYS.initiate).storagePolicy).toBe('SERVER');
    expect(stageOf(fixed, KEYS.complete)).toMatchObject({ storagePolicy: 'SERVER', ttlMs: null });
  });

  it('removes a loop and its limits together', () => {
    const base = bookingFlow();
    const graph = {
      ...base,
      connectors: [
        ...base.connectors.filter((it) => it.fromStageKey !== it.toStageKey),
        { fromStageKey: KEYS.verify, toStageKey: KEYS.verify },
      ],
    };
    const fixed = apply(graph, issue('INVALID_REPETITION', 'validator.repeatMax', KEYS.verify));
    expect(topologyOf(fixed).repeats(KEYS.verify)).toBe(false);
  });

  it('leaves reversed limits to a person', () => {
    const graph = setRepetition(bookingFlow(), KEYS.verify, { min: 5, max: 3 });
    const reversed = issue('INVALID_REPETITION', 'validator.repeatMax', KEYS.verify);
    expect(quickFix(reversed, graph)).toBeNull();
    expect(isBasic(reversed, graph)).toBe(true);
    const missing = setRepetition(bookingFlow(), KEYS.verify, { min: 1, max: 3 });
    expect(isBasic(reversed, missing)).toBe(false);
  });

  it('offers nothing when a person has to decide', () => {
    const graph = bookingFlow();
    expect(quickFix(issue('REQUIRED', 'ttlMs', KEYS.create), graph)).toBeNull();
    expect(quickFix(issue('START_COUNT', 'connectors', null), graph)).toBeNull();
    const months = updateStage(graph, KEYS.create, (it) => ({ ...it, ttlMs: 60 * 86_400_000 }));
    expect(quickFix(issue('INVALID_STORAGE', 'ttlMs', KEYS.create), months)).toBeNull();
    expect(quickFix(issue('INVALID_STORAGE', 'ttlMs', 'deleted'), graph)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import type { StoragePolicy, FlowGraph } from '@/api/types';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { countingOf } from './counting';
import { connect, updateStage } from './edits';

const keep = (graph: FlowGraph, stageKey: string, policy: StoragePolicy | null) =>
  updateStage(graph, stageKey, (it) => ({ ...it, storagePolicy: policy }));

const withCookie = () => keep(bookingFlow(), KEYS.verify, 'CLIENT');

describe('how often a stage counts', () => {
  it('is once when the run is server-side before or after it', () => {
    const counting = countingOf(withCookie());
    expect(counting.get(KEYS.create)).toBe('start');
    // From client-side to server-side, within server-side, and back to client-side.
    expect(counting.get(KEYS.initiate)).toBe('once');
    expect(counting.get(KEYS.process)).toBe('once');
    expect(counting.get(KEYS.verify)).toBe('once');
    expect(counting.get(KEYS.complete)).toBe('repeatable');
  });

  it('is only once when every way into the stage comes from Redis', () => {
    const flow = bookingFlow();
    expect(countingOf(flow).get(KEYS.complete)).toBe('once');
    const shortcut = connect(flow, KEYS.create, KEYS.complete);
    expect(countingOf(shortcut).get(KEYS.complete)).toBe('repeatable');
  });

  it('is not once for a stage in the cookie that repeats', () => {
    const flow = connect(withCookie(), KEYS.verify, KEYS.verify);
    expect(countingOf(flow).get(KEYS.verify)).toBe('repeatable');
  });

  it('is unknown while the storage is not chosen', () => {
    const flow = keep(bookingFlow(), KEYS.verify, null);
    expect(countingOf(flow).has(KEYS.complete)).toBe(false);
    expect(countingOf(flow).get(KEYS.verify)).toBe('once');
  });
});

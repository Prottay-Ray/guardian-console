import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { failureText, hasCode, isServerBusy } from '@/api/errors';
import type { FlowGraph, TryRequest, TryResponse, TryStepResult } from '@/api/types';
import type { TryMark } from '@/features/flow-graph';
import { useSettled } from '@/lib/use-settled';
import { EMPTY_ATTEMPT, toRequest, type Attempt, type StepDraft } from './model/steps';

/** The flow that requests are tried with. */
export interface TryTarget {
  /** Tells an editing session or a version from all others. */
  id: string;
  graph: FlowGraph;
  /** Changes with everything that the server would answer differently to. */
  revision: number;
  /** False while the server does not have the flow as it is on the screen. */
  isStored: boolean;
  send: (request: TryRequest, signal: AbortSignal) => Promise<TryResponse>;
}

/** Selects what the run is like before the first request. */
export const START = 'start';

/**
 * The requests that someone tries, and what Guardian would do with them. Everything stays in the
 * component, because people may paste personal data.
 */
export function useTryOut(target: TryTarget) {
  const [isOpen, setOpen] = useState(false);
  const [attempt, setAttempt] = useState<Attempt>(EMPTY_ATTEMPT);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const written = useMemo(
    () => JSON.stringify({ ids: attempt.steps.map(({ id }) => id), ...toRequest(attempt) }),
    [attempt],
  );
  const settled = useSettled(written);
  const isTyping = settled !== written;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['try-out', target.id, target.revision, settled],
    queryFn: async ({ signal }) => {
      const { ids, ...request } = JSON.parse(settled) as TryRequest & { ids: string[] };
      const { steps } = await target.send(request, signal);
      return new Map(ids.flatMap((id, index) => (steps[index] ? [[id, steps[index]]] : [])));
    },
    enabled: isOpen && target.isStored && !isTyping && attempt.steps.length > 0,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
  });
  const results: ReadonlyMap<string, TryStepResult> = data ?? NO_RESULTS;
  const marks = useMemo(
    () => (isOpen ? marksOf(attempt.steps, results) : NO_MARKS),
    [isOpen, attempt.steps, results],
  );
  const begin = (next: Attempt) => {
    setAttempt(next);
    setSelectedId(next.steps[0]?.id ?? null);
  };
  return {
    target,
    isOpen,
    setOpen,
    attempt,
    results,
    marks,
    isWaiting:
      attempt.steps.length > 0 &&
      (!error || isServerBusy(error)) &&
      (isFetching || !target.isStored || isTyping),
    failure: failureOf(error),
    /** Set instead of a failure when the server has too much to do. */
    busy: isServerBusy(error) && !isFetching ? error : null,
    tryAgain: () => void refetch(),
    selectedId,
    select: setSelectedId,
    /** Replaces everything that was there. */
    begin,
    startOver: () => begin(EMPTY_ATTEMPT),
    add: (steps: StepDraft[]) => {
      setAttempt((current) => ({ ...current, steps: [...current.steps, ...steps] }));
      setSelectedId(steps[0]?.id ?? null);
    },
    change: (id: string, changes: Partial<StepDraft>) =>
      setAttempt((current) => ({
        ...current,
        steps: current.steps.map((step) => (step.id === id ? { ...step, ...changes } : step)),
      })),
    changeStart: (startAfter: Attempt['startAfter']) =>
      setAttempt((current) => ({ ...current, startAfter })),
    remove: (id: string) => {
      const at = attempt.steps.findIndex((step) => step.id === id);
      const steps = attempt.steps.filter((step) => step.id !== id);
      setSelectedId((steps[at] ?? steps.at(-1))?.id ?? null);
      setAttempt(steps.length === 0 ? EMPTY_ATTEMPT : { ...attempt, steps });
    },
  };
}

export type TryOut = ReturnType<typeof useTryOut>;

function failureOf(error: Error | null): string | null {
  if (isServerBusy(error)) {
    return null;
  }
  return hasCode(error, 'NOT_FOUND') ? NOT_SUPPORTED : failureText(error);
}

const NO_RESULTS: ReadonlyMap<string, TryStepResult> = new Map();
const NO_MARKS: ReadonlyMap<string, TryMark> = new Map();

/** Server and console are updated one after the other, so the server can be the older one. */
const NOT_SUPPORTED =
  'This guardian-server cannot try out a flow. It may be older than the console, or the flow may be gone.';

const MARKS = { DONE: 'done', NOT_DONE: 'notCounted', BLOCKED: 'blocked' } as const;

/** What happened at each stage. The last request decides when several reached the same one. */
function marksOf(
  steps: readonly StepDraft[],
  results: ReadonlyMap<string, TryStepResult>,
): ReadonlyMap<string, TryMark> {
  const marks = new Map<string, TryMark>();
  for (const { id } of steps) {
    const { outcome, stageKey } = results.get(id) ?? { outcome: 'NO_STAGE', stageKey: null };
    if (stageKey !== null && outcome in MARKS) {
      marks.set(stageKey, MARKS[outcome as keyof typeof MARKS]);
    }
  }
  return marks;
}

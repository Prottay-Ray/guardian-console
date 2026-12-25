import type { FlowGraph, Stage } from '@/api/types';
import {
  parseComparisons,
  parseMatcher,
  topologyOf,
  validatorOf,
  type RequestCondition,
} from '@/features/flow-graph';
import {
  createNamedText,
  createStep,
  MAX_STEPS,
  writeHeaders,
  type Attempt,
  type NamedText,
  type StepDraft,
} from './steps';

/** Stands for every value that the flow leaves open. The same everywhere, so that values agree. */
const EXAMPLE = 'example';

const TEXT = /"(?:[^"\\]|\\.)*"/g;
const CONTEXT_NAME = /\bcontext\.([A-Za-z_]\w*)/g;
const BODY_FIELD = /\brequest\.body((?:\.[A-Za-z_]\w*)+)/g;

/** One request for each stage on the shortest way from a start to an end. */
export function wholeFlow(graph: FlowGraph): Attempt {
  const way = shortestWay(graph).slice(0, MAX_STEPS);
  const names = contextNames(way);
  return {
    startAfter: null,
    steps: way.map((stage, index) => ({
      ...exampleStep(stage),
      afterMs: index === 0 ? 0 : validatorOf(stage).delayMinMs,
      // The first request is as good as any, because the flow does not say who stores what.
      stores: index === 0 ? exampleValues(names, way) : [],
    })),
  };
}

/** Only one stage, with a run that arrived just before it. */
export function onlyStage(graph: FlowGraph, stage: Stage): Attempt {
  const [before] = topologyOf(graph)
    .predecessorsOf(stage.stageKey)
    .filter((key) => key !== stage.stageKey);
  const step = { ...exampleStep(stage), afterMs: validatorOf(stage).delayMinMs };
  if (before === undefined) {
    return { startAfter: null, steps: [{ ...step, afterMs: 0 }] };
  }
  return {
    startAfter: { stageKey: before, context: exampleValues(contextNames([stage]), [stage]) },
    steps: [step],
  };
}

function shortestWay(graph: FlowGraph): Stage[] {
  const topology = topologyOf(graph);
  const byKey = new Map(graph.stages.map((stage) => [stage.stageKey, stage]));
  const starts = graph.stages.filter(({ stageKey }) => topology.roleOf(stageKey) === 'start');
  const queue = starts.map(({ stageKey }) => [stageKey]);
  const seen = new Set(starts.map(({ stageKey }) => stageKey));
  let longest: string[] = queue[0] ?? [];
  for (let way = queue.shift(); way !== undefined; way = queue.shift()) {
    const last = way.at(-1) ?? '';
    longest = way.length > longest.length ? way : longest;
    if (topology.roleOf(last) === 'end') {
      longest = way;
      break;
    }
    for (const next of topology.successorsOf(last)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...way, next]);
      }
    }
  }
  return longest.flatMap((key) => byKey.get(key) ?? []);
}

/** A request that the stage matches, as far as its matcher is one that the form can show. */
export function exampleStep(stage: Stage): StepDraft {
  const match = parseMatcher(stage.identifier?.requestMatcher ?? '');
  const conditions = (match?.conditions ?? []).filter(
    ({ test }) => test !== 'missing' && test !== 'differs',
  );
  const of = (part: RequestCondition['part']) => conditions.filter((it) => it.part === part);
  const query = of('query').map(
    ({ name, ...it }) => `${encodeURIComponent(name)}=${encodeURIComponent(valueOf(it))}`,
  );
  const cookies = of('cookie').map(({ name, ...it }) => `${name}=${valueOf(it)}`);
  const body = exampleBody(stage, of('body'));
  const path = (match?.path ?? '/').replace(/\{[^{}/]*\}/g, EXAMPLE);
  return createStep({
    method: match?.method ?? 'GET',
    target: query.length > 0 ? `${path}?${query.join('&')}` : path,
    headers: writeHeaders([
      ...(body === '' ? [] : [{ name: 'Content-Type', value: 'application/json' }]),
      ...of('header').map(({ name, ...it }) => ({ name, value: valueOf(it) })),
      ...(cookies.length > 0 ? [{ name: 'Cookie', value: cookies.join('; ') }] : []),
    ]),
    body,
  });
}

function valueOf({ test, value }: Pick<RequestCondition, 'test' | 'value'>): string {
  return test === 'equals' ? value : EXAMPLE;
}

/** The fields that the matcher and the request check read. */
function exampleBody(stage: Stage, conditions: readonly RequestCondition[]): string {
  const fields: Record<string, unknown> = {};
  const check = validatorOf(stage).requestValidator ?? '';
  for (const [, path = ''] of check.replace(TEXT, '""').matchAll(BODY_FIELD)) {
    setField(fields, path.slice(1), literalFor(`request.body${path}`, check));
  }
  for (const { name, ...condition } of conditions) {
    setField(fields, name, readLiteral(valueOf(condition)));
  }
  return Object.keys(fields).length > 0 ? JSON.stringify(fields, null, 2) : '';
}

function setField(fields: Record<string, unknown>, name: string, value: unknown): void {
  const [first = '', ...rest] = name.split('.');
  if (rest.length === 0) {
    fields[first] = value;
    return;
  }
  const inner = fields[first];
  const nested = typeof inner === 'object' && inner !== null ? inner : {};
  fields[first] = nested;
  setField(nested as Record<string, unknown>, rest.join('.'), value);
}

/** A value that a check compares the field with, when it is a simple one. */
function literalFor(field: string, check: string): unknown {
  const comparison = parseComparisons(check)?.find(
    ({ left, operator }) => left === field && ['==', '>=', '<='].includes(operator),
  );
  return comparison && !/^(?:request|response|context)\b/.test(comparison.right)
    ? readLiteral(comparison.right)
    : EXAMPLE;
}

function readLiteral(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** What the stages read from the context, so that nobody has to find the names. */
export function contextNames(stages: readonly Stage[]): string[] {
  const sources = stages.flatMap((stage) => {
    const { requestValidator, responseValidator } = validatorOf(stage);
    return [requestValidator, responseValidator, stage.identifier?.indexParams];
  });
  const names = sources.flatMap((source) =>
    [...(source ?? '').replace(TEXT, '""').matchAll(CONTEXT_NAME)].map(([, name = '']) => name),
  );
  return [...new Set(names)];
}

function exampleValues(names: readonly string[], stages: readonly Stage[]): NamedText[] {
  const check = stages
    .map((stage) => validatorOf(stage).requestValidator)
    .filter(Boolean)
    .join(' && ');
  return names.map((name) => {
    const value = literalFor(`context.${name}`, check);
    return createNamedText(name, typeof value === 'string' ? value : JSON.stringify(value));
  });
}

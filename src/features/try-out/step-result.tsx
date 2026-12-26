import type { ReactNode } from 'react';
import type { FlowGraph, Stage, TryEvaluation, TryStepResult } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { nameOf, STORAGE_LABELS, validatorOf } from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { formatDuration } from '@/lib/format';
import { textFor } from '@/lib/known';
import { Evaluation, showValue } from './evaluation';
import { LookupResult } from './lookup-result';
import type { StepDraft } from './model/steps';
import {
  explanation,
  headline,
  lookOf,
  MATCHER_SETTING,
  settingFor,
  stageIn,
  unreadableParts,
} from './words';

interface StepResultProps {
  graph: FlowGraph;
  step: StepDraft;
  result: TryStepResult;
  onChange: (changes: Partial<StepDraft>) => void;
  /** Shows a stage, with one of its settings where they can be changed. */
  onGoTo: (stageKey: string, field: string) => void;
}

/** What Guardian would do with one request, and why. */
export function StepResult({ graph, step, result, onChange, onGoTo }: StepResultProps) {
  const { Icon, color } = lookOf(result);
  const { stageKey, rule, outcome, lookup } = result;
  const stage = stageIn(graph, stageKey);
  const setting = settingFor(result, stage, step);
  const validator = stage && validatorOf(stage);
  return (
    <div className="flex gap-2.5">
      <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <h3 className="text-base wrap-anywhere">{headline(result, graph)}</h3>
          <p>{explanation(result, graph, step)}</p>
        </div>
        {outcome === 'BLOCKED' && rule === 'RUN' && graph.sharesRequests && (
          <p>
            This flow shares its requests, so another flow of the project could still allow this
            one. Trying it out only looks at this flow.
          </p>
        )}
        {unreadableParts(result).map((problem) => (
          <p key={problem}>{problem}</p>
        ))}
        {lookup && <LookupResult graph={graph} lookup={lookup} onGoTo={onGoTo} />}
        {!lookup && step.isFromClient && outcome !== 'CANNOT_TRY' && canLookUp(stage) && (
          <div className="flex flex-col items-start gap-1.5">
            <p>The client sent the run, so Guardian did not look it up.</p>
            <Button size="sm" onClick={() => onChange({ isFromClient: false })}>
              Try it with the lookup
            </Button>
          </div>
        )}
        <Check
          title="Request check"
          source={validator?.requestValidator}
          evaluation={result.requestCheck}
        />
        <Check
          title="Response check"
          source={validator?.responseValidator}
          evaluation={result.responseCheck}
        />
        {(outcome === 'NO_STAGE' || (outcome === 'BLOCKED' && rule === 'MATCHER')) && (
          <Matchers graph={graph} result={result} onGoTo={onGoTo} />
        )}
        {outcome === 'SEVERAL_SERVICES' && (
          <ServiceChoice graph={graph} result={result} step={step} onChange={onChange} />
        )}
        {stageKey !== null && setting && (
          <Button size="sm" className="self-start" onClick={() => onGoTo(stageKey, setting.field)}>
            {setting.label}
          </Button>
        )}
      </div>
    </div>
  );
}

const canLookUp = (stage: Stage | undefined) =>
  stage?.identifier?.resolutionPolicy === 'COOKIE_OR_IDENTIFIER';

interface CheckProps {
  title: string;
  source: string | null | undefined;
  evaluation: TryEvaluation | null;
}

function Check({ title, source, evaluation }: CheckProps) {
  return (
    source &&
    evaluation && (
      <section className="flex flex-col gap-1.5">
        <h4>{title}</h4>
        <Evaluation source={source} evaluation={evaluation} />
      </section>
    )
  );
}

type PartProps = Pick<StepResultProps, 'graph' | 'result' | 'onGoTo'>;

/** Usually one part of a matcher is wrong, so it shows how the closest ones went. */
function Matchers({ graph, result, onGoTo }: PartProps) {
  return result.matchers.map(({ stageKey, evaluation }) => {
    const stage = stageIn(graph, stageKey);
    const source = stage?.identifier?.requestMatcher;
    return (
      stage &&
      source && (
        <section key={stageKey} className="flex flex-col gap-1.5">
          <h4>
            {result.outcome === 'NO_STAGE'
              ? `Why not ${nameOf(stage)}?`
              : `Matcher of ${nameOf(stage)}`}
          </h4>
          <Evaluation source={source} evaluation={evaluation} />
          <Button
            size="sm"
            className="self-start"
            aria-label={`${MATCHER_SETTING.label}, ${nameOf(stage)}`}
            onClick={() => onGoTo(stageKey, MATCHER_SETTING.field)}
          >
            {MATCHER_SETTING.label}
          </Button>
        </section>
      )
    );
  });
}

function ServiceChoice({
  graph,
  result,
  step,
  onChange,
}: Pick<StepResultProps, 'graph' | 'result' | 'step' | 'onChange'>) {
  const names = useServiceNames();
  const ids = result.matchers
    .filter(({ evaluation }) => evaluation.result === 'TRUE')
    .flatMap(({ stageKey }) => stageIn(graph, stageKey)?.serviceId ?? []);
  return (
    <Select
      aria-label="Service that gets the request"
      className="w-64 max-w-full"
      value={step.serviceId}
      placeholder="Choose a service"
      options={[...new Set(ids)].map((id) => ({ value: id, label: names.get(id) ?? String(id) }))}
      onChange={(serviceId) => onChange({ serviceId })}
    />
  );
}

/** What the run is like after the request. */
export function RunAfter({
  graph,
  step,
  result,
}: {
  graph: FlowGraph;
  step: StepDraft;
  result: TryStepResult | undefined;
}) {
  const run = result?.runAfter;
  if (!run) {
    return (
      <p className="text-muted">
        {step.isFromClient
          ? 'No run is left after this request.'
          : 'The client of the user has no run after this request.'}
      </p>
    );
  }
  const stage = stageIn(graph, run.stageKey);
  const context = Object.entries(run.context);
  return (
    <dl className="flex flex-col gap-3">
      {!step.isFromClient && <Fact label="Whose">The one of the client of the user</Fact>}
      <Fact label="At">{stage ? nameOf(stage) : 'A stage'}</Fact>
      <Fact label="Kept">{textFor(STORAGE_LABELS, run.storagePolicy)}</Fact>
      <Fact label="Kept for">{formatDuration(run.expiresAfterMs)}</Fact>
      <Fact label="Context">
        {context.length === 0
          ? 'Nothing'
          : context.map(([name, value]) => (
              <div key={name} className="font-mono text-xs wrap-anywhere">
                {name}: {showValue(value)}
              </div>
            ))}
      </Fact>
      {result.removedFromContext.length > 0 && (
        <Fact label="Not kept">
          <span className="font-mono text-xs wrap-anywhere">
            {result.removedFromContext.join(', ')}
          </span>
          <p className="text-xs text-muted">The context to keep of this stage leaves them out.</p>
        </Fact>
      )}
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

import { Check, X } from 'lucide-react';
import type { FlowGraph, TryLookup, TryLookupValues } from '@/api/types';
import { Button } from '@/components/ui/button';
import { nameOf } from '@/features/flow-graph';
import { known, textFor } from '@/lib/known';
import { Reads, showValue } from './evaluation';
import { lookupHint } from './model/lookup-hint';
import { stageIn } from './words';

type Problem = NonNullable<TryLookupValues['problem']>;

const PROBLEMS: Record<Problem, string> = {
  EXPRESSION_FAILED: 'The values could not be read.',
  NO_GROUPS: 'The expression gives no group of values.',
  TOO_MANY_GROUPS: 'The expression gives more than 10 groups.',
  EMPTY_GROUP: 'A group has no values.',
  EMPTY_TEXT: 'A value is an empty text, and that finds nothing.',
  UNSUPPORTED_VALUE: 'Only texts, whole numbers, true and false can find a run.',
  INVALID_EXPRESSION: 'The values that make it findable have a mistake.',
  NO_INDEX_PARAMS: 'This stage does not make its runs findable.',
  IN_COOKIE: 'It is kept in the cookie of the browser, so nobody else can find it.',
  EXPIRED: 'Its time was over.',
  ENDED: 'It had ended already.',
};

/** Where someone can change what kept a run from being found. */
const RUN_SETTINGS: Partial<Record<Problem, string>> = {
  EXPRESSION_FAILED: 'identifier.indexParams',
  NO_GROUPS: 'identifier.indexParams',
  EMPTY_GROUP: 'identifier.indexParams',
  UNSUPPORTED_VALUE: 'identifier.indexParams',
  INVALID_EXPRESSION: 'identifier.indexParams',
  NO_INDEX_PARAMS: 'identifier.indexParams',
  IN_COOKIE: 'storagePolicy',
};

interface LookupResultProps {
  graph: FlowGraph;
  lookup: TryLookup;
  onGoTo: (stageKey: string, field: string) => void;
}

/** Which values were looked up, and which ones the runs have. Mostly the two just differ. */
export function LookupResult({ graph, lookup, onGoTo }: LookupResultProps) {
  const { searches, runs, result } = lookup;
  const hint = lookupHint(lookup);
  const nameIn = (stageKey: string) => {
    const stage = stageIn(graph, stageKey);
    return stage ? nameOf(stage) : 'a stage';
  };
  return (
    <>
      <section className="flex flex-col gap-1.5">
        <h4>Values it looked up</h4>
        <ul className="flex flex-col gap-1.5">
          {searches.map(({ stageKey, values }) => (
            <li key={stageKey}>
              {searches.length > 1 && <p>{nameIn(stageKey)}</p>}
              <Values values={values} />
              {result !== 'FOUND' && (
                <Button
                  size="sm"
                  className="mt-1.5"
                  aria-label={`Go to the lookup, ${nameIn(stageKey)}`}
                  onClick={() => onGoTo(stageKey, 'identifier.lookupParams')}
                >
                  Go to the lookup
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {runs.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h4>Runs until then</h4>
          <ul className="flex flex-col gap-2">
            {runs.map(({ stageKey, ofBrowser, found, values }, index) => {
              const Icon = found ? Check : X;
              const field = values.problem && known(RUN_SETTINGS, values.problem);
              return (
                <li key={index} className="flex items-start gap-2">
                  <Icon
                    className={`mt-0.5 size-4 shrink-0 ${found ? 'text-success' : 'text-muted'}`}
                    aria-label={found ? 'Found:' : 'Not found:'}
                  />
                  <div className="min-w-0">
                    <p>
                      At {nameIn(stageKey)}
                      {ofBrowser && ', the run of the browser'}
                    </p>
                    <Values values={values} />
                    {field && (
                      <Button
                        size="sm"
                        className="mt-1.5"
                        aria-label={`Go to this setting, ${nameIn(stageKey)}`}
                        onClick={() => onGoTo(stageKey, field)}
                      >
                        Go to this setting
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {hint && <p>{hint}</p>}
    </>
  );
}

function Values({ values: { groups, problem, reads } }: { values: TryLookupValues }) {
  if (problem !== null) {
    return (
      <>
        <p className="text-muted">{textFor(PROBLEMS, problem)}</p>
        <Reads reads={reads} />
      </>
    );
  }
  return (
    <ul className="font-mono text-xs wrap-anywhere">
      {groups.map(({ name, values }) => (
        <li key={name}>
          {name}: {values.map(showValue).join(', ')}
        </li>
      ))}
    </ul>
  );
}

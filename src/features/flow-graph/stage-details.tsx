import type { ReactNode } from 'react';
import type { FlowGraph, ResolutionPolicy, Stage } from '@/api/types';
import { formatDuration } from '@/lib/format';
import { textFor } from '@/lib/known';
import { ExpressionText } from './expression-text';
import { parseMatcher } from './expressions/matcher';
import { describeCondition } from './expressions/request-conditions';
import { countingOf, type Counting } from './model/counting';
import { nameOf, validatorOf } from './model/stage';
import { repetitionLabel } from './model/timing';
import { topologyOf } from './model/topology';
import { countingText, STORAGE_LABELS } from './run-texts';

/** Plain labels for the server's terms, used wherever a stage is shown or edited. */
export const POLICY_LABELS: Record<ResolutionPolicy, string> = {
  INITIALIZE: 'Start a new run',
  COOKIE_ONLY: 'From the cookie',
  IDENTIFIER_ONLY: 'By lookup',
  COOKIE_OR_IDENTIFIER: 'From the cookie, or by lookup if there is none',
};

export function whitelistLabel(whitelist: readonly string[] | null): string {
  if (whitelist === null) {
    return 'Everything';
  }
  return whitelist.length === 0 ? 'Nothing' : whitelist.join(', ');
}

interface StageDetailsProps {
  graph: FlowGraph;
  stage: Stage;
  serviceName: string;
}

/** The read-only counterpart of the editor's stage settings, with the same four questions. */
export function StageDetails({ graph, stage, serviceName }: StageDetailsProps) {
  const topology = topologyOf(graph);
  const role = topology.roleOf(stage.stageKey);
  const repeats = topology.repeats(stage.stageKey);
  const identifier = stage.identifier;
  const matcher = identifier?.requestMatcher ?? null;
  const counting = countingOf(graph).get(stage.stageKey);
  return (
    <div>
      <h2 className="text-base break-words">{nameOf(stage)}</h2>
      <p className="text-muted">{serviceName}</p>
      <Question title="Match the request">
        <Fact label="Request">{matcher ? <RequestMatcher source={matcher} /> : 'Not set'}</Fact>
      </Question>
      <Question title="Find the run">
        <Fact label="How">
          {identifier?.resolutionPolicy
            ? textFor(POLICY_LABELS, identifier.resolutionPolicy)
            : 'Not set'}
        </Fact>
        {identifier?.lookupParams && (
          <Fact label="Lookup values">
            <Code>{identifier.lookupParams}</Code>
          </Fact>
        )}
      </Question>
      <CheckFacts stage={stage} repeats={repeats} counting={counting} />
      <Question title="Keep the run">
        {role === 'end' ? (
          <p className="text-muted">The run ends here.</p>
        ) : (
          <>
            <Fact label="Kept in">
              {stage.storagePolicy ? textFor(STORAGE_LABELS, stage.storagePolicy) : 'Not set'}
            </Fact>
            <Fact label="Kept for">
              {stage.ttlMs === null ? 'Not set' : formatDuration(stage.ttlMs)}
            </Fact>
            <Fact label="Context">{whitelistLabel(stage.contextWhitelist)}</Fact>
            {identifier?.indexParams && (
              <Fact label="Findable by">
                <Code>{identifier.indexParams}</Code>
              </Fact>
            )}
          </>
        )}
      </Question>
    </div>
  );
}

interface CheckFactsProps {
  stage: Stage;
  repeats: boolean;
  counting: Counting | undefined;
}

/** Times are only facts when somebody set them. */
function CheckFacts({ stage, repeats, counting }: CheckFactsProps) {
  const validator = validatorOf(stage);
  return (
    <Question title="Check it">
      {validator.delayMinMs > 0 && (
        <Fact label="Earliest">{formatDuration(validator.delayMinMs)}</Fact>
      )}
      {validator.delayMaxMs !== null && (
        <Fact label="Latest">{formatDuration(validator.delayMaxMs)}</Fact>
      )}
      <Fact label="Allowed">{repeats ? repetitionLabel(stage) : 'Once'}</Fact>
      {counting && <Fact label="Certainty">{countingText(counting, repeats)}</Fact>}
      {validator.requestValidator && (
        <Fact label="Request check">
          <Code>{validator.requestValidator}</Code>
        </Fact>
      )}
      {validator.responseValidator && (
        <Fact label="Response check">
          <Code>{validator.responseValidator}</Code>
        </Fact>
      )}
    </Question>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 border-t border-line pt-3">
      <h3 className="mb-2">{title}</h3>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2">
      <span className="text-muted">{label}</span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

function Code({ children }: { children: string }) {
  return (
    <code className="font-mono text-xs">
      <ExpressionText source={children} />
    </code>
  );
}

function RequestMatcher({ source }: { source: string }) {
  const match = parseMatcher(source);
  if (!match) {
    return <Code>{source}</Code>;
  }
  return (
    <>
      <Code>{`${match.method} ${match.path}`}</Code>
      {match.conditions.length > 0 && (
        <ul className="mt-1 flex flex-col gap-0.5">
          {match.conditions.map((condition, index) => (
            <li key={index} className="break-words">
              {describeCondition(condition)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

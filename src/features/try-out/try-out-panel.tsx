import { Plus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BusyNotice } from '@/components/busy-notice';
import { ErrorBoundary } from '@/components/error-boundary';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Tabs } from '@/components/ui/tabs';
import { nameOf } from '@/features/flow-graph';
import { cn } from '@/lib/cn';
import type { PastedRequests } from './model/curl';
import { contextNames, onlyStage, wholeFlow } from './model/examples';
import { createStep, MAX_STEPS, type StepDraft } from './model/steps';
import { NamedTexts } from './named-texts';
import { PasteDialog } from './paste-dialog';
import { AnswerForm, RequestForm, StoresForm } from './step-forms';
import { StepList } from './step-list';
import { RunAfter, StepResult } from './step-result';
import { START, type TryOut } from './use-try-out';
import { headline, stageIn } from './words';

interface TryOutPanelProps {
  tryOut: TryOut;
  /** Offered as the only one to try. */
  selectedStageKey: string | undefined;
  onGoTo: (stageKey: string, field: string) => void;
  className?: string;
}

/** Says what Guardian would do with requests that nobody has to send. */
export function TryOutPanel(props: TryOutPanelProps) {
  const { attempt, target, startOver } = props.tryOut;
  return (
    // A mistake in here must not take away the page on which someone builds a flow.
    <ErrorBoundary
      resetKey={`${target.id} ${target.revision} ${attempt.steps.length}`}
      fallback={
        <section
          id="try-out"
          aria-label="Try it out"
          className={cn('border-t border-line bg-surface p-4', props.className)}
        >
          <Notice tone="danger">
            <p>The result cannot be shown. The flow itself is not affected.</p>
            <Button size="sm" className="mt-2" onClick={startOver}>
              Start over
            </Button>
          </Notice>
        </section>
      }
    >
      <Panel {...props} />
    </ErrorBoundary>
  );
}

function Panel({ tryOut, selectedStageKey, onGoTo, className }: TryOutPanelProps) {
  const [isPasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState<PastedRequests | null>(null);
  const { attempt, add, results, selectedId, target, isWaiting } = tryOut;
  const hasSteps = attempt.steps.length > 0;
  const isFull = attempt.steps.length >= MAX_STEPS;
  const selected = attempt.steps.find(({ id }) => id === selectedId);
  const result = selected && results.get(selected.id);
  const buttons = (
    <>
      <Button size="sm" disabled={isFull} onClick={() => add([createStep()])}>
        <Plus aria-hidden /> Add a request
      </Button>
      <Button size="sm" disabled={isFull} onClick={() => setPasting(true)}>
        Paste curl
      </Button>
    </>
  );
  return (
    <section
      ref={show}
      id="try-out"
      aria-label="Try it out"
      className={cn('flex animate-rise flex-col border-t border-line bg-surface', className)}
    >
      <header className="flex items-center gap-2 border-b border-line py-1 pr-2 pl-4">
        <h2>Try it out</h2>
        <p className="min-w-0 flex-1 truncate text-xs text-muted">{isWaiting && 'Checking'}</p>
        <p className="sr-only" role="status">
          {selected && result && !isWaiting && headline(result, target.graph)}
        </p>
        {hasSteps && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPasted(null);
              tryOut.startOver();
            }}
          >
            Start over
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close try it out"
          onClick={() => tryOut.setOpen(false)}
        >
          <X aria-hidden />
        </Button>
      </header>
      {!hasSteps ? (
        <Beginning tryOut={tryOut} selectedStageKey={selectedStageKey}>
          {buttons}
        </Beginning>
      ) : (
        <div className="@container min-h-0 flex-1">
          <div className="flex flex-col lg:h-full lg:flex-row">
            <div className="flex shrink-0 flex-col gap-2 border-line p-2 max-lg:border-b lg:w-44 lg:overflow-y-auto lg:border-r lg:@2xl:w-72">
              <StepList tryOut={tryOut} />
              <div className="flex flex-wrap gap-2 px-2 py-1">{buttons}</div>
            </div>
            {/* The key brings another request back to its beginning. */}
            <div
              key={selectedId}
              className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:overflow-y-auto"
            >
              {pasted && <PastedNotice pasted={pasted} />}
              {tryOut.failure !== null && <Notice tone="danger">{tryOut.failure}</Notice>}
              {tryOut.busy && (
                <BusyNotice
                  error={tryOut.busy}
                  retry={{ label: 'Try again', onRetry: tryOut.tryAgain }}
                />
              )}
              {selectedId === START && <StartForm tryOut={tryOut} />}
              {selected && (
                <Step key={selected.id} tryOut={tryOut} step={selected} onGoTo={onGoTo} />
              )}
              <p className="mt-auto border-t border-line pt-3 text-xs text-muted">
                This is what happens with Enforce. With Monitor, Guardian lets every request through
                and reports the problem. Two requests at the same moment and other flows are not
                part of this. Nothing is stored, but please use invented values.
              </p>
            </div>
          </div>
        </div>
      )}
      {isPasting && (
        <PasteDialog
          onClose={() => setPasting(false)}
          onPaste={(next) => {
            add(next.steps.slice(0, MAX_STEPS - attempt.steps.length));
            setPasted(next);
            setPasting(false);
          }}
        />
      )}
    </section>
  );
}

/** On a phone it opens below the stages, where nobody would notice it. */
function show(panel: HTMLElement | null) {
  panel?.scrollIntoView({ block: 'nearest' });
}

interface BeginningProps extends Pick<TryOutPanelProps, 'tryOut' | 'selectedStageKey'> {
  children: ReactNode;
}

function Beginning({ tryOut, selectedStageKey, children }: BeginningProps) {
  const { graph } = tryOut.target;
  const stage = stageIn(graph, selectedStageKey ?? null);
  const whole = wholeFlow(graph);
  return (
    <div className="flex flex-col items-start gap-3 overflow-y-auto p-4">
      <p className="max-w-prose">
        See what Guardian would do with a request, and why. No application is called and nothing is
        stored.
      </p>
      <div className="flex flex-wrap gap-2">
        {whole.steps.length > 0 && (
          <Button size="sm" variant="primary" onClick={() => tryOut.begin(whole)}>
            Try the whole flow
          </Button>
        )}
        {stage && (
          <Button size="sm" onClick={() => tryOut.begin(onlyStage(graph, stage))}>
            Try only {nameOf(stage)}
          </Button>
        )}
        {children}
      </div>
      {!stage && <p className="text-xs text-muted">Select a stage first to try only that one.</p>}
    </div>
  );
}

function StartForm({ tryOut: { attempt, changeStart, target } }: { tryOut: TryOut }) {
  const start = attempt.startAfter;
  const stage = start && stageIn(target.graph, start.stageKey);
  return (
    start && (
      <div className="flex flex-col gap-3">
        <h3 className="text-base">The run is at {stage ? nameOf(stage) : 'a deleted stage'}</h3>
        <p className="text-muted">
          What the application stored in the context until then. The checks read it.
        </p>
        <NamedTexts
          label="Context at the beginning"
          entries={start.context}
          suggestions={contextNames(target.graph.stages)}
          onChange={(context) => changeStart({ ...start, context })}
        />
      </div>
    )
  );
}

type StepTab = 'request' | 'answer' | 'stores' | 'run';

interface StepProps {
  tryOut: TryOut;
  step: StepDraft;
  onGoTo: (stageKey: string, field: string) => void;
}

function Step({ tryOut, step, onGoTo }: StepProps) {
  const [tab, setTab] = useState<StepTab>('request');
  const { graph } = tryOut.target;
  const result = tryOut.results.get(step.id);
  const change = (changes: Partial<StepDraft>) => tryOut.change(step.id, changes);
  return (
    <>
      {result && (
        <div className={cn('transition-opacity', tryOut.isWaiting && 'opacity-60')}>
          <StepResult graph={graph} step={step} result={result} onChange={change} onGoTo={onGoTo} />
        </div>
      )}
      <Tabs<StepTab>
        label="Parts of the request"
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: 'request',
            label: 'Request',
            content: <RequestForm step={step} onChange={change} />,
          },
          {
            value: 'answer',
            label: 'Answer',
            content: <AnswerForm step={step} onChange={change} />,
          },
          {
            value: 'stores',
            label: 'Stored in the context',
            content: (
              <StoresForm step={step} names={contextNames(graph.stages)} onChange={change} />
            ),
          },
          {
            value: 'run',
            label: 'Run after it',
            content: <RunAfter graph={graph} result={result} />,
          },
        ]}
      />
    </>
  );
}

function PastedNotice({ pasted: { removed, files, ignored } }: { pasted: PastedRequests }) {
  if (removed.length + files.length + ignored.length === 0) {
    return null;
  }
  return (
    <Notice>
      {removed.length > 0 && (
        <p>
          The values of {removed.join(', ')} were taken out and never sent. If a check reads one,
          type an example.
        </p>
      )}
      {files.length > 0 && (
        <p>The command sends the file {files.join(', ')}. Paste its content into the body.</p>
      )}
      {ignored.length > 0 && <p>Forms with files ({ignored.join(', ')}) cannot be read.</p>}
    </Notice>
  );
}

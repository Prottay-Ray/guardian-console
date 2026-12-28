import { useQueries } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Flow, FlowSetting, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { useMustWait } from '@/components/use-must-wait';
import { sameBehavior } from '@/features/flow-graph';
import { isWaiting, runningNow, runsForAll, versionQuery } from '@/features/flows';
import { bringIntoView } from '@/lib/bring-into-view';
import { KnownProblems, useKnownProblems, type KnownProblemsOfVersion } from './known-problems';
import { PublishConflict } from './publish-conflict';
import { PublishFailure } from './publish-failure';
import { PlannedChanges, PublishForm } from './publish-form';
import { appliesNow, effectOnRequests } from './publish-plan';
import { PublishedDialog, type Published } from './published-dialog';
import { ReviewFacts } from './review-facts';
import { usePublish, type PublishStart, type Publishing } from './use-publish';

export type { PublishStart };

interface PublishDialogProps {
  flow: Flow;
  /** Newest first. */
  versions: readonly FlowVersion[];
  start?: PublishStart;
  onClose: () => void;
}

/** Publishes a version, and then offers to take the same one to the next environment. */
export function PublishDialog({ flow, versions, start = {}, onClose }: PublishDialogProps) {
  const [round, setRound] = useState({ number: 1, start });
  const [published, setPublished] = useState<Published | null>(null);
  if (published) {
    return (
      <PublishedDialog
        {...published}
        onContinue={(next) => {
          setRound({ number: round.number + 1, start: next });
          setPublished(null);
        }}
        onClose={onClose}
      />
    );
  }
  return (
    <PublishRound
      key={round.number}
      flow={flow}
      versions={versions}
      start={round.start}
      onClose={onClose}
      onPublished={(updated, setting, isNewVersion) => {
        // Someone else may have removed it at the same moment.
        if (setting) {
          setPublished({ flow: updated, setting, isNewVersion, at: Date.now() });
        } else {
          onClose();
        }
      }}
    />
  );
}

interface PublishRoundProps extends Required<PublishDialogProps> {
  onPublished: (flow: Flow, setting: FlowSetting | undefined, isNewVersion: boolean) => void;
}

function PublishRound({ flow, versions, start, onClose, onPublished }: PublishRoundProps) {
  // Everything is decided already when an earlier state comes back.
  const [isReviewing, setReviewing] = useState(start.restore !== undefined);
  const publishing = usePublish({ flow, versions, start, onPublished });
  const { isProtected, isPending, conflict } = publishing;
  const known = useKnownProblems(publishing);
  const isBlocked = useMustWait(publishing.error) || isPending;
  // A conflict needs the form again, because the plan has changed.
  const isReview = isReviewing && isProtected && !conflict;
  const problems = <KnownProblems publishing={publishing} known={known} />;
  const { place, send } = wordsFor(publishing);
  const canPublish = isComplete(publishing);
  const close = () => {
    if (!isPending) {
      onClose();
    }
  };
  const footer = isReview ? (
    <>
      <Button disabled={isPending} onClick={() => setReviewing(false)}>
        Back
      </Button>
      <Button
        variant="warning"
        disabled={!canPublish}
        pending={isBlocked}
        onClick={publishing.send}
      >
        {send}
      </Button>
    </>
  ) : (
    <>
      <Button disabled={isPending} onClick={close}>
        Cancel
      </Button>
      {isProtected ? (
        <Button
          variant="warning"
          disabled={!canPublish}
          onClick={() => {
            publishing.acknowledge();
            setReviewing(true);
          }}
        >
          Review changes
        </Button>
      ) : (
        <Button
          variant="primary"
          disabled={!canPublish}
          pending={isBlocked}
          onClick={publishing.send}
        >
          {send}
        </Button>
      )}
    </>
  );
  return (
    <Dialog
      open
      onOpenChange={close}
      className="max-w-xl"
      title={isReview ? `${send}?` : start.setting ? 'Change what runs' : 'Publish a version'}
      description={flow.name}
      footer={footer}
    >
      <div className="flex flex-col gap-4">
        {(conflict ?? publishing.error) && (
          // Whoever pressed the button at the end of a long form should not miss this.
          <div ref={bringIntoView} role={conflict ? 'alert' : undefined}>
            <PublishConflict publishing={publishing} />
            <PublishFailure
              error={publishing.error}
              flow={flow}
              versionId={publishing.version?.id ?? 0}
            />
          </div>
        )}
        {isReview ? (
          <>
            <PlannedChanges flow={flow} publishing={publishing} />
            {publishing.version && publishing.environment && (
              <ReviewFacts
                flow={flow}
                version={publishing.version}
                environment={publishing.environment}
                isEnforcing={publishing.mode === 'ENFORCE'}
                places={known.places}
              />
            )}
            {problems}
          </>
        ) : (
          <>
            {isProtected && (
              <Notice tone="warning">
                Real users depend on {place}. You see what changes before anything happens.
              </Notice>
            )}
            <PublishForm flow={flow} publishing={publishing}>
              {problems}
            </PublishForm>
          </>
        )}
        {canPublish && <Effects publishing={publishing} known={known} />}
      </div>
    </Dialog>
  );
}

/** Someone who only changes the mode at night should not have to wonder what gets published. */
function wordsFor({ environment, isNewVersion }: Publishing) {
  const place = environment?.name ?? '';
  return { place, send: `${isNewVersion ? 'Publish' : 'Apply'} to ${place}` };
}

function isComplete({ version, environment, changes, ...rest }: Publishing): boolean {
  const { isForAudiences, input, audienceProblem } = rest;
  const hasTarget = !isForAudiences || (input.audienceIds.length > 0 && !audienceProblem);
  return version !== undefined && environment !== undefined && hasTarget && changes.length > 0;
}

interface EffectsProps {
  publishing: Publishing;
  known: KnownProblemsOfVersion;
}

function Effects({ publishing, known }: EffectsProps): ReactNode {
  const { replaced, after, version } = publishing;
  if (!after || !version) {
    return null;
  }
  const before = appliesNow(publishing.flow, publishing, after);
  const effect = effectOnRequests(before, after, known.isBroken);
  return (
    <>
      <SameAsNow publishing={publishing} />
      {effect && <Notice tone="warning">{effect}</Notice>}
      {replaced && isWaiting(replaced) && replaced.versionId !== version.id && (
        <Notice>
          Version {replaced.version} still waits there and has not started, so it never will.
        </Notice>
      )}
      {replaced?.versionId !== version.id && (
        <p className="text-muted">
          Version {version.version} waits until all connected instances have it, and then starts by
          itself. Usually all of them use it in less than a minute. Runs that have already started
          stay on their version.
        </p>
      )}
    </>
  );
}

/** Somebody who publishes the same again has probably missed the change that they wanted to make. */
function SameAsNow({ publishing }: { publishing: Publishing }) {
  const { flow, replaced, version, changes } = publishing;
  const states = replaced && runsForAll(replaced) ? runningNow(replaced) : [];
  // Where audiences differ, it would not be true for all of them.
  const now = states.length === 1 ? states[0] : undefined;
  // A query without a clear "no" asks, so this is never undefined.
  const isOther = version !== undefined && now !== undefined && now.versionId !== version.id;
  const [planned, running] = useQueries({
    queries: [version?.id ?? 0, now?.versionId ?? 0].map((id) => ({
      ...versionQuery(flow.id, id),
      enabled: isOther,
    })),
  });
  if (!isOther || !planned?.data || !running?.data) {
    return null;
  }
  return (
    sameBehavior(planned.data.graph, running.data.graph) && (
      <Notice tone="warning">
        Version {version.version} does the same as version {now.version}, which runs there now.{' '}
        {changes.length === 1
          ? 'Publishing it changes nothing for requests.'
          : 'Only the other changes above make a difference.'}
      </Notice>
    )
  );
}

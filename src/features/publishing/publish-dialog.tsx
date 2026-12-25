import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Environment, Flow, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { environmentsQuery } from '@/features/environments';
import { PublishConflict } from './publish-conflict';
import { PublishFailure } from './publish-failure';
import { PlannedChanges, PublishForm } from './publish-form';
import { effectOnRequests, nextEnvironment } from './publish-plan';
import { usePublish, type PublishStart, type Publishing } from './use-publish';

export type { PublishStart };

/** Or people think that publishing failed, because nothing changes at once. */
const TAKES_EFFECT =
  'New runs use it in about a minute, because all services change at the same moment.';

interface PublishDialogProps {
  flow: Flow;
  /** Newest first. */
  versions: readonly FlowVersion[];
  start?: PublishStart;
  onClose: () => void;
}

interface Finished {
  version: FlowVersion;
  environment: Environment;
  next: Environment;
}

/** Publishes a version, and then offers to take the same one to the next environment. */
export function PublishDialog({ flow, versions, start = {}, onClose }: PublishDialogProps) {
  const environments = useQuery(environmentsQuery).data ?? [];
  const [round, setRound] = useState({ number: 1, start });
  const [finished, setFinished] = useState<Finished | null>(null);
  if (finished) {
    const { version, environment, next } = finished;
    return (
      <Dialog
        open
        onOpenChange={onClose}
        title={`Version ${version.version} is published to ${environment.name}`}
        description={
          <>
            <p>{TAKES_EFFECT}</p>
            <p className="mt-2">
              You can publish the same version to {next.name} now, or later from the page of the
              flow.
            </p>
          </>
        }
        footer={
          <>
            <Button onClick={onClose}>Done</Button>
            <Button
              variant="primary"
              onClick={() => {
                setRound({
                  number: round.number + 1,
                  start: { versionId: version.id, environmentId: next.id },
                });
                setFinished(null);
              }}
            >
              Continue with {next.name}
            </Button>
          </>
        }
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
      onPublished={(updated, version, environment) => {
        const next = nextEnvironment(updated, environments, version.id, environment);
        if (next) {
          setFinished({ version, environment, next });
        } else {
          toast.success(`Version ${version.version} is published to ${environment.name}`, {
            description: TAKES_EFFECT,
          });
          onClose();
        }
      }}
    />
  );
}

interface PublishRoundProps extends Required<PublishDialogProps> {
  onPublished: (flow: Flow, version: FlowVersion, environment: Environment) => void;
}

function PublishRound({ flow, versions, start, onClose, onPublished }: PublishRoundProps) {
  const [isReviewing, setReviewing] = useState(false);
  const publishing = usePublish({
    flow,
    versions,
    start,
    onPublished: (updated, environment) => {
      const { version } = publishing;
      if (version) {
        onPublished(updated, version, environment);
      }
    },
  });
  const { environment, isProduction, isPending, conflict } = publishing;
  // A conflict needs the form again, because the plan has changed.
  const isReview = isReviewing && isProduction && !conflict;
  const place = environment?.name ?? '';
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
      <Button variant="warning" pending={isPending} onClick={publishing.send}>
        Publish to {place}
      </Button>
    </>
  ) : (
    <>
      <Button disabled={isPending} onClick={close}>
        Cancel
      </Button>
      {isProduction ? (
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
          pending={isPending}
          onClick={publishing.send}
        >
          Publish to {place}
        </Button>
      )}
    </>
  );
  return (
    <Dialog
      open
      onOpenChange={close}
      className="max-w-xl"
      title={isReview ? `Publish to ${place}?` : 'Publish a version'}
      description={flow.name}
      footer={footer}
    >
      <div className="flex flex-col gap-4">
        {(conflict ?? publishing.error) && (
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
          <PlannedChanges flow={flow} publishing={publishing} />
        ) : (
          <>
            {isProduction && (
              <Notice tone="warning">
                Real users depend on {place}. You see what changes before anything happens.
              </Notice>
            )}
            <PublishForm flow={flow} publishing={publishing} />
          </>
        )}
        {canPublish && <Effects publishing={publishing} />}
      </div>
    </Dialog>
  );
}

/** Whoever pressed the button at the end of a long form should not miss why nothing happened. */
function bringIntoView(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest' });
}

function isComplete({ version, environment, changes, ...rest }: Publishing): boolean {
  const { isForAudiences, input, audienceProblem } = rest;
  const hasTarget = !isForAudiences || (input.audienceIds.length > 0 && !audienceProblem);
  return version !== undefined && environment !== undefined && hasTarget && changes.length > 0;
}

function Effects({ publishing }: { publishing: Publishing }): ReactNode {
  const { replaced, after, version } = publishing;
  if (!after || !version) {
    return null;
  }
  const effect = effectOnRequests(replaced ?? null, after);
  return (
    <>
      {effect && <Notice tone="warning">{effect}</Notice>}
      {replaced?.versionId !== version.id && (
        <p className="text-muted">
          New runs use version {version.version}. Runs that have already started stay on the version
          they started with.
        </p>
      )}
    </>
  );
}

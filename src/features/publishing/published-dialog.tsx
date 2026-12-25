import { useQuery } from '@tanstack/react-query';
import type { Flow, FlowSetting } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { environmentsQuery } from '@/features/environments';
import { effectiveFrom, RolloutState, TakesEffect } from '@/features/flows';
import { nextEnvironment } from './publish-plan';
import type { PublishStart } from './use-publish';

export interface Published {
  flow: Flow;
  setting: FlowSetting;
}

interface PublishedDialogProps extends Published {
  onContinue: (start: PublishStart) => void;
  onClose: () => void;
}

/** Stays open after publishing, because the next question is whether everybody has it. */
export function PublishedDialog({ flow, setting, onContinue, onClose }: PublishedDialogProps) {
  const environments = useQuery(environmentsQuery).data ?? [];
  const { version, versionId, environmentId } = setting;
  const environment = environments.find((it) => it.id === environmentId);
  const next = environment && nextEnvironment(flow, environments, versionId, environment);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={`Version ${version} is published to ${environment?.name ?? ''}`}
      // Or people think that publishing failed, because nothing changes at once.
      description="New runs use it in about a minute, because all services change at the same moment."
      footer={
        <>
          <Button variant={next ? 'secondary' : 'primary'} onClick={onClose}>
            Done
          </Button>
          {next && (
            <Button
              variant="primary"
              onClick={() => onContinue({ versionId, environmentId: next.id })}
            >
              Continue with {next.name}
            </Button>
          )}
        </>
      }
    >
      {/* Outside of the status, which would read out every second. */}
      <TakesEffect at={effectiveFrom([setting])} />
      <div role="status">
        <RolloutState flowId={flow.id} setting={setting} />
      </div>
      <p className="mt-3 text-muted">
        You can close this. The overview of the flow shows the same.
        {next && ` You can publish the version to ${next.name} later, too.`}
      </p>
    </Dialog>
  );
}

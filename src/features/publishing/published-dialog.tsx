import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Environment, Flow, FlowSetting, ServiceRollout } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { useIsAdmin } from '@/features/auth';
import { environmentsQuery } from '@/features/environments';
import { flowQuery, HealthState, isWaiting, SettingProblems, useHealth } from '@/features/flows';
import { nextEnvironment } from './publish-plan';
import type { PublishStart } from './use-publish';
import { VersionStart } from './version-start';

export interface Published {
  flow: Flow;
  setting: FlowSetting;
  /** False when only something else about the setting changed, such as the mode. */
  isNewVersion: boolean;
}

interface PublishedDialogProps extends Published {
  onContinue: (start: PublishStart) => void;
  onClose: () => void;
}

/** A version says itself whether it waits. Everything else applies at once. */
function whenItApplies(setting: FlowSetting, isNewVersion: boolean): string | undefined {
  if (!setting.enabled) {
    return 'The flow is off there as soon as the instances have the setting, usually within 30 seconds.';
  }
  return isNewVersion || isWaiting(setting)
    ? undefined
    : 'It applies as soon as the instances have it, usually within 30 seconds.';
}

/** Stays open after publishing, because the next question is whether everybody has it. */
export function PublishedDialog(props: PublishedDialogProps) {
  const { flow, setting: published, isNewVersion, onContinue, onClose } = props;
  const environments = useQuery(environmentsQuery).data ?? [];
  const { version, versionId, environmentId } = published;
  // The version starts while someone reads this, and somebody else can change it.
  const current = useQuery(flowQuery(flow.id)).data?.settings.find((it) => it.id === published.id);
  const isReplaced = current?.versionId !== versionId || !current.enabled;
  const setting = isReplaced ? published : current;
  const environment = environments.find((it) => it.id === environmentId);
  const place = environment?.name ?? '';
  const next = environment && nextEnvironment(flow, environments, versionId, environment);
  const unconnected = useUnconnected(flow, setting);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={isNewVersion ? `Version ${version} is published to ${place}` : `${place} is changed`}
      description={whenItApplies(setting, isNewVersion)}
      footer={
        <WhatNext
          next={next}
          unconnected={unconnected}
          onContinue={onContinue}
          onClose={onClose}
          versionId={versionId}
        />
      }
    >
      {isReplaced ? (
        <Notice>
          Someone else has changed this in the meantime. The page of the flow shows what runs now.
        </Notice>
      ) : (
        <CurrentState
          flow={flow}
          setting={setting}
          environment={environment}
          isNewVersion={isNewVersion}
          onClose={onClose}
        />
      )}
      <p className="mt-3 text-muted">
        {isWaiting(setting)
          ? 'You can close this, and it still starts by itself. The page of the flow shows the same.'
          : 'You can close this. The page of the flow shows the same.'}
        {next && ` You can publish the version to ${next.name} later, too.`}
      </p>
    </Dialog>
  );
}

interface CurrentStateProps extends Published {
  environment: Environment | undefined;
  onClose: () => void;
}

function CurrentState({ flow, setting, environment, isNewVersion, onClose }: CurrentStateProps) {
  return (
    <>
      {environment && (isNewVersion || isWaiting(setting)) && (
        <VersionStart
          flow={flow}
          setting={setting}
          environment={environment}
          isJustPublished
          onCancelled={onClose}
          className="mb-2"
        />
      )}
      <div role="status">
        <SettingProblems
          flowId={flow.id}
          setting={setting}
          where={` in ${environment?.name ?? ''}`}
          className="mb-2"
        />
        <HealthState flowId={flow.id} setting={setting} />
      </div>
    </>
  );
}

interface WhatNextProps extends Pick<PublishedDialogProps, 'onContinue' | 'onClose'> {
  next: Environment | undefined;
  unconnected: ServiceRollout | undefined;
  versionId: number;
}

function WhatNext({ next, unconnected, versionId, onContinue, onClose }: WhatNextProps) {
  return (
    <>
      <Button variant={next || unconnected ? 'secondary' : 'primary'} onClick={onClose}>
        Done
      </Button>
      {next && (
        <Button
          variant={unconnected ? 'secondary' : 'primary'}
          onClick={() => onContinue({ versionId, environmentId: next.id })}
        >
          Continue with {next.name}
        </Button>
      )}
      {unconnected && (
        <Button variant="primary" asChild>
          <Link to="/services/$serviceId" params={{ serviceId: unconnected.serviceId }}>
            Connect {unconnected.serviceName}
          </Link>
        </Button>
      )}
    </>
  );
}

/** The service to connect first. Until one is there, the flow checks nothing in this environment. */
function useUnconnected(flow: Flow, setting: FlowSetting) {
  const isAdmin = useIsAdmin();
  const { health } = useHealth({ flowId: flow.id, setting });
  const checksNothing = health?.connected.length === 0;
  // Only administrators can create the credential that a service needs.
  return isAdmin && setting.enabled && checksNothing ? health.missing[0] : undefined;
}

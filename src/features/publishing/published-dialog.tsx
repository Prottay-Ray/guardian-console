import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import type { Flow, FlowSetting } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useIsAdmin } from '@/features/auth';
import { environmentsQuery } from '@/features/environments';
import {
  effectiveFrom,
  HealthState,
  SettingProblems,
  TakesEffect,
  useHealth,
} from '@/features/flows';
import { nextEnvironment } from './publish-plan';
import type { PublishStart } from './use-publish';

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

/** Only a version that services may not have yet waits for a common moment. The server decides that. */
function whenItApplies({ enabled, effectiveAt }: FlowSetting): string {
  if (!enabled) {
    return 'The flow is off there as soon as the instances have the setting, usually within seconds.';
  }
  return Date.parse(effectiveAt) > Date.now()
    ? 'New runs use it in about a minute, because all services change at the same moment.'
    : 'It applies as soon as the instances have it, usually within seconds.';
}

/** Stays open after publishing, because the next question is whether everybody has it. */
export function PublishedDialog(props: PublishedDialogProps) {
  const { flow, setting, isNewVersion, onContinue, onClose } = props;
  const environments = useQuery(environmentsQuery).data ?? [];
  // Stays the same while someone reads it, also when the moment comes.
  const [description] = useState(() => whenItApplies(setting));
  const { version, versionId, environmentId } = setting;
  const environment = environments.find((it) => it.id === environmentId);
  const place = environment?.name ?? '';
  const next = environment && nextEnvironment(flow, environments, versionId, environment);
  const unconnected = useUnconnected(flow, setting);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={isNewVersion ? `Version ${version} is published to ${place}` : `${place} is changed`}
      description={description}
      footer={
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
      }
    >
      {/* Outside of the status, which would read out every second. */}
      <TakesEffect at={effectiveFrom([setting])} />
      <div role="status">
        <SettingProblems
          flowId={flow.id}
          setting={setting}
          title={`Version ${version} does not work completely in ${place}`}
          className="mb-2"
        />
        <HealthState flowId={flow.id} setting={setting} />
      </div>
      <p className="mt-3 text-muted">
        You can close this. The overview of the flow shows the same.
        {next && ` You can publish the version to ${next.name} later, too.`}
      </p>
    </Dialog>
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

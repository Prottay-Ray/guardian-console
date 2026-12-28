import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { settingsApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import { COMMENT_LENGTH } from '@/api/limits';
import type { Environment, Flow, FlowSetting, PublicationState } from '@/api/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Textarea } from '@/components/ui/field';
import { useMustWait } from '@/components/use-must-wait';
import { flowQuery, refreshFlows } from '@/features/flows';
import { explainStale } from './explain-stale';
import { PublishFailure } from './publish-failure';
import { canPublishTo } from './publish-plan';
import { cancelledText, cancelText, startAnywayText } from './start-texts';

interface StartActionsProps {
  flow: Flow;
  setting: FlowSetting;
  environment: Environment;
  /** What cancelling brings back. `undefined` while nobody knows. */
  restores: PublicationState | null | undefined;
  onCancelled: (() => void) | undefined;
}

/** What somebody can do who does not want to wait any longer, and what it means for users. */
export function StartActions(props: StartActionsProps) {
  const { flow, setting, environment, restores, onCancelled } = props;
  const [asked, setAsked] = useState<'start' | 'cancel' | null>(null);
  const id = useId();
  if (!canPublishTo(flow, environment)) {
    return <p className="mt-2 text-muted">{reasonForNoAction(flow, environment)}</p>;
  }
  const dialog = { flow, setting, environment, onClose: () => setAsked(null) };
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div>
        <Button size="sm" aria-describedby={`${id}-start`} onClick={() => setAsked('start')}>
          Start anyway
        </Button>
        <p id={`${id}-start`} className="mt-1 text-xs">
          {startAnywayText(setting)}
        </p>
      </div>
      {restores !== undefined && (
        <div>
          <Button size="sm" aria-describedby={`${id}-cancel`} onClick={() => setAsked('cancel')}>
            Cancel version {setting.version}
          </Button>
          <p id={`${id}-cancel`} className="mt-1 text-xs">
            {cancelText(setting, restores)}
          </p>
        </div>
      )}
      {asked === 'start' && <StartDialog {...dialog} />}
      {asked === 'cancel' && restores !== undefined && (
        <CancelDialog {...dialog} restores={restores} onCancelled={onCancelled} />
      )}
    </div>
  );
}

function reasonForNoAction(flow: Flow, environment: Environment): string {
  if (flow.status !== 'ACTIVE') {
    return 'Nobody can start or cancel it, because the flow is archived.';
  }
  if (environment.status !== 'ACTIVE') {
    return `Nobody can start or cancel it, because ${environment.name} is switched off.`;
  }
  return environment.protected
    ? `Only managers of this flow can start it anyway or cancel it in ${environment.name}.`
    : 'Only editors and managers of this flow can start it anyway or cancel it.';
}

interface ActionDialogProps {
  flow: Flow;
  setting: FlowSetting;
  environment: Environment;
  onClose: () => void;
}

function StartDialog({ flow, setting, environment, onClose }: ActionDialogProps) {
  const start = useStartChange(
    flow,
    () => settingsApi.startAnyway(flow.id, setting),
    () => onClose(),
  );
  const mustWait = useMustWait(start.error);
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Start version ${setting.version} in ${environment.name} anyway?`}
      confirmLabel="Start anyway"
      cancelLabel="Keep waiting"
      tone="warning"
      pending={start.isPending || mustWait}
      error={failureText(start.error)}
      onConfirm={() => start.mutate()}
    >
      <p>{startAnywayText(setting)}</p>
    </ConfirmDialog>
  );
}

interface CancelDialogProps extends ActionDialogProps {
  restores: PublicationState | null;
  onCancelled: (() => void) | undefined;
}

function CancelDialog(props: CancelDialogProps) {
  const { flow, setting, environment, restores, onClose, onCancelled } = props;
  const [comment, setComment] = useState('');
  const what = `Version ${setting.version}`;
  const cancel = useStartChange(
    flow,
    () => settingsApi.cancel(flow.id, setting, comment.trim() || undefined),
    (updated) => {
      onClose();
      if (updated) {
        toast.success(cancelledText(setting, environment.name, updated));
        onCancelled?.();
      } else {
        // The page says by now that it has started, and has no place left for this.
        toast.error(
          `${what} has just started, so it cannot be cancelled any more. To go back, publish the version from before.`,
        );
      }
    },
  );
  const mustWait = useMustWait(cancel.error);
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Cancel version ${setting.version} in ${environment.name}?`}
      confirmLabel={`Cancel version ${setting.version}`}
      cancelLabel="Keep waiting"
      tone="warning"
      pending={cancel.isPending || mustWait}
      notice={
        !hasStarted(cancel.error) && (
          <PublishFailure
            error={cancel.error}
            flow={flow}
            versionId={restores?.versionId ?? setting.versionId}
            headline={
              restores
                ? `Version ${restores.version} from before cannot run now. So nothing was cancelled, and version ${setting.version} still waits.`
                : undefined
            }
          />
        )
      }
      onConfirm={() => cancel.mutate()}
      field={
        <Field label="Comment (optional)" hint="Shown in the history.">
          {(control) => (
            <Textarea
              {...control}
              maxLength={COMMENT_LENGTH}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          )}
        </Field>
      }
    >
      <p>{cancelText(setting, restores)}</p>
      <p>The version stays, and can be published again at any time.</p>
    </ConfirmDialog>
  );
}

const hasStarted = (error: unknown) => hasCode(error, 'ALREADY_STARTED');

/** `onDone` gets no flow when the version was faster. Every other failure stays in the dialog. */
function useStartChange(flow: Flow, send: () => Promise<Flow>, onDone: (updated?: Flow) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        return await send();
      } catch (error) {
        throw explainStale(error);
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(flowQuery(flow.id).queryKey, updated);
      onDone(updated);
    },
    onError: (error) => {
      if (hasStarted(error)) {
        onDone();
      }
    },
    // Also after a failure, because it can mean that someone else changed the setting.
    onSettled: () => refreshFlows(queryClient),
  });
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { settingsApi } from '@/api/endpoints';
import type { Environment, Flow, FlowSetting } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useMustWait } from '@/components/use-must-wait';
import {
  audienceText,
  flowQuery,
  isWaiting,
  MODE_LABELS,
  refreshFlows,
  runningNow,
} from '@/features/flows';
import { explainStale, PublishFailure } from '@/features/publishing';
import { textFor } from '@/lib/known';

/** Turns a setting on or off, and leaves the rest of it as it is. */
export function useSwitchSetting(flow: Flow, environment: Environment) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (setting: FlowSetting) => {
      const { versionId, audienceIds, enforcementMode, enabled } = setting;
      try {
        return await settingsApi.replace(flow.id, setting, {
          versionId,
          audienceIds,
          enforcementMode,
          enabled: !enabled,
        });
      } catch (error) {
        throw explainStale(error);
      }
    },
    onSuccess: (updated, { enabled }) => {
      queryClient.setQueryData(flowQuery(flow.id).queryKey, updated);
      toast.success(`${flow.name} is ${enabled ? 'off' : 'on'} in ${environment.name}`);
    },
    // Also after a failure, because it can mean that someone else changed the setting.
    onSettled: () => refreshFlows(queryClient),
  });
}

interface SwitchDialogProps {
  flow: Flow;
  environment: Environment;
  setting: FlowSetting;
  onClose: () => void;
}

/** Asks first, because real users notice this at once. */
export function SwitchDialog({ flow, environment, setting, onClose }: SwitchDialogProps) {
  const change = useSwitchSetting(flow, environment);
  const mustWait = useMustWait(change.error);
  const verb = setting.enabled ? 'off' : 'on';
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Switch ${flow.name} ${verb} in ${environment.name}?`}
      confirmLabel={`Switch ${verb}`}
      tone="warning"
      pending={change.isPending || mustWait}
      notice={
        change.error && (
          <PublishFailure error={change.error} flow={flow} versionId={setting.versionId} />
        )
      }
      onConfirm={() => change.mutate(setting, { onSuccess: onClose })}
    >
      <p>
        {setting.enabled && isWaiting(setting) && runningNow(setting).length === 0
          ? `Version ${setting.version} still waits, and does not start while the flow is off. Users notice nothing.`
          : setting.enabled
            ? 'Guardian ignores the flow from then on. Requests are not checked, and people who are in the middle of it lose their context.'
            : `Version ${setting.version} runs for real users again, in the mode ${textFor(MODE_LABELS, setting.enforcementMode)}, as soon as all connected instances have it.`}
      </p>
      {runningNow(setting).some((it) => it.enforcementMode === 'ENFORCE') && (
        <p>To only stop blocking, keep it on and change its mode to {MODE_LABELS.MONITOR}.</p>
      )}
      {setting.audienceIds.length > 0 && <p>This applies to {audienceText(setting)}.</p>}
    </ConfirmDialog>
  );
}

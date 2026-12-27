import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { settingsApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import { COMMENT_LENGTH } from '@/api/limits';
import type { Environment, Flow, FlowSetting } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Textarea } from '@/components/ui/field';
import { audienceText, flowQuery, refreshFlows } from '@/features/flows';
import { explainStale } from '@/features/publishing';

interface RemoveSettingDialogProps {
  flow: Flow;
  environment: Environment;
  setting: FlowSetting;
  onClose: () => void;
}

export function RemoveSettingDialog(props: RemoveSettingDialogProps) {
  const { flow, environment, setting, onClose } = props;
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const isWhole = setting.audienceIds.length === 0;
  const remove = useMutation({
    mutationFn: async () => {
      try {
        return await settingsApi.remove(flow.id, setting, comment.trim() || undefined);
      } catch (error) {
        throw explainStale(error);
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(flowQuery(flow.id).queryKey, updated);
      onClose();
      toast.success(`Setting removed from ${environment.name}`);
    },
    onSettled: () => refreshFlows(queryClient),
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={
        isWhole
          ? `Remove this flow from ${environment.name}?`
          : `Remove the setting for ${audienceText(setting)}?`
      }
      confirmLabel="Remove"
      tone="danger"
      pending={remove.isPending}
      error={failureText(remove.error)}
      onConfirm={() => remove.mutate()}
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
      <p>
        {isWhole
          ? 'Services no longer get this flow here, except for audiences with a setting of their own.'
          : 'These audiences then get the setting for the whole environment, if there is one.'}
      </p>
      <p>
        The version stays, and the history keeps what ran here. To stop the flow only for a while,
        switch it off instead.
      </p>
    </ConfirmDialog>
  );
}

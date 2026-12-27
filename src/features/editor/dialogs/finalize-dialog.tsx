import { useQuery } from '@tanstack/react-query';
import { isServerBusy } from '@/api/errors';
import { BusyNotice } from '@/components/busy-notice';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Notice } from '@/components/ui/notice';
import { useMustWait } from '@/components/use-must-wait';
import { sameBehavior, sameGraph } from '@/features/flow-graph';
import { versionQuery, versionsQuery } from '@/features/flows';
import { plural } from '@/lib/format';
import { useEditorState } from '../editor-context';

interface FinalizeDialogProps {
  pending: boolean;
  error: Error | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function FinalizeDialog({ pending, error, onCancel, onConfirm }: FinalizeDialogProps) {
  const warnings = useEditorState((state) => state.validation.report?.warnings.length ?? 0);
  const draftVersion = useEditorState((state) => state.draftVersion);
  return (
    <ConfirmDialog
      open
      onOpenChange={onCancel}
      title={draftVersion === null ? 'Finalize this version?' : `Finalize version ${draftVersion}?`}
      confirmLabel="Finalize"
      pending={useMustWait(error) || pending}
      notice={isServerBusy(error) && <BusyNotice error={error} />}
      onConfirm={onConfirm}
    >
      <p>
        A finalized version cannot be changed, only replaced by a newer one. It does not affect
        requests until you publish it, which is the next step.
      </p>
      <NothingChanged />
      {warnings > 0 && (
        <p>
          There {warnings === 1 ? 'is' : 'are'} still {plural(warnings, 'warning')} to look at.
        </p>
      )}
    </ConfirmDialog>
  );
}

/** Somebody who finalizes the same again has probably missed the change that they wanted to make. */
function NothingChanged() {
  const flowId = useEditorState((state) => state.flowId);
  const graph = useEditorState((state) => state.graph);
  const versions = useQuery({ ...versionsQuery(flowId ?? 0), enabled: flowId !== null });
  const before = versions.data?.find((it) => it.status === 'FINALIZED');
  const detail = useQuery({
    ...versionQuery(flowId ?? 0, before?.id ?? 0),
    enabled: before !== undefined,
  });
  if (!before || !detail.data || !sameBehavior(graph, detail.data.graph)) {
    return null;
  }
  return (
    <Notice tone="warning">
      {sameGraph(graph, detail.data.graph)
        ? `Nothing has changed since version ${before.version}.`
        : `Since version ${before.version}, stages have only moved on the canvas. The flow does the same as before.`}
    </Notice>
  );
}

import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { plural } from '@/lib/format';
import { useEditorState } from '../editor-context';

interface FinalizeDialogProps {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function FinalizeDialog({ pending, onCancel, onConfirm }: FinalizeDialogProps) {
  const warnings = useEditorState((state) => state.validation.report?.warnings.length ?? 0);
  const draftVersion = useEditorState((state) => state.draftVersion);
  return (
    <ConfirmDialog
      open
      onOpenChange={onCancel}
      title={draftVersion === null ? 'Finalize this version?' : `Finalize version ${draftVersion}?`}
      confirmLabel="Finalize"
      pending={pending}
      onConfirm={onConfirm}
    >
      <p>
        A finalized version cannot be changed, only replaced by a newer one. It does not affect
        requests until you publish it, which is the next step.
      </p>
      {warnings > 0 && (
        <p>
          There {warnings === 1 ? 'is' : 'are'} still {plural(warnings, 'warning')} to look at.
        </p>
      )}
    </ConfirmDialog>
  );
}

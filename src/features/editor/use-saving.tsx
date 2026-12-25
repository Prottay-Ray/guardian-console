import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { hasCode, isServerBusy, messageOf } from '@/api/errors';
import type { FlowVersion } from '@/api/types';
import { refreshFlows } from '@/features/flows';
import { FinalizeDialog } from './dialogs/finalize-dialog';
import { useEditor } from './editor-context';
import { NotSavedError } from './sync/autosave';

export interface Saving {
  isBusy: boolean;
  isSavingDraft: boolean;
  saveDraft: () => void;
  /** Resolves to false when the draft could not be saved. The user has been told why then. */
  saveDraftNow: () => Promise<boolean>;
  startFinalize: () => void;
  dialog: ReactNode;
}

export function useSaving({ onProblems }: { onProblems: () => void }): Saving {
  const editor = useEditor();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isFinalizing, setFinalizing] = useState(false);

  const explain = (error: Error) => {
    if (isServerBusy(error)) {
      // Only finalizing gets this answer, and its dialog says so.
      return;
    }
    if (hasCode(error, 'FLOW_INVALID')) {
      setFinalizing(false);
      onProblems();
      toast.error('Fix the problems first');
    } else if (hasCode(error, 'STALE_EDIT', 'NOT_FOUND', 'ACCESS_DENIED', 'UNAUTHENTICATED')) {
      // A dialog explains these and offers the way out.
      setFinalizing(false);
    } else if (error instanceof NotSavedError) {
      toast.error(error.message);
    } else {
      toast.error(messageOf(error));
    }
  };

  const save = useMutation({
    mutationFn: () => editor.saveDraft(),
    onSuccess: async (version: FlowVersion) => {
      toast.success(`Saved as draft version ${version.version}`);
      await refreshFlows(queryClient);
    },
    onError: explain,
  });
  const finalize = useMutation({
    mutationFn: () => editor.finalize(),
    onSuccess: async (version: FlowVersion) => {
      toast.success(`Version ${version.version} is finalized`);
      await refreshFlows(queryClient);
      await navigate({
        to: '/flows/$flowId/versions/$versionId',
        params: { flowId: version.flowId, versionId: version.id },
        ignoreBlocker: true,
      });
    },
    onError: explain,
  });
  const isBusy = save.isPending || finalize.isPending;

  const startFinalize = () => {
    const { validation, graph } = editor.store.getState();
    if (graph.stages.length === 0) {
      toast.error('Add a stage first');
    } else if (validation.kind === 'done' && !validation.report.valid) {
      onProblems();
      toast.error('Fix the problems first');
    } else {
      setFinalizing(true);
    }
  };

  return {
    isBusy,
    isSavingDraft: save.isPending,
    saveDraft: () => {
      if (!isBusy) {
        save.mutate();
      }
    },
    saveDraftNow: async () => {
      try {
        await save.mutateAsync();
        return true;
      } catch {
        return false;
      }
    },
    startFinalize,
    dialog: isFinalizing && (
      <FinalizeDialog
        pending={finalize.isPending}
        error={finalize.error}
        onCancel={() => {
          setFinalizing(false);
          finalize.reset();
        }}
        onConfirm={() => finalize.mutate()}
      />
    ),
  };
}

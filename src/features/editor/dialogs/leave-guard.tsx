import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useBlocker } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { messageOf } from '@/api/errors';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { removeOpenSession } from '@/features/flows';
import { useEditor, useEditorState } from '../editor-context';
import { hasUnsavedDraft } from '../store/editor-store';
import type { Saving } from '../use-saving';

type Answer = (leaves: boolean) => void;

interface LeaveGuard {
  /** Asks before something that leaves the editor in another way than a link, such as signing out. */
  askToLeave: () => Promise<boolean>;
  dialog: ReactNode;
}

/** Asks before the editor is left with changes that are not in a draft. */
export function useLeaveGuard(saving: Saving): LeaveGuard {
  const editor = useEditor();
  const [asked, setAsked] = useState<{ answer: Answer } | null>(null);
  const blocker = useBlocker({
    shouldBlockFn: () => hasUnsavedDraft(editor.store.getState()),
    // A closed tab only loses what the server does not have yet.
    enableBeforeUnload: () => editor.store.getState().save.kind !== 'saved',
    withResolver: true,
  });
  let answer: Answer | null = null;
  if (asked) {
    answer = (leaves) => {
      setAsked(null);
      asked.answer(leaves);
    };
  } else if (blocker.status === 'blocked') {
    answer = (leaves) => (leaves ? blocker.proceed() : blocker.reset());
  }
  return {
    askToLeave: () =>
      hasUnsavedDraft(editor.store.getState())
        ? new Promise((resolve) => setAsked({ answer: resolve }))
        : Promise.resolve(true),
    dialog: answer && <LeaveDialog saving={saving} onAnswer={answer} />,
  };
}

function LeaveDialog({ saving, onAnswer }: { saving: Saving; onAnswer: Answer }) {
  const editor = useEditor();
  const queryClient = useQueryClient();
  const [isLeaving, setLeaving] = useState(false);
  const isNew = useEditorState((state) => state.flowId === null);
  const discard = useMutation({
    mutationFn: () => editor.discard(),
    onSuccess: () => {
      void removeOpenSession(queryClient, editor.store.getState().sessionId);
      onAnswer(true);
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const isBusy = isLeaving || discard.isPending;
  const isStored = useEditorState((state) => state.save.kind === 'saved');
  const expiresAt = useEditorState((state) => state.expiresAt);
  return (
    <Dialog
      open
      onOpenChange={() => onAnswer(false)}
      className="max-w-xl"
      title="Leave without saving a draft?"
      description={
        <>
          <p>
            {isStored ? (
              <>
                Your changes are not in a draft yet. If you leave, you can continue with them until{' '}
                <DateTime at={expiresAt} />.
              </>
            ) : (
              'Your latest changes have not reached the server yet. If you leave now, you lose them.'
            )}
          </p>
          <p className="mt-2">
            {isNew
              ? 'This flow was never saved, so discarding deletes all of it.'
              : 'Discarding goes back to the last saved version.'}
          </p>
        </>
      }
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto text-danger hover:bg-danger-soft"
            pending={discard.isPending}
            disabled={isBusy}
            onClick={() => discard.mutate()}
          >
            Discard changes and leave
          </Button>
          <Button disabled={isBusy} onClick={() => onAnswer(false)}>
            Stay
          </Button>
          <Button disabled={isBusy} onClick={() => onAnswer(true)}>
            Leave
          </Button>
          <Button
            variant="primary"
            pending={isLeaving}
            disabled={isBusy}
            onClick={() => {
              setLeaving(true);
              // When it cannot be saved, the user has been told why and stays.
              void saving.saveDraftNow().then(onAnswer);
            }}
          >
            Save draft and leave
          </Button>
        </>
      }
    />
  );
}

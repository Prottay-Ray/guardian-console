import { useBlocker } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { formatDateTime } from '@/lib/format';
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
  const [isLeaving, setLeaving] = useState(false);
  const isStored = useEditorState((state) => state.save.kind === 'saved');
  const expiresAt = useEditorState((state) => state.expiresAt);
  return (
    <Dialog
      open
      onOpenChange={() => onAnswer(false)}
      title="Leave without saving a draft?"
      description={
        isStored
          ? `Your changes are not in a draft yet. You can continue with them until ${formatDateTime(expiresAt)}.`
          : 'Your latest changes have not reached the server yet. If you leave now, you lose them.'
      }
      footer={
        <>
          <Button onClick={() => onAnswer(false)}>Stay</Button>
          <Button onClick={() => onAnswer(true)}>Leave</Button>
          <Button
            variant="primary"
            pending={isLeaving}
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

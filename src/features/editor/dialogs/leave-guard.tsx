import { useBlocker } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { formatDateTime } from '@/lib/format';
import { useEditor, useEditorState } from '../editor-context';
import { hasUnsavedDraft } from '../store/editor-store';
import type { Saving } from '../use-saving';

export function LeaveGuard({ saving }: { saving: Saving }) {
  const editor = useEditor();
  const [isLeaving, setLeaving] = useState(false);
  const isStored = useEditorState((state) => state.save.kind === 'saved');
  const expiresAt = useEditorState((state) => state.expiresAt);
  const blocker = useBlocker({
    shouldBlockFn: () => hasUnsavedDraft(editor.store.getState()),
    // A closed tab only loses what the server does not have yet.
    enableBeforeUnload: () => editor.store.getState().save.kind !== 'saved',
    withResolver: true,
  });
  if (blocker.status !== 'blocked') {
    return null;
  }
  return (
    <Dialog
      open
      onOpenChange={() => blocker.reset()}
      title="Leave without saving a draft?"
      description={
        isStored
          ? `Your changes are not in a draft yet. In this browser you can continue with them until ${formatDateTime(expiresAt)}.`
          : 'Your latest changes have not reached the server yet. If you leave now, you lose them.'
      }
      footer={
        <>
          <Button onClick={() => blocker.reset()}>Stay</Button>
          <Button onClick={() => blocker.proceed()}>Leave</Button>
          <Button
            variant="primary"
            pending={isLeaving}
            onClick={() => {
              setLeaving(true);
              void saving.saveDraftNow().then((isSaved) => {
                setLeaving(false);
                if (isSaved) {
                  blocker.proceed();
                } else {
                  blocker.reset();
                }
              });
            }}
          >
            Save draft and leave
          </Button>
        </>
      }
    />
  );
}

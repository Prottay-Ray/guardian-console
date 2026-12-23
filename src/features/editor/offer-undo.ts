import { toast } from 'sonner';
import type { Editor } from './store/editor';

/** Offers to undo the last edit. The offer ends with the next edit, so it never undoes another. */
export function offerUndo(editor: Editor, message: string): void {
  const { graph } = editor.store.getState();
  const id = toast(message, {
    action: { label: 'Undo', onClick: () => editor.history.undo() },
    onDismiss: () => stopWatching(),
    onAutoClose: () => stopWatching(),
  });
  const stopWatching = editor.store.subscribe((state) => {
    if (state.graph !== graph) {
      stopWatching();
      toast.dismiss(id);
    }
  });
}

import { plural } from '@/lib/format';
import { useEditor } from './editor-context';
import { offerUndo } from './offer-undo';

export function useRemoveSelection(): () => void {
  const editor = useEditor();
  return () => {
    if (editor.store.getState().isReadOnly) {
      return;
    }
    const { stages, connectors } = editor.removeSelection();
    if (stages + connectors > 0) {
      const what = stages > 0 ? plural(stages, 'stage') : plural(connectors, 'connector');
      offerUndo(editor, `${what} deleted`);
    }
  };
}

import { useEffect, useEffectEvent } from 'react';
import { useEditor } from './editor-context';

interface Shortcuts {
  onSave: () => void;
  onCommands: () => void;
}

/** Text fields keep their own undo, copy and paste. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, [contenteditable="true"]') !== null
  );
}

export function useShortcuts({ onSave, onCommands }: Shortcuts): void {
  const editor = useEditor();
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) {
      return;
    }
    const isDialogOpen = document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
    if (isDialogOpen) {
      return;
    }
    const key = event.key.toLowerCase();
    const always: Record<string, () => void> = { s: onSave, k: onCommands };
    const onCanvas: Record<string, () => void> = {
      z: () => (event.shiftKey ? editor.history.redo() : editor.history.undo()),
      y: () => editor.history.redo(),
      v: () => editor.paste(),
      a: () => editor.selectAll(),
    };
    if (always[key]) {
      event.preventDefault();
      always[key]();
    } else if (!isTyping(event.target)) {
      // Copying selected text on the page must keep working.
      if (key === 'c' && window.getSelection()?.isCollapsed !== false) {
        editor.copy();
      } else if (onCanvas[key]) {
        event.preventDefault();
        onCanvas[key]();
      }
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}

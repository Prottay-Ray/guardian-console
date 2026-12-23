import type { EditorState } from './store/editor-store';

/** Saves the local copy as a file, for when it can no longer be saved on the server. */
export function downloadGraph({ flowName, graph }: EditorState): void {
  const file = new Blob([JSON.stringify({ flowName, graph }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${flowName.replace(/[^\w-]+/g, '-').toLowerCase() || 'flow'}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

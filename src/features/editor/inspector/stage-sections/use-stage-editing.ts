import type { Stage } from '@/api/types';
import { useEditor, useEditorState } from '../../editor-context';

export function useStageEditing(stage: Stage) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const disabled = useEditorState((state) => state.isReadOnly);
  const edit = (change: (stage: Stage) => Stage, key?: string) =>
    editor.editStage(stage.stageKey, change, key);
  return { editor, graph, disabled, edit };
}

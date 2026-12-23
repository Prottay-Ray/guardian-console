import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { Editor } from './store/editor';
import type { EditorState } from './store/editor-store';

export const EditorContext = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const editor = use(EditorContext);
  if (!editor) {
    throw new Error('This component must be inside an editor');
  }
  return editor;
}

export function useEditorState<T>(select: (state: EditorState) => T): T {
  return useStore(useEditor().store, select);
}

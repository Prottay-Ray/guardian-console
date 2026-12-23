import { createContext, use } from 'react';
import type { CanvasEditing } from './types';

export const EditingContext = createContext<CanvasEditing | null>(null);

export function useCanvasEditing(): CanvasEditing | null {
  return use(EditingContext);
}

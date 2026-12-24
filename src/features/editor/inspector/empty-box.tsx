import type { ReactNode } from 'react';

/** Fills the place of a list that has nothing in it, so that the settings below do not move. */
export function EmptyBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-18.5 flex-1 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line-medium p-2 text-center text-xs text-muted">
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';

export interface Part {
  name: string;
  /** The file in `src/components/ui`, without its ending. A test checks that none is missing. */
  file: string;
  use: string;
  Demo: () => ReactNode;
}

export interface PartGroup {
  title: string;
  parts: readonly Part[];
}

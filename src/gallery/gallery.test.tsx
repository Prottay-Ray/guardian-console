import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import styles from '@/styles.css?raw';
import { COLORS } from './foundations';
import { Gallery, PART_GROUPS } from './gallery';

const partFiles = Object.keys(import.meta.glob('../components/ui/*.tsx'))
  .filter((path) => !path.endsWith('.test.tsx'))
  .map((path) => path.replace(/^.*\/(.+)\.tsx$/, '$1'));

describe('gallery', () => {
  it('shows every shared part', () => {
    const shown = PART_GROUPS.flatMap((group) => group.parts.map((part) => part.file));
    expect(shown.toSorted()).toEqual(partFiles.toSorted());
  });

  it('shows every color', () => {
    const tokens = Array.from(styles.matchAll(/--color-([\w-]+):/g), (match) => match[1]);
    expect(tokens).not.toHaveLength(0);
    expect(COLORS.map((color) => color.name)).toEqual(expect.arrayContaining(tokens));
    expect(COLORS).toHaveLength(tokens.length);
  });

  it('opens', () => {
    render(
      <TooltipProvider>
        <Gallery />
      </TooltipProvider>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Shared parts' })).toBeInTheDocument();
  });
});

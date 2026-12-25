import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ModeLabel } from './mode-label';

it('shows a mode that only a newer server knows', () => {
  render(<ModeLabel mode={'SHADOW' as never} />);
  expect(screen.getByText('Shadow')).toBeInTheDocument();
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { CopyButton } from './copy-button';

it('copies the text of that moment, and says so', async () => {
  let text = 'before';
  render(<CopyButton getText={() => text} />);
  const user = userEvent.setup();
  text = 'now';
  await user.click(screen.getByTitle('Copy'));
  expect(await navigator.clipboard.readText()).toBe('now');
  expect(screen.getByTitle('Copied')).toBeInTheDocument();
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { CopyButton } from './copy-button';
import { Toaster } from './toaster';

it('copies the text of that moment, and says so', async () => {
  let text = 'before';
  render(<CopyButton getText={() => text} />);
  const user = userEvent.setup();
  text = 'now';
  await user.click(screen.getByTitle('Copy'));
  expect(await navigator.clipboard.readText()).toBe('now');
  expect(screen.getByTitle('Copied')).toBeInTheDocument();
});

it('says what to do when the browser refuses to copy', async () => {
  render(
    <>
      <CopyButton getText={() => 'text'} />
      <Toaster />
    </>,
  );
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('NotAllowedError'));
  await user.click(screen.getByTitle('Copy'));
  expect(await screen.findByText(/Select the text and copy it/)).toBeInTheDocument();
  expect(screen.queryByTitle('Copied')).not.toBeInTheDocument();
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Menu, MenuItem } from './menu';

// A browser that is busy handles all keys before the timer in which Radix moves the focus.
it.each([
  ['a letter', ['d', 'Enter'], 'Delete'],
  ['a name with a space', ['c', 'o', 'p', 'y', ' ', 'l', 'Enter'], 'Copy link'],
  ['an arrow and a space', ['ArrowDown', ' '], 'Copy ID'],
])('does what %s went to, when all keys come at once', async (_, keys, wanted) => {
  const onSelect = vi.fn<(name: string) => void>();
  render(
    <Menu trigger={<button>Actions</button>}>
      {['Rename', 'Copy ID', 'Copy link', 'Delete'].map((name) => (
        <MenuItem key={name} onSelect={() => onSelect(name)}>
          {name}
        </MenuItem>
      ))}
    </Menu>,
  );
  screen.getByRole('button').focus();
  await userEvent.keyboard('{Enter}');
  const first = screen.getByRole('menuitem', { name: 'Rename' });
  await waitFor(() => expect(first).toHaveFocus());
  keys.forEach((key) => fireEvent.keyDown(first, { key }));
  await waitFor(() => expect(onSelect).toHaveBeenCalled());
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(wanted);
});

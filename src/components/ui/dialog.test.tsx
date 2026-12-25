import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import { Dialog } from './dialog';
import { Menu, MenuItem } from './menu';

function Page() {
  const [open, setOpen] = useState<'form' | 'question' | null>(null);
  const [isGone, setGone] = useState(false);
  const close = () => setOpen(null);
  return (
    <main tabIndex={-1}>
      {!isGone && <Button onClick={() => setOpen('form')}>Add</Button>}
      <Menu trigger={<Button>More</Button>}>
        <MenuItem onSelect={() => setOpen('question')}>Remove</MenuItem>
      </Menu>
      {open === 'form' && (
        <Dialog open onOpenChange={close} title="Add">
          <Button
            onClick={() => {
              setGone(true);
              close();
            }}
          >
            Save
          </Button>
        </Dialog>
      )}
      {open === 'question' && (
        <ConfirmDialog
          open
          onOpenChange={close}
          title="Remove?"
          confirmLabel="Remove"
          onConfirm={close}
        >
          Really?
        </ConfirmDialog>
      )}
    </main>
  );
}

describe('a dialog that closes', () => {
  it('gives the focus back to what opened it', async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Add' })).toHaveFocus());
  });

  it('gives it to the button of the menu it was opened from', async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'More' })).toHaveFocus());
  });

  it('gives it to the page when what opened it is gone', async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
  });
});

describe('a button that is busy', () => {
  it('keeps the focus and ignores clicks', async () => {
    const onClick = vi.fn();
    render(
      <Button pending onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    button.focus();
    await userEvent.click(button);
    expect(button).toHaveFocus();
    expect(onClick).not.toHaveBeenCalled();
  });
});

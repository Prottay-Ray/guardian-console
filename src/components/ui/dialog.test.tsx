import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import { Dialog } from './dialog';
import { Field, Input } from './field';
import { Menu, MenuItem } from './menu';
import { OneTimeDialog } from './one-time-dialog';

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

  it('gives the focus back in Safari, which does not focus a button that is clicked', async () => {
    render(<Page />);
    const add = screen.getByRole('button', { name: 'Add' });
    // Only the click, without the focus that other browsers and `userEvent` give before it.
    fireEvent.click(add);
    await userEvent.keyboard('{Escape}');
    expect(add).toHaveFocus();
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

describe('a dialog that opens', () => {
  const field = <Field label="Name">{(control) => <Input {...control} />}</Field>;

  it('has the focus itself when there is nothing to fill in, and Tab leads to what it is for', async () => {
    render(
      <Dialog open onOpenChange={vi.fn()} title="Download" footer={<Button>Save</Button>}>
        Where the file goes
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Download' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });

  it('leads from its start back to its last control', async () => {
    render(
      <OneTimeDialog title="Secret" description="" confirmation="I stored it" onClose={vi.fn()}>
        <Button>Copy</Button>
      </OneTimeDialog>,
    );
    await userEvent.tab({ shift: true });
    // "Done" is still disabled, so it is the box beside it.
    expect(screen.getByRole('checkbox')).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Copy' })).toHaveFocus();
  });

  it('puts the cursor into the first field of a form', () => {
    render(
      <Dialog open onOpenChange={vi.fn()} title="Add">
        {field}
      </Dialog>,
    );
    expect(screen.getByLabelText('Name')).toHaveFocus();
  });

  it('does not skip a secret to get to a field below it', () => {
    render(
      <OneTimeDialog title="Secret" description="" confirmation="I stored it" onClose={vi.fn()}>
        {field}
      </OneTimeDialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Secret' })).toHaveFocus();
  });

  it('starts at the top at the side of the page, where people mostly look something up', () => {
    render(
      <Dialog open onOpenChange={vi.fn()} title="Eli" placement="right">
        {field}
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Eli' })).toHaveFocus();
  });

  it('starts at the answer that changes nothing when it is a question', () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="Remove?"
        confirmLabel="Remove"
        onConfirm={vi.fn()}
      >
        Really?
      </ConfirmDialog>,
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });
});

describe('a dialog that loads something first', () => {
  function Loading({ children }: { children?: ReactNode }) {
    return (
      <Dialog open onOpenChange={vi.fn()} title="Add" footer={<Button>Cancel</Button>}>
        {children ?? <p>Loading</p>}
      </Dialog>
    );
  }
  const form = <Field label="Name">{(control) => <Input {...control} />}</Field>;

  it('moves the focus to the first field once it is there', async () => {
    const { rerender } = render(<Loading />);
    rerender(<Loading>{form}</Loading>);
    await vi.waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus());
  });

  it('does so after a failure too, when the button to try again is gone', async () => {
    const { rerender } = render(
      <Loading>
        <Button>Try again</Button>
      </Loading>,
    );
    screen.getByRole('button', { name: 'Try again' }).focus();
    rerender(<Loading />);
    rerender(<Loading>{form}</Loading>);
    await vi.waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus());
  });

  it('leaves the focus alone when someone has moved it', async () => {
    const { rerender } = render(<Loading />);
    screen.getByRole('button', { name: 'Cancel' }).focus();
    rerender(<Loading>{form}</Loading>);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });
});

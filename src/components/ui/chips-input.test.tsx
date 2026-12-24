import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ChipsInput } from './chips-input';

function setUp(initial: string[] = []) {
  const onChange = vi.fn();
  function Holder() {
    const [values, setValues] = useState(initial);
    return (
      <ChipsInput
        aria-label="Fields"
        itemName="field"
        values={values}
        onChange={(next) => {
          setValues(next);
          onChange(next);
        }}
      />
    );
  }
  render(<Holder />);
  return { onChange, input: screen.getByLabelText('Fields'), user: userEvent.setup() };
}

const chips = () => screen.queryAllByRole('listitem').map((chip) => chip.textContent);

describe('ChipsInput', () => {
  it('makes a chip on Enter, on a comma and when the field is left', async () => {
    const { user, input } = setUp();
    await user.type(input, 'bookingId{Enter}');
    expect(chips()).toEqual(['bookingId']);
    await user.type(input, 'userId, amount');
    expect(chips()).toEqual(['bookingId', 'userId']);
    await user.tab();
    expect(chips()).toEqual(['bookingId', 'userId', 'amount']);
    expect(input).toHaveValue('');
  });

  it('splits what is pasted and leaves out what is already there', async () => {
    const { user, input, onChange } = setUp(['a']);
    await user.click(input);
    await user.paste('a, b\nc,,');
    expect(onChange).toHaveBeenLastCalledWith(['a', 'b', 'c']);
    await user.type(input, 'b{Enter}');
    expect(chips()).toEqual(['a', 'b', 'c']);
  });

  it('removes a chip with its button and the last one with Backspace', async () => {
    const { user, input } = setUp(['a', 'b', 'c']);
    await user.click(screen.getByRole('button', { name: 'Remove a' }));
    expect(chips()).toEqual(['b', 'c']);
    expect(input).toHaveFocus();
    await user.keyboard('{Backspace}');
    expect(chips()).toEqual(['b']);
  });

  it('keeps what is typed when the draft is saved with the keyboard', () => {
    const { input } = setUp();
    fireEvent.change(input, { target: { value: 'userId' } });
    fireEvent.keyDown(input, { key: 's', metaKey: true });
    expect(chips()).toEqual(['userId']);
  });

  it('copies all of them', async () => {
    const { user } = setUp(['a', 'b']);
    await user.click(screen.getByRole('button', { name: 'Copy every field' }));
    expect(await navigator.clipboard.readText()).toBe('a, b');
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Field, Input } from './field';

describe('Input', () => {
  it('copies what is in it at that moment and keeps the cursor', async () => {
    render(<Field label="Path">{(control) => <Input {...control} defaultValue="/a" />}</Field>);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Path');
    await user.type(input, 'b');
    await user.click(screen.getByTitle('Copy'));
    expect(await navigator.clipboard.readText()).toBe('/ab');
    expect(input).toHaveFocus();
    expect(screen.getByTitle('Copied')).toBeInTheDocument();
  });

  it.each(['password', 'search', 'email'])('has no copy button for a field of type %s', (type) => {
    render(<Input type={type} aria-label="Secret" defaultValue="x" />);
    expect(screen.queryByTitle('Copy')).toBeNull();
  });
});

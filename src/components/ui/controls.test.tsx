import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Field } from './field';
import { Select, type SelectOption } from './select';
import { SuggestInput } from './suggest-input';

function services(count: number): SelectOption<number>[] {
  return Array.from({ length: count }, (_, index) => ({
    value: index + 1,
    label: `service-${index + 1}`,
    note: index === 1 ? 'inactive' : undefined,
  }));
}

function renderSelect(options: SelectOption<number>[], value: number | null) {
  const onChange = vi.fn();
  render(
    <Field label="Service">
      {(control) => (
        <Select<number | null>
          {...control}
          value={value}
          options={options}
          placeholder="Choose a service"
          onChange={onChange}
        />
      )}
    </Field>,
  );
  return { onChange, user: userEvent.setup(), control: screen.getByLabelText('Service') };
}

describe('select', () => {
  it('shows the current choice with its note, and marks it in the list', async () => {
    const { control, onChange, user } = renderSelect(services(3), 2);
    expect(control).toHaveTextContent('service-2 inactive');
    await user.click(control);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /service-2/ })).toHaveAttribute(
      'data-state',
      'checked',
    );
    await user.click(screen.getByRole('option', { name: 'service-3' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('asks for a choice while there is none', () => {
    const { control } = renderSelect(services(3), null);
    expect(control).toHaveTextContent('Choose a service');
  });

  it('goes on with the arrow keys after the pointer left the list', async () => {
    const { control, onChange, user } = renderSelect(services(3), 2);
    control.focus();
    await user.keyboard('{Enter}');
    const option = screen.getByRole('option', { name: /service-2/ });
    await waitFor(() => expect(option).toHaveFocus());
    fireEvent.pointerLeave(option);
    expect(screen.getByRole('listbox')).toHaveFocus();
    await user.keyboard('{Enter}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1);
  });

  // A browser that is busy handles all keys before the timer in which Radix moves the focus.
  it.each(['3', 'ArrowDown'])(
    'chooses what %s went to, however fast Enter follows',
    async (key) => {
      const options = services(3).map((it) => ({ ...it, label: `${it.value} service` }));
      const { control, onChange, user } = renderSelect(options.slice(key === '3' ? 0 : 1), 2);
      control.focus();
      await user.keyboard('{Enter}');
      const option = screen.getByRole('option', { name: /^2/ });
      await waitFor(() => expect(option).toHaveFocus());
      fireEvent.keyDown(option, { key });
      fireEvent.keyDown(option, { key: 'Enter' });
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      expect(onChange).toHaveBeenCalledExactlyOnceWith(3);
    },
  );

  it.each([
    ['a space in a name', ['u', 's', ' ', 'e', 'Enter'], 'US East'],
    ['a space after an arrow', ['ArrowDown', ' '], 'US West'],
  ])('knows %s, when all keys come at once', async (_, keys, wanted) => {
    const options = ['EU', 'US West', 'US East'].map((label, value) => ({ value, label }));
    const { control, onChange, user } = renderSelect(options, 0);
    control.focus();
    await user.keyboard('{Enter}');
    const option = screen.getByRole('option', { name: 'EU' });
    await waitFor(() => expect(option).toHaveFocus());
    keys.forEach((key) => fireEvent.keyDown(option, { key }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      options.find(({ label }) => label === wanted)?.value,
    );
  });

  it('works with the keyboard', async () => {
    const { control, onChange, user } = renderSelect(services(3), 1);
    control.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(2);
    expect(control).toHaveFocus();
  });

  it('offers a search in a long list', async () => {
    const { control, onChange, user } = renderSelect(services(12), 1);
    control.focus();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('CE-12');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(12);
    expect(control).toHaveFocus();
  });

  it('stays open when so many options arrive that it gets a search box', async () => {
    const user = userEvent.setup();
    const list = (options: SelectOption<number>[]) => (
      <Select<number | null>
        aria-label="Service"
        value={null}
        options={options}
        onChange={vi.fn()}
      />
    );
    const { rerender } = render(list(services(3)));
    await user.click(screen.getByRole('combobox', { name: 'Service' }));

    rerender(list(services(12)));

    expect(screen.getByPlaceholderText('Search')).toHaveFocus();
    expect(screen.getAllByRole('option')).toHaveLength(12);
  });
});

describe('field with suggestions', () => {
  function Holder() {
    const [value, setValue] = useState('');
    return (
      <SuggestInput
        aria-label="Value"
        value={value}
        onChange={setValue}
        suggestions={['request.body.', 'request.query.', 'context.']}
      />
    );
  }

  it('goes on typing after a suggestion', async () => {
    render(<Holder />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Value');
    await user.type(input, 'req');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}');
    expect(input).toHaveValue('request.body.');
    await user.keyboard('id');
    expect(input).toHaveValue('request.body.id');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('keeps the cursor in the field when a suggestion is clicked', async () => {
    render(<Holder />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Value');
    await user.click(input);
    await user.click(screen.getByRole('option', { name: 'context.' }));
    expect(input).toHaveValue('context.');
    expect(input).toHaveFocus();
  });

  it('takes any other text, and Enter or Escape never replaces it', async () => {
    render(<Holder />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Value');
    await user.type(input, 'context{Enter}');
    expect(input).toHaveValue('context');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveValue('context');
  });
});

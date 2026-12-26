import { render, screen } from '@testing-library/react';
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

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { parseComparisons, writeComparisons } from '@/features/flow-graph';
import { ComparisonsForm, comparisonsFit } from './comparisons-form';
import { GroupsForm } from './groups-form';
import { MatcherForm } from './matcher-form';
import { WhitelistField } from './whitelist-field';

/** Keeps the value like the editor does and reports every change. */
function Holder<T>({
  initial,
  onChange,
  children,
}: {
  initial: T;
  onChange: (value: T) => void;
  children: (value: T, change: (value: T) => void) => React.ReactNode;
}) {
  const [value, setValue] = useState(initial);
  return children(value, (next) => {
    setValue(next);
    onChange(next);
  });
}

describe('request form', () => {
  it('stores nothing until there is a path, then the matching expression', async () => {
    const onChange = vi.fn();
    render(
      <Holder<string | null> initial={null} onChange={onChange}>
        {(value, change) => <MatcherForm value={value} onChange={change} disabled={false} />}
      </Holder>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Method'));
    await user.click(screen.getByRole('option', { name: 'PUT' }));
    expect(onChange).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Path'), '/a');
    expect(onChange).toHaveBeenLastCalledWith('request.method == "PUT" && request.path == "/a"');
    await user.clear(screen.getByLabelText('Path'));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe('conditions of the request form', () => {
  const setUp = (initial: string | null) => {
    const onChange = vi.fn();
    render(
      <Holder<string | null> initial={initial} onChange={onChange}>
        {(value, change) => <MatcherForm value={value} onChange={change} disabled={false} />}
      </Holder>,
    );
    return { user: userEvent.setup(), onChange };
  };
  const base = 'request.method == "GET" && request.path == "/a"';

  it('adds a condition once it is complete, and keeps it while it is edited', async () => {
    const { user, onChange } = setUp(base);
    await user.click(screen.getByRole('button', { name: 'Add a condition' }));
    await user.type(screen.getByLabelText('Condition 1, name'), 'type');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter a value/)).toBeInTheDocument();
    const complete = `${base} && "type" in request.query && request.query["type"] == "c"`;
    await user.type(screen.getByLabelText('Condition 1, value'), 'c');
    expect(onChange).toHaveBeenLastCalledWith(complete);
    await user.clear(screen.getByLabelText('Condition 1, value'));
    expect(onChange).toHaveBeenLastCalledWith(complete);
    expect(screen.getByText(/last complete version stays in use/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove condition 1' }));
    expect(onChange).toHaveBeenLastCalledWith(base);
  });

  it('offers the variables of the path by their position', async () => {
    const { user, onChange } = setUp(base);
    await user.click(screen.getByRole('button', { name: 'Add a condition' }));
    await user.click(screen.getByLabelText('Condition 1, part of the request'));
    await user.click(screen.getByRole('option', { name: 'Path variable' }));
    await user.type(screen.getByLabelText('Condition 1, value'), '7');
    expect(screen.getByText(/Write \{\} in the path/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText('Path'));
    await user.type(screen.getByLabelText('Path'), '/payment/{{}/item/{{}');
    expect(onChange).toHaveBeenLastCalledWith(
      'request.method == "GET" && request.path.matches("^/payment/(7)/item/[^/]+$")',
    );
    await user.click(screen.getByLabelText('Condition 1, variable'));
    await user.click(screen.getByRole('option', { name: '2. item/{}' }));
    expect(onChange).toHaveBeenLastCalledWith(
      'request.method == "GET" && request.path.matches("^/payment/[^/]+/item/(7)$")',
    );
  });
});

describe('groups form', () => {
  const setUp = () => {
    const onChange = vi.fn();
    const group = { name: 'booking', values: ['context.bookingId', 'context.userId'] };
    render(
      <Holder<string | null> initial={null} onChange={onChange}>
        {(value, change) => (
          <GroupsForm
            value={value}
            onChange={change}
            disabled={false}
            variable="request"
            sources={{
              offered: [{ stageName: 'Create booking', group }],
              withoutIndex: [],
            }}
          />
        )}
      </Holder>,
    );
    return { onChange, user: userEvent.setup() };
  };

  it('never sends a group that is not complete', async () => {
    const { onChange, user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    await user.type(screen.getByLabelText('Group 1, name'), 'booking');
    expect(screen.getByText(/Until then this is not used/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Group 1, value 1'), 'request.body.id');
    expect(onChange).toHaveBeenLastCalledWith('{"booking": [request.body.id]}');
  });

  it('warns when the number of values differs and confirms when it matches', async () => {
    const { user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    await user.type(screen.getByLabelText('Group 1, name'), 'booking');
    await user.type(screen.getByLabelText('Group 1, value 1'), 'request.body.id');
    expect(screen.getByText(/with 2 values/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove group 1' }));
    await user.click(screen.getByRole('button', { name: /Use “booking”/ }));
    expect(screen.getByText('Matches the index set by Create booking')).toBeInTheDocument();
  });
});

describe('conditions form', () => {
  const FIRST = 'request.body.amount == context.amount';
  const SECOND = 'request.body.currency == "EUR"';
  const setUp = () => {
    const onChange = vi.fn();
    render(
      <Holder<string> initial={`${FIRST} && ${SECOND}`} onChange={onChange}>
        {(value, change) => (
          <ComparisonsForm
            kind="requestValidator"
            comparisons={parseComparisons(value) ?? []}
            onChange={(rows) => change(writeComparisons(rows))}
            disabled={false}
          />
        )}
      </Holder>,
    );
    return { onChange, user: userEvent.setup() };
  };

  it('keeps the stored condition while it is edited', async () => {
    const { onChange, user } = setUp();
    const second = screen.getByLabelText('Condition 1, second value');
    await user.clear(second);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(FIRST)).toBeInTheDocument();
    await user.type(second, '5');
    expect(onChange).toHaveBeenLastCalledWith(`request.body.amount == 5 && ${SECOND}`);
  });

  it('keeps an unfinished condition when another one changes', async () => {
    const { onChange, user } = setUp();
    await user.clear(screen.getByLabelText('Condition 1, first value'));
    await user.click(screen.getByLabelText('Condition 2, comparison'));
    await user.click(screen.getByRole('option', { name: 'is not' }));
    expect(onChange).toHaveBeenLastCalledWith(`${FIRST} && ${SECOND.replace('==', '!=')}`);
    expect(screen.getByLabelText('Condition 1, first value')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Remove condition 1' }));
    expect(onChange).toHaveBeenLastCalledWith(SECOND.replace('==', '!='));
  });

  it('is not offered for a condition it would call incomplete', () => {
    const rows = parseComparisons('response.statusCode == 200');
    expect(comparisonsFit(rows, 'requestValidator')).toBe(false);
    expect(comparisonsFit(rows, 'responseValidator')).toBe(true);
  });
});

describe('fields to carry', () => {
  it('tells everything, nothing and an unfinished list apart', async () => {
    const onChange = vi.fn();
    render(
      <Holder<string[] | null> initial={null} onChange={onChange}>
        {(value, change) => <WhitelistField value={value} onChange={change} disabled={false} />}
      </Holder>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Only these' }));
    expect(screen.getByText(/Enter at least one field/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox'), 'bookingId{Enter}userId,');
    expect(onChange).toHaveBeenLastCalledWith(['bookingId', 'userId']);
    await user.click(screen.getByRole('radio', { name: 'Nothing' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    await user.click(screen.getByRole('radio', { name: 'Everything' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    // The list is still there for someone who only looked at the other choices.
    await user.click(screen.getByRole('radio', { name: 'Only these' }));
    expect(onChange).toHaveBeenLastCalledWith(['bookingId', 'userId']);
  });
});

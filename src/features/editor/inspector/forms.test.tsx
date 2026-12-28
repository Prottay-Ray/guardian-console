import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { parseComparisons, writeComparisons } from '@/features/flow-graph';
import { ComparisonsForm } from './comparisons-form';
import { GroupsForm } from './groups-form';
import { MatcherForm } from './matcher-form';
import { ContextKeysField } from './context-keys-field';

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
  it('stores what is entered, also without a path', async () => {
    const onChange = vi.fn();
    render(
      <Holder<string | null> initial={null} onChange={onChange}>
        {(value, change) => <MatcherForm value={value} onChange={change} />}
      </Holder>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Method'));
    await user.click(screen.getByRole('option', { name: 'PUT' }));
    expect(onChange).toHaveBeenLastCalledWith('request.method == "PUT" && request.path == <"">');
    await user.type(screen.getByLabelText('Path'), 'a');
    expect(onChange).toHaveBeenLastCalledWith('request.method == "PUT" && request.path == <"a">');
    expect(screen.getByText('The path starts with a slash')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Path'));
    await user.type(screen.getByLabelText('Path'), '/a');
    expect(onChange).toHaveBeenLastCalledWith('request.method == "PUT" && request.path == "/a"');
  });
});

describe('path of the request form', () => {
  const setUp = (initial: string | null) => {
    const onChange = vi.fn();
    render(
      <Holder<string | null> initial={initial} onChange={onChange}>
        {(value, change) => <MatcherForm value={value} onChange={change} />}
      </Holder>,
    );
    return { user: userEvent.setup(), onChange, path: screen.getByLabelText('Path') };
  };
  const ANY = 'request.method == "POST" && request.path.matches("^/orders/[^/]+/payment$")';

  it('says what it understood', async () => {
    const { user, onChange, path } = setUp(null);
    expect(path).toHaveAccessibleDescription('Use {} for a part that changes');
    await user.type(path, '/orders');
    expect(path).toHaveAccessibleDescription(/^Only exactly this path fits/);
    await user.type(path, '/:id/payment');
    expect(path).toHaveValue('/orders/:id/payment');
    expect(path).toHaveAccessibleDescription('Any value fits at :id, such as /orders/123/payment');
    expect(onChange).toHaveBeenLastCalledWith(ANY);
  });

  it('refuses a part that stands for several', async () => {
    const { user, path } = setUp(null);
    await user.type(path, '/files/**');
    expect(path).toBeInvalid();
    expect(path).toHaveAccessibleDescription(/“\*\*” can stand for several parts/);
  });

  it('does not change a stored path by itself, and offers to correct it', async () => {
    const { user, onChange, path } = setUp(
      'request.method == "POST" && request.path == "/orders/:id/payment"',
    );
    expect(path).toHaveValue('/orders/:id/payment');
    expect(path).toHaveAccessibleDescription(/Only a request with exactly “:id”/);
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Let any value fit' }));
    expect(onChange).toHaveBeenLastCalledWith(ANY);
    expect(path).toBeValid();
  });
});

describe('conditions of the request form', () => {
  const setUp = (initial: string | null) => {
    const onChange = vi.fn();
    render(
      <Holder<string | null> initial={initial} onChange={onChange}>
        {(value, change) => <MatcherForm value={value} onChange={change} />}
      </Holder>,
    );
    return { user: userEvent.setup(), onChange };
  };
  const base = 'request.method == "GET" && request.path == "/a"';

  it('stores a condition from the start, and marks what is not finished', async () => {
    const { user, onChange } = setUp(base);
    await user.click(screen.getByRole('button', { name: 'Add a condition' }));
    expect(onChange).toHaveBeenLastCalledWith(`${base} && request.query[<"">] == ""`);
    expect(screen.getByLabelText('Condition 1, name')).toHaveFocus();
    await user.keyboard('type');
    expect(onChange).toHaveBeenLastCalledWith(`${base} && request.query["type"] == <"">`);
    expect(screen.getByText(/Enter a value/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Condition 1, value'), 'c');
    expect(onChange).toHaveBeenLastCalledWith(
      `${base} && "type" in request.query && request.query["type"] == "c"`,
    );
    // The last finished version must not stay in use.
    await user.clear(screen.getByLabelText('Condition 1, value'));
    expect(onChange).toHaveBeenLastCalledWith(`${base} && request.query["type"] == <"">`);
    await user.click(screen.getByRole('button', { name: 'Remove condition 1' }));
    expect(onChange).toHaveBeenLastCalledWith(base);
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

  it('stores a group from the start, and marks what is not finished', async () => {
    const { onChange, user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    expect(onChange).toHaveBeenLastCalledWith('{"": [<"">]}');
    expect(screen.getByLabelText('Group 1, name')).toHaveFocus();
    await user.keyboard('booking');
    expect(screen.getByText(/every value must start with request/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Group 1, value 1'), 'request.');
    expect(onChange).toHaveBeenLastCalledWith('{"booking": [<"request.">]}');
    await user.type(screen.getByLabelText('Group 1, value 1'), 'body.id');
    expect(onChange).toHaveBeenLastCalledWith('{"booking": [request.body.id]}');
    expect(screen.queryByText(/every value must start with/)).not.toBeInTheDocument();
  });

  it('warns when the number of values differs and confirms when it matches', async () => {
    const { user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    await user.type(screen.getByLabelText('Group 1, name'), 'booking');
    await user.type(screen.getByLabelText('Group 1, value 1'), 'request.body.id');
    expect(screen.getByText(/has 2 values in this group/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove group 1' }));
    await user.click(screen.getByRole('button', { name: /Use “booking”/ }));
    expect(
      screen.getByText('Finds the runs that Create booking made findable'),
    ).toBeInTheDocument();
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
          />
        )}
      </Holder>,
    );
    return { onChange, user: userEvent.setup() };
  };

  it('stores an unfinished condition instead of the one from before', async () => {
    const { onChange, user } = setUp();
    const second = screen.getByLabelText('Condition 1, second value');
    await user.clear(second);
    expect(onChange).toHaveBeenLastCalledWith(`request.body.amount == <""> && ${SECOND}`);
    expect(screen.getByText(/Each side needs/)).toBeInTheDocument();
    await user.type(second, '5');
    expect(onChange).toHaveBeenLastCalledWith(`request.body.amount == 5 && ${SECOND}`);
  });

  it('adds an empty condition as one that is not finished', async () => {
    const { onChange, user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a condition' }));
    expect(onChange).toHaveBeenLastCalledWith(`${FIRST} && ${SECOND} && <""> == <"">`);
    expect(screen.getByLabelText('Condition 3, first value')).toHaveFocus();
  });

  it('keeps an unfinished condition when another one changes', async () => {
    const { onChange, user } = setUp();
    await user.clear(screen.getByLabelText('Condition 1, first value'));
    await user.click(screen.getByLabelText('Condition 2, comparison'));
    await user.click(screen.getByRole('option', { name: 'is not' }));
    expect(onChange).toHaveBeenLastCalledWith(
      `<""> == context.amount && ${SECOND.replace('==', '!=')}`,
    );
    await user.click(screen.getByRole('button', { name: 'Remove condition 1' }));
    expect(onChange).toHaveBeenLastCalledWith(SECOND.replace('==', '!='));
  });

  it('says that a request check cannot read the response', async () => {
    const { user } = setUp();
    const first = screen.getByLabelText('Condition 1, first value');
    await user.clear(first);
    await user.type(first, 'response.statusCode');
    expect(screen.getByText(/There is no response yet/)).toBeInTheDocument();
  });
});

describe('context to keep', () => {
  it('tells everything, nothing and an unfinished list apart', async () => {
    const onChange = vi.fn();
    render(
      <Holder<string[] | null> initial={null} onChange={onChange}>
        {(value, change) => <ContextKeysField value={value} onChange={change} />}
      </Holder>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Only these' }));
    expect(screen.getByText(/Enter at least one field/)).toBeInTheDocument();
    // Until then the flow has a problem, and does not go on keeping everything.
    expect(onChange).toHaveBeenLastCalledWith(['']);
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

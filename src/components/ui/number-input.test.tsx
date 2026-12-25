import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DurationInput } from './duration-input';
import { NumberInput } from './number-input';

function renderNumber(initial: string, min = 0) {
  function Example() {
    const [value, setValue] = useState(initial);
    return <NumberInput aria-label="Count" value={value} min={min} onChange={setValue} />;
  }
  const { container } = render(<Example />);
  const [down, up] = container.querySelectorAll('button');
  if (!down || !up) {
    throw new Error('The buttons are missing');
  }
  return { input: screen.getByLabelText<HTMLInputElement>('Count'), down, up };
}

/** In small steps, because the screen is drawn again after each number. */
function wait(ms: number) {
  for (let passed = 0; passed < ms; passed += 20) {
    act(() => {
      vi.advanceTimersByTime(20);
    });
  }
}

afterEach(() => vi.useRealTimers());

describe('NumberInput', () => {
  it('counts with the buttons and the arrow keys, and stops at the smallest number', async () => {
    const actor = userEvent.setup();
    const { input, down, up } = renderNumber('1', 1);
    await actor.click(up);
    expect(input).toHaveValue(2);
    await actor.click(input);
    await actor.keyboard('{ArrowUp}{ArrowUp}{ArrowDown}');
    expect(input).toHaveValue(3);
    await actor.click(down);
    await actor.click(down);
    await actor.click(down);
    expect(input).toHaveValue(1);
  });

  it('starts at 1 when it is empty, and has nothing to count down from', async () => {
    const actor = userEvent.setup();
    const { input, down, up } = renderNumber('');
    await actor.click(down);
    expect(input).toHaveValue(null);
    await actor.click(up);
    expect(input).toHaveValue(1);
  });

  it('keeps the part after the point exact', async () => {
    const { input, up } = renderNumber('0.7');
    await userEvent.click(up);
    expect(input).toHaveValue(1.7);
  });

  it('goes on counting while a button is held', () => {
    vi.useFakeTimers();
    const { input, up } = renderNumber('0');
    fireEvent.pointerDown(up, { button: 0 });
    expect(input).toHaveValue(1);
    wait(1000);
    const reached = input.valueAsNumber;
    expect(reached).toBeGreaterThan(5);
    fireEvent.pointerUp(up);
    wait(1000);
    expect(input).toHaveValue(reached);
  });

  it('counts durations in the chosen unit', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <DurationInput label="Wait" value={120_000} onChange={onChange} />,
    );
    const up = container.querySelectorAll('button')[1];
    if (up) {
      await userEvent.click(up);
    }
    expect(onChange).toHaveBeenLastCalledWith(180_000);
  });

  it('stops counting at the longest time', async () => {
    const DAY = 86_400_000;
    const onChange = vi.fn();
    render(<DurationInput label="Wait" value={30 * DAY} max={30 * DAY} onChange={onChange} />);
    screen.getByRole('spinbutton').focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith(29 * DAY);
  });
});

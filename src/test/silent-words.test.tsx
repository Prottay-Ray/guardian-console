import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Checkbox, Radio } from '@/components/ui/choice';
import { Switch, SwitchField } from '@/components/ui/switch';
import { expectNoSilentWords, silentWordsIn } from './silent-words';

it('notices words beside a switch that do nothing', async () => {
  const { container } = render(
    <>
      <span id="words">Count exactly once</span>
      <Switch aria-labelledby="words" />
      <SwitchField label="Can repeat" />
      <Switch aria-label="On for everybody" />
      <Checkbox label="Any status" />
      <Radio label="Monitor" />
    </>,
  );
  expect(silentWordsIn(container)).toEqual(['Count exactly once']);
  await Promise.resolve();
  expect(expectNoSilentWords).toThrow(/Count exactly once/);
});

it('switches with a click on the words', async () => {
  const onChange = vi.fn();
  render(<SwitchField label="Can repeat" hint="Several times" onCheckedChange={onChange} />);
  await userEvent.click(screen.getByText('Can repeat'));
  expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  expect(screen.getByRole('switch', { name: 'Can repeat' })).toHaveAccessibleDescription(
    'Several times',
  );
});

it('leaves a switch alone that waits or is not possible', async () => {
  const onChange = vi.fn();
  render(
    <>
      <SwitchField label="Waits" pending onCheckedChange={onChange} />
      <SwitchField label="Not possible" disabled onCheckedChange={onChange} />
    </>,
  );
  await userEvent.click(screen.getByText('Waits'));
  await userEvent.click(screen.getByText('Not possible'));
  expect(onChange).not.toHaveBeenCalled();
});

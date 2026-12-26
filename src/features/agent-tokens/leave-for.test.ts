import { expect, it } from 'vitest';
import { leaveFor } from './leave-for';

it.each(['javascript:alert(1)', 'cursor://callback?code=1', 'data:text/html,x'])(
  'does not follow %s',
  (address) => {
    expect(leaveFor(address)).toBe(false);
  },
);

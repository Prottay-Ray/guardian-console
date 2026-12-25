import { expect, it } from 'vitest';
import { known } from './known';

it('only finds what the record itself has', () => {
  expect(known({ ACTIVE: 'Active' }, 'ACTIVE')).toBe('Active');
  expect(known({ ACTIVE: 'Active' }, 'INVENTED')).toBeUndefined();
  expect(known({ ACTIVE: 'Active' }, 'constructor')).toBeUndefined();
});

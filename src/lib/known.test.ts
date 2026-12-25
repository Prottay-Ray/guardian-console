import { expect, it } from 'vitest';
import { inWords, known, textFor } from './known';

it('only finds what the record itself has', () => {
  expect(known({ ACTIVE: 'Active' }, 'ACTIVE')).toBe('Active');
  expect(known({ ACTIVE: 'Active' }, 'INVENTED')).toBeUndefined();
  expect(known({ ACTIVE: 'Active' }, 'constructor')).toBeUndefined();
});

it('makes words of a code that is not known yet', () => {
  expect(textFor({ ACTIVE: 'Active' }, 'ACTIVE')).toBe('Active');
  expect(textFor({ ACTIVE: 'Active' }, 'PAUSED_BY_OWNER')).toBe('Paused by owner');
  expect(inWords('OAUTH2')).toBe('Oauth2');
});

it('leaves everything alone that is no code', () => {
  expect(inWords('Paused for now')).toBe('Paused for now');
  expect(inWords('k2')).toBe('k2');
  expect(inWords('')).toBe('');
});

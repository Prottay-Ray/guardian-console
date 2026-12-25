import { expect, it } from 'vitest';
import { isInNetwork } from './ip-networks';

it.each([
  ['10.1.255.7', '10.1.0.0/16', true],
  ['10.2.0.1', '10.1.0.0/16', false],
  ['10.1.2.3', '10.1.2.3', true],
  ['10.1.2.4', '10.1.2.3/32', false],
  ['192.0.2.1', '0.0.0.0/0', true],
  ['2001:db8::1', '2001:db8::/32', true],
  ['2001:db9::1', '2001:db8::/32', false],
  ['2001:db8:0:0:0:0:0:1', '2001:DB8::1', true],
  ['::1', '0.0.0.0/0', false],
])('%s in %s: %s', (address, network, expected) => {
  expect(isInNetwork(address, network)).toBe(expected);
});

it.each([
  '',
  'office',
  '10.1.0',
  '10.1.0.256',
  '10.1.0.0/33',
  '10.1.0.0/x',
  '1::2::3',
  '1:2:3',
  ':::',
])('cannot read "%s"', (network) => {
  expect(isInNetwork('10.1.0.1', network)).toBeNull();
});

interface Range {
  bits: 32 | 128;
  value: bigint;
  prefix: number;
}

/** Whether an address lies in a network such as 10.1.0.0/16. `null` when one of them cannot be read. */
export function isInNetwork(address: string, network: string): boolean | null {
  const single = parseRange(address);
  const range = parseRange(network);
  if (!single || !range) {
    return null;
  }
  const rest = BigInt(range.bits - range.prefix);
  return single.bits === range.bits && single.value >> rest === range.value >> rest;
}

function parseRange(text: string): Range | null {
  const [address = '', prefix, ...rest] = text.trim().split('/');
  const parsed = address.includes(':') ? parseV6(address) : parseV4(address);
  if (!parsed || rest.length > 0 || (prefix !== undefined && !/^\d{1,3}$/.test(prefix))) {
    return null;
  }
  const length = prefix === undefined ? parsed.bits : Number(prefix);
  return length <= parsed.bits ? { ...parsed, prefix: length } : null;
}

function parseV4(text: string): Pick<Range, 'bits' | 'value'> | null {
  const parts = text.split('.');
  if (parts.length !== 4 || !parts.every((it) => /^\d{1,3}$/.test(it) && Number(it) < 256)) {
    return null;
  }
  return { bits: 32, value: joined(parts.map(Number), 8n) };
}

function parseV6(text: string): Pick<Range, 'bits' | 'value'> | null {
  const [left = '', right, ...rest] = text.split('::');
  const before = groupsOf(left);
  const after = right === undefined ? [] : groupsOf(right);
  const missing = 8 - before.length - after.length;
  const isComplete = right === undefined ? missing === 0 : missing > 0;
  const groups = [...before, ...Array<string>(Math.max(0, missing)).fill('0'), ...after];
  if (rest.length > 0 || !isComplete || !groups.every((it) => /^[0-9a-f]{1,4}$/i.test(it))) {
    return null;
  }
  return {
    bits: 128,
    value: joined(
      groups.map((it) => Number.parseInt(it, 16)),
      16n,
    ),
  };
}

const groupsOf = (text: string) => (text === '' ? [] : text.split(':'));

function joined(parts: readonly number[], bits: bigint): bigint {
  return parts.reduce((value, part) => (value << bits) | BigInt(part), 0n);
}

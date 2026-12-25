import type { HeaderLine } from '@/api/types';

const REMOVED = 'removed';
const SECRET_HEADER = /^(?:authorization|proxy-authorization|cookie)$|token|key|secret/i;

/** Takes known secrets out of a pasted command, before it reaches a field or the server. */
export function withoutSecrets(headers: readonly HeaderLine[]): {
  headers: HeaderLine[];
  removed: string[];
} {
  const isSecret = ({ name }: HeaderLine) => SECRET_HEADER.test(name);
  return {
    headers: headers.map((header) => (isSecret(header) ? { ...header, value: REMOVED } : header)),
    removed: headers.filter(isSecret).map(({ name }) => name),
  };
}

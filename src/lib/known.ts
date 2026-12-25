/**
 * Looks up a value from the server. A newer server can send one that this console does not know yet, so
 * the caller has to say what is shown then, instead of losing the whole page.
 */
export function known<T>(record: Readonly<Record<string, T>>, value: string): T | undefined {
  return Object.hasOwn(record, value) ? record[value] : undefined;
}

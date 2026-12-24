/** Reads the ID of a record from a URL. Anything that cannot be one becomes `undefined`. */
export function parseId(value: unknown): number | undefined {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

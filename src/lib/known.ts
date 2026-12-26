/**
 * Looks up a value from the server. A newer server can send one that this console does not know yet, so
 * the caller has to say what is shown then, instead of losing the whole page.
 */
export function known<T>(record: Readonly<Record<string, T>>, value: string): T | undefined {
  return Object.hasOwn(record, value) ? record[value] : undefined;
}

/** The text for a value. One that is not known yet is shown in words, so SOME_NEW_MODE is "Some new mode". */
export function textFor(texts: Readonly<Record<string, string>>, value: string): string {
  return known(texts, value) ?? inWords(value);
}

/** Makes words of the name of a field, such as "enforcementMode". */
export function fieldInWords(field: string): string {
  const words = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Makes words of a code of the server. Anything else stays as it is. */
export function inWords(code: string): string {
  return /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/.test(code)
    ? code.charAt(0) + code.slice(1).toLowerCase().replaceAll('_', ' ')
    : code;
}

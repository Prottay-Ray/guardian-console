/** For so long the server remembers when a service was there. */
const REMEMBERED_MS = 30 * 86_400_000;

/**
 * What it means that the server does not remember a connection. It is only certain that there was none
 * when everything that could connect is younger than its memory.
 */
export function lastSeenText(possibleSince: string): string {
  return Date.now() - Date.parse(possibleSince) < REMEMBERED_MS
    ? 'Never connected'
    : 'Not seen in the last 30 days';
}

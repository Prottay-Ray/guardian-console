/**
 * Sends the browser to a program with the answer to its request. The page is replaced, because the
 * request must not stay in the history. Returns false when it refuses the address.
 */
export function leaveFor(address: string): boolean {
  const { protocol } = new URL(address);
  // A program on the same computer has no HTTPS. Anything else could run code or open an application.
  if (protocol !== 'https:' && protocol !== 'http:') {
    return false;
  }
  window.location.replace(address);
  return true;
}

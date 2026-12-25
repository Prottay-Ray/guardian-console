const KEEP_MS = 60_000;

/** Saves something as a file on the computer of the person. */
export function saveFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari reads the file only after the click, and would find nothing.
  setTimeout(() => URL.revokeObjectURL(url), KEEP_MS);
}

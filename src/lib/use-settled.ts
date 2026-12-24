import { useEffect, useState } from 'react';

const TYPING_PAUSE_MS = 300;

/** Follows a text once the typing pauses. An emptied field counts at once. */
export function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  if (text === '' && settled !== '') {
    setSettled('');
  }
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

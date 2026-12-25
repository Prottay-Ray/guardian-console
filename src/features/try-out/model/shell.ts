/**
 * Splits text for bash into commands and their words, as far as `curl` commands need it. It runs
 * nothing, so variables and substitutions stay the text that they are.
 */
export function splitCommands(source: string): string[][] {
  const commands: string[][] = [[]];
  let word: string | null = null;
  let position = 0;
  const add = (text: string) => (word = (word ?? '') + text);
  const endWord = () => {
    if (word !== null) {
      commands.at(-1)?.push(word);
      word = null;
    }
  };
  while (position < source.length) {
    const rest = source.slice(position);
    const token = TOKENS.map(({ pattern, read }) => ({ match: pattern.exec(rest), read })).find(
      ({ match }) => match !== null,
    );
    const text = token?.match?.[0] ?? rest.charAt(0);
    position += text.length;
    if (token === undefined) {
      add(text);
    } else if (token.read === 'space') {
      endWord();
    } else if (token.read === 'end') {
      endWord();
      commands.push([]);
    } else {
      add(token.read(text));
    }
  }
  endWord();
  return commands.filter((command) => command.length > 0);
}

interface Token {
  pattern: RegExp;
  read: 'space' | 'end' | ((text: string) => string);
}

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', '0': '\0' };

const TOKENS: readonly Token[] = [
  { pattern: /^(?:\\\r?\n|[ \t])+/, read: 'space' },
  { pattern: /^(?:\r?\n|;|&&?|\|\|?)+/, read: 'end' },
  { pattern: /^\$'(?:[^'\\]|\\[^])*'/, read: (text) => readEscapes(text.slice(2, -1)) },
  { pattern: /^'[^']*'/, read: (text) => text.slice(1, -1) },
  {
    pattern: /^"(?:[^"\\]|\\[^])*"/,
    read: (text) =>
      text.slice(1, -1).replace(/\\([$`"\\\n])/g, (_, char: string) => (char === '\n' ? '' : char)),
  },
  { pattern: /^\\[^]/, read: (text) => text.slice(1) },
];

/** Browsers write a body with line breaks or an exclamation mark in this way. */
function readEscapes(text: string): string {
  return text.replace(
    /\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|([^]))/g,
    (_, unicode?: string, hex?: string, char?: string) => {
      const code = unicode ?? hex;
      return code === undefined
        ? (ESCAPES[char ?? ''] ?? char ?? '')
        : String.fromCharCode(Number.parseInt(code, 16));
    },
  );
}

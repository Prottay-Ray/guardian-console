import type { HeaderLine } from '@/api/types';
import { withoutSecrets } from './secrets';
import { splitCommands } from './shell';
import { createStep, writeHeaders, type StepDraft } from './steps';

export interface PastedRequests {
  steps: StepDraft[];
  /** Headers whose values were taken out. */
  removed: string[];
  /** Files that the commands send. Only the person who pastes can read them. */
  files: string[];
  /** Options that change the request, but which the console cannot follow. */
  ignored: string[];
}

export type CurlProblem = 'other-shell' | 'no-curl' | 'no-address';

interface Command {
  method: string | null;
  address: string | null;
  headers: HeaderLine[];
  data: string[];
  isDataInAddress: boolean;
  files: string[];
  ignored: string[];
}

/** Reads `curl` commands, of which several can follow each other. Never runs them. */
export function readCurl(source: string): PastedRequests | CurlProblem {
  if (isForOtherShell(source)) {
    return 'other-shell';
  }
  const commands = splitCommands(source)
    .filter(([program]) => program !== undefined && /(?:^|\/)curl$/.test(program))
    .map(([, ...words]) => readCommand(words));
  if (commands.length === 0) {
    return 'no-curl';
  }
  const pasted: PastedRequests = { steps: [], removed: [], files: [], ignored: [] };
  for (const command of commands) {
    const target = targetOf(command);
    if (target === null) {
      return 'no-address';
    }
    const { headers, removed } = withoutSecrets(command.headers);
    const hasBody = command.data.length > 0 && !command.isDataInAddress;
    pasted.steps.push(
      createStep({
        method: command.method ?? (hasBody ? 'POST' : 'GET'),
        target,
        headers: writeHeaders(headers),
        body: hasBody ? command.data.join('&') : '',
      }),
    );
    pasted.removed.push(...removed);
    pasted.files.push(...command.files);
    pasted.ignored.push(...command.ignored);
  }
  return {
    ...pasted,
    removed: [...new Set(pasted.removed)],
    ignored: [...new Set(pasted.ignored)],
  };
}

/** The variants of browsers for cmd and PowerShell quote in ways that bash does not know. */
function isForOtherShell(source: string): boolean {
  return /\^\s*\r?\n|\^"|`\s*\r?\n|Invoke-WebRequest|curl\.exe/i.test(source);
}

type Reader = (command: Command, value: string) => void;

const header: Reader = (command, value) => {
  const at = value.search(/[:;]/);
  if (at > 0) {
    command.headers.push({ name: value.slice(0, at).trim(), value: value.slice(at + 1).trim() });
  }
};

const named =
  (name: string): Reader =>
  (command, value) =>
    command.headers.push({ name, value });

const data: Reader = (command, value) => {
  if (value.startsWith('@')) {
    command.files.push(value.slice(1));
    command.data.push('');
  } else {
    command.data.push(value);
  }
};

const encodedData: Reader = (command, value) => {
  // "name=text" encodes the text only, and "=text" has no name.
  const at = value.indexOf('=');
  const name = value.slice(0, Math.max(at, 0));
  const encoded = encodeURIComponent(value.slice(at + 1));
  command.data.push(name === '' ? encoded : `${name}=${encoded}`);
};

/** Options with a value that say something about the request. */
const WITH_VALUE: Record<string, Reader> = {
  '-X': (command, value) => (command.method = value.toUpperCase()),
  '--request': (command, value) => (command.method = value.toUpperCase()),
  '-H': header,
  '--header': header,
  '-d': data,
  '--data': data,
  '--data-ascii': data,
  '--data-binary': data,
  '--data-raw': (command, value) => command.data.push(value),
  '--data-urlencode': encodedData,
  '--json': (command, value) => {
    data(command, value);
    addMissing(command, 'Content-Type', 'application/json');
    addMissing(command, 'Accept', 'application/json');
  },
  '-b': (command, value) =>
    value.includes('=') ? named('Cookie')(command, value) : command.files.push(value),
  '--cookie': (command, value) =>
    value.includes('=') ? named('Cookie')(command, value) : command.files.push(value),
  '-u': named('Authorization'),
  '--user': named('Authorization'),
  '--oauth2-bearer': named('Authorization'),
  '-A': named('User-Agent'),
  '--user-agent': named('User-Agent'),
  '-e': named('Referer'),
  '--referer': named('Referer'),
  '--url': (command, value) => (command.address = value),
};

/** Options with a value that say nothing about the request, so only the value is skipped. */
const SKIPPED = new Set(
  (
    '-o --output -w --write-out -m --max-time --connect-timeout --retry --retry-delay -x --proxy ' +
    '--cacert --capath -E --cert --cert-type --key --key-type --resolve --connect-to -c ' +
    '--cookie-jar -D --dump-header --interface --max-redirs --limit-rate --ciphers -K --config ' +
    '-U --proxy-user --proxy-header --pass --aws-sigv4 -r --range -y --speed-time -Y --speed-limit'
  ).split(' '),
);
const IGNORED = new Set(['-F', '--form', '--form-string', '-T', '--upload-file']);
const SHORT = /^-[A-Za-z]/;

function readCommand(words: readonly string[]): Command {
  const command: Command = {
    method: null,
    address: null,
    headers: [],
    data: [],
    isDataInAddress: false,
    files: [],
    ignored: [],
  };
  const queue = [...words];
  for (let word = queue.shift(); word !== undefined; word = queue.shift()) {
    if (!word.startsWith('-')) {
      command.address ??= word;
      continue;
    }
    const [option, attached] = splitOption(word);
    const read = WITH_VALUE[option];
    if (read) {
      read(command, attached ?? queue.shift() ?? '');
    } else if (SKIPPED.has(option) || IGNORED.has(option)) {
      if (IGNORED.has(option)) {
        command.ignored.push(option);
      }
      if (attached === undefined) {
        queue.shift();
      }
    } else {
      readFlag(command, option);
      if (attached !== undefined) {
        // Several short options in one word, such as -sSL or -sXPOST.
        queue.unshift(`-${attached}`);
      }
    }
  }
  if (command.data.length > 0 && !command.isDataInAddress) {
    addMissing(command, 'Content-Type', 'application/x-www-form-urlencoded');
  }
  return command;
}

function readFlag(command: Command, option: string): void {
  if (option === '-G' || option === '--get') {
    command.isDataInAddress = true;
  } else if (option === '-I' || option === '--head') {
    command.method ??= 'HEAD';
  }
}

/** A short option can have its value or more options right behind it, a long one after "=". */
function splitOption(word: string): [option: string, attached: string | undefined] {
  if (SHORT.test(word)) {
    return [word.slice(0, 2), word.length > 2 ? word.slice(2) : undefined];
  }
  return [word, undefined];
}

function addMissing({ headers }: Command, name: string, value: string): void {
  if (!headers.some((it) => it.name.toLowerCase() === name.toLowerCase())) {
    headers.push({ name, value });
  }
}

/** Only the path and the query. Which host it is does not matter, and may be internal. */
function targetOf({ address, data: values, isDataInAddress }: Command): string | null {
  if (address === null) {
    return null;
  }
  const withoutHost = address.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^/?#]*/, '');
  const target = withoutHost.replace(/#.*$/, '');
  const path = target.startsWith('/') ? target : `/${target}`;
  if (!isDataInAddress || values.length === 0) {
    return path;
  }
  return `${path}${path.includes('?') ? '&' : '?'}${values.join('&')}`;
}

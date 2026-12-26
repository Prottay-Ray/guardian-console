/*
 * How to connect the common coding agents. Checked on 26 December 2026 against:
 * - https://code.claude.com/docs/en/mcp and `claude mcp login --help`
 * - https://learn.chatgpt.com/docs/extend/mcp and `codex mcp add --help`
 * - https://cursor.com/docs/context/mcp
 *
 * No command contains the token, because the shell keeps a history. They ask for it instead.
 */

export type AgentKind = 'claude-code' | 'codex' | 'cursor' | 'other';

export interface ConnectStep {
  text: string;
  /** Names the code for people who cannot see it. */
  label: string;
  code: string;
}

/** Without a token: the agent opens the browser, and the person agrees there. */
export function browserStepsFor(url: string): ConnectStep[] {
  return [
    {
      text: 'Add Guardian to Claude Code, for all your projects.',
      label: 'Command to add Guardian',
      code: `claude mcp add --transport http --scope user guardian ${quoted(url)}`,
    },
    {
      text: 'Let it sign in. Your browser opens a page of Guardian, where you decide what it can do.',
      label: 'Command to sign in',
      code: 'claude mcp login guardian',
    },
  ];
}

export const AGENT_LABELS: Record<AgentKind, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  cursor: 'Cursor',
  other: 'Another agent',
};

export const AGENT_KINDS = Object.keys(AGENT_LABELS) as AgentKind[];

/** What to do in this order. `url` is the address for agents, which the server knows. */
export function stepsFor(kind: AgentKind, url: string): ConnectStep[] {
  switch (kind) {
    case 'claude-code':
      return [
        {
          text: 'Run this in a terminal and paste the token when it asks. Claude Code keeps it in your home folder, for all your projects.',
          label: 'Command for Claude Code',
          code: `${askFor('GUARDIAN_AGENT_TOKEN')} && claude mcp add --transport http --scope user guardian ${quoted(url)} --header "Authorization: Bearer $GUARDIAN_AGENT_TOKEN"; unset GUARDIAN_AGENT_TOKEN`,
        },
        {
          text: 'Check it. Then start Claude Code again if it is already running.',
          label: 'Command to check the connection',
          code: 'claude mcp list',
        },
      ];
    case 'codex':
      return [
        ...storeToken('codex', 'GUARDIAN_CODEX_TOKEN'),
        {
          text: 'Add Guardian to Codex. Then open a new terminal and start Codex there.',
          label: 'Command for Codex',
          code: `codex mcp add guardian --url ${quoted(url)} --bearer-token-env-var GUARDIAN_CODEX_TOKEN`,
        },
      ];
    case 'cursor':
      return [
        ...storeToken('cursor', 'GUARDIAN_CURSOR_TOKEN'),
        {
          text: 'Put this into the file ~/.cursor/mcp.json. If the file has other servers already, only add the part “guardian”. Then quit Cursor and start it again.',
          label: 'Configuration for Cursor',
          code: JSON.stringify(
            {
              mcpServers: {
                guardian: {
                  url,
                  headers: { Authorization: 'Bearer ${env:GUARDIAN_CURSOR_TOKEN}' },
                },
              },
            },
            null,
            2,
          ),
        },
      ];
    case 'other':
      return [
        {
          text: 'Guardian works with every agent that can use a remote MCP server over HTTP. Give it this address.',
          label: 'Address',
          code: url,
        },
        {
          text: 'It also needs this header, with your token. Keep the token out of files that you commit.',
          label: 'Header',
          code: 'Authorization: Bearer <token>',
        },
      ];
  }
}

/** The agent reads the token at every start, so it has to be somewhere. Only its owner can read the file. */
function storeToken(agent: string, variable: string): ConnectStep[] {
  const file = `~/.guardian-${agent}-token`;
  return [
    {
      text: `Run this in a terminal and paste the token when it asks. It stores the token in ${file}, which only you can read.`,
      label: 'Command to store the token',
      code: `${askFor('TOKEN')} && (umask 077; printf %s "$TOKEN" > ${file}); unset TOKEN`,
    },
    {
      text: 'Let every new terminal know it. This adds a line without the token to ~/.zshrc or ~/.bashrc.',
      label: 'Command for new terminals',
      code: `echo 'export ${variable}="$(cat ${file})"' >> ~/.\${SHELL##*/}rc`,
    },
  ];
}

function askFor(variable: string): string {
  return `printf 'Paste the token: '; read -rs ${variable}`;
}

/** Only an unusual address needs it, and the command is easier to read without. */
function quoted(url: string): string {
  return /^[\w:/.-]+$/.test(url) ? url : `'${url.replaceAll("'", String.raw`'\''`)}'`;
}

export function firstSentence(readOnly: boolean): string {
  return readOnly
    ? 'Which flows are there in Guardian? Explain in plain words what each one protects.'
    : 'Look at the endpoints of this service and prepare a flow for them in Guardian. Save it as a draft and do not publish it.';
}

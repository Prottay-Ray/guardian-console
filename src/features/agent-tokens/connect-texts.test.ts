import { describe, expect, it } from 'vitest';
import { AGENT_KINDS, stepsFor } from './connect-texts';

const URL = 'https://guardian.example.test/mcp';
const codeOf = (kind: (typeof AGENT_KINDS)[number], url = URL) =>
  stepsFor(kind, url).map(({ code }) => code);

describe('how to connect an agent', () => {
  it.each(AGENT_KINDS)('gives %s the address', (kind) => {
    expect(codeOf(kind).join('\n')).toContain(URL);
  });

  it('asks for the token without showing it, instead of taking it as an argument', () => {
    for (const kind of ['claude-code', 'codex', 'cursor'] as const) {
      expect(codeOf(kind)[0]).toMatch(/^printf 'Paste the token: '; read -rs \w+ && /);
    }
  });

  it('leaves the token out of what an agent keeps in a file, except in the file of its own', () => {
    expect(codeOf('codex')[0]).toContain('umask 077');
    expect(codeOf('codex')[2]).toContain('--bearer-token-env-var GUARDIAN_CODEX_TOKEN');
    expect(JSON.parse(codeOf('cursor')[2] ?? '')).toEqual({
      mcpServers: {
        guardian: { url: URL, headers: { Authorization: 'Bearer ${env:GUARDIAN_CURSOR_TOKEN}' } },
      },
    });
  });

  it('does not let an unusual address run as a command', () => {
    const [command] = codeOf('claude-code', "https://guardian.test/mcp?a=1&b='; echo no");
    expect(command).toContain(String.raw`'https://guardian.test/mcp?a=1&b='\''; echo no'`);
  });
});

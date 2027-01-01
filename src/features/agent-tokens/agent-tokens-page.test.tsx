import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AgentToken } from '@/api/types';
import { agentToken } from '@/test/agent-token';
import { background, get, openPage, page } from '@/test/app';
import { flowListItem, project, user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const SECRET = 'guardian_agent_shown-once';
const URL_FOR_AGENTS = 'https://guardian.example.test/mcp';
/** What the console sends when nobody changes the form. */
const SAFEST = {
  name: 'Claude on my laptop',
  expiresInDays: 30,
  readOnly: true,
  readsAuditLog: false,
};
const admin = user({ id: 2, displayName: 'Asha Admin', role: 'ADMIN' });

let tokens: AgentToken[];
/** What the console sent to create tokens. */
let created: unknown[];

beforeEach(() => {
  tokens = [];
  created = [];
  server.use(...background());
  server.use(
    get('/agent-tokens/options', { enabled: true, url: URL_FOR_AGENTS }),
    http.get(api('/agent-tokens'), () => HttpResponse.json(page(tokens))),
    http.post(api('/agent-tokens'), async ({ request }) => {
      created.push(await request.json());
      const token = agentToken();
      tokens = [token, ...tokens];
      return HttpResponse.json({ token, secret: SECRET }, { status: 201 });
    }),
  );
});

const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));
const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }));
const row = async (name: RegExp) => within(await screen.findByRole('row', { name }));

async function fillIn(name = 'Claude on my laptop') {
  await click('Create token');
  const form = await dialog('Create an agent token');
  await userEvent.type(await form.findByLabelText('Name'), name);
  return form;
}
const submit = (form: Awaited<ReturnType<typeof dialog>>) =>
  userEvent.click(form.getByRole('button', { name: 'Create token' }));

describe('the tokens of a person', () => {
  it('says what each one can do and reach, and what became of it', async () => {
    tokens = [
      agentToken({ lastUsedAt: '2026-01-05T10:00:00Z', lastUsedAddress: '10.1.0.9' }),
      agentToken({
        id: 7,
        name: 'Codex',
        readOnly: true,
        readsAuditLog: true,
        allFlows: true,
        projects: [],
      }),
      agentToken({ id: 8, name: 'Rested', status: 'SIGN_IN_NEEDED' }),
      agentToken({ id: 9, name: 'Newer', status: 'LOCKED' as never }),
    ];
    openPage('/agent-tokens');
    const used = await row(/^Claude on my laptop/);
    expect(used.getByText('Can read, save drafts and publish')).toBeInTheDocument();
    expect(used.getByText('Main')).toBeInTheDocument();
    expect(used.getByText('10.1.0.9')).toBeInTheDocument();
    const reader = await row(/^Codex/);
    expect(reader.getByText('Can only read')).toBeInTheDocument();
    expect(reader.getByText('Can also read the audit log')).toBeInTheDocument();
    expect(used.queryByText('Can also read the audit log')).not.toBeInTheDocument();
    expect(reader.getByText('Also later ones')).toBeInTheDocument();
    expect(reader.getByText('Never')).toBeInTheDocument();
    expect((await row(/^Rested/)).getByText(/You did not sign in for 7 days/)).toBeInTheDocument();
    expect((await row(/^Newer/)).getByText('Locked')).toBeInTheDocument();
    // Members cannot read the audit log, so nothing leads there.
    expect(screen.queryByRole('link', { name: /^Changes/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('tells apart what a person named and what a program calls itself', async () => {
    const byBrowser = { browserSignIn: true, clientName: 'Claude Code' };
    tokens = [
      agentToken(byBrowser),
      agentToken({
        ...byBrowser,
        id: 7,
        name: 'Copied',
        status: 'REVOKED',
        revokedAt: '2026-01-05T10:00:00Z',
      }),
    ];
    openPage('/agent-tokens');
    const working = await row(/^Claude on my laptop/);
    expect(working.getByText(/Signed in with the browser, calls itself/)).toHaveTextContent(
      'Claude Code',
    );
    await click(/^Show 1 token/);
    expect((await row(/^Copied/)).getByText(/because a copy of it was used/)).toBeInTheDocument();
  });

  it('says how an agent signs in with the browser', async () => {
    openPage('/agent-tokens');
    await click('Connect with the browser');
    const steps = await dialog('Connect with the browser');
    expect(steps.getByRole('group', { name: 'Command to add Guardian' })).toHaveTextContent(
      `claude mcp add --transport http --scope user guardian ${URL_FOR_AGENTS}`,
    );
    expect(steps.getByRole('group', { name: 'Command to sign in' })).toHaveTextContent(
      'claude mcp login guardian',
    );
  });

  it('keeps those that no longer work out of the way, with the reason', async () => {
    tokens = [
      agentToken({ status: 'ACCOUNT_CHANGED' }),
      agentToken({
        id: 7,
        name: 'Lost laptop',
        status: 'REVOKED',
        revokedAt: '2026-01-05T10:00:00Z',
        revokedByName: 'Asha Admin',
      }),
    ];
    openPage('/agent-tokens');
    expect(await screen.findByText('No token works at the moment')).toBeInTheDocument();
    await click('Show 2 tokens that no longer work');
    expect(
      (await row(/^Claude/)).getByText(/Your password, role, status or way to sign in changed/),
    ).toBeVisible();
    expect((await row(/^Lost laptop/)).getByText(/^By Asha Admin/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Revoke/ })).not.toBeInTheDocument();
  });

  it('asks before it revokes one', async () => {
    tokens = [agentToken()];
    let revoked = 0;
    server.use(
      http.post(api('/agent-tokens/6/revoke'), () => {
        revoked += 1;
        tokens = [agentToken({ status: 'REVOKED', revokedAt: '2026-01-05T10:00:00Z' })];
        return HttpResponse.json(tokens[0]);
      }),
    );
    openPage('/agent-tokens');
    await click('Revoke Claude on my laptop');
    const question = within(await screen.findByRole('alertdialog'));
    expect(question.getByText(/loses its access to Guardian at once/)).toBeInTheDocument();
    expect(revoked).toBe(0);
    await userEvent.click(question.getByRole('button', { name: 'Revoke' }));
    expect(await screen.findByText('No token works at the moment')).toBeInTheDocument();
    expect(revoked).toBe(1);
  });
});

describe('what a token can reach', () => {
  const hotels = { id: 5, name: 'Hotels' };

  it('names projects and single flows, and says how many the reader cannot open', async () => {
    tokens = [
      agentToken({
        projects: [{ id: 1, name: 'Payments' }],
        flows: [
          { id: 12, name: 'Booking', project: hotels },
          { id: 14, name: null, project: null },
          { id: 15, name: null, project: null },
        ],
      }),
      agentToken({
        id: 7,
        name: 'Codex',
        projects: [{ id: 2, name: null }],
        flows: [{ id: 14, name: null, project: null }],
      }),
    ];
    openPage('/agent-tokens');
    const lines = (name: RegExp) =>
      row(name).then((it) => it.getAllByRole('listitem').map(({ textContent }) => textContent));
    expect(await lines(/^Claude/)).toEqual([
      'Payments with all flows',
      'Booking in Hotels',
      '2 flows that you cannot open',
    ]);
    expect(await lines(/^Codex/)).toEqual([
      'A project that you cannot open',
      'A flow that you cannot open',
    ]);
  });

  it('is nothing when all of it was deleted', async () => {
    tokens = [agentToken({ projects: [], flows: [] })];
    openPage('/agent-tokens');
    expect((await row(/^Claude/)).getByText(/^Nothing, because/)).toBeInTheDocument();
  });

  it('shows a long list on demand', async () => {
    tokens = [
      agentToken({
        projects: [],
        flows: [1, 2, 3, 4, 5].map((id) => ({ id, name: `Flow ${id}`, project: hotels })),
      }),
    ];
    openPage('/agent-tokens');
    const token = await row(/^Claude/);
    expect(token.getAllByRole('listitem')).toHaveLength(3);
    await userEvent.click(token.getByRole('button', { name: /^Show 2 more/ }));
    expect(token.getByText('Flow 5')).toBeInTheDocument();
    await userEvent.click(token.getByRole('button', { name: /^Show less/ }));
    expect(token.getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('creating a token', () => {
  it('starts with the safest choices', async () => {
    server.use(get('/projects', { items: [project(), project({ id: 2, name: 'Refunds' })] }));
    openPage('/agent-tokens');
    const form = await fillIn();
    const button = form.getByRole('button', { name: 'Create token' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription('First choose what it can reach.');
    await submit(form);
    await userEvent.type(form.getByLabelText('Name'), '{Enter}');
    expect(created).toEqual([]);
    await userEvent.click(form.getByRole('checkbox', { name: 'Refunds' }));
    await submit(form);
    await waitFor(() => expect(created).toEqual([{ ...SAFEST, projectIds: [2] }]));
  });

  it('never asks for everything when somebody clears their choice', async () => {
    openPage('/agent-tokens');
    const form = await fillIn();
    const button = form.getByRole('button', { name: 'Create token' });
    const main = form.getByRole('checkbox', { name: 'Main' });
    expect(main).toBeChecked();
    expect(button).not.toHaveAttribute('aria-disabled');
    await userEvent.click(main);
    expect(form.getByRole('status')).toHaveTextContent('Nothing chosen yet');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await submit(form);
    await userEvent.type(form.getByLabelText('Name'), '{Enter}');
    // Also not after somebody looked at the other choice.
    await userEvent.click(form.getByRole('radio', { name: /^All my flows/ }));
    await userEvent.click(form.getByRole('radio', { name: 'Only what I choose' }));
    await submit(form);
    expect(created).toEqual([]);
  });

  it('can be limited to single flows, also by somebody without a project', async () => {
    const hotels = { id: 5, name: 'Hotels' };
    server.use(
      get('/projects', { items: [] }),
      get(
        '/flows',
        page([
          flowListItem({ id: 12, name: 'Booking', project: hotels }),
          flowListItem({ id: 13, name: 'Refund', project: hotels }),
        ]),
      ),
    );
    openPage('/agent-tokens');
    const form = await fillIn();
    // The project itself cannot be chosen, and says why.
    expect(form.queryByRole('checkbox', { name: 'Hotels' })).not.toBeInTheDocument();
    expect(form.getByText('2 flows that you can open, but not the whole project')).toBeVisible();
    await userEvent.click(form.getByRole('checkbox', { name: 'Refund' }));
    await submit(form);
    await waitFor(() => expect(created).toEqual([{ ...SAFEST, flowIds: [13] }]));
  });

  it('shows that a chosen project includes each of its flows', async () => {
    server.use(
      get('/projects', { items: [project(), project({ id: 2, name: 'Refunds' })] }),
      get('/flows', page([flowListItem({ id: 12, name: 'Booking' })])),
    );
    openPage('/agent-tokens');
    const form = await fillIn();
    await userEvent.click(form.getByRole('button', { name: 'Flows of Main' }));
    await userEvent.click(form.getByRole('checkbox', { name: 'Booking' }));
    const main = form.getByRole('checkbox', { name: 'Main' });
    expect(main).toHaveAccessibleDescription('1 of 1 flow chosen');
    await userEvent.click(main);
    expect(main).toHaveAccessibleDescription('1 flow, also later ones');
    const booking = form.getByRole('checkbox', { name: 'Booking' });
    expect(booking).toBeChecked();
    expect(booking).toBeDisabled();
    expect(form.getByText(/^All of them are included/)).toBeVisible();
    expect(form.getByRole('status')).toHaveTextContent('Chosen: 1 project');
    await submit(form);
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ projectIds: [1] });
    expect(created[0]).not.toHaveProperty('flowIds');
  });

  it('finds one of many flows, and keeps what was chosen in sight', async () => {
    const many = Array.from({ length: 200 }, (_, id) => ({ id: id + 1, name: `Team ${id + 1}` }));
    server.use(
      get('/projects', { items: many.map((it) => project(it)) }),
      get(
        '/flows',
        page(
          many.map((it) =>
            flowListItem({ id: 1000 + it.id, name: `Flow ${1000 + it.id}`, project: it }),
          ),
        ),
      ),
    );
    openPage('/agent-tokens');
    const form = await fillIn();
    expect(form.getByText('150 more projects. Search to find them.')).toBeInTheDocument();
    const search = form.getByRole('searchbox', { name: 'Search projects and flows' });
    await userEvent.type(search, 'flow 1179{Enter}');
    expect(created).toEqual([]);
    await userEvent.click(form.getByRole('checkbox', { name: 'Flow 1179' }));
    await userEvent.clear(search);
    await userEvent.type(search, 'nowhere');
    expect(form.getByText('Nothing found')).toBeInTheDocument();
    const chosen = within(form.getByRole('group', { name: 'What you chose' }));
    expect(chosen.getByText('Single flow in Team 179')).toBeInTheDocument();
    await userEvent.click(chosen.getByRole('button', { name: 'Remove Flow 1179' }));
    expect(chosen.getByText('Nothing chosen yet')).toHaveFocus();
  });

  it('asks again when what was chosen has been deleted, and never takes everything', async () => {
    let projects = [project()];
    server.use(
      http.get(api('/projects'), () => HttpResponse.json({ items: projects })),
      http.post(api('/agent-tokens'), async ({ request }) => {
        created.push(await request.json());
        return problem(404, 'NOT_FOUND');
      }),
    );
    openPage('/agent-tokens');
    const form = await fillIn();
    projects = [];
    await submit(form);
    expect(await form.findByText(/^Something that you chose was deleted/)).toBeInTheDocument();
    expect(await form.findByText(/do not have access to a project or flow/)).toBeInTheDocument();
    expect(form.getByRole('radio', { name: /^All my flows/ })).not.toBeChecked();
    await submit(form);
    expect(created).toHaveLength(1);
  });

  it('says what all flows means, and leaves both lists out then', async () => {
    openPage('/agent-tokens');
    const form = await fillIn();
    const all = form.getByRole('radio', { name: /All my flows, also later ones/ });
    expect(form.getByText(/every one that you get access to while/)).toBeVisible();
    await userEvent.click(all);
    await userEvent.click(form.getByRole('radio', { name: /save drafts and publish/ }));
    await submit(form);
    await waitFor(() => expect(created).toEqual([{ ...SAFEST, readOnly: false }]));
  });

  it('shows the secret once, and then says that the agent has connected', async () => {
    openPage('/agent-tokens');
    await submit(await fillIn());
    const connect = await dialog('Connect Claude on my laptop');
    expect(connect.getByLabelText('Token')).toHaveValue(SECRET);
    const command = connect.getByRole('group', { name: 'Command for Claude Code' });
    expect(command).toHaveTextContent(URL_FOR_AGENTS);
    expect(command).not.toHaveTextContent(SECRET);
    expect(connect.getByRole('status')).toHaveTextContent(/Waiting for your agent/);
    expect(connect.getByRole('button', { name: 'Done' })).toBeDisabled();

    tokens = [agentToken({ lastUsedAt: '2026-01-05T10:00:00Z' })];
    await waitFor(() => expect(connect.getByRole('status')).toHaveTextContent(/^Connected/), {
      timeout: 8000,
    });
    await userEvent.click(connect.getByRole('checkbox', { name: /connected my agent/ }));
    await userEvent.click(connect.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('row', { name: /^Claude on my laptop/ })).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(SECRET);
    expect(JSON.stringify([localStorage, sessionStorage])).not.toContain(SECRET);
    expect(window.location.href).not.toContain(SECRET);
  }, 15_000);

  it('keeps the input when somebody does not confirm their password', async () => {
    server.use(http.post(api('/agent-tokens'), () => problem(403, 'REAUTHENTICATION_REQUIRED')));
    openPage('/agent-tokens');
    const form = await fillIn();
    await submit(form);
    await waitFor(() => expect(form.getByRole('button', { name: 'Create token' })).toBeEnabled());
    expect(form.getByLabelText('Name')).toHaveValue('Claude on my laptop');
    expect(form.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('reading the audit log', () => {
  const choice = { name: /^Also read the audit log/ };

  it('is a choice of administrators, which is off and independent of the others', async () => {
    server.use(get('/auth/me', admin));
    openPage('/agent-tokens');
    const form = await fillIn();
    const group = within(form.getByRole('group', { name: 'What it can do' }));
    const checkbox = group.getByRole('checkbox', choice);
    expect(checkbox).not.toBeChecked();
    expect(group.getByText(/names of people and the network addresses/)).toHaveTextContent(
      'Whoever runs its model receives these too.',
    );
    await userEvent.click(checkbox);
    expect(form.getByRole('radio', { name: /^Only read/ })).toBeChecked();
    await userEvent.click(form.getByRole('radio', { name: /save drafts and publish/ }));
    expect(checkbox).toBeChecked();
    await submit(form);
    await waitFor(() =>
      expect(created).toEqual([
        { ...SAFEST, readOnly: false, readsAuditLog: true, projectIds: [1] },
      ]),
    );
  });

  it('is not offered to anybody else', async () => {
    openPage('/agent-tokens');
    const form = await fillIn();
    expect(form.getByRole('radio', { name: /^Only read/ })).toBeInTheDocument();
    expect(form.queryByRole('checkbox', choice)).not.toBeInTheDocument();
  });
});

describe('when agents are switched off', () => {
  beforeEach(() =>
    server.use(get('/agent-tokens/options', { enabled: false, url: URL_FOR_AGENTS })),
  );

  it('tells a member who can switch them on', async () => {
    openPage('/agent-tokens');
    expect(await screen.findByText(/Coding agents are switched off/)).toBeInTheDocument();
    expect(screen.getByText(/An administrator of Guardian can/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create token' })).not.toBeInTheDocument();
  });

  it('tells an administrator how', async () => {
    server.use(get('/auth/me', admin));
    openPage('/agent-tokens');
    expect(await screen.findByText('GUARDIAN_MCP_ENABLED=true')).toBeInTheDocument();
  });
});

describe('for administrators', () => {
  it('shows the tokens of everybody, of one person, and the one that a link leads to', async () => {
    const asked: (string | null)[] = [];
    server.use(
      get('/auth/me', admin),
      get('/users', page([admin, user()])),
      http.get(api('/agent-tokens/all'), ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('userId'));
        return HttpResponse.json(page([agentToken()]));
      }),
    );
    openPage('/agent-tokens');
    await userEvent.click(await screen.findByRole('tab', { name: 'Everybody’s' }));
    const eli = await row(/^Claude on my laptop/);
    expect(eli.getByRole('link', { name: 'Eli Editor' })).toBeInTheDocument();
    expect(eli.getByRole('link', { name: 'Changes by Claude on my laptop' })).toHaveAttribute(
      'href',
      '/audit?agent=6',
    );
    expect(asked).toEqual([null]);
  });

  it('opens at the token of a link, also when it has ended', async () => {
    const asked: (string | null)[] = [];
    server.use(
      get('/auth/me', admin),
      get('/users', page([admin, user()])),
      http.get(api('/agent-tokens/all'), ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('userId'));
        return HttpResponse.json(page([agentToken({ status: 'EXPIRED' })]));
      }),
    );
    openPage('/agent-tokens?view=all&person=1&token=6');
    expect(await screen.findByRole('row', { name: /^Claude on my laptop/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(asked).toEqual(['1']);
  });
});

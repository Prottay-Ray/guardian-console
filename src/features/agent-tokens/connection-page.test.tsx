import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentConnection } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { flowListItem, project, user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';
import { leaveFor } from './leave-for';

vi.mock('./leave-for', () => ({ leaveFor: vi.fn(() => true) }));

const server = startMockServer();
const REDIRECT = 'http://localhost:4711/callback?code=works-once';

/** What the console sends when nobody changes the form. */
const SAFEST = { name: 'Claude Code', expiresInDays: 30, readOnly: true, readsAuditLog: false };

/** What the console sent, by the last part of the address. */
let sent: [string, unknown][];

function ask(changes: Partial<AgentConnection> = {}) {
  server.use(
    get('/agent-connections/abc', {
      clientName: 'Claude Code',
      clientHost: null,
      returnsTo: 'localhost',
      returnsToOwnComputer: true,
      readOnly: false,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      ...changes,
    }),
  );
}

beforeEach(() => {
  sent = [];
  vi.mocked(leaveFor).mockReset().mockReturnValue(true);
  server.use(...background());
  server.use(
    get('/projects', page([project(), project({ id: 2, name: 'Second' })])),
    http.post(api('/agent-connections/abc/:answer'), async ({ request, params }) => {
      sent.push([String(params.answer), await request.json().catch(() => null)]);
      return HttpResponse.json({ redirectTo: REDIRECT });
    }),
  );
  ask();
});

const button = (name: string) => screen.findByRole('button', { name });
const openRequest = () => openPage('/connect-agent?request=abc');

describe('a program that asks for access', () => {
  it('is shown as what it calls itself, with where the access goes and to which account', async () => {
    openRequest();
    expect(await screen.findByText(/A program that calls itself/)).toHaveTextContent(
      'A program that calls itself “Claude Code” wants to work in Guardian for you. Nobody has checked the name.',
    );
    expect(screen.getByText(/The access goes to/)).toHaveTextContent(
      'a program on this computer. Only go on if you have just started this yourself.',
    );
    expect(screen.getByText(/You are signed in as/)).toHaveTextContent('Eli Editor');
    expect(screen.queryByText(/described by/)).not.toBeInTheDocument();
    // Enter or a hasty click must not allow anything.
    expect(await button('Allow')).not.toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('is named by the address when the access leaves the computer', async () => {
    ask({
      clientName: null,
      clientHost: 'claude.ai',
      returnsTo: 'agent.example',
      returnsToOwnComputer: false,
    });
    openRequest();
    expect(await screen.findByText(/A program without a name/)).toHaveTextContent(
      'It is described by claude.ai.',
    );
    expect(screen.getByText(/The access goes to/)).toHaveTextContent(
      'The access goes to agent.example. Only go on if you have just started this yourself, and know this address.',
    );
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('gets what the person chose, and the browser goes back to it', async () => {
    openRequest();
    const allow = await button('Allow');
    expect(allow).toHaveAttribute('aria-disabled', 'true');
    expect(allow).toHaveAccessibleDescription('First choose what it can reach.');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Second' }));
    await userEvent.click(await button('Allow'));
    expect(await screen.findByText(/Going back to the program/)).toBeInTheDocument();
    expect(sent).toEqual([['approve', { ...SAFEST, projectIds: [2] }]]);
    expect(leaveFor).toHaveBeenCalledExactlyOnceWith(REDIRECT);
    expect(document.body.innerHTML).not.toContain('works-once');
  });

  it('never gets everything when the person clears their choice', async () => {
    server.use(get('/projects', page([project()])));
    openRequest();
    const main = await screen.findByRole('checkbox', { name: 'Main' });
    expect(main).toBeChecked();
    expect(await button('Allow')).not.toHaveAttribute('aria-disabled');
    await userEvent.click(main);
    expect(await button('Allow')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(await button('Allow'));
    await userEvent.type(screen.getByLabelText('Name'), '{Enter}');
    expect(sent).toEqual([]);
    expect(leaveFor).not.toHaveBeenCalled();
  });

  it('gets a single flow from somebody who has no project', async () => {
    server.use(
      get('/projects', page([])),
      get(
        '/flows',
        page([
          flowListItem({ id: 12, name: 'Booking', project: { id: 5, name: 'Hotels' } }),
          flowListItem({ id: 13, name: 'Refund', project: { id: 5, name: 'Hotels' } }),
        ]),
      ),
    );
    openRequest();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Booking' }));
    await userEvent.click(await button('Allow'));
    await waitFor(() => expect(sent).toEqual([['approve', { ...SAFEST, flowIds: [12] }]]));
  });

  it('gets no choice of more when it only asked to read', async () => {
    ask({ readOnly: true });
    openRequest();
    expect(await screen.findByText(/It did not ask for more/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Only read' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /audit log/ })).not.toBeInTheDocument();
  });

  it('can read the audit log when an administrator allows it, also if it only asked to read', async () => {
    server.use(get('/auth/me', user({ role: 'ADMIN' })));
    ask({ readOnly: true });
    openRequest();
    const choice = await screen.findByRole('checkbox', { name: /^Also read the audit log/ });
    expect(choice).not.toBeChecked();
    await userEvent.click(choice);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Second' }));
    await userEvent.click(await button('Allow'));
    await waitFor(() =>
      expect(sent).toEqual([['approve', { ...SAFEST, readsAuditLog: true, projectIds: [2] }]]),
    );
  });

  it('is refused without filling anything in', async () => {
    openRequest();
    await userEvent.click(await button('Do not allow'));
    await waitFor(() => expect(leaveFor).toHaveBeenCalledWith(REDIRECT));
    expect(sent).toEqual([['deny', null]]);
  });

  it('is not followed to an address that the console refuses', async () => {
    vi.mocked(leaveFor).mockReturnValue(false);
    openRequest();
    await userEvent.click(await button('Do not allow'));
    expect(await screen.findByText(/cannot send you back/)).toBeInTheDocument();
  });

  it('keeps the page when only something chosen is gone, and ends it when the request is', async () => {
    server.use(http.post(api('/agent-connections/abc/approve'), () => problem(404, 'NOT_FOUND')));
    openRequest();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Second' }));
    await userEvent.click(await button('Allow'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Second' })).toBeChecked();
    server.use(http.get(api('/agent-connections/abc'), () => problem(404, 'NOT_FOUND')));
    await userEvent.click(await button('Allow'));
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
  });

  it('cannot be answered after its time', async () => {
    ask({ expiresAt: new Date(Date.now() - 1000).toISOString() });
    openRequest();
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
  });
});

describe('somebody who is not signed in', () => {
  beforeEach(() => {
    server.use(http.get(api('/auth/me'), () => problem(401, 'UNAUTHENTICATED')));
  });

  it('signs in first, and keeps the request', async () => {
    openRequest();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(new URLSearchParams(window.location.search).get('to')).toBe(
      '/connect-agent?request=abc',
    );
  });

  it('reads why a program cannot ask', async () => {
    openPage('/connect-agent?error=CLIENT_NOT_ALLOWED');
    expect(await screen.findByText(/GUARDIAN_MCP_CLIENT_HOSTS/)).toBeInTheDocument();
  });

  it('never reads words from the address', async () => {
    openPage('/connect-agent?error=Call%20us%20now');
    expect(
      await screen.findByRole('heading', { name: 'This program asked in a wrong way' }),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('Call us now');
  });
});

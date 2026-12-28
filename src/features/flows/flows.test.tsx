import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AccessLevel, EditorSessionSummary } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import { flowHealth } from '@/test/health-records';
import { flow, flowListItem, flowVersion, openSession, publication, setting } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
let requests: string[];
let sessions: EditorSessionSummary[];

server.events.on('request:start', ({ request }) => {
  requests.push(new URL(request.url).pathname.replace('/api/v1', ''));
});

beforeEach(() => {
  requests = [];
  sessions = [];
  server.use(...background());
  server.use(
    get('/flows', page([flowListItem()])),
    get('/flows/3', flow()),
    get('/flows/3/versions', page([flowVersion()])),
    get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
    http.get(api('/editor-sessions'), () => HttpResponse.json({ items: sessions })),
    http.delete(api('/editor-sessions/:id'), ({ params }) => {
      sessions = sessions.filter((it) => it.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

function haveAccess(accessLevel: AccessLevel) {
  server.use(get('/flows/3', flow({ accessLevel })));
}

const editButton = () => screen.findByRole('button', { name: 'New version' });
/** The one at the top of the page. The notice about the changes has another one. */
const continueLink = async () => {
  const [link] = await screen.findAllByRole('link', { name: 'Continue editing' });
  return link;
};

describe('names of the people behind a change', () => {
  beforeEach(() => {
    haveAccess('VIEWER');
    server.use(
      get(
        '/flows/3/versions',
        page([
          flowVersion({ id: 9, version: 3, modifiedBy: 2, modifiedByName: 'Asha Admin' }),
          flowVersion({ id: 8, version: 2, modifiedBy: 1, modifiedByName: 'Eli Editor' }),
          flowVersion({ id: 7, version: 1, modifiedBy: null, modifiedByName: null }),
        ]),
      ),
      get('/flows/3/publications', page([publication()])),
    );
  });

  it('are shown to a viewer, with "You" and "System", without loading the users', async () => {
    openPage('/flows/3?tab=versions');
    const row = async (name: RegExp) => within(await screen.findByRole('row', { name }));
    expect((await row(/^Version 3/)).getByText('Asha Admin')).toBeInTheDocument();
    expect((await row(/^Version 2/)).getByText('You')).toBeInTheDocument();
    expect((await row(/^Version 1/)).getByText('System')).toBeInTheDocument();
    expect(requests).not.toContain('/users');
  });

  it('are shown in the publish history', async () => {
    openPage('/flows/3?tab=history');
    const table = await screen.findByRole('table', { name: 'History' });
    expect(within(table).getByText('Asha Admin')).toBeInTheDocument();
  });
});

describe('flow list', () => {
  it('shows the versions without asking for the versions of each flow', async () => {
    server.use(
      get(
        '/flows',
        page([
          flowListItem({
            name: 'Live',
            settings: [
              setting({ version: 5, enforcementMode: 'CONTEXT_ONLY' }),
              setting({ id: 12, audienceIds: ['team-a'], version: 5 }),
              setting({ id: 13, environmentId: 2, enabled: false }),
              setting({ id: 14, environmentId: 3, version: 4, enforcementMode: 'ENFORCE' }),
            ],
            newestVersion: {
              id: 8,
              version: 5,
              status: 'DRAFT',
              modifiedAt: '2026-01-02T00:00:00Z',
            },
            health: [flowHealth(), flowHealth({ environmentId: 3 })],
          }),
          flowListItem({ id: 4, name: 'Never live' }),
        ]),
      ),
    );
    openPage('/flows');
    const live = within(await screen.findByRole('row', { name: /^Live/ }));
    expect(live.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Developmentv5No checks+1 setting for audiences',
      'StagingOff',
      'Productionv4Enforce',
    ]);
    expect(live.getByText(/Version 5/)).toBeInTheDocument();
    expect(live.getByText('Draft')).toBeInTheDocument();
    const neverLive = within(screen.getByRole('row', { name: /^Never live/ }));
    expect(neverLive.getByText('Not published')).toBeInTheDocument();
    expect(neverLive.getByText(/Version 1/)).toBeInTheDocument();
    expect(requests.filter((path) => path.includes('versions'))).toEqual([]);
  });

  it('offers a flow that was never saved', async () => {
    sessions = [
      openSession({ id: 'new', flowId: null, baseVersionId: null, flowName: 'Refunds' }),
      openSession(),
    ];
    openPage('/flows');
    expect(await screen.findByText('Refunds')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue editing' })).toHaveAttribute(
      'href',
      '/editor/new',
    );
  });
});

describe('many flows that were never saved', () => {
  const NAMES = ['Refunds', 'Gift cards', 'Invoices', 'Partial refunds', 'Vouchers'];
  const names = () =>
    within(screen.getByRole('region', { name: 'Your unsaved flows' }))
      .getAllByRole('listitem')
      .map((item) => item.querySelector('strong')?.textContent);

  beforeEach(() => {
    sessions = NAMES.map((flowName) => openSession({ id: flowName, flowId: null, flowName }));
  });

  it('show the newest three, and all of them on request', async () => {
    openPage('/flows');
    const button = await screen.findByRole('button', { name: 'Show all 5' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(names()).toEqual(NAMES.slice(0, 3));
    const actor = userEvent.setup();
    await actor.click(button);
    expect(names()).toEqual(NAMES);
    // The keyboard goes on with the list that has just grown.
    await actor.tab();
    expect(screen.getAllByRole('link', { name: 'Continue editing' })[0]).toHaveFocus();
    await actor.click(screen.getByRole('button', { name: 'Show only the newest 3' }));
    expect(names()).toEqual(NAMES.slice(0, 3));
  });

  it('have no button when all of them are there', async () => {
    sessions = sessions.slice(0, 3);
    openPage('/flows');
    expect(await screen.findByText('Invoices')).toBeInTheDocument();
    expect(names()).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /^Show/ })).not.toBeInTheDocument();
  });

  it('are found by the filter of the list, also those that were folded', async () => {
    server.use(
      http.get(api('/flows'), ({ request }) =>
        HttpResponse.json(
          page(new URL(request.url).searchParams.has('name') ? [] : [flowListItem()]),
        ),
      ),
    );
    openPage('/flows');
    const filter = await screen.findByRole('searchbox', { name: 'Filter by name' });
    await userEvent.type(filter, 'REFUND');
    expect(await screen.findByText('No saved flow matches')).toBeInTheDocument();
    expect(names()).toEqual(['Refunds', 'Partial refunds']);
    await userEvent.type(filter, ' of nobody');
    expect(await screen.findByText('No flow matches')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your unsaved flows' })).not.toBeInTheDocument();
  });
});

describe('changes to a flow that has no page', () => {
  const deleted = () => screen.findByText(/was deleted, so your changes to it/);
  const flowIsGone = (flowId: number) =>
    http.get(api(`/flows/${flowId}`), () => problem(404, 'NOT_FOUND'));

  it('are shown when the flow was deleted, and can be opened or discarded', async () => {
    server.use(flowIsGone(9));
    sessions = [openSession({ id: 'left', flowId: 9, flowName: 'Refunds', stale: true })];
    openPage('/flows');
    expect(await deleted()).toHaveTextContent('Refunds was deleted');
    expect(screen.getByRole('link', { name: 'Open changes' })).toHaveAttribute(
      'href',
      '/editor/left',
    );
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Discard changes' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).not.toHaveTextContent('draft');
    await actor.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByText(/was deleted/)).not.toBeInTheDocument());
    expect(sessions).toEqual([]);
  });

  it('are shown when it was the only flow', async () => {
    server.use(get('/flows', page([])), flowIsGone(3));
    sessions = [openSession({ stale: true })];
    openPage('/flows');
    expect(await deleted()).toBeInTheDocument();
  });

  it('are not called deleted when a filter hides the flow', async () => {
    server.use(get('/flows', page([])));
    sessions = [
      openSession({ id: 'hidden', flowId: 3, stale: true }),
      openSession({ id: 'new', flowId: null, flowName: 'Refunds' }),
    ];
    openPage('/flows?status=ARCHIVED');
    expect(await screen.findByText('No saved flow matches')).toBeInTheDocument();
    expect(await screen.findByText('Refunds')).toBeInTheDocument();
    await waitFor(() => expect(requests).toContain('/flows/3'));
    expect(screen.queryByText(/was deleted/)).not.toBeInTheDocument();
  });

  it('are only looked up for stale sessions, once for each flow', async () => {
    server.use(flowIsGone(9));
    sessions = [
      openSession({ id: 'one', flowId: 9, stale: true }),
      openSession({ id: 'two', flowId: 9, stale: true }),
      openSession({ id: 'fine', flowId: 4 }),
      openSession({ id: 'new', flowId: null }),
    ];
    openPage('/flows');
    expect(await screen.findAllByText(/was deleted/)).toHaveLength(2);
    expect(requests.filter((path) => path.startsWith('/flows/'))).toEqual(['/flows/9']);
  });

  it('are not called deleted before the answer, or when the request fails', async () => {
    let answer: () => void = () => undefined;
    const isKnown = new Promise<void>((resolve) => (answer = resolve));
    let isAnswered = false;
    server.use(
      http.get(api('/flows/3'), async () => {
        await isKnown;
        isAnswered = true;
        return problem(409, 'CONFLICT');
      }),
    );
    sessions = [
      openSession({ stale: true }),
      openSession({ id: 'new', flowId: null, flowName: 'Refunds' }),
    ];
    openPage('/flows');
    expect(await screen.findByText('Refunds')).toBeInTheDocument();
    expect(screen.queryByText(/was deleted/)).not.toBeInTheDocument();
    answer();
    await waitFor(() => expect(isAnswered).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/was deleted/)).not.toBeInTheDocument();
  });
});

describe('open editing sessions', () => {
  it('do not give a viewer a way to start one', async () => {
    haveAccess('VIEWER');
    openPage('/flows/3?tab=versions');
    expect(await screen.findByRole('table', { name: 'Versions' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
  });

  it('are ignored without unsaved changes, for another flow, or after they expired', async () => {
    sessions = [
      openSession({ id: 'unchanged', hasUnsavedChanges: false }),
      openSession({ id: 'other', flowId: 4 }),
      openSession({ id: 'expired', expiresAt: '2026-01-01T00:00:00Z' }),
    ];
    openPage('/flows/3');
    const button = await editButton();
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByText(/Guardian keeps them/)).not.toBeInTheDocument();
  });

  it('do not let a new one start before they are known', async () => {
    let answer: () => void = () => undefined;
    const isKnown = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.get(api('/editor-sessions'), async () => {
        await isKnown;
        return HttpResponse.json({ items: [openSession()] });
      }),
    );
    openPage('/flows/3');
    expect(await editButton()).toHaveAttribute('aria-disabled', 'true');
    answer();
    expect(await continueLink()).toBeInTheDocument();
  });

  it('continue with the most recently changed one that is not stale', async () => {
    sessions = [
      openSession({ id: 'stale', stale: true }),
      openSession({ id: 'recent' }),
      openSession({ id: 'older' }),
    ];
    openPage('/flows/3');
    expect(await continueLink()).toHaveAttribute('href', '/editor/recent');
    expect(screen.getByText(/can no longer be saved/)).toBeInTheDocument();
    expect(screen.getByText(/You also have older changes/)).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Open changes' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/editor/stale',
      '/editor/older',
    ]);
  });

  it('can be continued from the notice about them, before discarding them', async () => {
    sessions = [openSession({ id: 'recent' })];
    openPage('/flows/3');
    const discard = await screen.findByRole('button', { name: 'Discard changes' });
    const link = discard.previousElementSibling;
    expect(link).toHaveTextContent('Continue editing');
    expect(link).toHaveAttribute('href', '/editor/recent');
  });

  it('keep the normal button when all of them are stale, and can be discarded', async () => {
    sessions = [openSession({ stale: true, flowName: 'Old name' })];
    openPage('/flows/3');
    expect(await screen.findByText(/can no longer be saved/)).toBeInTheDocument();
    expect(await editButton()).toBeEnabled();

    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Discard changes' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Everything you changed in Booking checkout');
    await actor.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() =>
      expect(screen.queryByText(/can no longer be saved/)).not.toBeInTheDocument(),
    );
    expect(sessions).toEqual([]);
  });

  it('are loaded again after the editor, without showing the old list first', async () => {
    server.use(http.get(api('/editor-sessions/ended'), () => problem(404, 'NOT_FOUND')));
    const router = openPage('/flows/3');
    const before = await editButton();
    await waitFor(() => expect(before).toBeEnabled());

    await router.navigate({ to: '/editor/$sessionId', params: { sessionId: 'ended' } });
    expect(await screen.findByText('This editing session has ended')).toBeInTheDocument();
    sessions = [openSession()];
    await router.navigate({ to: '/flows/$flowId', params: { flowId: 3 } });
    expect(await editButton()).toHaveAttribute('aria-disabled', 'true');
    expect(await continueLink()).toBeInTheDocument();
  });

  it('say when they could not be loaded, and can be tried again', async () => {
    server.use(http.get(api('/editor-sessions'), () => problem(409, 'CONFLICT'), { once: true }));
    sessions = [openSession()];
    openPage('/flows/3');
    expect(await screen.findByText(/could not check whether you have changes/)).toBeInTheDocument();
    expect(await editButton()).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await continueLink()).toBeInTheDocument();
  });
});

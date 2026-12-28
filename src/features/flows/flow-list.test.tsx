import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FlowListItem } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { counted, flowHealth } from '@/test/health-records';
import { ENVIRONMENTS, flowListItem, project, service, setting, user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const NEWEST_FIRST = 'sort=NEWEST_VERSION_MODIFIED_AT&direction=DESC';

/** The query of every request for the list, in order. */
let queries: string[];
let answer: (query: URLSearchParams) => { items: FlowListItem[]; nextCursor: string | null };

beforeEach(() => {
  queries = [];
  answer = () => ({ items: [flowListItem()], nextCursor: null });
  server.use(...background());
  server.use(
    get('/services', page([service(), service({ id: 6, name: 'payment-service' })])),
    http.get(api('/flows'), ({ request }) => {
      const { searchParams } = new URL(request.url);
      queries.push(searchParams.toString());
      return HttpResponse.json(answer(searchParams));
    }),
  );
});

const table = () => screen.findByRole('table', { name: 'Flows' });
const lastQuery = () => new URLSearchParams(queries.at(-1));
const newFlowButton = () => screen.queryByRole('button', { name: 'New flow' });

async function choose(filter: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: filter }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('searching flows', () => {
  it('asks the server once the typing pauses, and keeps the rows until it answers', async () => {
    let release: () => void = () => undefined;
    const isReleased = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(api('/flows'), async ({ request }) => {
        const { searchParams } = new URL(request.url);
        queries.push(searchParams.toString());
        if (searchParams.has('name')) {
          await isReleased;
          return HttpResponse.json(page([flowListItem({ id: 4, name: 'Refund' })]));
        }
        return HttpResponse.json(page([flowListItem()]));
      }),
    );
    const router = openPage('/flows');
    await table();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter by name' }), 'refund');
    await waitFor(() => expect(queries).toHaveLength(2));
    expect(queries).toEqual([NEWEST_FIRST, `name=refund&${NEWEST_FIRST}`]);
    expect(router.state.location.search).toEqual({ q: 'refund' });
    expect(screen.getByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
    release();
    expect(await screen.findByRole('link', { name: 'Refund' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Booking checkout' })).not.toBeInTheDocument();
  });

  it('sends each filter, and clears all of them at once', async () => {
    const router = openPage('/flows?q=book&sort=NAME');
    await table();
    await userEvent.click(screen.getByRole('radio', { name: 'Active' }));
    await waitFor(() => expect(lastQuery().get('status')).toBe('ACTIVE'));
    await choose('Project', 'Main');
    await waitFor(() => expect(lastQuery().get('projectId')).toBe('1'));
    await choose('Where it runs', 'Not running in Production');
    await waitFor(() => expect(lastQuery().get('published')).toBe('false'));
    await choose('Newest version', 'Newest is a draft');
    await waitFor(() => expect(lastQuery().get('newestVersionStatus')).toBe('DRAFT'));
    answer = (query) => (query.has('serviceId') ? page([]) : page([flowListItem()])) as never;
    await choose('Service', 'payment-service');

    expect(await screen.findByText('No flow matches')).toBeInTheDocument();
    expect(Object.fromEntries(lastQuery())).toEqual({
      name: 'book',
      status: 'ACTIVE',
      projectId: '1',
      published: 'false',
      environmentId: '3',
      newestVersionStatus: 'DRAFT',
      serviceId: '6',
      sort: 'NAME',
      direction: 'ASC',
    });
    expect(newFlowButton()).toBeInTheDocument();

    const before = queries.length;
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await table();
    expect(queries.slice(before)).toEqual(['sort=NAME&direction=ASC']);
    expect(router.state.location.search).toEqual({ sort: 'NAME' });
    expect(screen.getByRole('searchbox', { name: 'Filter by name' })).toHaveValue('');
  });

  it('never says that there are no flows because a filter matched nothing', async () => {
    let release: () => void = () => undefined;
    const isReleased = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(api('/flows'), async ({ request }) => {
        if (new URL(request.url).searchParams.has('status')) {
          return HttpResponse.json(page([]));
        }
        await isReleased;
        return HttpResponse.json(page([flowListItem()]));
      }),
    );
    openPage('/flows?status=ARCHIVED');
    await userEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByText('No flows yet')).not.toBeInTheDocument();
    expect(newFlowButton()).toBeInTheDocument();
    release();
    expect(await table()).toBeInTheDocument();
  });

  it('says that there are no flows when nothing is filtered', async () => {
    answer = () => ({ items: [], nextCursor: null });
    openPage('/flows');
    expect(await screen.findByText('No flows yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'New flow' })).toHaveLength(1);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });
});

describe('whether flows work', () => {
  const show = (health: FlowListItem['health']) => {
    answer = () => ({
      items: [flowListItem({ settings: [setting({ environmentId: 3 })], health })],
      nextCursor: null,
    });
    // The list has everything, so a request for each row would be a mistake.
    server.use(
      http.get(api('/flows/3/environments/3/rollout'), () => {
        rollouts += 1;
        return HttpResponse.json({ items: [], stages: [], settings: [] });
      }),
    );
    openPage('/flows');
    return table();
  };
  let rollouts: number;
  beforeEach(() => {
    rollouts = 0;
  });
  afterEach(() => expect(rollouts).toBe(0));

  it('says what does not work where the flow is on', async () => {
    const failingStages = counted('Initiate payment');
    const rows = within(await show([flowHealth({ environmentId: 3, failingStages })]));
    expect(rows.getByText('The stage Initiate payment does not work')).toBeInTheDocument();
  });

  it('says that nothing is known when the server could not find out', async () => {
    const rows = within(await show(null));
    expect(rows.getByText('Not known whether it works')).toBeInTheDocument();
  });

  it('says nothing about a flow that works', async () => {
    const rows = within(await show([flowHealth({ environmentId: 3 })]));
    expect(rows.getByText('Production')).toBeInTheDocument();
    expect(rows.queryByText(/work|connected|No request/)).not.toBeInTheDocument();
  });
});

describe('the names of the environments', () => {
  beforeEach(() => {
    answer = () => ({
      items: [flowListItem({ settings: [setting()], health: [flowHealth()] })],
      nextCursor: null,
    });
  });

  it('come with the rows, which would grow otherwise', async () => {
    let release: () => void = () => undefined;
    const isReleased = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(api('/environments'), async () => {
        await isReleased;
        return HttpResponse.json({ items: ENVIRONMENTS });
      }),
    );
    openPage('/flows');
    await waitFor(() => expect(queries).toHaveLength(1));
    expect(await screen.findByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    release();
    expect(within(await table()).getByText('Development')).toBeInTheDocument();
  });

  it('do not take the list away when they cannot be loaded', async () => {
    server.use(http.get(api('/environments'), () => problem(409, 'CONFLICT')));
    openPage('/flows');
    expect(within(await table()).getByText('Could not be loaded')).toBeInTheDocument();
  });
});

describe('flows that were shared without their project', () => {
  beforeEach(() => {
    answer = () => ({
      items: [flowListItem({ project: { id: 2, name: 'Payments' } })],
      nextCursor: null,
    });
  });

  it('can be found, and name the project without a link to it', async () => {
    openPage('/flows');
    await table();
    await choose('Project', 'Shared with me');
    await waitFor(() => expect(lastQuery().get('sharedWithMe')).toBe('true'));
    expect(lastQuery().has('projectId')).toBe(false);
    expect(await screen.findByRole('cell', { name: 'Payments' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Payments' })).not.toBeInTheDocument();
  });

  it('link to a project that can be opened', async () => {
    server.use(get('/projects', { items: [project({ id: 2, name: 'Payments' })] }));
    openPage('/flows');
    expect(await screen.findByRole('link', { name: 'Payments' })).toHaveAttribute(
      'href',
      '/projects/2',
    );
  });
});

describe('an empty list', () => {
  beforeEach(() => {
    answer = () => ({ items: [], nextCursor: null });
  });

  it('tells someone without a project whom to ask', async () => {
    server.use(get('/projects', { items: [] }));
    openPage('/flows');
    expect(await screen.findByText('You have no access to a flow yet')).toBeInTheDocument();
    expect(screen.getByText(/add your account editor@example\.test/)).toBeInTheDocument();
    expect(newFlowButton()).not.toBeInTheDocument();
  });

  it('offers no new flow to someone who can only view their projects', async () => {
    server.use(get('/projects', { items: [project({ accessLevel: 'VIEWER' })] }));
    openPage('/flows');
    expect(await screen.findByText('No flows yet')).toBeInTheDocument();
    expect(newFlowButton()).not.toBeInTheDocument();
  });

  it('sends an administrator to the services first', async () => {
    server.use(get('/auth/me', user({ role: 'ADMIN' })), get('/services', page([])));
    openPage('/flows');
    expect(await screen.findByRole('link', { name: 'Go to services' })).toBeInTheDocument();
  });
});

describe('a new flow', () => {
  const start = async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(api('/editor-sessions'), async ({ request }) => {
        sent.push(await request.json());
        return problem(409, 'CONFLICT');
      }),
    );
    await table();
    await userEvent.click(screen.getByRole('button', { name: 'New flow' }));
    const dialog = within(screen.getByRole('dialog', { name: 'New flow' }));
    await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'Refunds');
    return {
      sent,
      projects: dialog.getByRole('combobox', { name: 'Project' }),
      submit: () => userEvent.click(dialog.getByRole('button', { name: 'Start building' })),
    };
  };

  it('goes into the only project that the user can edit', async () => {
    const viewed = project({ id: 2, name: 'Payments', accessLevel: 'VIEWER' });
    server.use(get('/projects', { items: [project(), viewed] }));
    openPage('/flows');
    const { projects, submit, sent } = await start();
    expect(projects).toHaveTextContent('Main');
    await submit();
    await waitFor(() => expect(sent).toEqual([{ name: 'Refunds', description: '', projectId: 1 }]));
  });

  it('asks for the project when there are several', async () => {
    server.use(get('/projects', { items: [project(), project({ id: 2, name: 'Payments' })] }));
    openPage('/flows');
    const { projects, submit, sent } = await start();
    await submit();
    expect(await screen.findByText('Choose a project', { selector: '[id]' })).toBeInTheDocument();
    expect(sent).toEqual([]);
    await userEvent.click(projects);
    await userEvent.click(await screen.findByRole('option', { name: 'Payments' }));
    await submit();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ projectId: 2 });
  });
});

describe('sorting flows', () => {
  it('starts with the most recently edited, and sorts by a column and back', async () => {
    const router = openPage('/flows');
    await table();
    expect(queries).toEqual([NEWEST_FIRST]);
    const header = (name: string) => screen.getByRole('columnheader', { name });
    expect(header('Newest')).toHaveAttribute('aria-sort', 'descending');
    expect(header('Name')).toHaveAttribute('aria-sort', 'none');
    expect(header('Project')).not.toHaveAttribute('aria-sort');

    const sort = (name: string) =>
      userEvent.click(within(header(name)).getByRole('button', { name }));
    await sort('Name');
    await waitFor(() => expect(queries.at(-1)).toBe('sort=NAME&direction=ASC'));
    expect(header('Name')).toHaveAttribute('aria-sort', 'ascending');
    expect(router.state.location.search).toEqual({ sort: 'NAME' });
    await sort('Name');
    await waitFor(() => expect(queries.at(-1)).toBe('sort=NAME&direction=DESC'));
    expect(router.state.location.search).toEqual({ sort: 'NAME', direction: 'DESC' });
    await sort('Runs in');
    await waitFor(() => expect(queries.at(-1)).toBe('sort=PUBLISHED_AT&direction=DESC'));
    await sort('Newest');
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(header('Newest')).toHaveAttribute('aria-sort', 'descending');
  });
});

describe('loading more flows', () => {
  beforeEach(() => {
    answer = (query) =>
      query.has('cursor')
        ? {
            items: [flowListItem(), flowListItem({ id: 4, name: 'Second page' })],
            nextCursor: null,
          }
        : { items: [flowListItem()], nextCursor: 'next' };
  });
  const loadMore = async () =>
    userEvent.click(await screen.findByRole('button', { name: 'Load more' }));

  it('adds the next page, without repeating a flow that moved', async () => {
    openPage('/flows');
    await loadMore();
    expect(await screen.findByRole('link', { name: 'Second page' })).toBeInTheDocument();
    expect(queries).toEqual([NEWEST_FIRST, `${NEWEST_FIRST}&cursor=next`]);
    expect(screen.getAllByRole('link', { name: 'Booking checkout' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('starts at the first page again when a filter or the order changes', async () => {
    openPage('/flows');
    await loadMore();
    await screen.findByRole('link', { name: 'Second page' });
    await userEvent.click(screen.getByRole('button', { name: 'Name' }));
    await waitFor(() => expect(queries.at(-1)).toBe('sort=NAME&direction=ASC'));
    await loadMore();
    await waitFor(() => expect(lastQuery().get('cursor')).toBe('next'));
    await userEvent.click(screen.getByRole('radio', { name: 'Active' }));
    await waitFor(() => expect(queries.at(-1)).toBe('status=ACTIVE&sort=NAME&direction=ASC'));
  });

  it('keeps the rows when the next page fails, and can try again', async () => {
    openPage('/flows');
    await table();
    server.use(http.get(api('/flows'), () => problem(409, 'CONFLICT'), { once: true }));
    await loadMore();
    expect(await screen.findByText(/More flows could not be loaded/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
    await loadMore();
    expect(await screen.findByRole('link', { name: 'Second page' })).toBeInTheDocument();
    expect(screen.queryByText(/More flows could not be loaded/)).not.toBeInTheDocument();
  });
});

describe('the address of the flow list', () => {
  it('opens with its search, filters and order', async () => {
    openPage(
      '/flows?q=book&status=ACTIVE&project=1&running=true&environment=3&newest=DRAFT&service=5&direction=ASC',
    );
    await table();
    expect(queries).toHaveLength(1);
    expect(Object.fromEntries(lastQuery())).toEqual({
      name: 'book',
      status: 'ACTIVE',
      projectId: '1',
      published: 'true',
      environmentId: '3',
      newestVersionStatus: 'DRAFT',
      serviceId: '5',
      sort: 'NEWEST_VERSION_MODIFIED_AT',
      direction: 'ASC',
    });
    expect(screen.getByRole('searchbox', { name: 'Filter by name' })).toHaveValue('book');
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Service' })).toHaveTextContent(
        'booking-service',
      ),
    );
  });

  it('ignores values that are not valid', async () => {
    const invalid =
      'status=GONE&project=mine&running=maybe&environment=3&newest=LIVE&service=-1&sort=CREATED_AT&direction=UP';
    openPage(`/flows?q=${'x'.repeat(129)}&${invalid}`);
    await table();
    expect(queries).toEqual([NEWEST_FIRST]);
    expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Filter by name' })).toHaveValue('');
  });
});

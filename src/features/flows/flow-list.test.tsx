import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Flow } from '@/api/types';
import { get, openPage, page } from '@/test/app';
import { flow, service, user } from '@/test/records';
import { api, csrfTokens, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const NEWEST_FIRST = 'sort=NEWEST_VERSION_MODIFIED_AT&direction=DESC';

/** The query of every request for the list, in order. */
let queries: string[];
let answer: (query: URLSearchParams) => { items: Flow[]; nextCursor: string | null };

beforeEach(() => {
  queries = [];
  answer = () => ({ items: [flow()], nextCursor: null });
  server.use(
    csrfTokens(),
    get('/auth/me', user()),
    get('/services', page([service(), service({ id: 6, name: 'payment-service' })])),
    http.get(api('/editor-sessions'), () => HttpResponse.json({ items: [] })),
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
          return HttpResponse.json(page([flow({ id: 4, name: 'Refund' })]));
        }
        return HttpResponse.json(page([flow()]));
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
    await choose('Live version', 'Not published');
    await waitFor(() => expect(lastQuery().get('published')).toBe('false'));
    await choose('Newest version', 'Newest is a draft');
    await waitFor(() => expect(lastQuery().get('newestVersionStatus')).toBe('DRAFT'));
    answer = (query) => (query.has('serviceId') ? page([]) : page([flow()])) as never;
    await choose('Service', 'payment-service');

    expect(await screen.findByText('No flow matches')).toBeInTheDocument();
    expect(Object.fromEntries(lastQuery())).toEqual({
      name: 'book',
      status: 'ACTIVE',
      published: 'false',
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
        return HttpResponse.json(page([flow()]));
      }),
    );
    openPage('/flows?status=INACTIVE');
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

describe('sorting flows', () => {
  it('starts with the most recently edited, and sorts by a column and back', async () => {
    const router = openPage('/flows');
    await table();
    expect(queries).toEqual([NEWEST_FIRST]);
    const header = (name: string) => screen.getByRole('columnheader', { name });
    expect(header('Newest')).toHaveAttribute('aria-sort', 'descending');
    expect(header('Name')).toHaveAttribute('aria-sort', 'none');
    expect(header('Status')).not.toHaveAttribute('aria-sort');

    const sort = (name: string) =>
      userEvent.click(within(header(name)).getByRole('button', { name }));
    await sort('Name');
    await waitFor(() => expect(queries.at(-1)).toBe('sort=NAME&direction=ASC'));
    expect(header('Name')).toHaveAttribute('aria-sort', 'ascending');
    expect(router.state.location.search).toEqual({ sort: 'NAME' });
    await sort('Name');
    await waitFor(() => expect(queries.at(-1)).toBe('sort=NAME&direction=DESC'));
    expect(router.state.location.search).toEqual({ sort: 'NAME', direction: 'DESC' });
    await sort('Live');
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
        ? { items: [flow(), flow({ id: 4, name: 'Second page' })], nextCursor: null }
        : { items: [flow()], nextCursor: 'next' };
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
    openPage('/flows?q=book&status=ACTIVE&published=true&newest=DRAFT&service=5&direction=ASC');
    await table();
    expect(queries).toHaveLength(1);
    expect(Object.fromEntries(lastQuery())).toEqual({
      name: 'book',
      status: 'ACTIVE',
      published: 'true',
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
      'status=GONE&published=maybe&newest=LIVE&service=-1&sort=CREATED_AT&direction=UP';
    openPage(`/flows?q=${'x'.repeat(129)}&${invalid}`);
    await table();
    expect(queries).toEqual([NEWEST_FIRST]);
    expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Filter by name' })).toHaveValue('');
  });
});

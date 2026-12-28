import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FlowListItem, Service, ServiceConnections } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { instanceProblem, serviceRollout, settingRollout } from '@/test/health-records';
import {
  connections,
  flowListItem,
  flowVersion,
  project,
  service,
  setting,
  user,
} from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => server.use(...background()));

afterEach(() => localStorage.clear());

const isAdmin = () => get('/auth/me', user({ role: 'ADMIN' }));

describe('the first steps', () => {
  const show = (services: Service[], connected: ServiceConnections, flows: FlowListItem[]) => {
    server.use(
      isAdmin(),
      get('/projects', { items: [project({ accessLevel: 'MANAGER' })] }),
      get('/services', page(services)),
      get('/services/5/connections', connected),
      get('/flows', page(flows)),
    );
    openPage('/projects');
  };
  // Not at the moment, but it has worked once.
  const seen = connections([{ environmentId: 1, lastSeenAt: '2026-01-02T00:00:00Z' }]);
  const steps = async () => {
    const heading = await screen.findByRole('heading', { name: 'Protect your first requests' });
    const list = within(heading.closest('section') ?? document.body);
    await waitFor(() => expect(list.getAllByRole('listitem')).toHaveLength(4));
    return list;
  };
  const doneCount = () => screen.queryAllByLabelText('Done').length;

  it('begin with a service, which goes into the only project', async () => {
    const assigned: string[] = [];
    const main = project({ serviceCount: 0 });
    let askedForProjects = 0;
    server.use(
      http.post(api('/services'), async ({ request }) => {
        expect(await request.json()).toEqual({ name: 'payment-service', description: '' });
        const added = service({ id: 6, name: 'payment-service' });
        server.use(get('/services', page([added])));
        return HttpResponse.json(added, { status: 201 });
      }),
      http.put(api('/projects/1/services/:id'), ({ params }) => {
        assigned.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    show([], connections(), []);
    server.use(
      http.get(api('/projects'), () => {
        askedForProjects += 1;
        return HttpResponse.json(page([main]));
      }),
    );
    const list = await steps();
    expect(doneCount()).toBe(0);
    expect(list.queryByRole('button', { name: 'New flow' })).not.toBeInTheDocument();
    await userEvent.click(list.getByRole('button', { name: 'Add service' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add a service' }));
    expect(dialog.getByRole('combobox', { name: 'Project' })).toHaveTextContent('Main');
    await userEvent.type(dialog.getByLabelText('Name'), 'payment-service');
    await userEvent.click(dialog.getByRole('button', { name: 'Add service' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(assigned).toEqual(['6']);
    // A project says how many services it has.
    expect(askedForProjects).toBe(2);
    expect(list.queryByRole('button', { name: 'Add service' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
  });

  it('go on with the connection and the flow, in any order', async () => {
    show([service()], connections(), []);
    const list = await steps();
    expect(list.getByRole('link', { name: 'Open the service' })).toBeInTheDocument();
    expect(list.getByRole('button', { name: 'New flow' })).toBeInTheDocument();
    expect(doneCount()).toBe(1);
    await userEvent.click(list.getByRole('button', { name: 'Import' }));
    expect(screen.getByRole('dialog', { name: /Import/ })).toBeVisible();
  });

  it('end with publishing the flow', async () => {
    show([service()], seen, [flowListItem()]);
    const list = await steps();
    await waitFor(() => expect(doneCount()).toBe(3));
    expect(list.getByRole('link', { name: 'Choose where it runs' })).toHaveAttribute(
      'href',
      '/flows/3?tab=environments',
    );
  });

  /** A flow that was published after the service was seen. */
  const published = flowListItem({ settings: [setting({ publishedAt: '2026-01-03T00:00:00Z' })] });
  const arrived = (updatedInstances: number, connectedInstances = updatedInstances) =>
    server.use(
      get('/flows/3/environments/1/rollout', {
        settings: [],
        stages: [],
        items: [serviceRollout({ connectedInstances, updatedInstances })],
      }),
    );

  it('stay while the version of the first flow waits to start', async () => {
    show([service()], seen, [published]);
    server.use(
      get('/flows/3/environments/1/rollout', {
        settings: [settingRollout()],
        stages: [],
        items: [serviceRollout()],
      }),
    );
    const list = await steps();
    expect(
      list.getByText(/starts by itself as soon as all running instances have it/),
    ).toBeVisible();
  });

  it('stay while the running service cannot do everything in the flow', async () => {
    show([service()], seen, [published]);
    server.use(
      get('/flows/3/environments/1/rollout', {
        settings: [],
        stages: [],
        items: [serviceRollout({ problems: [instanceProblem()] })],
      }),
    );
    const list = await steps();
    expect(list.getByRole('heading', { name: 'Correct what does not work' })).toBeInTheDocument();
    expect(list.getByRole('link', { name: 'See what is wrong' })).toHaveAttribute(
      'href',
      '/flows/3?tab=overview',
    );
    expect(doneCount()).toBe(3);
  });

  it('stay after publishing, and lead to the service that has to connect', async () => {
    show([service({ id: 4, name: 'other' }), service()], seen, [
      flowListItem({ id: 9 }),
      published,
    ]);
    arrived(0);
    const list = await steps();
    expect(list.getByRole('heading', { name: 'Connect booking-service' })).toBeInTheDocument();
    expect(doneCount()).toBe(3);
    expect(list.getByRole('link', { name: 'Open the service' })).toHaveAttribute(
      'href',
      '/services/5',
    );
    expect(list.getAllByRole('link')).toHaveLength(1);
  });

  it.each([
    ['a running service has the flow', seen, 1],
    [
      'a service had it and is away now',
      connections([{ environmentId: 1, lastSeenAt: '2026-01-04T00:00:00Z' }]),
      0,
    ],
  ])('are gone once %s', async (_, connected, count) => {
    show([service()], connected, [published]);
    arrived(count);
    expect(await screen.findByRole('link', { name: 'Main' })).toBeInTheDocument();
    // Remembered, so that the steps do not come back when that service stops one day.
    await waitFor(() => expect(localStorage.length).toBe(1));
    expect(screen.queryByText('Protect your first requests')).not.toBeInTheDocument();
  });

  it('can be hidden for good', async () => {
    show([service()], seen, [published]);
    arrived(0);
    const list = await steps();
    await userEvent.click(list.getByRole('button', { name: 'Hide the first steps' }));
    expect(screen.queryByText('Protect your first requests')).not.toBeInTheDocument();
    cleanup();
    openPage('/projects');
    expect(await screen.findByRole('link', { name: 'Main' })).toBeInTheDocument();
    expect(screen.queryByText('Protect your first requests')).not.toBeInTheDocument();
  });
});

describe('home', () => {
  const beginAtHome = () => {
    server.use(get('/projects', { items: [] }), get('/flows', page([flowListItem()])));
    server.use(get('/flows/3/versions', page([flowVersion()])));
    return openPage('/');
  };

  it('is the list of flows for someone who only has single flows', async () => {
    const router = beginAtHome();
    expect(await screen.findByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/flows');
  });

  it('is the list of projects for an administrator, even without one', async () => {
    server.use(isAdmin());
    const router = beginAtHome();
    expect(await screen.findByRole('heading', { name: 'Projects' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects');
  });
});

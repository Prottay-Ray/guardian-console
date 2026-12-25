import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Credential, Flow, Service } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { credential, flow, flowVersion, project, service, setting, user } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => server.use(...background()));

const isAdmin = () => get('/auth/me', user({ role: 'ADMIN' }));

describe('the first steps', () => {
  const show = (services: Service[], credentials: Credential[], flows: Flow[]) => {
    server.use(
      isAdmin(),
      get('/projects', { items: [project({ accessLevel: 'MANAGER' })] }),
      get('/services', page(services)),
      get('/services/5/credentials', page(credentials)),
      get('/flows', page(flows)),
    );
    openPage('/projects');
  };
  const steps = async () => {
    const heading = await screen.findByRole('heading', { name: 'Protect your first requests' });
    const list = within(heading.closest('section') ?? document.body);
    await waitFor(() => expect(list.getAllByRole('listitem')).toHaveLength(4));
    return list;
  };
  const doneCount = () => screen.queryAllByLabelText('Done').length;

  it('begin with a service, which goes into the only project', async () => {
    const assigned: string[] = [];
    server.use(
      http.post(api('/services'), async ({ request }) => {
        expect(await request.json()).toEqual({ name: 'payment-service', description: '' });
        const added = service({ id: 6, name: 'payment-service' });
        server.use(get('/services', page([added])), get('/services/6/credentials', page([])));
        return HttpResponse.json(added, { status: 201 });
      }),
      http.put(api('/projects/1/services/:id'), ({ params }) => {
        assigned.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    show([], [], []);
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
    expect(list.queryByRole('button', { name: 'Add service' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
  });

  it('go on with the credential and the flow, in any order', async () => {
    show([service()], [], []);
    const list = await steps();
    expect(list.getByRole('link', { name: 'Open the service' })).toBeInTheDocument();
    expect(list.getByRole('button', { name: 'New flow' })).toBeInTheDocument();
    expect(doneCount()).toBe(1);
  });

  it('end with publishing the flow', async () => {
    show([service()], [credential()], [flow()]);
    const list = await steps();
    await waitFor(() => expect(doneCount()).toBe(3));
    expect(list.getByRole('link', { name: 'Choose where it runs' })).toHaveAttribute(
      'href',
      '/flows/3?tab=environments',
    );
  });

  it('are gone once a flow was published', async () => {
    show([service()], [credential()], [flow({ settings: [setting()] })]);
    expect(await screen.findByRole('link', { name: 'Main' })).toBeInTheDocument();
    expect(screen.queryByText('Protect your first requests')).not.toBeInTheDocument();
  });
});

describe('home', () => {
  const beginAtHome = () => {
    server.use(get('/projects', { items: [] }), get('/flows', page([flow()])));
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

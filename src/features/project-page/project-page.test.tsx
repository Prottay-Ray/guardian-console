import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AccessLevel } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { flow, member, personAccess, project, service, user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const assigned = {
  serviceId: 5,
  name: 'booking-service',
  description: null,
  status: 'ACTIVE',
  assignedAt: '2026-01-01T00:00:00Z',
  assignedBy: 2,
  assignedByName: 'Asha Admin',
};

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/flows', page([flow()])),
    get('/services', page([service(), service({ id: 6, name: 'payment-service' })])),
    get('/projects/1/services', { items: [assigned] }),
  );
});

function show(accessLevel: AccessLevel, tab = '') {
  server.use(get('/projects/1', project({ accessLevel })));
  openPage(`/projects/1${tab && `?tab=${tab}`}`);
}

const signInAsAdmin = () => server.use(get('/auth/me', user({ role: 'ADMIN' })));

const tabs = async () => (await screen.findAllByRole('tab')).map((tab) => tab.textContent);

describe('what someone sees of a project', () => {
  it('as a viewer: its flows and services, and nothing to change them', async () => {
    show('VIEWER');
    expect(await screen.findByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
    expect(await tabs()).toEqual(['Flows', 'Services']);
    expect(screen.queryByRole('button', { name: 'New flow' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Services' }));
    expect(await screen.findByRole('link', { name: 'booking-service' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assign|Remove/ })).not.toBeInTheDocument();
  });

  it('as an editor: can add flows', async () => {
    show('EDITOR');
    expect(await screen.findByRole('button', { name: 'New flow' })).toBeInTheDocument();
    expect(await tabs()).toEqual(['Flows', 'Services']);
  });

  it('as a manager: also the people and the settings', async () => {
    show('MANAGER');
    expect(await tabs()).toEqual(['Flows', 'Services', 'People', 'Settings']);
  });

  it('without access: that it may not exist', async () => {
    server.use(http.get(api('/projects/1'), () => problem(404, 'NOT_FOUND')));
    openPage('/projects/1');
    expect(await screen.findByText(/^This project does not exist, or you/)).toBeInTheDocument();
  });
});

describe('the services of a project', () => {
  beforeEach(signInAsAdmin);

  it('are for administrators to decide, and managers are told so', async () => {
    server.use(get('/auth/me', user()));
    show('MANAGER', 'services');
    expect(await screen.findByRole('link', { name: 'booking-service' })).toBeInTheDocument();
    expect(screen.getByText(/An administrator decides which ones/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assign|Remove/ })).not.toBeInTheDocument();
  });

  it('can be assigned, except those that are already', async () => {
    let isAssigned = false;
    server.use(
      http.put(api('/projects/1/services/6'), () => {
        isAssigned = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    show('MANAGER', 'services');
    await userEvent.click(await screen.findByRole('button', { name: 'Assign a service' }));
    await userEvent.click(await screen.findByRole('combobox', { name: 'Service' }));
    const options = await screen.findAllByRole('option');
    expect(options.map((it) => it.textContent)).toEqual(['payment-service']);
    await userEvent.click(screen.getByRole('option', { name: 'payment-service' }));
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));
    await waitFor(() => expect(isAssigned).toBe(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('are what a project without any needs before its first flow', async () => {
    server.use(get('/projects/1/services', { items: [] }), get('/flows', page([])));
    show('MANAGER');
    expect(await screen.findByText('Assign a service first')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Assign a service' }));
    expect(await screen.findByRole('combobox', { name: 'Service' })).toBeInTheDocument();
  });

  it('can be new to Guardian, too', async () => {
    server.use(get('/projects/1/services', { items: [] }), get('/services', page([])));
    show('MANAGER', 'services');
    await screen.findByText('No services yet');
    await userEvent.click(screen.getByRole('button', { name: 'Assign a service' }));
    expect(await screen.findByRole('dialog', { name: 'Add a service' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Project' })).not.toBeInTheDocument();
  });

  it('say who can help when there is none', async () => {
    server.use(
      get('/auth/me', user()),
      get('/projects/1/services', { items: [] }),
      get('/flows', page([])),
    );
    show('MANAGER');
    expect(await screen.findByText(/An administrator can assign one/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assign a service' })).not.toBeInTheDocument();
  });

  it('are only removed under running users when that is asked for', async () => {
    const asked: (string | null)[] = [];
    server.use(
      http.delete(api('/projects/1/services/5'), ({ request }) => {
        const anyway = new URL(request.url).searchParams.get('evenIfDelivered');
        asked.push(anyway);
        return anyway === 'true'
          ? new HttpResponse(null, { status: 204 })
          : problem(409, 'SERVICE_STILL_DELIVERED', {
              versions: [
                {
                  flowId: 3,
                  flowName: 'Booking checkout',
                  version: 2,
                  environmentId: 3,
                  environmentName: 'Production',
                  deliveredUntil: '2026-01-02T00:00:00Z',
                },
              ],
              versionCount: 3,
            });
      }),
    );
    show('MANAGER', 'services');
    await userEvent.click(await screen.findByRole('button', { name: 'Remove booking-service' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Remove' }));
    expect(await dialog.findByText(/Without it, their requests fail/)).toBeInTheDocument();
    expect(dialog.getByRole('listitem')).toHaveTextContent(
      /^Booking checkout v2 in Production, until /,
    );
    expect(dialog.getByText('and 2 more')).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Remove anyway' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(asked).toHaveLength(2);
    expect(asked[0]).not.toBe('true');
  });

  it('cannot be removed while flows run with them', async () => {
    server.use(
      http.delete(api('/projects/1/services/5'), () =>
        problem(409, 'SERVICE_IN_USE', {
          flows: [{ id: 3, name: 'Booking checkout' }],
          flowCount: 1,
        }),
      ),
    );
    show('MANAGER', 'services');
    await userEvent.click(await screen.findByRole('button', { name: 'Remove booking-service' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Remove' }));
    expect(await dialog.findByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
  });
});

describe('the people of a project', () => {
  let changes: unknown[];
  beforeEach(() => {
    changes = [];
    server.use(
      get('/projects/1/members', {
        items: [member(), member({ userId: 1, displayName: 'Eli Editor', accessLevel: 'MANAGER' })],
      }),
      get('/projects/1/access', { items: [personAccess()] }),
      http.get(api('/projects/1/member-candidates'), ({ request }) => {
        // The server refuses to list everyone.
        if (!new URL(request.url).searchParams.get('query')) {
          return problem(400, 'INVALID_REQUEST');
        }
        return HttpResponse.json({
          items: [
            { userId: 6, email: 'nia@example.test', displayName: 'Nia New', accessLevel: null },
            {
              userId: 4,
              email: 'vera@example.test',
              displayName: 'Vera Viewer',
              accessLevel: 'VIEWER',
            },
          ],
        });
      }),
      http.put(api('/projects/1/members/:userId'), async ({ params, request }) => {
        changes.push([params.userId, await request.json()]);
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  it('include those who have access without being added', async () => {
    show('MANAGER', 'people');
    const others = within(await screen.findByRole('table', { name: 'Also have access' }));
    expect(
      others.getByRole('row', { name: /Asha Admin.*Manager Administrator of Guardian/ }),
    ).toBeInTheDocument();
  });

  it('are found by name and added with a level', async () => {
    show('MANAGER', 'people');
    await userEvent.click(await screen.findByRole('button', { name: 'Add people' }));
    await userEvent.click(screen.getByRole('radio', { name: /Editor/ }));
    expect(screen.getByText(/Search for the people/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox'), 'v');
    await userEvent.click(await screen.findByRole('button', { name: 'Add Nia New' }));
    expect(screen.getByRole('button', { name: 'Change Vera Viewer' })).toBeInTheDocument();
    await waitFor(() => expect(changes).toEqual([['6', { accessLevel: 'EDITOR' }]]));
  });

  it('change at once, but nobody lowers their own access by accident', async () => {
    show('MANAGER', 'people');
    const setLevel = async (name: string, level: string) => {
      await userEvent.click(await screen.findByRole('combobox', { name: `Access of ${name}` }));
      await userEvent.click(await screen.findByRole('option', { name: level }));
    };
    await setLevel('Vera Viewer', 'Editor');
    await waitFor(() => expect(changes).toEqual([['4', { accessLevel: 'EDITOR' }]]));
    await setLevel('Eli Editor', 'Viewer');
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText(/has to give you this access back/)).toBeInTheDocument();
    expect(changes).toHaveLength(1);
  });
});

describe('the list of projects', () => {
  const createButton = () => screen.queryByRole('button', { name: 'New project' });

  it('lets managers and administrators create one', async () => {
    openPage('/projects');
    expect(await screen.findByRole('link', { name: 'Main' })).toBeInTheDocument();
    expect(createButton()).not.toBeInTheDocument();
  });

  it('says how much is in each project', async () => {
    server.use(
      get('/projects', { items: [project({ flowCount: 12, serviceCount: 5, memberCount: 7 })] }),
    );
    openPage('/projects');
    expect(await screen.findByRole('row', { name: /Main.* 12 5 7 / })).toBeInTheDocument();
  });

  it('leads someone without a project to the flows that were shared with them', async () => {
    server.use(get('/projects', { items: [] }));
    openPage('/projects');
    expect(await screen.findByText('You are not in a project yet')).toBeInTheDocument();
    expect(screen.getByText(/add your account editor@example.test/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Go to flows' }));
    expect(await screen.findByRole('table', { name: 'Flows' })).toBeInTheDocument();
  });

  it('shows the button to a manager of any project', async () => {
    server.use(get('/projects', { items: [project({ accessLevel: 'MANAGER' })] }));
    openPage('/projects');
    await waitFor(() => expect(createButton()).toBeInTheDocument());
  });

  it('shows the button to an administrator without a project', async () => {
    server.use(get('/auth/me', user({ role: 'ADMIN' })), get('/projects', { items: [] }));
    openPage('/projects');
    await waitFor(() => expect(createButton()).toBeInTheDocument());
  });
});

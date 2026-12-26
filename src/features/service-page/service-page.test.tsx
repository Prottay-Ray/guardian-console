import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceInstance, ServiceUser } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { instanceProblem, serviceRollout } from '@/test/health-records';
import { connections, credential, flow, instance, service, setting, user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/auth/me', user({ role: 'ADMIN', displayName: 'Asha Admin' })),
    get('/services/5', service()),
    get('/services/5/credentials', page([])),
    get('/services/5/environments/:id/allowed-networks', { revision: 'r1', networks: [] }),
  );
});

describe('who uses a service', () => {
  const usedAs = (changes: Partial<ServiceUser>): ServiceUser => ({
    id: 1,
    name: 'Main',
    assigned: true,
    visible: true,
    flows: [],
    hasHiddenFlows: false,
    ...changes,
  });
  const usedBy = (...projects: ServiceUser[]) => server.use(get('/services/5/usage', { projects }));
  const panel = async () => {
    await screen.findByRole('heading', { name: 'Used by' });
    return within(screen.getByRole('main'));
  };

  it('names projects and flows, and only links to what can be opened', async () => {
    usedBy(
      usedAs({ flows: [{ id: 3, name: 'Booking checkout' }], hasHiddenFlows: true }),
      usedAs({ id: 2, name: 'Refunds', visible: false, hasHiddenFlows: true }),
      usedAs({ id: 4, name: 'Old shop', assigned: false }),
    );
    openPage('/services/5');
    const used = await panel();
    expect(await used.findByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
    expect(used.getByRole('link', { name: 'Main' })).toHaveAttribute('href', '/projects/1');
    expect(used.getByText('And others that you cannot see')).toBeInTheDocument();
    expect(used.getByRole('heading', { name: 'Refunds' })).toBeInTheDocument();
    expect(used.queryByRole('link', { name: 'Refunds' })).not.toBeInTheDocument();
    expect(used.getByText('Its flows are not visible to you')).toBeInTheDocument();
    expect(used.getByText(/does not have this service any more/)).toBeInTheDocument();
  });

  it('tells what does not work in this service, and not in another one', async () => {
    usedBy(usedAs({ flows: [{ id: 3, name: 'Booking checkout' }] }));
    server.use(
      get('/flows/3', flow({ settings: [setting({ environmentId: 3 })] })),
      get('/flows/3/environments/3/rollout', {
        items: [
          serviceRollout({ problems: [instanceProblem()] }),
          serviceRollout({
            serviceId: 6,
            serviceName: 'payment-service',
            problems: [instanceProblem({ stageKey: 'x', stageName: 'Capture' })],
          }),
        ],
        stages: [],
      }),
    );
    openPage('/services/5');
    const used = await panel();
    expect(
      await used.findByText('Version 1 does not work completely in Production'),
    ).toBeInTheDocument();
    expect(used.getByText('Initiate payment')).toBeInTheDocument();
    expect(used.queryByText('Capture')).not.toBeInTheDocument();
  });
});

describe('deactivating a service that flows use', () => {
  const tryIt = async (flows: { id: number; name: string }[], flowCount: number) => {
    server.use(
      http.patch(api('/services/5'), () => problem(409, 'SERVICE_IN_USE', { flows, flowCount })),
    );
    openPage('/services/5');
    const actor = userEvent.setup();
    await actor.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('alertdialog');
    await actor.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    return within(await within(dialog).findByRole('alert'));
  };

  it('links to the flow', async () => {
    const alert = await tryIt([{ id: 3, name: 'Booking checkout' }], 1);
    expect(alert.getByText(/^A flow runs with this service/)).toBeInTheDocument();
    expect(alert.getByRole('link', { name: 'Booking checkout' })).toHaveAttribute(
      'href',
      '/flows/3?tab=environments',
    );
    expect(alert.queryByText(/more$/)).not.toBeInTheDocument();
  });

  it('says how many flows are not listed', async () => {
    const flows = Array.from({ length: 20 }, (_, index) => ({
      id: index + 1,
      name: `Flow ${index + 1}`,
    }));
    const alert = await tryIt(flows, 25);
    expect(alert.getByText(/^25 flows run with this service/)).toBeInTheDocument();
    expect(alert.getAllByRole('link')).toHaveLength(20);
    expect(alert.getByText('and 5 more')).toBeInTheDocument();
  });
});

it('names who created and revoked a credential', async () => {
  server.use(
    get(
      '/services/5/credentials',
      page([
        credential({
          status: 'REVOKED',
          revokedAt: '2026-01-02T00:00:00Z',
          createdBy: null,
          createdByName: null,
          revokedBy: 9,
          revokedByName: 'Omar Operator',
        }),
      ]),
    ),
  );
  openPage('/services/5');
  expect(await screen.findByText('Revoked by Omar Operator')).toBeInTheDocument();
  expect(screen.getByText('System')).toBeInTheDocument();
});

describe('credentials', () => {
  const inEnvironment = async (name: string) => within(await screen.findByRole('region', { name }));

  it('are listed in their environment', async () => {
    server.use(get('/services/5/credentials', page([credential({ id: 8, environmentId: 2 })])));
    openPage('/services/5');
    const staging = await inEnvironment('Staging');
    expect(staging.getByRole('cell', { name: '8' })).toBeInTheDocument();
    expect(staging.getByRole('button', { name: /^Rotate/ })).toBeEnabled();
    const production = await inEnvironment('Production');
    expect(production.getByText(/No credential yet/)).toBeInTheDocument();
  });

  it('are generated for one environment, and the secret names it', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(api('/services/5/credentials'), async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({
          credentialId: 9,
          serviceName: 'booking-service',
          secret: 'only-once',
        });
      }),
    );
    openPage('/services/5');
    const production = await inEnvironment('Production');
    await userEvent.click(production.getByRole('button', { name: /^Generate/ }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Connect booking-service to Production',
    });
    expect(within(dialog).getByDisplayValue('only-once')).toBeInTheDocument();
    // The secret has a place of its own, because everything else may be committed.
    expect(within(dialog).getByRole('group', { name: 'Settings' })).not.toHaveTextContent(
      'only-once',
    );
    expect(sent).toEqual([{ environmentId: 3 }]);
  });

  it('come with everything to paste into the service, also later without the secret', async () => {
    server.use(
      get(
        '/services/5/credentials',
        page([credential({ id: 8 }), credential({ id: 7, status: 'RETIRING' })]),
      ),
    );
    openPage('/services/5');
    const development = await inEnvironment('Development');
    await userEvent.click(development.getByRole('button', { name: /^Configuration/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Address of guardian-server'), 'https://g.test');
    const settings = dialog.getByRole('group', { name: 'Settings' });
    expect(settings).toHaveTextContent(
      'guardian.service-name=booking-service guardian.server-url=https://g.test guardian.credential-id=8',
    );
    await userEvent.click(dialog.getByRole('radio', { name: 'Environment' }));
    expect(settings).toHaveTextContent('GUARDIAN_CREDENTIAL_ID=8');
    expect(dialog.getByRole('group', { name: 'Command' })).toHaveTextContent(
      'openssl rand -base64 32',
    );
    expect(dialog.getByText(/every service in Development needs the same key/)).toBeVisible();
    expect(dialog.getByText(/rotate the credential to get another one/)).toBeVisible();
  });

  it('are not shown to members, who still see where the service is connected', async () => {
    server.use(
      get('/auth/me', user()),
      get('/services/5/connections', connections([{ environmentId: 3, connectedInstances: 2 }])),
    );
    openPage('/services/5');
    expect(await screen.findByText(/Only administrators can see credentials/)).toBeInTheDocument();
    expect(await screen.findByText('2 instances')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /instances|credential/ })).not.toBeInTheDocument();
  });

  it('take the address of the server from the server when it knows it', async () => {
    server.use(
      get('/services/5/credentials', page([credential({ id: 8 })])),
      get('/services/5/connections', { ...connections(), serverUrl: 'https://known.test' }),
    );
    openPage('/services/5');
    const development = await inEnvironment('Development');
    await userEvent.click(development.getByRole('button', { name: /^Configuration/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('group', { name: 'Settings' })).toHaveTextContent(
      'guardian.server-url=https://known.test',
    );
  });
});

describe('the connection of a service', () => {
  const instances = (...items: ServiceInstance[]) =>
    get('/services/5/environments/1/instances', { items });
  const openDevelopment = async () => {
    server.use(get('/services/5/credentials', page([credential({ id: 8 })])));
    openPage('/services/5');
    return within(await screen.findByRole('region', { name: 'Development' }));
  };

  it('says for each environment whether it is there, was there or was never there', async () => {
    server.use(
      get(
        '/services/5/credentials',
        page([1, 2, 3].map((id) => credential({ id, environmentId: id }))),
      ),
      get(
        '/services/5/connections',
        connections([
          { environmentId: 1, connectedInstances: 1, lastSeenAt: '2026-01-02T00:00:00Z' },
          { environmentId: 2, lastSeenAt: '2026-01-02T00:00:00Z' },
        ]),
      ),
    );
    openPage('/services/5');
    const state = async (name: string) => within(await screen.findByRole('region', { name }));
    expect(await (await state('Development')).findByText('Connected')).toBeInTheDocument();
    expect((await state('Staging')).getByText(/^Last seen/)).toBeInTheDocument();
    expect((await state('Production')).getByText(/^Not seen in the last/)).toBeInTheDocument();
  });

  it('says that it was never there when its first credential is new', async () => {
    const createdAt = new Date().toISOString();
    server.use(get('/services/5/credentials', page([credential({ createdAt })])));
    openPage('/services/5');
    const development = within(await screen.findByRole('region', { name: 'Development' }));
    expect(await development.findByText('Never connected')).toBeVisible();
  });

  it('is in the list of services, which only marks those that are off', async () => {
    const now = new Date().toISOString();
    server.use(
      get(
        '/services',
        page([
          service(),
          service({ id: 6, name: 'new-service', createdAt: now }),
          service({ id: 7, name: 'old-service', status: 'INACTIVE' }),
        ]),
      ),
      get(
        '/services/5/connections',
        connections([{ environmentId: 3, connectedInstances: 2, lastSeenAt: now }]),
      ),
    );
    openPage('/services');
    const row = async (name: string) => screen.findByRole('row', { name: new RegExp(name) });
    await waitFor(async () => expect(await row('booking-service')).toHaveTextContent('Production'));
    await waitFor(async () =>
      expect(await row('new-service')).toHaveTextContent('Never connected'),
    );
    await waitFor(async () =>
      expect(await row('old-service')).toHaveTextContent(/Not seen in the/),
    );
    expect(await row('old-service')).toHaveTextContent('Inactive');
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });

  it('lists the instances with their address and what they use', async () => {
    server.use(
      get(
        '/services/5/connections',
        connections([
          { environmentId: 1, connectedInstances: 1, lastSeenAt: '2026-01-02T00:00:00Z' },
        ]),
      ),
      instances(instance(), instance({ id: 'booking-0', connected: false, sdkName: null })),
    );
    const development = await openDevelopment();
    await userEvent.click(
      await development.findByRole('button', { name: 'Instances in Development' }),
    );
    const table = within(await screen.findByRole('table', { name: 'Instances' }));
    const [, first, second] = table.getAllByRole('row');
    expect(first).toHaveTextContent(
      /booking-1.*10\.1\.0\.7.*guardian-java-sdk 1\.0\.0.*Connected now/,
    );
    expect(second).toHaveTextContent(/booking-0.*Unknown/);
    expect(second).not.toHaveTextContent('Connected now');
  });

  it('turns to connected by itself, once the service uses the new credential', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const actor = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const wait = () => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    };
    const old = instance({ id: 'old', credentialId: 7 });
    server.use(instances());
    const development = await openDevelopment();
    await actor.click(await development.findByRole('button', { name: /^Configuration/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText(/^Waiting for the service/)).toBeInTheDocument();

    server.use(instances(old, instance({ credentialId: 8 })));
    wait();
    expect(
      await dialog.findByText(/^1 of 2 connected instances uses credential 8/),
    ).toBeInTheDocument();

    server.use(instances(instance({ credentialId: 8 })));
    wait();
    expect(await dialog.findByText('Connected. 1 instance with credential 8.')).toBeInTheDocument();
    vi.useRealTimers();
  });
});

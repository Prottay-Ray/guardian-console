import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { background, get, openPage, page } from '@/test/app';
import { credential, service, user } from '@/test/records';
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
      'guardian.service-name=booking-service guardian.server-url=https://g.test guardian.credential-id=8 guardian.credential-secret=${GUARDIAN_CREDENTIAL_SECRET}',
    );
    await userEvent.click(dialog.getByRole('radio', { name: 'Environment' }));
    expect(settings).toHaveTextContent('GUARDIAN_CREDENTIAL_ID=8');
    expect(dialog.getByRole('group', { name: 'Command' })).toHaveTextContent(
      'openssl rand -base64 32',
    );
    expect(dialog.getByText(/every service in Development needs the same key/)).toBeVisible();
    expect(dialog.getByText(/rotate the credential to get another one/)).toBeVisible();
  });

  it('are not shown to members', async () => {
    server.use(get('/auth/me', user()));
    openPage('/services/5');
    expect(await screen.findByText(/Only administrators can see credentials/)).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Connection to Guardian' }),
    ).not.toBeInTheDocument();
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AllowedNetwork } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { credential, instance, service, user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const PATH = '/services/5/environments/:environmentId/allowed-networks';
const office: AllowedNetwork = { network: '10.1.0.0/16', description: 'Office' };
const cluster: AllowedNetwork = { network: '10.2.0.0/16', description: null };

let sent: unknown[];
beforeEach(() => {
  sent = [];
  server.use(...background());
  server.use(
    get('/auth/me', user({ role: 'ADMIN' })),
    get('/services/5', service()),
    get('/services/5/credentials', page([credential({ environmentId: 1 })])),
  );
});

/** Opens the list of Development, where the service has a credential. */
async function open(networks: AllowedNetwork[], answer?: () => Response) {
  server.use(
    get(PATH, { revision: 'r1', networks }),
    http.put(api(PATH), async ({ request }) => {
      const body = (await request.json()) as { networks: AllowedNetwork[] };
      sent.push(body);
      return answer?.() ?? HttpResponse.json({ revision: 'r2', networks: body.networks });
    }),
  );
  openPage('/services/5');
  const change = await screen.findByRole('button', {
    name: /^(Limit|Edit) networks for Development$/,
  });
  await waitFor(() => expect(change).toBeEnabled());
  await userEvent.click(change);
}
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const isIn = async (dialog: string) => within(await screen.findByRole('dialog', { name: dialog }));
const review = () => isIn('Change the allowed networks for Development?');

/** Where the service runs at the moment. */
const running = (...addresses: string[]) =>
  server.use(
    get('/services/5/environments/1/instances', {
      items: addresses.map((address, index) => instance({ id: `booking-${index}`, address })),
    }),
  );

describe('the networks that a service may connect from', () => {
  it('name the connected instances that they would lock out', async () => {
    running('10.1.0.7', '10.2.0.1', '10.2.0.1');
    await open([]);
    expect(
      await screen.findByText(/booking-service connects from 10.1.0.7, 10.2.0.1/),
    ).toBeVisible();
    await userEvent.type(screen.getByRole('textbox', { name: 'Network 1' }), '10.1.0.0/16');
    await click('Review change');
    const dialog = await review();
    expect(dialog.getByText('This locks out 2 of 3 connected instances:')).toBeVisible();
    expect(dialog.getByText('10.2.0.1').closest('li')).toHaveTextContent('with 2 instances');
    expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(dialog.getByRole('checkbox', { name: 'Lock out 2 instances' }));
    expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('need no confirmation when every connected instance is in the list', async () => {
    running('10.1.0.7', '10.1.0.8');
    await open([]);
    await screen.findByText(/connects from/);
    await userEvent.type(screen.getByRole('textbox', { name: 'Network 1' }), '10.1.0.0/16');
    await click('Review change');
    const dialog = await review();
    expect(dialog.getByText(/All 2 connected instances can still connect/)).toBeVisible();
    expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('ask to check first, when the change can shut out the service', async () => {
    await open([]);
    await userEvent.type(screen.getByRole('textbox', { name: 'Network 1' }), ' 10.1.0.0/16 ');
    await click('Review change');
    const dialog = await review();
    expect(dialog.getByText(/Until now booking-service can connect from every/)).toBeVisible();
    expect(dialog.getByText(/Guardian refuses it at once/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(sent).toEqual([]);
    await userEvent.click(dialog.getByRole('checkbox'));
    await click('Save');
    await waitFor(() =>
      expect(sent).toEqual([
        { revision: 'r1', networks: [{ network: '10.1.0.0/16', description: null }] },
      ]),
    );
    const development = within(screen.getByRole('region', { name: 'Development' }));
    expect(await development.findByText('10.1.0.0/16')).toBeInTheDocument();
  });

  it('say that an empty list allows every network', async () => {
    await open([office]);
    await click('Remove network 1');
    await click('Review change');
    const dialog = await review();
    expect(dialog.getByText(/can connect from every network/)).toBeVisible();
    expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('show what the server says about a wrong entry, beside that entry', async () => {
    await open([office, cluster], () =>
      problem(400, 'INVALID_REQUEST', {
        errors: [{ field: 'networks[2].network', message: 'A range starts at 10.3.0.0' }],
      }),
    );
    await click('Add a network');
    await click('Add a network');
    // The empty row between them is not sent, so the places of the server and the form differ.
    await userEvent.type(screen.getByRole('textbox', { name: 'Network 4' }), '10.3.0.1/16');
    await click('Review change');
    await (await review()).findByText('Can connect from now on');
    await click('Save');
    const wrong = await screen.findByRole('textbox', { name: 'Network 4' });
    await waitFor(() => expect(wrong).toHaveAccessibleDescription('A range starts at 10.3.0.0'));
    expect(screen.getByRole('textbox', { name: 'Network 3' })).toBeValid();
  });

  it('are not overwritten when someone else was faster', async () => {
    await open([office], () => {
      server.use(get(PATH, { revision: 'r9', networks: [cluster] }));
      return problem(409, 'STALE_EDIT');
    });
    await userEvent.type(screen.getByRole('textbox', { name: 'Description of network 1' }), '!');
    await click('Review change');
    await click('Save');
    await userEvent.click(await screen.findByRole('button', { name: /Start again/ }));
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Network 1' })).toHaveValue('10.2.0.0/16'),
    );
  });

  it('are all visible on the page, the first ones at once', async () => {
    const networks = Array.from({ length: 12 }, (_, id) => ({
      network: `10.${id}.0.0/16`,
      description: null,
    }));
    server.use(get(PATH, { revision: 'r1', networks }));
    openPage('/services/5');
    const list = await screen.findByRole('list', { name: 'Allowed networks for Development' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    const development = within(screen.getByRole('region', { name: 'Development' }));
    await userEvent.click(development.getByRole('button', { name: 'Show all 12 networks' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(12);
    expect(screen.getByRole('button', { name: 'Edit networks for Development' })).toBeEnabled();
  });
});

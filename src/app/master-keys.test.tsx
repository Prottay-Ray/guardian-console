import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { configureClient } from '@/api/client';
import type { MasterKey } from '@/api/types';
import { background, get, openPage } from '@/test/app';
import { user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const key = (changes: Partial<MasterKey> = {}): MasterKey => ({
  id: 'k1',
  status: 'ACTIVE',
  credentials: 3,
  removable: false,
  ...changes,
});
const old = key({ status: 'OLD' });
const active = key({ id: 'k2', credentials: 12 });
const MOVE = { name: 'Move all secrets to the active key' };
const rowOf = async (id: string) =>
  within(await screen.findByRole('row', { name: new RegExp(`^${id}`) }));

beforeEach(() => {
  server.use(...background());
  server.use(get('/auth/me', user({ role: 'ADMIN' })));
});

it('says that there is nothing to do with one key', async () => {
  server.use(get('/master-keys', { items: [key()] }));
  openPage('/services');
  await userEvent.click(await screen.findByRole('link', { name: 'Master keys' }));
  expect((await rowOf('k1')).getByText('Active')).toBeInTheDocument();
  expect(screen.getByText(/There is nothing to do/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'How to replace a master key' })).toHaveAttribute(
    'href',
    'https://github.com/Prottay-Ray/guardian-server/blob/main/docs/configuration.md#master-key',
  );
  expect(screen.queryByRole('button', MOVE)).not.toBeInTheDocument();
});

it('moves the secrets after a confirmation, and then says that the old key can go', async () => {
  const confirmIdentity = vi.fn(() => Promise.resolve(true));
  configureClient({
    onAnswer: vi.fn(),
    onUnauthenticated: vi.fn(),
    onNetworkNotAllowed: vi.fn(),
    confirmIdentity,
  });
  server.use(
    get('/master-keys', { items: [old, active] }),
    http.post(api('/master-keys/re-encrypt'), () => {
      if (confirmIdentity.mock.calls.length === 0) {
        return problem(403, 'REAUTHENTICATION_REQUIRED');
      }
      const items = [
        { ...old, credentials: 0, removable: true },
        { ...active, credentials: 15 },
      ];
      server.use(get('/master-keys', { items }));
      return HttpResponse.json({ items });
    }),
  );
  openPage('/master-keys');
  expect((await rowOf('k1')).getByText(/do not remove it yet/)).toBeInTheDocument();
  expect((await rowOf('k1')).getByText('No')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', MOVE));
  await waitFor(async () => expect((await rowOf('k1')).getByText('Yes')).toBeInTheDocument());
  expect((await rowOf('k1')).getByText(/Nothing uses it any more/)).toBeInTheDocument();
  expect((await rowOf('k2')).getByText('15 credentials')).toBeInTheDocument();
  expect(screen.queryByRole('button', MOVE)).not.toBeInTheDocument();
});

it('keeps the button and says why when the secrets could not be moved', async () => {
  server.use(
    get('/master-keys', { items: [old, active] }),
    http.post(api('/master-keys/re-encrypt'), () => problem(409, 'CONFLICT')),
  );
  openPage('/master-keys');
  await userEvent.click(await screen.findByRole('button', MOVE));
  expect(await screen.findByRole('alert')).toHaveTextContent('Detail of conflict');
  expect(screen.getByRole('button', MOVE)).toBeEnabled();
});

it('says what to do about a key that is not there', async () => {
  server.use(
    get('/master-keys', {
      items: [key({ status: 'LOST' }), key({ id: 'k2', status: 'MISSING' }), key({ id: 'k3' })],
    }),
  );
  openPage('/master-keys');
  expect((await rowOf('k1')).getByText(/until you rotate them/)).toBeInTheDocument();
  expect((await rowOf('k2')).getByText(/Add it to the configuration/)).toBeInTheDocument();
  // It could not read them, so there is nothing to move.
  expect(screen.queryByRole('button', MOVE)).not.toBeInTheDocument();
});

it('is only for administrators', async () => {
  server.use(get('/auth/me', user()));
  openPage('/services');
  await screen.findByRole('table', { name: 'Services' });
  expect(screen.queryByRole('link', { name: 'Master keys' })).not.toBeInTheDocument();
});

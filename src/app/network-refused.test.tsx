import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, expect, it } from 'vitest';
import { configureClient } from '@/api/client';
import { background, get, openPage, page } from '@/test/app';
import { flowListItem } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';
import { useSession } from '@/features/auth';

const server = startMockServer();
const TITLE = 'Guardian cannot be used from this network';

configureClient({
  onAnswer: () => undefined,
  onUnauthenticated: () => undefined,
  onNetworkNotAllowed: useSession.getState().markNetworkRefused,
  confirmIdentity: () => Promise.resolve(false),
});
afterEach(() => useSession.getState().markNetworkAllowed());

it('says so instead of offering to sign in, and goes on once the network is allowed', async () => {
  server.use(http.all(api('/*'), () => problem(403, 'NETWORK_NOT_ALLOWED')));
  openPage('/projects');
  expect(await screen.findByRole('dialog', { name: TITLE })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Still not allowed from here.')).toBeInTheDocument();

  server.use(...background());
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Main' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('keeps the page below, so that nothing unsaved is lost', async () => {
  server.use(...background());
  server.use(get('/flows', page([flowListItem()])));
  openPage('/flows');
  await userEvent.type(await screen.findByRole('searchbox'), 'Refund');
  useSession.getState().markNetworkRefused();
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('searchbox')).toHaveValue('Refund');
});

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => server.use(...background()));

const signInAsAdmin = () => server.use(get('/auth/me', user({ role: 'ADMIN' })));

it('is only for administrators', async () => {
  openPage('/environments');
  expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Environments' })).not.toBeInTheDocument();
  // The way on from here.
  expect(screen.getByRole('link', { name: 'Flows' })).toBeInTheDocument();
});

it('keeps the name of Production, which cannot be switched off either', async () => {
  signInAsAdmin();
  openPage('/environments');
  await userEvent.click(await screen.findByRole('button', { name: 'Production' }));
  const drawer = within(await screen.findByRole('dialog', { name: 'Production' }));
  expect(drawer.getByText('Production always keeps its name.')).toBeInTheDocument();
  expect(drawer.queryByRole('button', { name: /Switch off|Delete/ })).not.toBeInTheDocument();
});

it('names the flows that still run in an environment', async () => {
  signInAsAdmin();
  server.use(
    http.patch(api('/environments/2'), () =>
      problem(409, 'ENVIRONMENT_IN_USE', {
        flows: [{ id: 3, name: 'Booking checkout' }],
        flowCount: 1,
      }),
    ),
  );
  openPage('/environments');
  await userEvent.click(await screen.findByRole('button', { name: 'Staging' }));
  const drawer = within(await screen.findByRole('dialog', { name: 'Staging' }));
  await userEvent.click(drawer.getByRole('button', { name: 'Switch off' }));
  expect(await drawer.findByRole('link', { name: 'Booking checkout' })).toHaveAttribute(
    'href',
    '/flows/3?tab=environments',
  );
});

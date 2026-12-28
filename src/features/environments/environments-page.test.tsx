import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { environment, user } from '@/test/records';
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

it('protects a new staging environment when asked to', async () => {
  signInAsAdmin();
  let sent: unknown;
  server.use(
    http.post(api('/environments'), async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json(environment({ id: 4, name: 'Live EU', type: 'STAGING' }));
    }),
  );
  openPage('/environments');
  await userEvent.click(await screen.findByRole('button', { name: 'Add staging environment' }));
  const dialog = within(screen.getByRole('dialog'));
  await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'Live EU');
  await userEvent.click(dialog.getByRole('switch', { name: 'Protect it like Production' }));
  await userEvent.click(dialog.getByRole('button', { name: 'Add environment' }));
  await waitFor(() => expect(sent).toEqual({ name: 'Live EU', description: '', protected: true }));
});

it('names the flows whose settings for audiences stand in the way of protecting', async () => {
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
  const row = await screen.findByRole('row', { name: /^Production/ });
  expect(within(row).getByText('Protected')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Staging' }));
  const drawer = within(await screen.findByRole('dialog', { name: 'Staging' }));
  await userEvent.click(drawer.getByRole('switch', { name: 'Protect it like Production' }));
  expect(await drawer.findByText(/^A flow has settings for audiences here/)).toHaveTextContent(
    'Remove these settings first. If one was just extended to the whole environment, wait until its version has started.',
  );
  expect(drawer.getByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
  expect(drawer.getByRole('switch')).not.toBeChecked();
});

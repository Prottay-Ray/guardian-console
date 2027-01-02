import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { project } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const PROJECT = api('/projects/1');

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/projects/1', project({ accessLevel: 'MANAGER' })),
    get('/projects/1/services', { items: [] }),
  );
});

async function confirmDeletion() {
  const router = openPage('/projects/1?tab=settings');
  await userEvent.click(await screen.findByRole('button', { name: 'Delete project' }));
  const dialog = within(await screen.findByRole('alertdialog'));
  await userEvent.click(dialog.getByRole('button', { name: 'Delete project' }));
  return { router, dialog };
}

it('sends only what somebody changed', async () => {
  const sent: unknown[] = [];
  server.use(
    http.patch(PROJECT, async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json(project({ accessLevel: 'MANAGER', name: 'Bookings' }));
    }),
  );
  openPage('/projects/1?tab=settings');
  const name = await screen.findByRole('textbox', { name: 'Name' });
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  await userEvent.clear(name);
  await userEvent.type(name, 'Bookings');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent).toEqual([{ name: 'Bookings' }]));
});

it('leaves the page of a project that is deleted', async () => {
  server.use(http.delete(PROJECT, () => new HttpResponse(null, { status: 204 })));
  const { router } = await confirmDeletion();
  await waitFor(() => expect(router.state.location.pathname).toBe('/projects'));
});

it.each([
  ['PROJECT_IN_USE', /still has flows/],
  ['LAST_PROJECT', /the only project/],
])('says why a project cannot be deleted: %s', async (code, reason) => {
  server.use(http.delete(PROJECT, () => problem(409, code)));
  const { router, dialog } = await confirmDeletion();
  expect(await dialog.findByText(reason)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/projects/1');
});

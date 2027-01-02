import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import type { FlowVersion } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import { flow, flowVersion } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const draft = flowVersion({ id: 8, version: 2, status: 'DRAFT' });
const DRAFT = api('/flows/3/versions/8');

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/flows/3', flow()),
    get('/flows/3/versions/:id', { version: draft, graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
  );
});

async function askToDelete(versions: FlowVersion[]) {
  server.use(get('/flows/3/versions', page(versions)));
  const router = openPage('/flows/3?tab=versions');
  await userEvent.click(await screen.findByRole('button', { name: 'Actions for version 2' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete draft' }));
  return { router, dialog: within(await screen.findByRole('alertdialog')) };
}

it('deletes a draft, and stays with the flow', async () => {
  const deleted: string[] = [];
  server.use(
    http.delete(DRAFT, ({ request }) => {
      deleted.push(new URL(request.url).pathname);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { router, dialog } = await askToDelete([draft, flowVersion()]);
  expect(dialog.getByText(/Other versions stay as they are/)).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Delete draft' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  expect(deleted).toEqual(['/api/v1/flows/3/versions/8']);
  expect(router.state.location.pathname).toBe('/flows/3');
});

it('says that the whole flow goes with its only version, and leaves its page', async () => {
  server.use(http.delete(DRAFT, () => new HttpResponse(null, { status: 204 })));
  const { router, dialog } = await askToDelete([draft]);
  expect(dialog.getByText(/the whole flow is deleted with it/)).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Delete flow' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/flows'));
});

it('says when somebody else finalized the draft in the meantime', async () => {
  server.use(http.delete(DRAFT, () => problem(409, 'VERSION_NOT_DRAFT')));
  const { dialog } = await askToDelete([draft, flowVersion()]);
  await userEvent.click(dialog.getByRole('button', { name: 'Delete draft' }));
  expect(await dialog.findByText(/was finalized in the meantime/)).toBeInTheDocument();
});

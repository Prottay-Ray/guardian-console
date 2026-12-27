import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import type { FlowGraph } from '@/api/types';
import { updateStage } from '@/features/flow-graph';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession, flow, flowVersion } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();

/** Opens the question about finalizing a flow whose version 1 is the booking flow. */
async function finalize(graph: FlowGraph) {
  server.use(...background());
  server.use(
    get('/editor-sessions/:id', editorSession(graph)),
    get('/flows/:id', flow()),
    get(
      '/flows/:id/versions',
      page([flowVersion({ id: 8, version: 2, status: 'DRAFT' }), flowVersion()]),
    ),
    get('/flows/:id/versions/:versionId', { version: flowVersion(), graph: bookingFlow() }),
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    ),
  );
  openPage('/editor/session-1');
  await screen.findByRole('button', { name: 'No problems' });
  await userEvent.click(screen.getByRole('button', { name: 'Finalize' }));
  return within(await screen.findByRole('alertdialog'));
}

it('says that nothing has changed since the version before, and lets people go on', async () => {
  const dialog = await finalize(bookingFlow());
  expect(await dialog.findByText('Nothing has changed since version 1.')).toBeInTheDocument();
  expect(dialog.getByRole('button', { name: 'Finalize' })).toBeEnabled();
});

it('says that stages have only moved', async () => {
  const dialog = await finalize(
    updateStage(bookingFlow(), KEYS.create, (it) => ({ ...it, positionX: 999 })),
  );
  expect(await dialog.findByText(/stages have only moved on the canvas/)).toBeInTheDocument();
});

it('says nothing when something has changed', async () => {
  const dialog = await finalize(
    updateStage(bookingFlow(), KEYS.create, (it) => ({ ...it, name: 'Book' })),
  );
  // Long enough for the version before to arrive.
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(dialog.queryByText(/since version|Since version/)).not.toBeInTheDocument();
});

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { PublicationWarning } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { sharedRequest } from '@/test/health-records';
import { flow, flowVersion } from '@/test/records';
import { startMockServer } from '@/test/server';
import { effectOnUsers, sharedRequests } from './shared-requests';

const server = startMockServer();

async function open(...warnings: PublicationWarning[]) {
  server.use(...background());
  server.use(
    get('/flows/3', flow({ accessLevel: 'MANAGER' })),
    get('/flows/3/versions', page([flowVersion()])),
    get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
    get('/flows/3/environments/1/publication-check', { warnings }),
  );
  openPage('/flows/3?tab=environments');
  await userEvent.click(await screen.findByRole('button', { name: 'Publish to Development' }));
  const dialog = within(screen.getByRole('dialog'));
  await dialog.findAllByText(/already checks?/);
  return dialog;
}
const enforce = () => userEvent.click(screen.getByRole('radio', { name: /^Enforce/ }));

it('names the request, the other flow, what happens and whom to ask, and is loud in Enforce', async () => {
  const dialog = await open(sharedRequest());
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  expect(dialog.getByText(/“Gift cards” blocks whoever only goes through this flow/)).toBeVisible();
  await enforce();
  const alert = await dialog.findByRole('alert');
  expect(alert).toHaveTextContent(
    '“Gift cards” already checks a request of this flow in Development',
  );
  expect(alert).toHaveTextContent(/Initiate payment: POST \/\S+ payment-service/);
  expect(alert).toHaveTextContent('so users need a run of both');
  expect(alert).toHaveTextContent(
    'It is in the project Payments and runs in Enforce. Ask Asha Rao or Ben Ode about it.',
  );
  expect(within(alert).queryByRole('link')).not.toBeInTheDocument();
  // It can be meant, and nothing about it is broken.
  expect(dialog.getByRole('button', { name: 'Publish to Development' })).toBeEnabled();
  expect(dialog.getByText(/^Guardian will block requests that break this flow/)).toBeVisible();
  expect(dialog.queryByText(/would not work completely/)).not.toBeInTheDocument();
});

it('leads to a flow that the reader can open', async () => {
  const dialog = await open(sharedRequest({ visible: true, managers: [], projectId: 1 }));
  expect(dialog.getByRole('link', { name: 'Gift cards' })).toHaveAttribute('href', '/flows/7');
});

it('says that there is one, also when the reader may not know which', async () => {
  const dialog = await open(sharedRequest(null));
  expect(dialog.getByText(/^At least one other flow already checks a request/)).toBeVisible();
  expect(dialog.getByText(/Ask an administrator which flow it is/)).toBeVisible();
});

it('shows the first flows and only counts the others', async () => {
  const flows = [1, 2, 3, 4, 5].map((id) => sharedRequest({ id, name: `Flow ${id}` }));
  const dialog = await open(...flows);
  expect(
    dialog.getByText(
      '2 more flows already check requests of this flow in Development: Flow 4 and Flow 5',
    ),
  ).toBeVisible();
});

it('has one entry for each flow, and those that block first', () => {
  const quiet = { id: 8, enforcementMode: 'MONITOR' } as const;
  const groups = sharedRequests([
    sharedRequest(quiet),
    sharedRequest(),
    sharedRequest({}, { stageKey: KEYS.verify, stageName: 'Verify payment' }),
    { ...sharedRequest(null), code: 'SERVER_STORAGE_MISSING' },
  ]);
  expect(groups.map(({ other, stages }) => [other?.id, stages.length])).toEqual([
    [7, 2],
    [8, 1],
  ]);
});

it('never says that a flow blocks somebody while it only monitors', () => {
  const { otherFlow } = sharedRequest({ enforcementMode: 'MONITOR' });
  expect(effectOnUsers('ENFORCE', otherFlow)).toMatch(/^“Gift cards” blocks nobody, but this/);
  expect(effectOnUsers('MONITOR', otherFlow)).toMatch(/^Neither of them blocks anybody yet/);
});

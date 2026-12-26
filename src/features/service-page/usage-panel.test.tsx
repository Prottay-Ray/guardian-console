import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import type { ServiceUser, UsingFlow, UsingSetting } from '@/api/types';
import { background, get, openPage } from '@/test/app';
import { instanceProblem, onlyMonitors, serviceRollout } from '@/test/health-records';
import { flow, service, setting } from '@/test/records';
import { startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => {
  server.use(...background());
  server.use(get('/services/5', service()));
});

const using = (changes: Partial<UsingFlow> = {}): UsingFlow => ({
  id: 3,
  name: 'Booking checkout',
  visible: true,
  settings: [{ environmentId: 3, audienceIds: [], enforcementMode: 'ENFORCE' }],
  managers: [],
  ...changes,
});
const monitored = (id: number) =>
  using({
    id,
    name: `Quiet ${id}`,
    settings: [{ environmentId: 3, audienceIds: [], enforcementMode: 'MONITOR' }],
  });
const project = (changes: Partial<ServiceUser> = {}): ServiceUser => ({
  id: 1,
  name: 'Main',
  assigned: true,
  visible: true,
  flows: [],
  ...changes,
});

async function open(...projects: ServiceUser[]) {
  server.use(get('/services/5/usage', { projects }));
  openPage('/services/5');
  await screen.findByRole('heading', { name: 'Used by' });
  return within(screen.getByRole('main'));
}
const rowOf = async (name: RegExp) => within(await screen.findByRole('row', { name }));

it('names every flow and whom to ask, and only links to what can be opened', async () => {
  const used = await open(
    project({ flows: [using()] }),
    project({
      id: 2,
      name: 'Payments',
      visible: false,
      flows: [using({ id: 7, name: 'Pay', visible: false, managers: ['Asha Rao', 'Ben Ode'] })],
    }),
    project({
      id: 4,
      name: 'Old shop',
      assigned: false,
      visible: false,
      flows: [using({ id: 8, name: 'Sell', visible: false })],
    }),
    project({ id: 6, name: 'Unused' }),
  );
  const own = await rowOf(/Booking checkout/);
  expect(own.getByRole('link', { name: 'Booking checkout' })).toHaveAttribute('href', '/flows/3');
  expect(own.getByRole('link', { name: 'Main' })).toHaveAttribute('href', '/projects/1');
  expect(own.queryByText(/^Ask/)).not.toBeInTheDocument();
  const foreign = await rowOf(/Pay/);
  expect(foreign.queryByRole('link')).not.toBeInTheDocument();
  expect(foreign.getByText('Ask Asha Rao or Ben Ode')).toBeInTheDocument();
  expect(foreign.getByText('ID 7')).toBeInTheDocument();
  expect(foreign.getByText('Production')).toBeInTheDocument();
  expect(foreign.getByText('Enforce')).toBeInTheDocument();
  const old = await rowOf(/Sell/);
  expect(old.getByText('Ask an administrator')).toBeInTheDocument();
  expect(old.getByText('Does not have this service any more')).toBeInTheDocument();
  expect(used.getByRole('link', { name: 'Unused' })).toHaveAttribute('href', '/projects/6');
});

it('begins with the flows that can block real users, and says how to stop that at night', async () => {
  const inDevelopment: UsingSetting = {
    environmentId: 1,
    audienceIds: [],
    enforcementMode: 'ENFORCE',
  };
  const used = await open(
    project({
      flows: [monitored(20), using({ id: 21, name: 'Tried', settings: [inDevelopment] }), using()],
    }),
  );
  const names = (await used.findAllByRole('row')).slice(1).map((it) => it.textContent);
  expect(names[0]).toContain('Booking checkout');
  expect(names[1]).toContain('Tried');
  expect(names[2]).toContain('Quiet 20');
  expect(used.getByText('2 of 3 flows')).toBeInTheDocument();
  expect(used.getByText('guardian.monitored-flows')).toBeInTheDocument();
});

it('says that nothing is blocked while no flow is in Enforce', async () => {
  const used = await open(project({ flows: [monitored(20), monitored(21)] }));
  expect(await used.findByText(/^None of 2 flows is in Enforce/)).toBeInTheDocument();
  expect(used.queryByText('guardian.monitored-flows')).not.toBeInTheDocument();
});

it('folds what blocks nothing when there are many flows, and finds one by the ID of a log', async () => {
  const enforced = Array.from({ length: 12 }, (_, id) =>
    using({ id: 30 + id, name: `Hard ${id}` }),
  );
  const quiet = Array.from({ length: 8 }, (_, id) => monitored(50 + id));
  const used = await open(project({ flows: [...quiet, ...enforced] }));
  expect(await used.findAllByRole('row')).toHaveLength(13);
  await userEvent.click(used.getByRole('button', { name: 'Show 8 more flows not in Enforce' }));
  expect(used.getAllByRole('row')).toHaveLength(21);
  await userEvent.click(used.getByRole('button', { name: 'Show fewer flows' }));
  const filter = used.getByRole('searchbox', { name: 'Filter by flow, ID or project' });
  await userEvent.type(filter, '53');
  expect(used.getAllByRole('row')).toHaveLength(2);
  expect(used.getByText('Quiet 53')).toBeInTheDocument();
  await userEvent.type(filter, 'x');
  expect(used.getByText('No flow matches')).toBeInTheDocument();
});

const running = (items: ReturnType<typeof serviceRollout>[]) =>
  server.use(
    get(
      '/flows/3',
      flow({ settings: [setting({ environmentId: 3, enforcementMode: 'ENFORCE' })] }),
    ),
    get('/flows/3/environments/3/rollout', { items, stages: [] }),
  );

it('tells what does not work in this service, and not in another one', async () => {
  running([
    serviceRollout({ problems: [instanceProblem()] }),
    serviceRollout({
      serviceId: 6,
      serviceName: 'payment-service',
      problems: [instanceProblem({ stageKey: 'x', stageName: 'Capture' })],
    }),
  ]);
  const used = await open(project({ flows: [using()] }));
  expect(
    await used.findByText('Version 1 does not work completely in Production'),
  ).toBeInTheDocument();
  expect(used.getByText('Initiate payment')).toBeInTheDocument();
  expect(used.queryByText('Capture')).not.toBeInTheDocument();
});

it('says that this service only monitors a flow in Enforce', async () => {
  running([serviceRollout({ problems: [onlyMonitors()] })]);
  const used = await open(project({ flows: [using()] }));
  expect(await used.findByText(/^This service only monitors it/)).toBeInTheDocument();
  expect(used.queryByRole('alert')).not.toBeInTheDocument();
});

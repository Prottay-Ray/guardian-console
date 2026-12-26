import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ServiceRollout } from '@/api/types';
import { get } from '@/test/app';
import { serviceRollout, setting } from '@/test/records';
import { startMockServer } from '@/test/server';
import { RolloutState } from './rollout-state';

const server = startMockServer();
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const answer = (...items: ServiceRollout[]) =>
  server.use(get('/flows/3/environments/1/rollout', { items }));

function show(changes = setting()) {
  // It links to services, which needs a router.
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <RolloutState flowId={3} setting={changes} />,
    }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

const payment = { serviceId: 6, serviceName: 'payment-service' };

it('names who is late, and asks again until everybody has it', async () => {
  answer(serviceRollout(), serviceRollout({ ...payment, updatedInstances: 1 }));
  show();
  expect(
    await screen.findByText('Received by 3 of 4 connected instances. Waiting for payment-service.'),
  ).toBeInTheDocument();
  answer(serviceRollout(), serviceRollout(payment));
  act(() => {
    vi.advanceTimersByTime(5000);
  });
  expect(await screen.findByText('Received by all 4 connected instances')).toBeInTheDocument();
});

it('says when a service of a running version is not there at all', async () => {
  answer(
    serviceRollout({ connectedInstances: 1, updatedInstances: 1 }),
    serviceRollout({ ...payment, connectedInstances: 0, updatedInstances: 0 }),
    // Of another setting in the same environment.
    serviceRollout({ settingId: 12, updatedInstances: 0 }),
  );
  show();
  expect(await screen.findByText('Received by the connected instance')).toBeInTheDocument();
  const warning = screen.getByText(/^No connected instance of/);
  expect(warning).toHaveTextContent('No connected instance of payment-service uses this');
  expect(screen.getByRole('link', { name: 'payment-service' })).toHaveAttribute(
    'href',
    '/services/6',
  );
  expect(screen.queryByText(/Waiting for/)).not.toBeInTheDocument();
});

it('also follows a setting that was switched off', async () => {
  answer(
    serviceRollout({ updatedInstances: 0 }),
    serviceRollout({ ...payment, connectedInstances: 0, updatedInstances: 0 }),
  );
  show(setting({ enabled: false }));
  expect(await screen.findByText(/^Received by 0 of 2/)).toBeInTheDocument();
  expect(screen.queryByText(/payment-service/)).not.toBeInTheDocument();
});

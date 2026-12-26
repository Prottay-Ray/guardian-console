import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceRollout, StageActivity } from '@/api/types';
import { get } from '@/test/app';
import { KEYS } from '@/test/booking-flow';
import { instanceProblem, serviceRollout, stageActivity } from '@/test/health-records';
import { setting } from '@/test/records';
import { startMockServer } from '@/test/server';
import { healthOf, healthSummary, problemTextOf } from './health';
import { HealthState, SettingProblems } from './health-state';

const server = startMockServer();
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const answer = (items: ServiceRollout[], stages: StageActivity[] = []) =>
  server.use(get('/flows/3/environments/1/rollout', { items, stages }));

function show(changes = setting()) {
  // It links to services, which needs a router.
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <>
          <SettingProblems flowId={3} setting={changes} title="It does not work" />
          <HealthState flowId={3} setting={changes} />
        </>
      ),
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

describe('whether a setting does what it promises', () => {
  it('names who is late, and asks again until everybody has it', async () => {
    answer([serviceRollout(), serviceRollout({ ...payment, updatedInstances: 1 })]);
    show();
    expect(
      await screen.findByText(
        'Received by 3 of 4 connected instances. Waiting for payment-service.',
      ),
    ).toBeInTheDocument();
    answer([serviceRollout(), serviceRollout(payment)]);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(await screen.findByText('Received by all 4 connected instances')).toBeInTheDocument();
  });

  it('says when a service of a running version is not there at all', async () => {
    answer([
      serviceRollout({ connectedInstances: 1, updatedInstances: 1 }),
      serviceRollout({ ...payment, connectedInstances: 0, updatedInstances: 0 }),
      // Of another setting in the same environment.
      serviceRollout({ settingId: 12, updatedInstances: 0 }),
    ]);
    show();
    expect(await screen.findByText('Received by the connected instance')).toBeInTheDocument();
    expect(screen.getByText(/^No instance of/)).toHaveTextContent(
      'No instance of payment-service is connected, so nothing is checked there',
    );
    expect(screen.getByRole('link', { name: 'payment-service' })).toHaveAttribute(
      'href',
      '/services/6',
    );
    expect(screen.queryByText(/Waiting for/)).not.toBeInTheDocument();
  });

  it('only follows how far it has arrived when it was switched off', async () => {
    answer(
      [
        serviceRollout({ updatedInstances: 0, problems: [instanceProblem()] }),
        serviceRollout({ ...payment, connectedInstances: 0, updatedInstances: 0 }),
      ],
      [stageActivity({ lastRequestAt: null })],
    );
    show(setting({ enabled: false }));
    expect(await screen.findByText(/^Received by 0 of 2/)).toBeInTheDocument();
    expect(screen.queryByText(/payment-service|No request|does not work/)).not.toBeInTheDocument();
  });

  it('names the stage that protects nothing, in how many instances, and what to do', async () => {
    answer([serviceRollout({ problems: [instanceProblem()] })]);
    show(setting({ enforcementMode: 'ENFORCE' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Initiate payment 1 of 2 instances');
    expect(alert).toHaveTextContent('fit nothing that booking-service handles');
    expect(alert).toHaveTextContent('Look for a mistake in the method and the path');
  });

  it('tells one cause once, with every stage that it stops', async () => {
    const missing = { code: 'SERVER_STORAGE_MISSING' };
    answer([
      serviceRollout({
        problems: [
          instanceProblem(missing),
          instanceProblem({ ...missing, stageKey: KEYS.verify, stageName: 'Verify payment' }),
          instanceProblem(),
        ],
      }),
    ]);
    show();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Initiate payment and Verify payment 1 of 2 instances');
    expect(within(alert).getAllByRole('listitem')).toHaveLength(2);
  });

  it('claims nothing about instances that do not report', async () => {
    answer([serviceRollout({ reportingInstances: 1 })]);
    show();
    expect(
      await screen.findByText(
        'Nothing is known about 1 of 2 instances of booking-service, which has not reported whether the flow works',
      ),
    ).toBeInTheDocument();
  });

  it('tells a stage without a request from one that had some', async () => {
    const idle = stageActivity({
      stageKey: KEYS.initiate,
      stageName: 'Initiate payment',
      lastRequestAt: null,
    });
    answer([serviceRollout()], [stageActivity(), idle]);
    show();
    expect(await screen.findByText('No request yet at Initiate payment')).toBeInTheDocument();
    answer(
      [serviceRollout()],
      [stageActivity(), { ...idle, lastRequestAt: '2026-01-02T00:00:00Z' }],
    );
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(await screen.findByText(/^Every stage has had requests, the last one/)).toBeVisible();
  });
});

describe('what is known about a setting', () => {
  const health = (items: ServiceRollout[], stages: StageActivity[] = []) =>
    healthOf(setting(), { items, stages });

  it.each([
    ['a problem', serviceRollout({ problems: [instanceProblem()] })],
    ['nobody connected', serviceRollout({ connectedInstances: 0, updatedInstances: 0 })],
    ['an instance that does not report', serviceRollout({ reportingInstances: 1 })],
    ['an instance that is late', serviceRollout({ updatedInstances: 1 })],
  ])('is not working with %s', (_, service) => {
    expect(health([serviceRollout(payment), service]).isWorking).toBe(false);
    expect(health([serviceRollout(payment), serviceRollout()]).isWorking).toBe(true);
  });

  it('is not working without any service', () => {
    expect(health([]).isWorking).toBe(false);
  });

  it('says what is most urgent, and nothing when all is well', () => {
    const idle = stageActivity({ lastRequestAt: null });
    const broken = serviceRollout({ problems: [instanceProblem()] });
    const away = serviceRollout({ ...payment, connectedInstances: 0, updatedInstances: 0 });
    expect(healthSummary(health([broken, away], [idle]))).toEqual({
      text: 'Initiate payment does not work',
      tone: 'danger',
    });
    expect(healthSummary(health([serviceRollout(), away], [idle]))?.text).toBe(
      'payment-service not connected',
    );
    expect(healthSummary(health([serviceRollout()], [idle]))?.text).toBe('No request yet');
    expect(healthSummary(health([serviceRollout()], [stageActivity()]))).toBeNull();
  });
});

describe('the text of a problem', () => {
  const text = (code: string, stageKey: string | null, mode: 'ENFORCE' | 'MONITOR' = 'ENFORCE') =>
    problemTextOf(
      { ...instanceProblem({ code, stageKey, instances: 2 }), service: serviceRollout() },
      mode,
    );

  it('names the property only for storage that is missing, and 503 as a fact only in Enforce', () => {
    const { what, toDo, instances } = text('SERVER_STORAGE_MISSING', KEYS.initiate);
    expect(what).toContain('Requests are answered with 503');
    expect(toDo).toContain('guardian.redis.url');
    expect(instances).toBe('All 2 instances');
    expect(text('SERVER_STORAGE_MISSING', KEYS.initiate, 'MONITOR').what).toContain('With Enforce');
  });

  it('is about the service when the whole version cannot be used', () => {
    expect(text('RULE_UNKNOWN', null)).toMatchObject({
      subject: 'booking-service',
      toDo: 'Update the Guardian SDK in booking-service.',
    });
    expect(text('EXPRESSION_INVALID', null).what).toContain('New runs use the version before it');
  });

  it('has words for what only a newer SDK knows', () => {
    expect(text('SOMETHING_NEW', KEYS.initiate).what).toBe(
      'Something does not work here: Something new.',
    );
    expect(text('SOMETHING_NEW', null).what).toContain('It cannot use this version');
  });
});

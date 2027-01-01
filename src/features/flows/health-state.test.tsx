import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceRollout, SettingRollout, StageActivity } from '@/api/types';
import { TooltipProvider } from '@/components/ui/tooltip';
import { get } from '@/test/app';
import { KEYS } from '@/test/booking-flow';
import {
  instanceProblem,
  onlyMonitors,
  readiness,
  serviceRollout,
  settingRollout,
  stageActivity,
} from '@/test/health-records';
import { formatDateTime } from '@/lib/date-time';
import { setting } from '@/test/records';
import { versionStart, waits } from '@/test/start-records';
import { startMockServer } from '@/test/server';
import { FIRST_REQUEST_DELAY, healthOf, type HealthProblem } from './health';
import { problemTextOf } from './health-problem-text';
import { SettingProblems } from './health-problems';
import { HealthState } from './health-state';

const server = startMockServer();
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const answer = (
  items: ServiceRollout[],
  stages: StageActivity[] = [],
  settings: SettingRollout[] = [],
) => server.use(get('/flows/3/environments/1/rollout', { items, stages, settings }));

function show(changes = setting()) {
  // It links to services, which needs a router.
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <>
          <SettingProblems flowId={3} setting={changes} />
          <HealthState flowId={3} setting={changes} />
        </>
      ),
    }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <RouterProvider router={router as never} />
      </TooltipProvider>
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
        /Received by 3 of 4 connected instances, not yet everywhere by payment-service\. Usually all have it in less than a minute\.$/,
      ),
    ).toBeInTheDocument();
    answer([serviceRollout(), serviceRollout(payment)]);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(await screen.findByText(/Received by all 4 connected instances\.$/)).toBeInTheDocument();
  });

  it('says when a service of a running version is not there at all', async () => {
    answer([
      serviceRollout({ connectedInstances: 1, updatedInstances: 1 }),
      serviceRollout({ ...payment, connectedInstances: 0, updatedInstances: 0 }),
      // Of another setting in the same environment.
      serviceRollout({ settingId: 12, updatedInstances: 0 }),
    ]);
    show();
    expect(await screen.findByText(/Received by the connected instance\.$/)).toBeInTheDocument();
    expect(screen.getByText(/^No instance of/)).toHaveTextContent(
      'No instance of payment-service is connected, so nothing is checked there',
    );
    expect(screen.getByRole('link', { name: 'payment-service' })).toHaveAttribute(
      'href',
      '/services/6',
    );
    expect(screen.queryByText(/not yet everywhere/)).not.toBeInTheDocument();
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

  it('says that switching off did not reach a service that cannot read the setting', async () => {
    const unreadable = { code: 'SETTING_UNREADABLE', stageKey: null, stageName: null };
    answer([
      serviceRollout({ problems: [instanceProblem({ ...unreadable, usesOlderVersion: true })] }),
      serviceRollout({ ...payment, problems: [instanceProblem()] }),
    ]);
    show(setting({ enabled: false }));
    expect(
      await screen.findByText('Changes of the setting do not reach every service'),
    ).toBeInTheDocument();
    expect(screen.getByText(/not even Monitor or switching the flow off/)).toBeInTheDocument();
    // It has nothing to do where the flow is off.
    expect(screen.queryByText(/payment-service/)).not.toBeInTheDocument();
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

  it('is loudest where requests are answered with 503 now', async () => {
    const unusable = { code: 'RULE_UNKNOWN', stageKey: null, stageName: null };
    answer([
      serviceRollout({ problems: [instanceProblem({ ...unusable, usesOlderVersion: false })] }),
      serviceRollout({
        ...payment,
        problems: [instanceProblem({ ...unusable, usesOlderVersion: true })],
      }),
    ]);
    show(setting({ enforcementMode: 'ENFORCE' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Users are blocked now. Version 1 does not work completely');
    expect(alert).toHaveTextContent('Set the flow to Monitor now');
    // The other service goes on, so users notice nothing.
    expect(alert).not.toHaveTextContent('payment-service');
    expect(screen.getByText('Version 1 is not used by every service yet')).toBeInTheDocument();
  });

  it('says nothing alarming about a version that waits, because nobody uses it', async () => {
    const storage = instanceProblem({ code: 'SERVER_STORAGE_MISSING' });
    const older = { code: 'RULE_UNKNOWN', stageKey: null, stageName: null, usesOlderVersion: true };
    answer(
      [serviceRollout({ problems: [storage, instanceProblem(older)] })],
      [stageActivity({ lastRequestAt: null })],
    );
    show(setting({ enforcementMode: 'ENFORCE', start: waits() }));
    expect(await screen.findByText('Version 1 would not work completely')).toBeInTheDocument();
    expect(screen.getAllByText(/waits until that has changed, so users notice/)).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/503|blocked|No request|older one/)).not.toBeInTheDocument();
  });

  it('leaves out what is told with the version that waits', async () => {
    const problems = [instanceProblem({ code: 'SERVER_STORAGE_MISSING' }), instanceProblem()];
    const missing = [{ reason: 'SERVER_STORAGE_MISSING', instances: 1, instanceIds: [] }];
    answer(
      [serviceRollout({ problems })],
      [],
      [settingRollout({ services: [readiness({ missing })] })],
    );
    show(setting({ start: waits() }));
    expect(await screen.findByText(/fit nothing that booking-service handles/)).toBeVisible();
    expect(screen.queryByText(/Server-side storage/)).not.toBeInTheDocument();
  });

  it('says when a version started, and that the instances change to it one by one', async () => {
    const startedAt = '2026-03-01T10:00:00Z';
    const services = [readiness({ readyInstances: 2, missing: [] })];
    answer([serviceRollout({ updatedInstances: 1 })], [], [settingRollout({ services })]);
    show(setting({ start: versionStart({ startedAt }) }));
    expect(
      await screen.findByText(
        /All connected instances have it and change to it one by one, 1 of 2 so far\.$/,
      ),
    ).toHaveTextContent(`Started ${formatDateTime(startedAt)}`);
  });

  it('says without an alarm that a service only monitors an enforced flow', async () => {
    answer([serviceRollout(), serviceRollout({ ...payment, problems: [onlyMonitors()] })]);
    show(setting({ enforcementMode: 'ENFORCE' }));
    expect(
      await screen.findByText('payment-service only monitors this flow, by its own configuration'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Its requests are not blocked/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/does not work|cannot use/)).not.toBeInTheDocument();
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
    expect(
      await screen.findByText(
        `No request yet at the stage Initiate payment. ${FIRST_REQUEST_DELAY}`,
      ),
    ).toBeInTheDocument();
    answer(
      [serviceRollout()],
      [stageActivity(), { ...idle, lastRequestAt: '2026-01-02T00:00:00Z' }],
    );
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(await screen.findByText(/^Every stage has had requests, the last one/)).toBeVisible();
  });
});

describe('what is known about a setting', () => {
  const health = (items: ServiceRollout[], stages: StageActivity[] = []) =>
    healthOf(setting(), { items, stages });

  it.each([
    ['a problem', serviceRollout({ problems: [instanceProblem()] })],
    ['a service that only monitors it', serviceRollout({ problems: [onlyMonitors()] })],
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

  it('is not working before each stage had a request, because many applications cannot say that they have no handler', () => {
    const idle = stageActivity({ stageKey: KEYS.initiate, lastRequestAt: null });
    expect(health([serviceRollout()], [stageActivity(), idle]).isWorking).toBe(false);
    expect(health([serviceRollout()], [stageActivity()]).isWorking).toBe(true);
  });
});

describe('the text of a problem', () => {
  const text = (
    code: string,
    stageKey: string | null,
    mode: 'ENFORCE' | 'MONITOR' = 'ENFORCE',
    { service = serviceRollout(), ...changes }: Partial<HealthProblem> = {},
  ) =>
    problemTextOf(
      { ...instanceProblem({ code, stageKey, instances: 2, ...changes }), service },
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
      toDo: 'Update the Guardian SDK in booking-service. Set the flow to Monitor until then.',
    });
    expect(text('EXPRESSION_INVALID', null).toDo).toContain('The log of booking-service says why');
  });

  it.each([
    ['ENFORCE', true, /go on with an older one, so the change has no effect there yet\.$/],
    ['ENFORCE', false, /so requests to its stages are answered with 503\.$/],
    ['ENFORCE', null, /is not known .* Without one, requests .* are answered with 503\.$/],
    ['MONITOR', false, /so nothing is checked there\. With Enforce, .* 503\.$/],
    ['MONITOR', null, /is not known .* Without one, nothing is checked there\.$/],
  ] as const)('says what a version that cannot be used means: %s, %s', (mode, older, what) => {
    const { what: said, toDo } = text('RULE_UNKNOWN', null, mode, { usesOlderVersion: older });
    expect(said).toMatch(what);
    expect(toDo.includes('to Monitor')).toBe(mode === 'ENFORCE' && older !== true);
  });

  it('never says that a setting blocks requests which the service cannot read', () => {
    const last = text('SETTING_UNREADABLE', null, 'ENFORCE', { usesOlderVersion: true });
    expect(last.what).toContain('goes on with the last one that it could read');
    expect(last.toDo).toMatch(/^Update the Guardian SDK in booking-service.*monitored-flows/);
    const none = text('SETTING_UNREADABLE', null, 'ENFORCE', { instances: 1 });
    expect(none.what).toContain('so the flow checks nothing there and requests pass');
    expect(none.toDo).toBe('Update the Guardian SDK in booking-service.');
  });

  it('never says that a service blocks requests which only monitors the flow', () => {
    const service = serviceRollout({ problems: [onlyMonitors()] });
    const { what } = text('SERVER_STORAGE_MISSING', KEYS.initiate, 'ENFORCE', { service });
    expect(what).toContain('With Enforce, requests would be');
    // One of the two instances still blocks.
    const partly = serviceRollout({ problems: [onlyMonitors({ instances: 1 })] });
    expect(
      text('SERVER_STORAGE_MISSING', KEYS.initiate, 'ENFORCE', { service: partly }).what,
    ).toContain('Requests are answered');
  });

  it('has words for what only a newer SDK knows', () => {
    expect(text('SOMETHING_NEW', KEYS.initiate).what).toBe(
      'Something does not work here: Something new.',
    );
    expect(text('SOMETHING_NEW', null).what).toContain('It cannot use this version');
  });
});

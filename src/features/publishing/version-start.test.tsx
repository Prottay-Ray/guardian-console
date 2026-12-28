import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flow, FlowSetting, SettingRollout } from '@/api/types';
import { Toaster } from '@/components/ui/toaster';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import { readiness, serviceRollout, settingRollout } from '@/test/health-records';
import { flow, flowVersion, publicationState, setting } from '@/test/records';
import { versionStart, waits } from '@/test/start-records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const first = { versionId: 7, version: 1, enforcementMode: 'MONITOR' } as const;
const second = { versionId: 8, version: 2, enforcementMode: 'ENFORCE' } as const;
/** In Production, over version 1 in Monitor. */
const waiting = setting({ ...second, environmentId: 3, revision: 4, start: waits(first) });
const late = setting({ ...waiting, start: waits(first, { late: true }) });
const cancelRestores = publicationState(first);

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/flows/3/versions', page([flowVersion({ id: 8, version: 2 }), flowVersion()])),
    get('/flows/3/versions/:id', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
  );
});

function answer(rollout: Partial<SettingRollout> = {}, items = [serviceRollout()]) {
  const settings = [settingRollout({ start: waiting.start, cancelRestores, ...rollout })];
  server.use(get('/flows/3/environments/3/rollout', { items, stages: [], settings }));
}

function show(shown: FlowSetting, changes: Partial<Flow> = {}, tab = 'environments') {
  server.use(get('/flows/3', flow({ accessLevel: 'MANAGER', settings: [shown], ...changes })));
  openPage(`/flows/3?tab=${tab}`);
  render(<Toaster />);
}

const headline = () => screen.findByText(/^(still )?waits.+/);
const button = (name: string) => screen.findByRole('button', { name });

describe('a version that waits', () => {
  it('says calmly who is ready, what runs meanwhile and that it starts by itself', async () => {
    answer();
    show(waiting);
    expect(await headline()).toHaveTextContent('Version 2 waits: 1 of 2 instances are ready');
    expect(screen.getByText(/It starts by itself in Enforce/)).toHaveTextContent(
      'It starts by itself in Enforce as soon as all instances are ready, usually within 30 seconds. Until then, new runs use version 1 in Monitor.',
    );
    expect(screen.queryByRole('button', { name: /anyway|Cancel/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The table shows what applies now before what comes.
    expect(
      screen.getByRole('row', { name: /Version 1 Version 2 ?waits Monitor Enforce/ }),
    ).toBeVisible();
  });

  it('says that a first version leaves the flow off until it starts', async () => {
    answer({ services: [readiness({ connectedInstances: 1, readyInstances: 0 })] });
    show(setting({ ...waiting, start: waits() }), {}, 'overview');
    expect(await screen.findByText(/^waits for the connected instance/)).toBeInTheDocument();
    expect(screen.getByText(/Until then, the flow does not run/)).toBeInTheDocument();
    expect(screen.getByText('Does not run yet')).toBeInTheDocument();
    expect(await screen.findByText(/which waits to start in Production/)).toBeInTheDocument();
  });

  it('names what applies to each audience when they differ', async () => {
    answer();
    const newRuns = [
      { ...first, audienceIds: ['team-a'] },
      { audienceIds: ['team-b'], versionId: null, version: null, enforcementMode: null },
    ];
    show(setting({ ...waiting, start: waits(null, { newRuns }) }));
    expect(
      await screen.findByText(
        /new runs use version 1 in Monitor \(team-a\) and no version \(team-b\)\./,
      ),
    ).toBeInTheDocument();
  });

  it('becomes one that the instances switch to and then use, without a reload', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      answer();
      show(waiting);
      // Only now it is known when to ask again.
      expect(await screen.findByText(/1 of 2 instances are ready/)).toBeInTheDocument();
      const start = versionStart({ startedAt: '2026-01-01T00:00:09Z' });
      const services = [readiness({ readyInstances: 2, missing: [] })];
      answer({ start, services }, [serviceRollout({ updatedInstances: 1 })]);
      // Once can be too early, while the first answers still arrive.
      await act(() => vi.advanceTimersByTimeAsync(5000));
      await act(() => vi.advanceTimersByTimeAsync(5000));
      const switching = await screen.findByText(/^has started: 1 of 2 instances use it so far/);
      expect(switching.closest('[role=status]')).not.toBeNull();
      expect(screen.getByText(/the others go on as before/)).toBeInTheDocument();
      expect(screen.queryByText(/New runs use it/)).not.toBeInTheDocument();
      answer({ start, services });
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(await screen.findByText(/^is in use by all 2 connected instances/)).toBeVisible();
      expect(screen.getByText(/It started at .* New runs use it in Enforce/)).toBeInTheDocument();
      expect(
        screen.getByRole('row', { name: /Whole environment .* Version 2 Enforce/ }),
      ).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('is no news to somebody who opens the page later', async () => {
    answer({ start: versionStart() });
    show(setting({ ...waiting, start: versionStart() }));
    expect(await screen.findByText(/^Started /)).toBeInTheDocument();
    expect(screen.queryByText(/^is in use/)).not.toBeInTheDocument();
  });

  it('is news for as long as instances switch to one that has just started', async () => {
    const start = versionStart({ startedAt: new Date().toISOString() });
    answer({ start }, [serviceRollout({ connectedInstances: 1, updatedInstances: 0 })]);
    show(setting({ ...waiting, start }));
    expect(await screen.findByText(/the connected instance now switches to it/)).toBeVisible();
  });

  it('is only changed when somebody chose another mode after its start', async () => {
    const start = versionStart({ startedAt: new Date(Date.now() - 60_000).toISOString() });
    answer({ start }, [serviceRollout({ connectedInstances: 1, updatedInstances: 0 })]);
    show(setting({ ...waiting, start, modifiedAt: new Date().toISOString() }));
    expect(
      await screen.findByText(/^is changed, and the connected instance now switches to it/),
    ).toBeVisible();
  });

  it('says what to do when an instance does not switch for a long time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const start = versionStart({ startedAt: new Date().toISOString() });
      answer({ start }, [serviceRollout({ updatedInstances: 1 })]);
      show(setting({ ...waiting, start }));
      expect(await screen.findByText(/^has started: 1 of 2/)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(95_000));
      expect(await screen.findByText(/longer than usual at booking-service/)).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('promises no start while the flow is archived, and says when it goes on', async () => {
    answer({}, [serviceRollout({ updatedInstances: 0 })]);
    show(setting({ ...waiting, enabled: false }), { status: 'ARCHIVED' }, 'overview');
    expect(await screen.findByText('Switched off')).toBeInTheDocument();
    expect(await screen.findByText(/^Version \d has not started here yet\./)).toHaveTextContent(
      /It goes on waiting once somebody restores the flow\.$/,
    );
    expect(screen.queryByText(/waits|starts by itself|Received by/)).not.toBeInTheDocument();
  });

  it('says that a flow which is off checks nothing even after the start', async () => {
    answer({}, [serviceRollout({ updatedInstances: 0 })]);
    show(setting({ ...waiting, enabled: false }), {}, 'overview');
    expect(
      await screen.findByText(/has not started here yet\. It starts by itself/),
    ).toHaveTextContent(/checks nothing while the flow is off here\.$/);
    expect(screen.queryByText(/Received by/)).not.toBeInTheDocument();
  });

  it('says at once when an instance cannot use it, with what to do', async () => {
    const missing = [
      { reason: 'RULE_UNKNOWN', instances: 1, instanceIds: ['booking-9c'] },
      { reason: 'NOT_CONFIRMED', instances: 1, instanceIds: [] },
    ];
    answer({ services: [readiness({ connectedInstances: 3, missing })] });
    show(waiting);
    expect(await screen.findByText(/too old for it/)).toHaveTextContent(
      'Update the Guardian SDK in booking-service.',
    );
    expect(screen.getByText('booking-9c')).toBeInTheDocument();
    expect(await button('Cancel version 2')).toBeInTheDocument();
    // This one only needs a moment.
    expect(screen.queryByText(/not have the version/)).not.toBeInTheDocument();
  });

  it('has neither numbers nor buttons while Guardian listens after an outage', async () => {
    answer({
      instancesKnown: false,
      services: [readiness(), readiness({ serviceId: 9, serviceName: 'payments' })],
    });
    show(waiting);
    expect(await screen.findByText(/listens for up to 90 seconds/)).toBeInTheDocument();
    expect(screen.queryByText(/of 2/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start anyway' })).not.toBeInTheDocument();
  });

  it('says so when Guardian does not answer, instead of showing what may be outdated', async () => {
    server.use(
      http.get(api('/flows/3/environments/3/rollout'), () =>
        problem(503, 'DEPENDENCY_UNAVAILABLE'),
      ),
    );
    show(late);
    expect(
      await screen.findByText(/Guardian does not answer right now/, undefined, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(await headline()).toHaveTextContent('still waits until all instances are ready');
    expect(screen.queryByRole('button', { name: 'Start anyway' })).not.toBeInTheDocument();
  });

  it('says that nobody waits for an instance that went away', async () => {
    answer({ services: [readiness({ lostInstances: 1 })] });
    show(waiting);
    expect(await screen.findByText(/no longer connected/)).toHaveTextContent(
      '1 instance of booking-service is no longer connected, so version 2 does not wait for it. If it was stopped, all is well. If it still runs, its users stay on what ran before.',
    );
  });
});

describe('a version that is late', () => {
  beforeEach(() => answer({ start: late.start }));

  it('names who is missing, why, and what each way out means for users', async () => {
    show(late);
    expect(await headline()).toHaveTextContent('Version 2 still waits: 1 of 2 instances are ready');
    expect(screen.getByText(/still does not have the version/)).toHaveTextContent(
      'look for errors of Guardian in the log of booking-service',
    );
    expect(screen.getByText('1 of 2 instances not ready')).toBeInTheDocument();
    expect(await button('Start anyway')).toHaveAccessibleDescription(
      'New runs use version 2 at once. Users who reach an instance that does not have it can get an error, until that instance has it.',
    );
    expect(await button('Cancel version 2')).toHaveAccessibleDescription(
      'Version 2 does not start. New runs go on with version 1 in Monitor, so users notice nothing.',
    );
  });

  it('starts anyway after a question', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(api('/flows/3/environments/3/settings/11/start'), async ({ request }) => {
        sent.push(await request.json());
        const started = setting({
          ...late,
          start: versionStart({ waitingSince: late.start.waitingSince }),
        });
        answer({ start: started.start });
        const updated = flow({ accessLevel: 'MANAGER', settings: [started] });
        server.use(get('/flows/3', updated));
        return HttpResponse.json(updated);
      }),
    );
    show(late);
    await userEvent.click(await button('Start anyway'));
    const dialog = within(
      screen.getByRole('alertdialog', { name: 'Start version 2 in Production anyway?' }),
    );
    expect(dialog.getByRole('button', { name: 'Keep waiting' })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Start anyway' }));
    expect(await screen.findByText(/^is in use by all 2/)).toBeInTheDocument();
    expect(sent).toEqual([{ revision: 4 }]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('is cancelled with a comment for the history', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(api('/flows/3/environments/3/settings/11/cancel'), async ({ request }) => {
        sent.push(await request.json());
        const back = flow({ settings: [setting({ environmentId: 3, revision: 5 })] });
        answer({ start: versionStart(), cancelRestores: null });
        server.use(get('/flows/3', back));
        return HttpResponse.json(back);
      }),
    );
    show(late);
    await userEvent.click(await button('Cancel version 2'));
    const dialog = within(screen.getByRole('alertdialog'));
    await userEvent.type(dialog.getByRole('textbox'), 'Not yet');
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel version 2' }));
    expect(await screen.findByText('Version 2 is cancelled in Production')).toBeInTheDocument();
    expect(sent).toEqual([{ revision: 4, comment: 'Not yet' }]);
    expect(screen.queryByText(/still waits/)).not.toBeInTheDocument();
  });

  it('says so when the version was faster than the cancelling', async () => {
    server.use(
      http.post(api('/flows/3/environments/3/settings/11/cancel'), () =>
        problem(409, 'ALREADY_STARTED'),
      ),
    );
    show(late);
    await userEvent.click(await button('Cancel version 2'));
    const dialog = within(screen.getByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel version 2' }));
    expect(await screen.findByText(/has just started, so it cannot be cancelled/)).toBeVisible();
  });

  it('shows the current state when someone else was faster', async () => {
    server.use(
      http.post(api('/flows/3/environments/3/settings/11/start'), () => problem(409, 'STALE_EDIT')),
    );
    show(late);
    await userEvent.click(await button('Start anyway'));
    const dialog = within(screen.getByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Start anyway' }));
    expect(await dialog.findByText(/Someone else changed this setting/)).toBeInTheDocument();
  });

  it.each(['VIEWER', 'EDITOR'] as const)('tells a %s who can do something', async (accessLevel) => {
    show(late, { accessLevel });
    expect(
      await screen.findByText(
        'Only managers of this flow can start it anyway or cancel it in Production.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /anyway|Cancel/ })).not.toBeInTheDocument();
  });
});

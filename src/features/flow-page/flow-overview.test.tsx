import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Flow, FlowVersion } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import {
  instanceProblem,
  onlyMonitors,
  serviceRollout,
  stageActivity,
} from '@/test/health-records';
import { flow, flowVersion, setting } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
beforeEach(() => server.use(...background()));

const PRODUCTION = 3;

function show(versions: FlowVersion[], changes: Partial<Flow> = {}) {
  server.use(
    get('/flows/3', flow(changes)),
    get('/flows/3/versions', page(versions)),
    ...versions.map((version) =>
      get(`/flows/3/versions/${version.id}`, { version, graph: bookingFlow() }),
    ),
  );
  openPage('/flows/3');
}

/** Newest first, with an ID that is the number of the version. */
const finalized = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    flowVersion({ id: count - index, version: count - index }),
  );

const section = async (name: string) => within(await screen.findByRole('region', { name }));
const shownVersion = async () =>
  (await screen.findByText(/, (as it runs|which does not run)/)).textContent;

describe('the first view of a flow', () => {
  it('shows a new flow with its only draft', async () => {
    show([flowVersion({ status: 'DRAFT' })]);
    expect(await shownVersion()).toBe('Version 1, which does not run anywhere');
    const where = await section('Where it runs');
    expect(where.getAllByText('Does not run here')).toHaveLength(3);
    const next = await section('What comes next');
    expect(next.getByText(/This draft can change until it is finalized/)).toBeInTheDocument();
    expect(next.queryByRole('link')).not.toBeInTheDocument();
  });

  const inProduction = setting({
    id: 13,
    environmentId: PRODUCTION,
    versionId: 1,
    enforcementMode: 'ENFORCE',
  });
  const everyStage = Object.values(KEYS).map((stageKey) =>
    stageActivity({ settingId: 13, stageKey, stageName: stageKey }),
  );

  it('never says that Guardian blocks requests while a stage does not work', async () => {
    show(finalized(1), { settings: [inProduction] });
    server.use(
      get('/flows/3/environments/3/rollout', {
        settings: [],
        items: [serviceRollout({ settingId: 13, problems: [instanceProblem()] })],
        stages: everyStage,
      }),
    );
    const where = await section('Where it runs');
    expect(await where.findByRole('alert')).toHaveTextContent(
      'Version 1 does not work completelyInitiate payment 1 of 2 instances',
    );
    expect(where.queryByText(/blocks requests/)).not.toBeInTheDocument();
    // The stage itself says it too.
    const stages = within(screen.getByRole('list', { name: 'Stages' }));
    expect(stages.getByRole('alert')).toHaveTextContent('This stage does not work in Production');
    expect(stages.getAllByText(/^Last request in Production/)).toHaveLength(4);
  });

  it('never looks protected when a service only monitors the flow', async () => {
    show(finalized(1), { settings: [inProduction] });
    server.use(
      get('/flows/3/environments/3/rollout', {
        settings: [],
        items: [serviceRollout({ settingId: 13, problems: [onlyMonitors()] })],
        stages: everyStage,
      }),
    );
    const text = /^booking-service only monitors this flow/;
    const where = await section('Where it runs');
    expect(await where.findByText(text)).toBeInTheDocument();
    expect(where.queryByText(/blocks requests/)).not.toBeInTheDocument();
    const stages = within(screen.getByRole('list', { name: 'Stages' }));
    expect(stages.getAllByText(text)).toHaveLength(everyStage.length);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['an instance does not report', { reportingInstances: 1 }, /^Nothing is known about 1 of 2/],
    [
      'no instance is connected',
      { connectedInstances: 0, updatedInstances: 0 },
      /^No instance of booking-service is connected/,
    ],
  ])('does not claim that it blocks when %s', async (_, changes, text) => {
    show(finalized(1), { settings: [inProduction] });
    server.use(
      get('/flows/3/environments/3/rollout', {
        settings: [],
        items: [serviceRollout({ settingId: 13, ...changes })],
        stages: everyStage,
      }),
    );
    const where = await section('Where it runs');
    expect(
      await where.findByText(
        (_text, element) => text.test(element?.textContent ?? '') && element?.tagName === 'SPAN',
      ),
    ).toBeInTheDocument();
    expect(where.queryByText(/blocks requests/)).not.toBeInTheDocument();
  });

  it('shows what Production does, and not what is newest', async () => {
    server.use(
      get('/flows/3/environments/3/rollout', {
        settings: [],
        items: [serviceRollout({ settingId: 13 })],
        stages: everyStage,
      }),
    );
    show([flowVersion({ id: 40, version: 40, status: 'DRAFT' }), ...finalized(39)], {
      settings: [
        setting({ versionId: 39, version: 39 }),
        setting({
          id: 13,
          environmentId: PRODUCTION,
          versionId: 35,
          version: 35,
          enforcementMode: 'ENFORCE',
        }),
      ],
    });
    expect(await shownVersion()).toBe('Version 35, as it runs in Production');
    const where = await section('Where it runs');
    expect(where.getByText('Enforce')).toBeInTheDocument();
    expect(await where.findByText(/blocks requests that break the flow/)).toBeVisible();

    const next = await section('What comes next');
    expect(next.getByRole('link', { name: 'Compare with version 40' })).toHaveAttribute(
      'href',
      '/flows/3/compare?from=35&to=40',
    );
    expect(next.getByText('Draft')).toBeInTheDocument();
    expect(next.getByRole('link', { name: '2 more' })).toHaveAttribute(
      'href',
      '/flows/3?tab=versions',
    );
  });

  it('passes over an environment where the flow is switched off', async () => {
    show(finalized(2), {
      settings: [
        setting({ versionId: 2, version: 2 }),
        setting({
          id: 13,
          environmentId: PRODUCTION,
          versionId: 1,
          version: 1,
          enabled: false,
        }),
      ],
    });
    expect(await shownVersion()).toBe('Version 2, as it runs in Development');
    expect((await section('Where it runs')).getByText('Switched off')).toBeInTheDocument();
    expect(
      (await section('What comes next')).getByText('Nothing is prepared. Version 2 is the newest.'),
    ).toBeInTheDocument();
  });

  it('offers to choose where a finalized version runs, when it runs nowhere', async () => {
    show(finalized(1));
    const next = await section('What comes next');
    expect(
      next.getByText('Version 1 is finalized, but does not run anywhere.'),
    ).toBeInTheDocument();
    await userEvent.click(next.getByRole('button', { name: 'Choose where it runs' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Publish a version' }));
    expect(dialog.getByRole('combobox', { name: 'Version' })).toHaveTextContent('Version 1');
  });

  it('tells a viewer who can publish it', async () => {
    show(finalized(1), { accessLevel: 'VIEWER' });
    const next = await section('What comes next');
    expect(next.getByText(/An editor or manager of this flow can publish it/)).toBeInTheDocument();
    expect(next.queryByRole('button')).not.toBeInTheDocument();
  });

  it('names the coding agent that prepared a version', async () => {
    const agent = { tokenId: 6, name: 'Claude on my laptop' };
    show(
      [
        flowVersion({ id: 2, version: 2, status: 'DRAFT', modifiedBy: 1, modifiedByAgent: agent }),
        ...finalized(1),
      ],
      { settings: [setting({ versionId: 1 })] },
    );
    const next = await section('What comes next');
    expect(next.getByRole('listitem')).toHaveTextContent(
      'The coding agent Claude on my laptop of Asha Admin',
    );
  });

  it('shortens a long list of audiences', async () => {
    const audiences = Array.from({ length: 9 }, (_, index) =>
      setting({ id: 20 + index, audienceIds: [`team-${index}`], versionId: 1 }),
    );
    show(finalized(1), { settings: [setting({ versionId: 1 }), ...audiences] });
    const where = await section('Where it runs');
    expect(where.getByText('team-2')).toBeInTheDocument();
    expect(where.queryByText('team-3')).not.toBeInTheDocument();
    expect(where.getByRole('link', { name: '6 more for other audiences' })).toHaveAttribute(
      'href',
      '/flows/3?tab=environments',
    );
  });

  it('says in words what the stages do, where there is no room for a canvas', async () => {
    show(finalized(1), { accessLevel: 'VIEWER' });
    const stages = within(await screen.findByRole('list', { name: 'Stages' }));
    expect(stages.getAllByRole('heading').map((it) => it.textContent)).toEqual([
      'Create booking',
      'Initiate payment',
      'Process payment',
      'Verify payment',
      'Complete booking',
    ]);
    expect(stages.getByText(/^Then Initiate payment/)).toBeInTheDocument();
  });

  it('still says where the flow runs when its stages cannot be loaded', async () => {
    show(finalized(1), { settings: [setting({ versionId: 1 })] });
    server.use(http.get(api('/flows/3/versions/1'), () => problem(404, 'NOT_FOUND')));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect((await section('Where it runs')).getByText('Monitor')).toBeInTheDocument();
  });
});

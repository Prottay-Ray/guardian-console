import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Flow, FlowSetting, SettingStart } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import {
  instanceProblem,
  serviceRollout,
  settingRollout,
  stageActivity,
} from '@/test/health-records';
import { flow, flowVersion, setting, user } from '@/test/records';
import { isExtended, versionStart, waits } from '@/test/start-records';
import { api, problem, serverBusy, startMockServer } from '@/test/server';

const server = startMockServer();
let current: Flow;
let sent: { method: string; path: string; body: unknown }[];
/** Answers the next request instead of publishing. */
let refuse: (() => Response) | null;
/** Whether a published version waits. */
let start: SettingStart;
let modifiedAt: string;

beforeEach(() => {
  current = flow({ accessLevel: 'MANAGER' });
  sent = [];
  refuse = null;
  start = waits();
  ({ modifiedAt } = setting());
  const publish = async ({ request }: { request: Request }) => {
    const body = (await request.json()) as Omit<FlowSetting, 'id'>;
    const path = new URL(request.url).pathname.replace('/api/v1/flows/3/environments', '');
    sent.push({ method: request.method, path, body });
    const refused = refuse?.();
    refuse = null;
    if (refused) {
      return refused;
    }
    const environmentId = Number(path.split('/')[1]);
    const { versionId, audienceIds, enforcementMode } = body;
    const version = versionId === 8 ? 2 : 1;
    const published = setting({
      id: request.method === 'PUT' ? Number(path.split('/')[3]) : 100 + sent.length,
      environmentId,
      versionId,
      version,
      audienceIds,
      enforcementMode,
      enabled: body.enabled,
      start,
      modifiedAt,
    });
    const others = current.settings.filter((it) => it.id !== published.id);
    current = { ...current, settings: [...others, published] };
    return HttpResponse.json(current);
  };
  server.use(...background());
  server.use(
    http.get(api('/flows/3'), () => HttpResponse.json(current)),
    get(
      '/flows/3/versions',
      page([
        flowVersion({ id: 9, version: 3, status: 'DRAFT' }),
        flowVersion({ id: 8, version: 2 }),
        flowVersion({ contextPropagationEnabled: false }),
      ]),
    ),
    get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/versions/8', { version: flowVersion({ id: 8 }), graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
    http.get(api('/environments/:id/audiences'), () =>
      HttpResponse.json({ audienceIds: ['team-a', 'team-b'] }),
    ),
    http.post(api('/flows/3/environments/:id/settings'), publish),
    http.put(api('/flows/3/environments/:id/settings/:settingId'), publish),
  );
});

/** Opens the dialog from the area of an environment. */
async function publishTo(environment: string) {
  openPage('/flows/3?tab=environments');
  await userEvent.click(await screen.findByRole('button', { name: `Publish to ${environment}` }));
  return dialog();
}

const dialog = () => within(screen.getByRole('dialog'));
const click = (name: string | RegExp) => userEvent.click(dialog().getByRole('button', { name }));
const pick = (name: string | RegExp) => userEvent.click(dialog().getByRole('radio', { name }));

async function choose(field: string, option: string) {
  await userEvent.click(dialog().getByRole('combobox', { name: field }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

/** Leaves nothing to chance: the audience is only added when the text is confirmed. */
const addAudience = (id: string) =>
  userEvent.type(dialog().getByRole('combobox', { name: /Audiences/ }), `${id}{Enter}`);

describe('publishing a version', () => {
  it('keeps everything while the server is busy, and waits for the person', async () => {
    refuse = () => serverBusy(0.05);
    const form = await publishTo('Development');
    await userEvent.type(form.getByRole('textbox', { name: /Comment/ }), 'First try');
    await click('Publish to Development');
    expect(await form.findByText('Detail of server busy.')).toBeInTheDocument();
    expect(form.queryByRole('alert')).not.toBeInTheDocument();
    const button = form.getByRole('button', { name: 'Publish to Development' });
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    expect(sent).toHaveLength(1);
    await userEvent.click(button);
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toMatchObject({ comment: 'First try' });
  });

  it('suggests the newest finalized version for everyone, in Monitor mode', async () => {
    const form = await publishTo('Development');
    expect(form.getByRole('combobox', { name: 'Version' })).toHaveTextContent('Version 2');
    expect(form.getByRole('radio', { name: /Whole environment/ })).toBeChecked();
    expect(form.getByRole('radio', { name: /Monitor/ })).toBeChecked();
    await userEvent.type(form.getByRole('textbox', { name: /Comment/ }), ' First try ');
    await click('Publish to Development');
    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: 'POST',
          path: '/1/settings',
          body: {
            versionId: 8,
            audienceIds: [],
            enforcementMode: 'MONITOR',
            enabled: true,
            comment: 'First try',
          },
        },
      ]),
    );
  });

  it('offers the same version for the next environment, up to Production', async () => {
    await publishTo('Development');
    await choose('Version', 'Version 1');
    await click('Publish to Development');
    expect(
      await screen.findByRole('dialog', { name: 'Version 1 is published to Development' }),
    ).toBeInTheDocument();
    expect(dialog().getByText(/^waits until/)).toHaveTextContent('Version 1 waits');
    await click('Continue with Staging');
    expect(dialog().getByRole('combobox', { name: 'Version' })).toHaveTextContent('Version 1');
    await click('Publish to Staging');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Production' }));
    expect(dialog().queryByRole('radio', { name: /audiences/ })).not.toBeInTheDocument();
    expect(dialog().getByText(/Real users depend on Production/)).toBeInTheDocument();
  });

  it('does not call it the same while the running one is only for some audiences', async () => {
    const first = { versionId: 7, version: 1, enforcementMode: 'MONITOR' } as const;
    const extended = setting({ versionId: 8, version: 2, start: isExtended(first) });
    current = flow({ accessLevel: 'MANAGER', settings: [extended] });
    server.use(get('/flows/3/versions/:id', { version: flowVersion(), graph: bookingFlow() }));
    openPage('/flows/3?tab=environments');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Change for Whole environment' }),
    );
    await choose('Version', 'Version 1');
    expect(dialog().getByText(/still waits there/)).toBeInTheDocument();
    expect(dialog().queryByText(/does the same as/)).not.toBeInTheDocument();
  });

  it('says that a version does the same as the one that runs', async () => {
    current = flow({ accessLevel: 'MANAGER', settings: [setting()] });
    server.use(get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }));
    openPage('/flows/3?tab=environments');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Change for Whole environment' }),
    );
    expect(dialog().queryByText(/does the same as/)).not.toBeInTheDocument();
    await choose('Version', 'Version 2');
    expect(
      await dialog().findByText(
        'Version 2 does the same as version 1, which runs there now. Publishing it changes nothing for requests.',
      ),
    ).toBeInTheDocument();
    await pick(/^Enforce/);
    expect(dialog().getByText(/Only the other changes above/)).toBeInTheDocument();
  });

  it('leads an administrator to the service that is missing, before the next environment', async () => {
    const away = { settingId: 101, connectedInstances: 0, updatedInstances: 0 };
    server.use(
      get('/auth/me', user({ role: 'ADMIN' })),
      get('/flows/3/environments/1/rollout', {
        settings: [],
        stages: [],
        items: [serviceRollout(away)],
      }),
    );
    await publishTo('Development');
    await click('Publish to Development');
    const link = await screen.findByRole('link', { name: 'Connect booking-service' });
    expect(link).toHaveAttribute('href', '/services/5');
    expect(dialog().getByRole('button', { name: 'Continue with Staging' })).toBeInTheDocument();
  });

  it('says that a version started at once when nobody had to wait', async () => {
    start = versionStart();
    const settings = [settingRollout({ settingId: 101, start })];
    const items = [serviceRollout({ settingId: 101 })];
    server.use(get('/flows/3/environments/1/rollout', { settings, stages: [], items }));
    await publishTo('Development');
    await click('Publish to Development');
    expect(await screen.findByText(/It did not have to wait/)).toHaveTextContent(
      'New runs use it in Monitor. Runs that started before stay on their version.',
    );
    expect(dialog().queryByText(/ waits/)).not.toBeInTheDocument();
  });

  it('shows what changes in Production before anything happens', async () => {
    const live = setting({ id: 13, environmentId: 3, revision: 4 });
    current = { ...current, settings: [live] };
    await publishTo('Production');
    await pick(/Enforce/);
    await click('Review changes');
    expect(sent).toEqual([]);
    const review = within(screen.getByRole('dialog', { name: 'Publish to Production?' }));
    expect(review.getByText('Version 1')).toBeInTheDocument();
    expect(review.getByText('Version 2')).toBeInTheDocument();
    expect(review.getByText(/Guardian will block requests/)).toBeInTheDocument();
    const facts = within(review.getByRole('region', { name: 'Before you publish' }));
    expect(await facts.findByText(/^No instance of .*, so nothing is checked yet$/)).toBeVisible();
    expect(await facts.findByText('Not yet in another environment')).toBeVisible();
    expect(facts.getByText('This version was never in Monitor here')).toBeVisible();
    await click('Publish to Production');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'PUT',
      path: '/3/settings/13',
      body: { revision: 4, versionId: 8, enforcementMode: 'ENFORCE' },
    });
  });

  it('speaks of a change when only the mode is another one', async () => {
    const live = setting({ id: 13, environmentId: 3 });
    current = { ...current, settings: [live] };
    server.use(
      http.get(api('/flows/3/environments/3/rollout'), () =>
        HttpResponse.json({
          settings: [settingRollout({ settingId: 13, start: live.start })],
          stages: [],
          items: [serviceRollout({ settingId: 13, updatedInstances: sent.length > 0 ? 0 : 2 })],
        }),
      ),
    );
    start = live.start;
    modifiedAt = '2026-01-02T00:00:00Z';
    openPage('/flows/3?tab=environments');
    const change = { name: 'Change for Whole environment' };
    await userEvent.click(await screen.findByRole('button', change));
    expect(screen.getByRole('dialog', { name: 'Change what runs' })).toBeVisible();
    await pick(/Enforce/);
    await click('Review changes');
    expect(screen.getByRole('dialog', { name: 'Apply to Production?' })).toBeVisible();
    await click('Apply to Production');
    expect(await screen.findByRole('dialog', { name: 'Production is changed' })).toBeVisible();
    expect(sent[0]?.body).toMatchObject({ versionId: 7, enforcementMode: 'ENFORCE' });
    // The instances still have the old mode.
    expect(await dialog().findByText(/^is changed: 0 of 2 instances use it/)).toBeVisible();
    expect(dialog().queryByText(/is in use/)).not.toBeInTheDocument();
  });

  it('says after the last environment, too, who has the version already', async () => {
    start = versionStart();
    server.use(
      get('/flows/3/environments/3/rollout', {
        settings: [settingRollout({ settingId: 101, start })],
        stages: [],
        items: [serviceRollout({ settingId: 101, updatedInstances: 1 })],
      }),
    );
    await publishTo('Production');
    await click('Review changes');
    await click('Publish to Production');
    await screen.findByRole('dialog', { name: 'Version 2 is published to Production' });
    expect(await dialog().findByText(/1 of 2 instances use it so far/)).toBeInTheDocument();
    expect(dialog().queryByRole('button', { name: /^Continue/ })).not.toBeInTheDocument();
    await click('Done');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not offer Production to an editor', async () => {
    current = { ...current, accessLevel: 'EDITOR' };
    const form = await publishTo('Staging');
    expect(
      form.getByText('Only managers can publish to Production and other protected environments.'),
    ).toBeInTheDocument();
    await userEvent.click(form.getByRole('combobox', { name: 'Environment' }));
    const options = (await screen.findAllByRole('option')).map((it) => it.textContent);
    expect(options).toEqual(['Development', 'Staging']);
  });

  it('reaches only some audiences, and checks their IDs', async () => {
    current = { ...current, settings: [setting()] };
    const form = await publishTo('Development');
    await pick(/Only some audiences/);
    expect(form.getByRole('button', { name: 'Publish to Development' })).toBeDisabled();
    await addAudience('team c');
    expect(await form.findByText(/“team c” is not possible/)).toBeInTheDocument();
    await click('Remove team c');
    await addAudience('team-c');
    await click('Publish to Development');
    await waitFor(() => expect(sent).toHaveLength(1));
    // It adds a setting instead of replacing the one for the whole environment.
    expect(sent[0]).toMatchObject({ method: 'POST', body: { audienceIds: ['team-c'] } });
  });

  it('cannot turn off the checks of a version that passes no context', async () => {
    await publishTo('Development');
    expect(dialog().getByRole('radio', { name: /No checks/ })).toBeEnabled();
    await pick(/No checks/);
    await choose('Version', 'Version 1');
    expect(dialog().getByRole('radio', { name: /No checks/ })).toBeDisabled();
    expect(dialog().getByRole('radio', { name: /Monitor/ })).toBeChecked();
  });

  it('has nothing to do when the version already runs like that', async () => {
    current = { ...current, settings: [setting({ versionId: 8, version: 2 })] };
    const form = await publishTo('Development');
    expect(form.getByText(/This is already how it runs there/)).toBeInTheDocument();
    expect(form.getByRole('button', { name: 'Apply to Development' })).toBeDisabled();
  });

  it('names the stages of a version that cannot run', async () => {
    refuse = () =>
      problem(422, 'FLOW_INVALID', {
        errors: [
          {
            code: 'SERVICE_NOT_IN_PROJECT',
            message: 'uses a service that is not in the project',
            stageKey: KEYS.create,
            field: 'serviceId',
          },
          {
            code: 'SERVICE_NOT_IN_PROJECT',
            message: 'uses a service that is not in the project',
            stageKey: KEYS.initiate,
            field: 'serviceId',
          },
        ],
        warnings: [],
      });
    await publishTo('Development');
    await click('Publish to Development');
    expect(
      await dialog().findByText(
        /^Create booking, Initiate payment: The project does not have the service.*publish another/,
      ),
    ).toBeInTheDocument();
    expect(dialog().getByRole('link', { name: 'Services of Main' })).toBeInTheDocument();
  });
});

describe('publishing what is known to not work', () => {
  const runsInStaging = () => {
    current = flow({
      accessLevel: 'MANAGER',
      settings: [setting({ id: 12, environmentId: 2, versionId: 8, version: 2 })],
    });
  };

  it('warns about a service that would answer with an error, before it is published', async () => {
    server.use(
      get('/flows/3/environments/3/publication-check', {
        warnings: [
          {
            code: 'SERVER_STORAGE_MISSING',
            message: 'Set `guardian.redis.url` in booking-service',
            serviceId: 5,
            serviceName: 'booking-service',
            instances: 2,
          },
        ],
      }),
    );
    const form = await publishTo('Production');
    expect(
      await form.findByText('Version 2 would not work completely in Production'),
    ).toBeInTheDocument();
    expect(form.getByText(/guardian\.redis\.url/)).toBeInTheDocument();
  });

  it('says for the mode Enforce which service would only monitor the flow', async () => {
    server.use(
      http.get(api('/flows/3/environments/3/publication-check'), ({ request }) => {
        const mode = new URL(request.url).searchParams.get('enforcementMode');
        const warning = {
          code: 'MONITORED_BY_SERVICE',
          message: 'booking-service only monitors it',
          serviceId: 5,
          serviceName: 'booking-service',
          instances: 2,
        };
        return HttpResponse.json({ warnings: mode === 'ENFORCE' ? [warning] : [] });
      }),
    );
    const form = await publishTo('Production');
    const text = /^booking-service only monitors this flow in Production/;
    expect(form.queryByText(text)).not.toBeInTheDocument();
    await pick(/Enforce/);
    expect(await form.findByText(text)).toBeInTheDocument();
    expect(form.getByText(/Enforce would not protect the whole flow/)).toBeInTheDocument();
    // Somebody decided it, so nothing is called broken.
    expect(form.queryByText(/not work completely/)).not.toBeInTheDocument();
  });

  it('tells for Production what already does not work in Staging', async () => {
    runsInStaging();
    server.use(
      get('/flows/3/environments/2/rollout', {
        settings: [],
        items: [serviceRollout({ settingId: 12, problems: [instanceProblem()] })],
        stages: [stageActivity({ settingId: 12 })],
      }),
    );
    const form = await publishTo('Production');
    expect(
      await form.findByText('Version 2 does not work completely in Staging'),
    ).toBeInTheDocument();
    expect(form.getByText('Initiate payment')).toBeInTheDocument();
    expect(form.getByText('1 of 2 instances')).toBeInTheDocument();
  });

  it('says that nothing is known when the server cannot tell', async () => {
    server.use(
      http.get(api('/flows/3/environments/3/publication-check'), () =>
        problem(403, 'ACCESS_DENIED'),
      ),
    );
    const form = await publishTo('Production');
    expect(await form.findByText(/so nothing is known about that/)).toBeInTheDocument();
  });
});

describe('publishing while someone else does', () => {
  const fill = async () => {
    await pick(/Enforce/);
    await userEvent.type(dialog().getByRole('textbox', { name: /Comment/ }), 'Mine');
  };
  const expectInputKept = () => {
    expect(dialog().getByRole('radio', { name: /Enforce/ })).toBeChecked();
    expect(dialog().getByRole('textbox', { name: /Comment/ })).toHaveValue('Mine');
  };

  it('shows what they changed, keeps the input, and replaces it only when asked again', async () => {
    current = { ...current, settings: [setting()] };
    await publishTo('Development');
    await fill();
    const theirs = setting({
      revision: 1,
      enforcementMode: 'CONTEXT_ONLY',
      modifiedByName: 'Omar Operator',
    });
    refuse = () => {
      current = { ...current, settings: [theirs] };
      return problem(409, 'STALE_EDIT');
    };
    await click('Publish to Development');
    const notice = within(await dialog().findByRole('alert'));
    expect(notice.getByText(/Omar Operator changed this setting/)).toBeInTheDocument();
    expect(notice.getByText('No checks')).toBeInTheDocument();
    expectInputKept();
    expect(sent).toHaveLength(1);
    await click('Publish to Development');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({
      path: '/1/settings/11',
      body: { revision: 1, versionId: 8, enforcementMode: 'ENFORCE', comment: 'Mine' },
    });
  });

  it('says that a coding agent changed it, also when it is their own', async () => {
    current = { ...current, settings: [setting()] };
    await publishTo('Development');
    refuse = () => {
      const byAgent = {
        modifiedBy: 1,
        modifiedByName: 'Eli Editor',
        modifiedByAgent: { tokenId: 6, name: 'Claude on my laptop' },
      };
      current = { ...current, settings: [setting({ revision: 1, enabled: false, ...byAgent })] };
      return problem(409, 'STALE_EDIT');
    };
    await click('Publish to Development');
    expect(await dialog().findByRole('alert')).toHaveTextContent(
      'The coding agent Claude on my laptop of Eli Editor changed this setting',
    );
  });

  it('replaces a setting that they added for the whole environment', async () => {
    await publishTo('Development');
    await fill();
    refuse = () => {
      current = { ...current, settings: [setting({ modifiedByName: 'Omar Operator' })] };
      return problem(409, 'SETTING_EXISTS');
    };
    await click('Publish to Development');
    expect(await dialog().findByText(/Omar Operator published here/)).toBeInTheDocument();
    expectInputKept();
    await click('Publish to Development');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({ method: 'PUT', path: '/1/settings/11' });
  });

  it('names the audiences that are taken, and offers to change that setting', async () => {
    current = { ...current, settings: [setting({ id: 12, audienceIds: ['team-a', 'team-b'] })] };
    await publishTo('Development');
    await fill();
    await pick(/Only some audiences/);
    await addAudience('team-a');
    refuse = () => problem(409, 'SETTING_EXISTS', { audienceIds: ['team-a'] });
    await click('Publish to Development');
    expect(
      await dialog().findByText(/There is already a setting for team-a, team-b/),
    ).toBeInTheDocument();
    expectInputKept();
    await click('Change the setting for team-a, team-b');
    await click('Publish to Development');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({
      method: 'PUT',
      path: '/1/settings/12',
      body: { audienceIds: ['team-a', 'team-b'], comment: 'Mine' },
    });
  });

  it('adds the setting again when they removed it', async () => {
    current = { ...current, settings: [setting()] };
    await publishTo('Development');
    refuse = () => {
      current = { ...current, settings: [] };
      return problem(404, 'NOT_FOUND');
    };
    await click('Publish to Development');
    expect(await dialog().findByText(/Someone removed this setting/)).toBeInTheDocument();
    await click('Publish to Development');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({ method: 'POST', path: '/1/settings' });
  });
});

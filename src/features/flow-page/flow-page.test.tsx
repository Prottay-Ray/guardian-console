import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flow } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import * as files from '@/lib/save-file';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import {
  flow,
  flowVersion,
  member,
  personAccess,
  project,
  publication,
  publicationState,
  setting,
} from '@/test/records';
import { waits } from '@/test/start-records';
import { api, problem, serverBusy, startMockServer } from '@/test/server';

const server = startMockServer();
const everywhere = [
  setting(),
  setting({ id: 12, audienceIds: ['team-a'], enforcementMode: 'ENFORCE' }),
  setting({ id: 13, environmentId: 3, enforcementMode: 'ENFORCE' }),
];

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/flows/3/versions', page([flowVersion()])),
    get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
    get('/flows/3/members', { items: [member()] }),
    get('/flows/3/access', {
      items: [
        personAccess(),
        personAccess({
          userId: 4,
          displayName: 'Vera Viewer',
          accessLevel: 'EDITOR',
          grants: [
            { source: 'PROJECT', accessLevel: 'EDITOR' },
            { source: 'FLOW', accessLevel: 'VIEWER' },
          ],
        }),
        personAccess({
          userId: 9,
          displayName: 'Finn Flow',
          grants: [{ source: 'FLOW', accessLevel: 'MANAGER' }],
        }),
      ],
    }),
  );
});

function show(changes: Partial<Flow>, search = '?tab=environments') {
  server.use(get('/flows/3', flow({ settings: everywhere, ...changes })));
  return openPage(`/flows/3${search}`);
}

const tabs = async () => (await screen.findAllByRole('tab')).map((tab) => tab.textContent);
const settingsIn = async (environment: string) =>
  within(await screen.findByRole('table', { name: `Settings in ${environment}` }));
const publishButtons = () =>
  screen.queryAllByRole('button', { name: /^Publish to/ }).map((it) => it.ariaLabel);

describe('what a coding agent did', () => {
  // Eli Editor is signed in, and would be "You" for what they did themselves.
  const agent = { tokenId: 6, name: 'Claude on my laptop' };
  const text = 'The coding agent Claude on my laptop of Eli Editor';
  const mine = { modifiedBy: 1, modifiedByName: 'Eli Editor' };

  it('names it beside the person for a version', async () => {
    const byAgent = flowVersion({ id: 8, version: 2, ...mine, modifiedByAgent: agent });
    server.use(get('/flows/3/versions', page([byAgent, flowVersion(mine)])));
    show({}, '?tab=versions');
    const second = await screen.findByRole('row', { name: /^Version 2/ });
    expect(second).toHaveTextContent(text);
    const first = screen.getByRole('row', { name: /^Version 1/ });
    expect(first).toHaveTextContent('You');
    expect(first).not.toHaveTextContent('coding agent');
  });

  it('names it for what runs, and in the history', async () => {
    server.use(
      get(
        '/flows/3/publications',
        page([
          publication({ publishedBy: 1, publishedByName: 'Eli Editor', publishedByAgent: agent }),
        ]),
      ),
    );
    show({ settings: [setting({ ...mine, modifiedByAgent: agent })] });
    expect((await settingsIn('Development')).getByText(/^The coding agent/)).toHaveTextContent(
      text,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(await screen.findByText(/^The coding agent/)).toHaveTextContent(text);
  });
});

it('shows the ID that logs have for a version, to search for and to copy', async () => {
  const randomId = '6f1c1c1e-9a53-4a49-8f1a-6a0f7a2d3b11';
  const version = flowVersion({ randomId, sharesRequests: true });
  server.use(
    get('/flows/3/versions', page([version])),
    get('/flows/3/versions/7', { version, graph: bookingFlow() }),
  );
  show({}, '?tab=versions');
  expect(await screen.findByText(randomId)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Version 1' }));
  expect(await screen.findByRole('textbox', { name: 'ID of this version' })).toHaveValue(randomId);
  expect(screen.getByRole('button', { name: 'Copy id of this version' })).toBeInTheDocument();
  expect(screen.getByText(/names the flow instead: Flow ".+" \(ID 3\)\.$/)).toBeInTheDocument();
  expect(screen.getByText('Shared with other flows')).toBeInTheDocument();
});

describe('what someone sees of a flow', () => {
  it('starts with the overview, and keeps the chosen tab in the address', async () => {
    const router = show({ accessLevel: 'MANAGER' }, '');
    expect(await screen.findByRole('tab', { name: 'Overview', selected: true })).toBeVisible();
    expect(await tabs()).toEqual([
      'Overview',
      'Versions',
      'History',
      'People',
      'Environments',
      'Settings',
    ]);
    await userEvent.click(screen.getByRole('tab', { name: 'Environments' }));
    expect(await screen.findByRole('heading', { name: 'Staging' })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ tab: 'environments' });
  });

  it('as a viewer: everything that runs, and nothing to change it', async () => {
    show({ accessLevel: 'VIEWER' });
    const development = await settingsIn('Development');
    expect(development.getByRole('row', { name: /Whole environment Version 1 Monitor On/ }));
    expect(development.getByRole('row', { name: /team-a.*Enforce/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Staging' })).toBeInTheDocument();
    expect(screen.getByText('This flow does not run here yet.')).toBeInTheDocument();
    expect(await tabs()).toEqual(['Overview', 'Versions', 'History', 'Environments', 'Settings']);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(publishButtons()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
  });

  it('as an editor: can publish, except to Production', async () => {
    show({ accessLevel: 'EDITOR' });
    expect((await settingsIn('Development')).getAllByRole('switch')).toHaveLength(2);
    expect((await settingsIn('Production')).queryByRole('switch')).not.toBeInTheDocument();
    expect(publishButtons()).toEqual(['Publish to Development', 'Publish to Staging']);
    expect(screen.getByText('Only managers can publish here.')).toBeInTheDocument();
    expect(await tabs()).not.toContain('People');
    expect(await screen.findByRole('button', { name: 'New version' })).toBeInTheDocument();
  });

  it('as a manager: also Production and the people', async () => {
    show({ accessLevel: 'MANAGER' });
    expect((await settingsIn('Production')).getByRole('switch')).toBeChecked();
    expect(publishButtons()).toContain('Publish to Production');
    await userEvent.click(screen.getByRole('tab', { name: 'People' }));
    expect(
      await screen.findByRole('combobox', { name: 'Access of Vera Viewer' }),
    ).toBeInTheDocument();
    // Also who has access through something else, and what counts in the end.
    const others = within(await screen.findByRole('table', { name: 'Also have access' }));
    expect(
      others.getByRole('row', { name: /Vera Viewer.*Editor Added to the project as Editor$/ }),
    ).toBeInTheDocument();
    expect(others.getByRole('row', { name: /Asha Admin/ })).toBeInTheDocument();
    expect(others.queryByRole('row', { name: /Finn Flow/ })).not.toBeInTheDocument();
  });

  it('when it is archived: nothing to change, except restoring it', async () => {
    show({ accessLevel: 'MANAGER', status: 'ARCHIVED', settings: [] }, '?tab=settings');
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(screen.getByText(/This flow is archived/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('when it does not exist, or is not theirs: the same answer', async () => {
    server.use(http.get(api('/flows/3'), () => problem(404, 'NOT_FOUND')));
    openPage('/flows/3');
    expect(
      await screen.findByText('This flow does not exist, or you have no access to it'),
    ).toBeInTheDocument();
  });
});

describe('the file of a version for tests', () => {
  function openVersions(status: 'FINALIZED' | 'DRAFT') {
    server.use(
      get('/flows/3', flow({ accessLevel: 'VIEWER' })),
      get('/flows/3/versions', page([flowVersion({ status }), flowVersion({ id: 6, version: 0 })])),
    );
    openPage('/flows/3?tab=versions');
  }

  async function openDialog() {
    openVersions('FINALIZED');
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for version 1' }));
  }

  it('is there for a viewer, and says where it belongs', async () => {
    const content = '{\n  "formatVersion": 1\n}\n';
    server.use(
      http.get(api('/flows/3/versions/7/file'), () =>
        HttpResponse.text(content, {
          headers: { 'Content-Disposition': 'attachment; filename="booking.json"' },
        }),
      ),
    );
    const saved = vi.spyOn(files, 'saveFile').mockImplementation(() => undefined);
    await openDialog();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Export as a file' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('src/test/resources/flows/')).toBeVisible();
    expect(dialog.getByRole('link', { name: 'How to test with it' })).toHaveAttribute(
      'href',
      'https://github.com/Prottay-Ray/guardian-java-sdk/blob/main/docs/testing.md#test-your-application',
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    const [file, name] = saved.mock.lastCall ?? [];
    expect(name).toBe('booking.json');
    expect(await file?.text()).toBe(content);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says which stages of an old version have the same name', async () => {
    const same = { code: 'DUPLICATE_NAME', field: 'name', message: 'has the name of another one' };
    server.use(
      http.get(api('/flows/3/versions/7/file'), () =>
        problem(422, 'FLOW_INVALID', {
          errors: [{ ...same, stageKey: KEYS.create }],
          warnings: [],
        }),
      ),
    );
    await openDialog();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Export as a file' }));
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(await screen.findByText(/^Create booking: .*name/)).toBeVisible();
  });

  it('is not offered for a draft', async () => {
    openVersions('DRAFT');
    // A viewer can only compare it, which is a link of its own.
    expect(await screen.findByRole('link', { name: 'Compare version 1' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Actions for version 1' })).not.toBeInTheDocument();
  });
});

describe('switching a setting', () => {
  let sent: unknown[];
  beforeEach(() => {
    sent = [];
  });
  const answerWith = (environmentId: number, settingId: number, answer: () => Response) =>
    server.use(
      http.put(
        api(`/flows/3/environments/${environmentId}/settings/${settingId}`),
        async ({ request }) => {
          sent.push(await request.json());
          return answer();
        },
      ),
    );

  it('works at once outside Production, and sends everything else unchanged', async () => {
    show({});
    const off = flow({ settings: [setting({ enabled: false, revision: 1 })] });
    answerWith(1, 11, () => {
      server.use(get('/flows/3', off));
      return HttpResponse.json(off);
    });
    const table = await settingsIn('Development');
    await userEvent.click(table.getByRole('switch', { name: 'On for Whole environment' }));
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'On for Whole environment' })).not.toBeChecked(),
    );
    expect(sent).toEqual([
      { revision: 0, versionId: 7, audienceIds: [], enforcementMode: 'MONITOR', enabled: false },
    ]);
  });

  it('asks first in Production', async () => {
    show({ accessLevel: 'MANAGER' });
    answerWith(3, 13, () => HttpResponse.json(flow()));
    await userEvent.click((await settingsIn('Production')).getByRole('switch'));
    const dialog = await screen.findByRole('alertdialog');
    expect(sent).toEqual([]);
    expect(within(dialog).getByText(/lose their context/)).toBeInTheDocument();
    expect(within(dialog).getByText(/change its mode to Monitor/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Switch off' }));
    await waitFor(() => expect(sent).toHaveLength(1));
  });

  it('stays as it was while the server is busy, and says so calmly', async () => {
    show({ accessLevel: 'MANAGER' });
    answerWith(3, 13, () => serverBusy(0.05));
    await userEvent.click((await settingsIn('Production')).getByRole('switch'));
    const dialog = within(await screen.findByRole('alertdialog'));
    const button = dialog.getByRole('button', { name: 'Switch off' });
    await userEvent.click(button);
    expect(await dialog.findByText('Detail of server busy.')).toBeInTheDocument();
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    expect(sent).toHaveLength(1);
  });

  it('shows the current state when someone else was faster', async () => {
    show({});
    answerWith(1, 11, () => {
      const changed = setting({ revision: 1, enforcementMode: 'ENFORCE' });
      server.use(get('/flows/3', flow({ settings: [changed] })));
      return problem(409, 'STALE_EDIT');
    });
    const table = await settingsIn('Development');
    await userEvent.click(table.getByRole('switch', { name: 'On for Whole environment' }));
    expect(await screen.findByText(/Someone else changed this setting/)).toBeInTheDocument();
    expect(
      await screen.findByRole('row', { name: /Whole environment Version 1 Enforce/ }),
    ).toBeInTheDocument();
  });
});

it('says beside a version where it runs and where it waits, but not where it is off', async () => {
  const running = { versionId: 7, version: 1, enforcementMode: 'MONITOR' } as const;
  server.use(get('/flows/3/versions', page([flowVersion({ id: 8, version: 2 }), flowVersion()])));
  show(
    {
      settings: [
        setting({ versionId: 8, version: 2, start: waits(running) }),
        setting({ id: 13, environmentId: 3, enabled: false, versionId: 8, start: waits() }),
      ],
    },
    '?tab=versions',
  );
  const versions = within(await screen.findByRole('table', { name: 'Versions' }));
  expect(await versions.findByRole('row', { name: /Version 2 ?Development ?waits/ })).toBeVisible();
  expect(versions.getByRole('row', { name: /Version 1 ?Runs in ?Development/ })).toBeVisible();
  expect(versions.queryByText('Production')).not.toBeInTheDocument();
});

it('removes a setting with a comment for the history', async () => {
  show({ settings: [setting({ revision: 2 })] });
  const sent: unknown[] = [];
  server.use(
    http.post(api('/flows/3/environments/1/settings/11/remove'), async ({ request }) => {
      sent.push(await request.json());
      server.use(get('/flows/3', flow()));
      return HttpResponse.json(flow());
    }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Remove for Whole environment' }),
  );
  const dialog = within(await screen.findByRole('alertdialog'));
  await userEvent.type(dialog.getByLabelText('Comment (optional)'), ' Not needed ');
  await userEvent.click(dialog.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(sent).toEqual([{ revision: 2, comment: 'Not needed' }]));
});

it('shows the history of one environment, with what was there before', async () => {
  const requested: string[] = [];
  show({}, '?tab=history');
  server.use(
    http.get(api('/flows/3/publications'), ({ request }) => {
      requested.push(new URL(request.url).searchParams.get('environmentId') ?? 'all');
      return HttpResponse.json(
        page([
          publication({
            environmentId: 3,
            before: publicationState({ enforcementMode: 'MONITOR' }),
            after: null,
            comment: 'Too many false alarms',
          }),
        ]),
      );
    }),
  );
  const row = within(await screen.findByRole('row', { name: /Too many false alarms/ }));
  expect(row.getByText('Removed')).toBeInTheDocument();
  expect(row.getByText('Monitor')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('combobox', { name: 'Environment' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Production' }));
  await waitFor(() => expect(requested).toEqual(['all', '3']));
});

it('goes back to what ran before from the history, straight to the review', async () => {
  const live = setting({ environmentId: 3, versionId: 8, version: 2, enforcementMode: 'ENFORCE' });
  const old = publicationState({ enforcementMode: 'MONITOR' });
  const now = publicationState({ versionId: 8, version: 2, enforcementMode: 'ENFORCE' });
  show({ accessLevel: 'MANAGER', settings: [live] }, '?tab=history');
  server.use(
    get(
      '/flows/3/publications',
      page([
        publication({ id: 2, environmentId: 3, before: old, after: now }),
        publication({ environmentId: 3, after: old }),
      ]),
    ),
    get('/flows/3/versions', page([flowVersion({ id: 8, version: 2 }), flowVersion()])),
    get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/versions/8', { version: flowVersion({ id: 8 }), graph: bookingFlow() }),
  );
  // Only the older one, because the newer one runs now.
  await userEvent.click(await screen.findByRole('button', { name: /^Go back to this: version 1/ }));
  const review = within(screen.getByRole('dialog', { name: 'Publish to Production?' }));
  const changes = within(review.getByRole('region', { name: 'What changes' }));
  expect(changes.getByText('Version 1')).toBeInTheDocument();
  expect(changes.getByText('Monitor')).toBeInTheDocument();
  expect(review.getByRole('button', { name: 'Publish to Production' })).toBeEnabled();
});

it('does not offer an editor to go back in Production', async () => {
  show({}, '?tab=history');
  server.use(
    get(
      '/flows/3/publications',
      page([
        publication({ environmentId: 3, after: publicationState() }),
        publication({ id: 2, environmentId: 2, after: publicationState() }),
      ]),
    ),
  );
  expect(await screen.findByRole('button', { name: /^Go back/ })).toHaveAccessibleName(/Staging/);
});

describe('the settings of a flow', () => {
  it('ask to switch the flow off before it is archived', async () => {
    show({ accessLevel: 'MANAGER' }, '?tab=settings');
    expect(await screen.findByText(/still runs in Development, Production/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Switch it off everywhere' }));
    expect((await settingsIn('Development')).getAllByRole('switch')).not.toHaveLength(0);
  });

  it('name the services that the other project lacks', async () => {
    server.use(
      get('/projects', {
        items: [
          project({ accessLevel: 'MANAGER' }),
          project({ id: 2, name: 'Payments', accessLevel: 'MANAGER' }),
        ],
      }),
      http.patch(api('/flows/3'), () =>
        problem(409, 'SERVICE_NOT_IN_PROJECT', { services: ['booking-service'] }),
      ),
    );
    show({ accessLevel: 'MANAGER' }, '?tab=settings');
    await userEvent.click(await screen.findByRole('combobox', { name: 'Other project' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Payments' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Move' }));
    expect(await dialog.findByText(/booking-service/)).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Assign them first' })).toHaveAttribute(
      'href',
      '/projects/2?tab=services',
    );
  });
});

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import type { FlowSetting, PublicationState } from '@/api/types';
import { Toaster } from '@/components/ui/toaster';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { serviceRollout, settingRollout } from '@/test/health-records';
import { flow, flowVersion, publicationState, setting } from '@/test/records';
import { isExtended, waits } from '@/test/start-records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const first = { versionId: 7, version: 1, enforcementMode: 'MONITOR' } as const;
const second = { versionId: 8, version: 2, enforcementMode: 'MONITOR' } as const;
const CANCEL = '/flows/3/environments/3/settings/11/cancel';
/** The flow was off for a long time before somebody published version 2. */
const late = setting({
  ...second,
  environmentId: 3,
  revision: 4,
  start: waits({ versionId: 6, version: 3, enforcementMode: 'MONITOR' }, { late: true }),
});

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/flows/3/versions', page([flowVersion({ id: 8, version: 2 }), flowVersion()])),
    get('/flows/3/versions/:id', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/publications', page([])),
  );
});

/** What the server knows about the flow from now on. */
function answer(shown: FlowSetting, cancelRestores: PublicationState | null) {
  const current = flow({ accessLevel: 'MANAGER', settings: [shown] });
  const settings = [settingRollout({ start: shown.start, cancelRestores })];
  server.use(
    get('/flows/3', current),
    get('/flows/3/environments/3/rollout', { items: [serviceRollout()], stages: [], settings }),
  );
  return current;
}

function show(tab = 'environments') {
  openPage(`/flows/3?tab=${tab}`);
  render(<Toaster />);
}

async function cancelVersion2() {
  await userEvent.click(await screen.findByRole('button', { name: 'Cancel version 2' }));
  const dialog = within(screen.getByRole('alertdialog'));
  await userEvent.click(dialog.getByRole('button', { name: 'Cancel version 2' }));
  return dialog;
}

it('says that the version from before waits first when no instance has it any more', async () => {
  answer(late, publicationState(first));
  server.use(
    http.post(api(CANCEL), () =>
      HttpResponse.json(
        answer(setting({ ...first, environmentId: 3, revision: 5, start: waits() }), null),
      ),
    ),
  );
  show();
  await cancelVersion2();
  expect(
    await screen.findByText(
      'Version 2 is cancelled in Production. Version 1 waits until all instances have it, and then starts by itself.',
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(await screen.findByText(/^waits: 1 of 2/)).toHaveTextContent('Version 1 waits');
});

it('says what to do when the version from before cannot run any more', async () => {
  answer(late, publicationState(first));
  server.use(
    http.post(api(CANCEL), () =>
      problem(422, 'FLOW_INVALID', {
        errors: [
          {
            code: 'INACTIVE_SERVICE',
            message: 'uses an inactive service',
            stageKey: KEYS.create,
            field: 'serviceId',
          },
        ],
        warnings: [],
      }),
    ),
  );
  show();
  const dialog = await cancelVersion2();
  const alert = await dialog.findByRole('alert');
  expect(alert).toHaveTextContent(
    'Version 1 from before cannot run now. So nothing was cancelled, and version 2 still waits.',
  );
  expect(
    await dialog.findByText(
      'Create booking: The service is switched off. Activate it, or publish another version.',
    ),
  ).toBeInTheDocument();
  // After the service is back, the same button works.
  expect(dialog.getByRole('button', { name: 'Cancel version 2' })).toBeEnabled();
});

it.each(['overview', 'environments'])(
  'says in the %s that only the audiences have a version while a setting is extended',
  async (tab) => {
    const extended = { ...late, start: isExtended(first, ['team-a', 'team-b']) };
    answer(extended, publicationState({ ...first, audienceIds: ['team-a', 'team-b'] }));
    show(tab);
    expect(await screen.findByText('for team-a, team-b')).toBeInTheDocument();
    expect(
      screen.getByText(
        /new runs use version 1 in Monitor \(team-a, team-b\) and no version \(everybody else\)/,
      ),
    ).toBeInTheDocument();
  },
);

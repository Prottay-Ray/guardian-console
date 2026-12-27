import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import { instanceProblem, serviceRollout } from '@/test/health-records';
import { editorSession, flow, flowVersion, setting } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();
const graph = bookingFlow();

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/editor-sessions/:id', editorSession(graph)),
    http.put(api('/editor-sessions/:id/graph'), () => HttpResponse.json(editorSession(graph))),
    get('/flows/3', flow({ settings: [setting()] })),
    get('/flows/3/versions/7', { version: flowVersion(), graph }),
    get('/flows/3/environments/1/rollout', {
      settings: [],
      items: [serviceRollout({ problems: [instanceProblem()] })],
      stages: [],
    }),
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    ),
  );
});

it('says at the stage that it does not work where the flow runs, until its request changes', async () => {
  openPage('/editor/session-1');
  const stages = within(await screen.findByRole('list', { name: 'Stages' }, { timeout: 5000 }));
  expect(await stages.findAllByText('Does not work')).toHaveLength(1);
  await userEvent.click(stages.getByRole('button', { name: 'Initiate payment' }));
  const settings = within(screen.getByRole('complementary', { name: 'Settings' }));
  expect(
    settings.getByText('This stage does not work in Development, where version 1 runs'),
  ).toBeVisible();
  expect(settings.getByText(/Look for a mistake in the method and the path/)).toBeVisible();
  // It is no problem of the draft.
  expect(await screen.findByRole('button', { name: 'No problems' })).toBeInTheDocument();

  await userEvent.type(settings.getByRole('textbox', { name: 'Path' }), 's');
  await waitFor(() => expect(settings.queryByText(/does not work/)).not.toBeInTheDocument());
  expect(stages.queryByText('Does not work')).not.toBeInTheDocument();
});

it('says nothing at a stage that works, or where the flow is off', async () => {
  server.use(get('/flows/3', flow({ settings: [setting({ enabled: false })] })));
  openPage('/editor/session-1');
  await screen.findByRole('button', { name: 'No problems' }, { timeout: 5000 });
  expect(screen.queryByText(/[Dd]oes not work/)).not.toBeInTheDocument();
});

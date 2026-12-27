import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { updateStage, withValidator } from '@/features/flow-graph';
import { background, get, openPage } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession, flow, flowVersion } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();

it('says in the list and at the field that an earliest time has no effect', async () => {
  const graph = updateStage(bookingFlow(), KEYS.initiate, (it) =>
    withValidator(it, { delayMinMs: 3000 }),
  );
  const warning = {
    code: 'INVALID_TIMING',
    field: 'validator.delayMinMs',
    message: 'What the server says',
    stageKey: KEYS.initiate,
  };
  server.use(
    ...background(),
    get('/editor-sessions/:id', editorSession(graph)),
    get('/flows/3', flow()),
    get('/flows/3/versions/7', { version: flowVersion(), graph }),
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [warning] }),
    ),
  );
  openPage('/editor/session-1');
  const button = await screen.findByRole('button', { name: '1 warning' }, { timeout: 5000 });
  await userEvent.click(button);
  const text = /This earliest time has no effect, because Create booking keeps the run client-side/;
  const problems = within(screen.getByRole('region', { name: 'Problems' }));
  await userEvent.click(problems.getByRole('button', { name: text }));
  const settings = within(screen.getByRole('complementary', { name: 'Settings' }));
  expect(settings.getByText(text)).toBeVisible();
});

import { screen } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { background, get, openPage, page } from '@/test/app';
import { onlyMonitors, serviceRollout } from '@/test/health-records';
import { flow, flowVersion, setting } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const inProduction = setting({ id: 13, environmentId: 3, enforcementMode: 'ENFORCE' });
const ROLLOUT = '/flows/3/environments/3/rollout';

beforeEach(() =>
  server.use(
    ...background(),
    get('/flows/3', flow({ accessLevel: 'MANAGER', settings: [inProduction] })),
    get('/flows/3/versions', page([flowVersion()])),
  ),
);

const changeButton = { name: 'Change for Whole environment' };

it('shows the buttons only together with a problem, which would push them down', async () => {
  let isAnswered = false;
  server.use(
    http.get(api(ROLLOUT), async () => {
      // Long enough for the environments, which are loaded separately.
      await delay(400);
      isAnswered = true;
      return HttpResponse.json({
        items: [serviceRollout({ settingId: 13, problems: [onlyMonitors()] })],
        stages: [],
        settings: [],
      });
    }),
  );
  openPage('/flows/3?tab=environments');
  await screen.findByRole('button', changeButton);
  expect(isAnswered).toBe(true);
  expect(screen.getByText(/only monitors this flow/)).toBeInTheDocument();
});

it('does not keep the buttons from anybody when the answer is slow', async () => {
  server.use(http.get(api(ROLLOUT), () => delay('infinite')));
  openPage('/flows/3?tab=environments');
  expect(await screen.findByRole('button', changeButton, { timeout: 4000 })).toBeInTheDocument();
});

it('does not wait for the next attempt when the server cannot answer', async () => {
  server.use(http.get(api(ROLLOUT), () => problem(503, 'SERVICE_UNAVAILABLE')));
  openPage('/flows/3?tab=environments');
  expect(await screen.findByRole('button', changeButton)).toBeInTheDocument();
});

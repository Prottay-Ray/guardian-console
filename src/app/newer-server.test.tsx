import { screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import type { VersionDiff } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import {
  auditEvent,
  connections,
  credential,
  environment,
  flow,
  flowListItem,
  flowVersion,
  instance,
  member,
  personAccess,
  project,
  publication,
  publicationState,
  service,
  setting,
  user,
} from '@/test/records';
import { startMockServer } from '@/test/server';

/*
 * A server that is newer than this console chooses values that nobody here has heard of. Every page has
 * to stay, and to show them in words.
 */

const server = startMockServer();

/** Stands in for any value that this console does not know. */
const invented = (code: string) => code as never;
const status = invented('FROZEN_FOR_REVIEW');
const accessLevel = invented('GUEST_EDITOR');
const mode = invented('SHADOW_ONLY');

type StageNode = VersionDiff['addedStages'][number];

const graph = bookingFlow();
const [create] = graph.stages as [StageNode];
const newer: StageNode = {
  ...create,
  type: invented('EVENT_STREAM'),
  storagePolicy: invented('EDGE_STORE'),
  identifier: create.identifier && {
    ...create.identifier,
    resolutionPolicy: invented('HEADER_ONLY'),
  },
};
graph.stages[0] = newer;
const difference: VersionDiff = {
  addedConnectors: [],
  addedStages: [],
  changedSettings: ['maxDuration'],
  changedStages: [
    {
      stageKey: newer.stageKey,
      changedFields: ['type', 'storagePolicy', 'identifier', 'retries'],
      from: create,
      to: newer,
    },
  ],
  removedConnectors: [],
  removedStages: [],
};

beforeEach(() => {
  const settings = [
    setting({ enforcementMode: mode }),
    setting({ id: 12, environmentId: 3, enforcementMode: mode }),
  ];
  const newestVersion = { id: 8, version: 2, status, modifiedAt: '2026-01-01T00:00:00Z' };
  server.use(...background());
  server.use(
    // The role stays known here, because it opens the pages for administrators.
    get('/auth/me', user({ role: 'ADMIN' })),
    get('/environments', {
      items: [
        environment(),
        environment({ id: 2, name: 'Sandbox', type: invented('SALES_DEMO'), status }),
        environment({ id: 3, name: 'Production', type: 'PRODUCTION' }),
      ],
    }),
    get('/projects', { items: [project({ accessLevel })] }),
    get('/projects/1', project({ accessLevel: 'MANAGER' })),
    get('/projects/1/access', {
      items: [
        personAccess({
          status,
          accessLevel,
          grants: [{ source: invented('PARTNER_COMPANY'), accessLevel }],
        }),
      ],
    }),
    get('/projects/1/members', { items: [member({ accessLevel, status })] }),
    get('/projects/1/services', { items: [service({ status })] }),
    get('/flows', page([flowListItem({ status, settings, newestVersion, accessLevel })])),
    get('/flows/3', flow({ settings, newestVersion })),
    get('/flows/3/versions', page([flowVersion({ id: 8, version: 2, status }), flowVersion()])),
    get('/flows/3/versions/diff', difference),
    get('/flows/3/versions/7', { version: flowVersion(), graph: bookingFlow() }),
    get('/flows/3/versions/8', { version: flowVersion({ id: 8, version: 2, status }), graph }),
    get(
      '/flows/3/publications',
      page([publication({ after: publicationState({ enforcementMode: mode }) })]),
    ),
    get('/services', page([service({ status })])),
    get('/services/5', service({ status })),
    get('/services/5/connections', connections([{ environmentId: 1, connectedInstances: 1 }])),
    get('/services/5/credentials', page([credential({ status })])),
    get('/services/5/environments/1/instances', {
      items: [instance({ sdkName: 'guardian-cobol' })],
    }),
    get('/services/5/environments/:id/allowed-networks', { revision: 'r1', networks: [] }),
    get('/users', page([user({ role: invented('SECURITY_AUDITOR'), status })])),
    get('/agent-tokens', page([])),
    get('/agent-tokens/options', { enabled: true, url: 'http://localhost/mcp' }),
    get(
      '/audit-events',
      page([
        auditEvent({ actorType: invented('SCHEDULED_JOB'), objectType: invented('REPORT_PLAN') }),
      ]),
    ),
    get('/master-keys', {
      items: [{ id: 'k9', status, credentials: 2, removable: false }],
    }),
  );
});

/** A code of the server, such as SOME_NEW_MODE. */
const CODE = /\b[A-Z]{2,}(_[A-Z]+)+\b/;

it.each([
  ['/projects', 'Guest editor'],
  ['/projects/1?tab=people', 'Guest editor'],
  ['/flows', 'Shadow only'],
  ['/flows/3', 'Shadow only'],
  ['/flows/3?tab=versions', 'Frozen for review'],
  ['/flows/3?tab=history', 'Shadow only'],
  ['/flows/3/versions/8', 'Frozen for review'],
  ['/flows/3/compare?from=7&to=8', 'Edge store'],
  ['/services', 'Frozen for review'],
  ['/services/5', 'Frozen for review'],
  ['/environments', 'Sales demo'],
  ['/users', 'Security auditor'],
  ['/audit', 'Asha Admin'],
  ['/master-keys', 'Frozen for review'],
])('shows %s with values that only a newer server knows', async (path, text) => {
  openPage(path);
  await waitFor(() => expect(document.body).toHaveTextContent(text));
  expect(document.body.textContent).not.toMatch(CODE);
  expect(screen.queryByRole('button', { name: /try again|reload/i })).not.toBeInTheDocument();
});

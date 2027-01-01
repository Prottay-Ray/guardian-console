import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AgentToken, AuditEvent } from '@/api/types';
import { agentToken } from '@/test/agent-token';
import { browserTimeZone, formatDateTime } from '@/lib/date-time';
import { background, get, openPage, page } from '@/test/app';
import { auditEvent, flow, flowListItem, user } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const EXPIRES_AT = '2026-01-31T12:00:00Z';
const server = startMockServer();
const asha = user({ id: 2, displayName: 'Asha Admin', role: 'ADMIN' });
const vera = user({ id: 4, displayName: 'Vera Viewer', email: 'vera@example.test' });

beforeEach(() => {
  server.use(...background());
  server.use(get('/auth/me', asha), get('/users', page([asha, vera])));
});

/** Answers with these entries and keeps what was asked for. */
function answerWith(answer: (query: URLSearchParams) => AuditEvent[]) {
  const asked: URLSearchParams[] = [];
  server.use(
    http.get(api('/audit-events'), ({ request }) => {
      const query = new URL(request.url).searchParams;
      asked.push(query);
      return HttpResponse.json(page(answer(query)));
    }),
  );
  return asked;
}

const onFlow = { objectType: 'FLOW', objectId: 3, objectName: 'Checkout' } as const;
const inProduction = { ...onFlow, environmentId: 3, environmentName: 'Production' };
const onToken = {
  objectType: 'AGENT_TOKEN',
  objectId: 6,
  objectName: 'Claude on my laptop',
} as const;
/** A value of a server that is newer than this console. */
const invented = (value: string) => value as never;
const bySystem = {
  actorType: 'SYSTEM',
  actorId: null,
  actorName: null,
  objectType: 'USER',
  objectId: 4,
} as const;
const toVera = { affectedUserId: 4, affectedUserName: 'Vera Viewer' };
const onService = {
  objectType: 'SERVICE',
  objectId: 5,
  objectName: 'booking-service',
  environmentId: 1,
  environmentName: 'Development',
} as const;

const STORIES: [text: string, entry: Partial<AuditEvent>][] = [
  ['Asha Admin signed in', {}],
  [
    'Someone failed to sign in as Vera Viewer',
    { action: 'SIGN_IN_FAILED', actorType: 'UNKNOWN', actorId: null, actorName: null, ...toVera },
  ],
  [
    'Someone failed to sign in with an email address that no user has',
    { action: 'SIGN_IN_FAILED', actorType: 'UNKNOWN', actorId: null, actorName: null },
  ],
  [
    'Asha Admin deactivated the user Vera Viewer',
    {
      action: 'USER_UPDATED',
      ...toVera,
      changes: [{ field: 'status', before: 'ACTIVE', after: 'INACTIVE' }],
    },
  ],
  [
    'Asha Admin changed the user Vera ViewerRole: Member → changed to Administrator',
    {
      action: 'USER_UPDATED',
      ...toVera,
      changes: [{ field: 'role', before: 'MEMBER', after: 'ADMIN' }],
    },
  ],
  [
    'Asha Admin gave Vera Viewer Editor access to the flow Checkout',
    {
      action: 'FLOW_MEMBER_SET',
      ...onFlow,
      ...toVera,
      changes: [{ field: 'accessLevel', before: null, after: 'EDITOR' }],
    },
  ],
  [
    'The coding agent Claude on my laptop of Asha Admin saved a draft of version 2 of the flow Checkout',
    {
      action: 'DRAFT_SAVED',
      actorType: 'AGENT',
      agentTokenId: 6,
      agentName: 'Claude on my laptop',
      ...onFlow,
      changes: [{ field: 'version', before: null, after: '2' }],
    },
  ],
  [
    'Asha Admin published the flow Checkout to ProductionApplies to: Whole environmentMode: Enforce',
    {
      action: 'SETTING_CREATED',
      ...inProduction,
      changes: [
        { field: 'audienceIds', before: null, after: '' },
        { field: 'enabled', before: null, after: 'true' },
        { field: 'enforcementMode', before: null, after: 'ENFORCE' },
      ],
    },
  ],
  [
    'Asha Admin published version 3 of the flow Checkout to ProductionVersion: 2 → changed to 3',
    {
      action: 'SETTING_UPDATED',
      ...inProduction,
      version: 3,
      changes: [
        { field: 'version', before: '2', after: '3' },
        { field: 'versionId', before: '7', after: '8' },
      ],
    },
  ],
  [
    'Asha Admin removed version 2 of the flow Checkout from Production',
    { action: 'SETTING_REMOVED', ...inProduction, version: 2 },
  ],
  [
    'Version 2 of the flow Checkout started by itself in Production',
    {
      action: 'VERSION_STARTED',
      ...inProduction,
      actorType: 'SYSTEM',
      systemPart: 'VERSION_START',
      actorId: null,
      actorName: null,
      version: 2,
    },
  ],
  [
    'Asha Admin started version 2 of the flow Checkout in Production without waiting any longer for all instances',
    { action: 'VERSION_STARTED_ANYWAY', ...inProduction, version: 2 },
  ],
  [
    'Asha Admin cancelled version 2 of the flow Checkout in Production before it started',
    {
      action: 'PUBLICATION_CANCELLED',
      ...inProduction,
      version: 1,
      changes: [{ field: 'version', before: '2', after: '1' }],
    },
  ],
  [
    'Guardian added the user Asha AdminRole: Administrator',
    {
      action: 'USER_CREATED',
      ...bySystem,
      address: null,
      affectedUserId: 2,
      affectedUserName: 'Asha Admin',
      changes: [{ field: 'role', before: null, after: 'ADMIN' }],
    },
  ],
  [
    'Single sign-on added the user Vera ViewerRole: Member',
    {
      action: 'USER_CREATED',
      ...bySystem,
      ...toVera,
      changes: [{ field: 'role', before: null, after: 'MEMBER' }],
    },
  ],
  [
    'Guardian added the user Vera ViewerRole: Administrator',
    {
      action: 'USER_CREATED',
      ...bySystem,
      systemPart: 'SERVER_START',
      ...toVera,
      changes: [{ field: 'role', before: null, after: 'ADMIN' }],
    },
  ],
  [
    'Asha Admin encrypted 3 secrets of services again, with the master key k2',
    {
      action: 'SECRETS_RE_ENCRYPTED',
      objectType: 'MASTER_KEY',
      changes: [
        { field: 'credentials', before: null, after: '3' },
        { field: 'masterKeyId', before: 'k1', after: 'k2' },
      ],
    },
  ],
  [
    'Single sign-on changed the user Vera ViewerRole: Member → changed to AdministratorEmail changed',
    {
      action: 'USER_UPDATED',
      ...bySystem,
      systemPart: 'IDENTITY_PROVIDER',
      ...toVera,
      changes: [
        { field: 'email', before: null, after: null },
        { field: 'role', before: 'MEMBER', after: 'ADMIN' },
      ],
    },
  ],
  [
    'Asha Admin switched off the flow Checkout in Production',
    {
      action: 'SETTING_UPDATED',
      ...inProduction,
      changes: [{ field: 'enabled', before: 'true', after: 'false' }],
    },
  ],
  [
    'Asha Admin deleted the flow Old checkout',
    {
      action: 'FLOW_DELETED',
      ...onFlow,
      objectName: null,
      objectDeleted: true,
      changes: [{ field: 'name', before: 'Old checkout', after: null }],
    },
  ],
  [
    'Asha Admin finalized version 1 of a flow that was deleted',
    {
      action: 'VERSION_FINALIZED',
      ...onFlow,
      objectName: null,
      objectDeleted: true,
      changes: [{ field: 'version', before: null, after: '1' }],
    },
  ],
  [
    'Asha Admin replaced credential 7 with 8 for the service booking-service in Development',
    {
      action: 'CREDENTIAL_ROTATED',
      ...onService,
      changes: [{ field: 'credentialId', before: '7', after: '8' }],
    },
  ],
  [
    'Asha Admin changed the allowed networks of the service booking-service in Development' +
      'Allowed networks: Every network → changed to 10.0.0.0/8',
    {
      action: 'ALLOWED_NETWORKS_REPLACED',
      ...onService,
      changes: [{ field: 'networks', before: '', after: '10.0.0.0/8' }],
    },
  ],
  [
    'Asha Admin added the service booking-service to the project Main',
    {
      action: 'PROJECT_SERVICE_ADDED',
      objectType: 'PROJECT',
      objectId: 1,
      objectName: 'Main',
      changes: [{ field: 'serviceId', before: null, after: '5' }],
    },
  ],
  [
    'Asha Admin created the agent token Claude on my laptop' +
      `Projects: Project 7, Project 8Can only read: NoCan read the audit log: YesExpires: ${formatDateTime(EXPIRES_AT)} (${browserTimeZone()}, 31 Jan 2026, 12:00 PM UTC)`,
    {
      action: 'AGENT_TOKEN_CREATED',
      ...onToken,
      affectedUserId: 2,
      affectedUserName: 'Asha Admin',
      changes: [
        { field: 'expiresAt', before: null, after: EXPIRES_AT },
        { field: 'name', before: null, after: 'Claude on my laptop' },
        { field: 'projectIds', before: null, after: '7, 8' },
        { field: 'readOnly', before: null, after: 'false' },
        { field: 'readsAuditLog', before: null, after: 'true' },
      ],
    },
  ],
  [
    'Asha Admin created the agent token Claude on my laptop' +
      'Projects: Project 7Single flows: Flow 12, Flow 14',
    {
      action: 'AGENT_TOKEN_CREATED',
      ...onToken,
      affectedUserId: 2,
      affectedUserName: 'Asha Admin',
      changes: [
        { field: 'flowIds', before: null, after: '12, 14' },
        { field: 'projectIds', before: null, after: '7' },
      ],
    },
  ],
  // The second one is from before tokens for single flows.
  ...[
    { field: 'allFlows', before: null, after: 'true' },
    { field: 'projectIds', before: null, after: 'all' },
  ].map((change): [string, Partial<AuditEvent>] => [
    'Asha Admin created the agent token Claude on my laptop' +
      `${change.field === 'allFlows' ? 'Can reach' : 'Projects'}: All flows of the person, also later ones`,
    {
      action: 'AGENT_TOKEN_CREATED',
      ...onToken,
      affectedUserId: 2,
      affectedUserName: 'Asha Admin',
      changes: [change],
    },
  ]),
  [
    'Asha Admin revoked the agent token Claude on my laptop of Vera Viewer',
    { action: 'AGENT_TOKEN_REVOKED', ...onToken, ...toVera },
  ],
  [
    'Guardian revoked the agent token Claude on my laptop of Vera Viewer, because a copy of it was used',
    {
      action: 'AGENT_TOKEN_REVOKED',
      actorType: 'SYSTEM',
      actorId: null,
      actorName: null,
      systemPart: 'AGENT_SIGN_IN',
      ...onToken,
      ...toVera,
    },
  ],
  [
    'Asha Admin did something that this console does not know yet: ' +
      '“Flow paused”, the flow Checkout for Vera Viewer in ProductionReason: Holiday',
    {
      action: invented('FLOW_PAUSED'),
      ...inProduction,
      ...toVera,
      changes: [{ field: 'reason', before: null, after: 'Holiday' }],
    },
  ],
  [
    'Asha Admin did something that this console does not know yet: “Team created”, the team Payments',
    {
      action: invented('TEAM_CREATED'),
      actorType: invented('PARTNER'),
      objectType: invented('TEAM'),
      objectId: 1,
      objectName: 'Payments',
    },
  ],
  [
    'Asha Admin changed the user Vera ViewerRole: Member → changed to Auditor',
    {
      action: 'USER_UPDATED',
      ...toVera,
      changes: [{ field: 'role', before: 'MEMBER', after: 'AUDITOR' }],
    },
  ],
  [
    'Asha Admin gave Vera Viewer Owner access to the flow Checkout',
    {
      action: 'FLOW_MEMBER_SET',
      ...onFlow,
      ...toVera,
      changes: [{ field: 'accessLevel', before: null, after: 'OWNER' }],
    },
  ],
  [
    'Asha Admin published the flow Checkout to ProductionMode: Shadow',
    {
      action: 'SETTING_CREATED',
      ...inProduction,
      changes: [{ field: 'enforcementMode', before: null, after: 'SHADOW' }],
    },
  ],
];

describe('an entry', () => {
  it.each(STORIES)('says: %s', async (text, entry) => {
    answerWith(() => [auditEvent(entry)]);
    openPage('/audit');
    const table = await screen.findByRole('table', { name: 'Audit log' });
    await waitFor(() =>
      expect(within(table).getAllByRole('cell')[1]?.textContent.replace(/\s+/g, ' ')).toBe(text),
    );
  });

  it('names the flows that a token was limited to, as long as they exist', async () => {
    server.use(get('/flows', page([flowListItem({ id: 12, name: 'Booking' })])));
    answerWith(() => [
      auditEvent({
        action: 'AGENT_TOKEN_CREATED',
        ...onToken,
        changes: [{ field: 'flowIds', before: null, after: '12, 14' }],
      }),
    ]);
    openPage('/audit');
    expect(await screen.findByRole('link', { name: 'Booking' })).toHaveAttribute(
      'href',
      '/flows/12',
    );
    expect(screen.getByText(/^Single flows/)).toHaveTextContent('Single flows: Booking, Flow 14');
  });

  it('names what was deleted, without a link to nowhere', async () => {
    answerWith(() => [
      auditEvent({ id: 9, action: 'FLOW_DELETED', ...onFlow, objectDeleted: true }),
      auditEvent({
        id: 8,
        action: 'SETTING_CREATED',
        ...inProduction,
        version: 2,
        objectDeleted: true,
      }),
      auditEvent({ id: 7, action: 'FLOW_UPDATED', ...onFlow, objectId: 4, objectName: 'Refunds' }),
      auditEvent({
        id: 6,
        action: 'PROJECT_UPDATED',
        objectType: 'PROJECT',
        objectId: 99,
        objectName: 'Old project',
        objectDeleted: true,
      }),
    ]);
    openPage('/audit');
    expect(await screen.findByRole('link', { name: 'Refunds' })).toBeInTheDocument();
    expect(screen.getAllByText('Checkout')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Checkout' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Old project' })).not.toBeInTheDocument();
  });

  it('leads to what it is about', async () => {
    answerWith(() => [auditEvent({ action: 'FLOW_UPDATED', ...onFlow })]);
    openPage('/audit');
    expect(await screen.findByRole('link', { name: 'Checkout' })).toHaveAttribute(
      'href',
      '/flows/3',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Asha Admin' }));
    expect(await screen.findByRole('dialog', { name: 'Asha Admin' })).toBeInTheDocument();
  });
});

describe('the audit log', () => {
  const listTokens = (...tokens: AgentToken[]) =>
    server.use(get('/agent-tokens/all', page(tokens)));

  it('explains why an agent that only reads has no entry', async () => {
    answerWith(() => []);
    listTokens(agentToken({ id: 9 }), agentToken({ id: 6, name: 'Codex', lastUsedAt: EXPIRES_AT }));
    openPage('/audit?agent=6');
    expect(
      await screen.findByRole('heading', { name: 'Codex has not changed anything yet' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/reads or checks flows is not recorded/)).toHaveTextContent(
      `It was last used ${formatDateTime(EXPIRES_AT)}`,
    );
  });

  it('does not say so when another filter can be the reason', async () => {
    answerWith(() => []);
    listTokens(agentToken({ id: 6, name: 'Codex', lastUsedAt: null }));
    openPage('/audit?agent=6&from=2026-01-01');
    expect(await screen.findByRole('heading', { name: 'No entry matches' })).toBeInTheDocument();
  });

  it('shows what one coding agent did, and leads to its token', async () => {
    listTokens(agentToken({ id: 6, lastUsedAt: EXPIRES_AT }));
    const asked = answerWith(() => [
      auditEvent({
        action: 'DRAFT_SAVED',
        actorType: 'AGENT',
        agentTokenId: 6,
        agentName: 'Claude on my laptop',
        ...onFlow,
      }),
    ]);
    openPage('/audit?agent=6');
    expect(await screen.findByRole('link', { name: 'Claude on my laptop' })).toHaveAttribute(
      'href',
      '/agent-tokens?view=all&person=2&token=6',
    );
    expect(asked[0]?.get('agentTokenId')).toBe('6');
    expect(
      screen.getByText(/^Only what the coding agent Claude on my laptop changed/),
    ).toBeInTheDocument();
    expect(screen.getByText(/reads or checks flows is not recorded/)).toBeInTheDocument();
    expect(await screen.findByText(/It was last used/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
    await waitFor(() => expect(asked.at(-1)?.has('agentTokenId')).toBe(false));
  });

  it('can be about one flow, service or project, chosen by its name', async () => {
    server.use(get('/flows', page([flow({ name: 'Checkout' })])));
    const asked = answerWith(() => [auditEvent(onFlow)]);
    openPage('/audit');
    const about = await screen.findByRole('combobox', { name: 'About' });
    await userEvent.click(about);
    await userEvent.click(await screen.findByRole('option', { name: /^Checkout/ }));
    await waitFor(() => expect(asked.at(-1)?.get('objectId')).toBe('3'));
    expect(asked.at(-1)?.get('objectType')).toBe('FLOW');
    await userEvent.click(about);
    await userEvent.click(await screen.findByRole('option', { name: /^booking-service/ }));
    await waitFor(() => expect(asked.at(-1)?.get('objectType')).toBe('SERVICE'));
    expect(asked.at(-1)?.get('objectId')).toBe('5');
  });

  it('says so when it is about something that was deleted', async () => {
    server.use(get('/flows', page([])));
    answerWith(() => []);
    openPage('/audit?flow=3');
    const about = await screen.findByRole('combobox', { name: 'About' });
    await waitFor(() => expect(about).toHaveTextContent('Flow 3, deleted'));
  });

  it('is only for administrators', async () => {
    server.use(get('/auth/me', vera));
    const asked = answerWith(() => []);
    openPage('/audit');
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Audit log');
    expect(asked).toHaveLength(0);
  });

  it('is filtered by what people look for', async () => {
    const asked = answerWith(() => []);
    openPage('/audit?activity=publishing&environment=3&from=2026-01-31&to=2026-01-31&flow=3');
    expect(await screen.findByText('No entry matches')).toBeInTheDocument();
    const [query] = asked;
    expect(query?.getAll('action')).toEqual([
      'SETTING_CREATED',
      'SETTING_UPDATED',
      'SETTING_REMOVED',
      'VERSION_STARTED',
      'VERSION_STARTED_ANYWAY',
      'PUBLICATION_CANCELLED',
    ]);
    expect(Object.fromEntries(query ?? [])).toMatchObject({
      environmentId: '3',
      objectType: 'FLOW',
      objectId: '3',
      from: new Date(2026, 0, 31).toISOString(),
      to: new Date(2026, 1, 1).toISOString(),
    });
  });

  it('shows what someone did and what was done to them, from their page', async () => {
    const asked = answerWith((query) =>
      query.has('actorId')
        ? [
            auditEvent({ id: 9, actorId: 4, actorName: 'Vera Viewer', action: 'SIGNED_OUT' }),
            auditEvent({ id: 7, actorId: 4, actorName: 'Vera Viewer' }),
          ]
        : [auditEvent({ id: 8, action: 'PASSWORD_LINK_CREATED', ...toVera })],
    );
    openPage('/users?user=4');
    await userEvent.click(
      await screen.findByRole('link', { name: 'Everything about Vera Viewer in the audit log' }),
    );
    const table = await screen.findByRole('table', { name: 'Audit log' });
    expect(
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[1]?.textContent),
    ).toEqual([
      'Vera Viewer signed out',
      'Asha Admin created a link to set the password of Vera Viewer',
      'Vera Viewer signed in',
    ]);
    expect(asked.map((query) => query.get('actorId') ?? query.get('affectedUserId'))).toEqual([
      '4',
      '4',
    ]);
  });
});

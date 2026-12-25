import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditEvent } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { auditEvent, user } from '@/test/records';
import { api, startMockServer } from '@/test/server';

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
    'A coding agent of Asha Admin saved a draft of version 2 of the flow Checkout',
    {
      action: 'DRAFT_SAVED',
      actorType: 'AGENT',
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
      changes: [{ field: 'name', before: 'Old checkout', after: null }],
    },
  ],
  [
    'Asha Admin finalized version 1 of a flow that was deleted',
    {
      action: 'VERSION_FINALIZED',
      ...onFlow,
      objectName: null,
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

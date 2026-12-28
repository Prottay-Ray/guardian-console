import { expect, type Page } from '@playwright/test';
import type { components } from '../../src/api/schema.gen';
import type {
  AccessLevel,
  EditorSession,
  EnforcementMode,
  Environment,
  Flow,
  FlowGraph,
  FlowSetting,
  FlowVersion,
  IssuedCredential,
  PasswordLink,
  Project,
  Service,
  User,
} from '../../src/api/types';
import type { Connection } from './sdk';
import { bookingFlow } from '../../src/test/booking-flow';

export type Schemas = components['schemas'];

/** What a test needs in addition when it uses `untilVersionsStart`. */
export const LONGEST_START_MS = 110_000;

/** Prepares data through the API, with the session and the CSRF token of the page. */
export class TestApi {
  constructor(private readonly page: Page) {}

  async send<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    data?: unknown,
  ): Promise<T> {
    await this.page.request.get('/api/v1/auth/csrf');
    const { cookies } = await this.page.context().storageState();
    const token = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? '';
    const response = await this.page.request.fetch(`/api/v1${path}`, {
      method,
      data: data ?? (method === 'GET' ? undefined : {}),
      headers: { 'X-XSRF-TOKEN': decodeURIComponent(token) },
    });
    if (!response.ok()) {
      throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    }
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  /** The project that the server starts with. Tests share it unless they are about projects. */
  async mainProject(): Promise<number> {
    const { items } = await this.send<{ items: Project[] }>('GET', '/projects');
    const ids = items.map(({ id }) => id);
    return Math.min(...ids);
  }

  /** A service that the flows of a project can use. */
  async createService(name: string, projectId?: number): Promise<Service> {
    const service = await this.send<Service>('POST', '/services', { name });
    const id = projectId ?? (await this.mainProject());
    await this.send('PUT', `/projects/${id}/services/${service.id}`);
    return service;
  }

  async createDraft(
    name: string,
    graph: FlowGraph,
    projectId?: number,
  ): Promise<{ session: EditorSession; version: FlowVersion }> {
    const session = await this.send<EditorSession>('POST', '/editor-sessions', {
      name,
      projectId: projectId ?? (await this.mainProject()),
    });
    const { editRevision } = await this.send<EditorSession>(
      'PUT',
      `/editor-sessions/${session.id}/graph`,
      { editRevision: session.editRevision, graph },
    );
    const version = await this.send<FlowVersion>('POST', `/editor-sessions/${session.id}/save`, {
      editRevision,
    });
    return { session, version };
  }

  /** A flow whose first version can be published. */
  async createFinalized(name: string, graph: FlowGraph, projectId?: number): Promise<FlowVersion> {
    const { session } = await this.createDraft(name, graph, projectId);
    return this.send<FlowVersion>('POST', `/editor-sessions/${session.id}/finalize`, {
      editRevision: session.editRevision + 1,
    });
  }

  async environment(name: string): Promise<Environment> {
    const { items } = await this.send<{ items: Environment[] }>('GET', '/environments');
    const found = items.find((it) => it.name === name);
    if (!found) {
      throw new Error(`The test server has no environment ${name}`);
    }
    return found;
  }

  /** What an instance of the service needs to ask for its flows. */
  async connect(service: Service, environment: string): Promise<Connection> {
    const { id: environmentId } = await this.environment(environment);
    const path = `/services/${service.id}/credentials`;
    const issued = await this.send<IssuedCredential>('POST', path, { environmentId });
    const port = process.env.E2E_SERVER_PORT ?? '8080';
    return {
      serverUrl: `http://localhost:${port}`,
      serviceName: service.name,
      credentialId: String(issued.credentialId),
      secret: issued.secret,
    };
  }

  async publish(
    { flowId, id }: FlowVersion,
    environment: string,
    options: { audienceIds?: string[]; enforcementMode?: EnforcementMode } = {},
  ): Promise<Flow> {
    const { id: environmentId } = await this.environment(environment);
    return this.send<Flow>('POST', `/flows/${flowId}/environments/${environmentId}/settings`, {
      versionId: id,
      ...options,
    });
  }

  /** Changes the only setting of a flow. What is left out stays as it is. */
  async changeSetting(
    { flowId }: FlowVersion,
    changes: Partial<Pick<FlowSetting, 'versionId' | 'audienceIds' | 'enabled'>>,
  ): Promise<void> {
    const { settings } = await this.send<Flow>('GET', `/flows/${flowId}`);
    const [setting] = settings;
    if (!setting) {
      throw new Error('The flow has no setting');
    }
    const { id, environmentId, revision, versionId, audienceIds, enforcementMode, enabled } =
      setting;
    await this.send('PUT', `/flows/${flowId}/environments/${environmentId}/settings/${id}`, {
      ...{ revision, versionId, audienceIds, enforcementMode, enabled },
      ...changes,
    });
  }

  /** The next version of a flow, which can be published. */
  async finalizeNext({ flowId }: FlowVersion, graph: FlowGraph): Promise<FlowVersion> {
    const session = await this.send<EditorSession>('POST', '/editor-sessions', { flowId });
    const path = `/editor-sessions/${session.id}`;
    const { editRevision } = await this.send<EditorSession>('PUT', `${path}/graph`, {
      editRevision: session.editRevision,
      graph,
    });
    return this.send<FlowVersion>('POST', `${path}/finalize`, { editRevision });
  }

  /**
   * Waits until versions start as they do in daily use. After the server has started, it listens for 90
   * seconds so that it misses no instance, and starts nothing before that.
   */
  async untilVersionsStart(): Promise<void> {
    const service = await this.createService(unique('nobody'));
    const version = await this.createFinalized(unique('Starts'), flowFor(service.id));
    await this.publish(version, 'Development');
    await expect
      .poll(
        async () => {
          const { settings } = await this.send<Flow>('GET', `/flows/${version.flowId}`);
          return settings[0]?.start.state;
        },
        { timeout: LONGEST_START_MS },
      )
      .toBe('STARTED');
  }

  /** Creates an account that can sign in, but has no access to anything yet. */
  async createMember(name: string): Promise<{ user: User; email: string; password: string }> {
    const email = `${unique('member')}@example.test`;
    const user = await this.send<User>('POST', '/users', {
      displayName: name,
      email,
      role: 'MEMBER',
    });
    const link = await this.send<PasswordLink>('POST', `/users/${user.id}/password-link`);
    // Only a server without email hands it out.
    if (link.url === null) {
      throw new Error('Turn email off on the test server');
    }
    const secret = new URLSearchParams(new URL(link.url).hash.slice(1));
    const password = `${unique('password')}-${unique('more')}`;
    await this.send('POST', '/auth/set-password', {
      userId: user.id,
      token: secret.get('token'),
      password,
    });
    return { user, email, password };
  }

  async giveAccess(
    target: `/projects/${number}` | `/flows/${number}`,
    user: User,
    accessLevel: AccessLevel,
  ): Promise<void> {
    await this.send('PUT', `${target}/members/${user.id}`, { accessLevel });
  }
}

/**
 * Names are never reused, so tests can run side by side and again on the same server. Passwords are made of it too, so
 * nobody may be able to guess it.
 */
export function unique(name: string): string {
  return `${name}-${Date.now().toString(36)}${crypto.randomUUID().slice(0, 8)}`;
}

export function flowFor(serviceId: number): FlowGraph {
  const graph = bookingFlow();
  return { ...graph, stages: graph.stages.map((stage) => ({ ...stage, serviceId })) };
}

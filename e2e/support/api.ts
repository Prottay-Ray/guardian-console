import type { Page } from '@playwright/test';
import type { components } from '../../src/api/schema.gen';
import type { EditorSession, FlowGraph, FlowVersion, Service } from '../../src/api/types';
import { bookingFlow } from '../../src/test/booking-flow';

export type Schemas = components['schemas'];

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

  createService(name: string): Promise<Service> {
    return this.send<Service>('POST', '/services', { name });
  }

  async createDraft(
    name: string,
    graph: FlowGraph,
  ): Promise<{ session: EditorSession; version: FlowVersion }> {
    const session = await this.send<EditorSession>('POST', '/editor-sessions', { name });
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
}

/** Names are never reused, so tests can run side by side and again on the same server. */
export function unique(name: string): string {
  return `${name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function flowFor(serviceId: number): FlowGraph {
  const graph = bookingFlow();
  return { ...graph, stages: graph.stages.map((stage) => ({ ...stage, serviceId })) };
}

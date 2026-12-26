import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page } from '@playwright/test';
import type { AgentOptions } from '../../src/api/types';
import { TestAgent } from './agent';
import { TestApi } from './api';

interface Endpoints {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
}

/**
 * A program that signs in with the browser as Claude Code does: it finds out how, registers itself,
 * and waits for the browser on a port of this computer.
 */
export class TestProgram {
  private readonly verifier = randomBytes(32).toString('base64url');
  private readonly state = randomBytes(8).toString('hex');
  private clientId = '';

  private constructor(
    private readonly url: string,
    private readonly endpoints: Endpoints,
    private readonly server: Server,
    private readonly answer: Promise<URLSearchParams>,
  ) {}

  static async start(page: Page, name: string): Promise<TestProgram> {
    const { url } = await new TestApi(page).send<AgentOptions>('GET', '/agent-tokens/options');
    const refused = await fetch(url, { method: 'POST', body: '{}' });
    expect(refused.status).toBe(401);
    const hint = refused.headers.get('WWW-Authenticate') ?? '';
    const metadata = /resource_metadata="([^"]+)"/.exec(hint)?.[1] ?? '';
    const resource = await getJson<{ authorization_servers: string[] }>(metadata);
    const issuer = new URL(resource.authorization_servers[0] ?? '');
    const endpoints = await getJson<Endpoints>(
      `${issuer.origin}/.well-known/oauth-authorization-server${issuer.pathname}`,
    );
    let receive: (answer: URLSearchParams) => void;
    const answer = new Promise<URLSearchParams>((resolve) => (receive = resolve));
    const server = createServer((request, response) => {
      const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost');
      if (pathname === '/callback') {
        receive(searchParams);
      }
      response.setHeader('Content-Type', 'text/html');
      response.end('<title>The program</title><h1>Back in the program</h1>');
    });
    await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
    const program = new TestProgram(url, endpoints, server, answer);
    const registered = await fetch(endpoints.registration_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: name, redirect_uris: [program.callback] }),
    });
    expect(registered.status).toBe(201);
    program.clientId = ((await registered.json()) as { client_id: string }).client_id;
    return program;
  }

  /** Where the program sends the browser. */
  signInAddress(scope = 'guardian:read guardian:write'): string {
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.callback,
      scope,
      state: this.state,
      resource: this.url,
      code_challenge: createHash('sha256').update(this.verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    return `${this.endpoints.authorization_endpoint}?${query}`;
  }

  /** What the browser brought back. */
  async result(): Promise<URLSearchParams> {
    const answer = await this.answer;
    expect(answer.get('state')).toBe(this.state);
    return answer;
  }

  /** Turns the code into a token, and works with it. */
  async connect(): Promise<TestAgent> {
    const response = await fetch(this.endpoints.token_endpoint, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: (await this.result()).get('code') ?? '',
        redirect_uri: this.callback,
        client_id: this.clientId,
        code_verifier: this.verifier,
      }),
    });
    expect(response.status).toBe(200);
    const { access_token } = (await response.json()) as { access_token: string };
    return new TestAgent(this.url, access_token);
  }

  stop(): void {
    this.server.close();
  }

  private get callback(): string {
    return `http://localhost:${(this.server.address() as AddressInfo).port}/callback`;
  }
}

async function getJson<T>(address: string): Promise<T> {
  const response = await fetch(address);
  expect(response.status, address).toBe(200);
  return (await response.json()) as T;
}

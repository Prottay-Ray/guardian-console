import type { Page } from '@playwright/test';
import { unique } from './api';

/*
 * The identity provider of a test server that `e2e/server/start.sh sso` has started. Its people are
 * made through the provider's own API, as an administrator there would do.
 */

const url = process.env.E2E_KEYCLOAK_URL;

export const hasProvider = Boolean(url);

export interface Person {
  name: string;
  email: string;
  password: string;
}

export async function createPerson(name: string): Promise<Person> {
  const person = {
    name,
    email: `${unique('person')}@example.test`,
    password: `${unique('password')}-${unique('more')}`,
  };
  const [firstName, ...others] = name.split(' ');
  await send('/admin/realms/guardian/users', {
    headers: { Authorization: `Bearer ${await adminToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: person.email,
      email: person.email,
      emailVerified: true,
      enabled: true,
      firstName,
      lastName: others.join(' '),
      credentials: [{ type: 'password', value: person.password, temporary: false }],
    }),
  });
  return person;
}

async function adminToken(): Promise<string> {
  const response = await send('/realms/guardian/protocol/openid-connect/token', {
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: 'test-setup',
      client_secret: process.env.E2E_KEYCLOAK_SECRET ?? '',
    }),
  });
  const { access_token: token } = (await response.json()) as { access_token: string };
  return token;
}

async function send(path: string, request: RequestInit): Promise<Response> {
  const response = await fetch(`${url}${path}`, { method: 'POST', ...request });
  if (!response.ok) {
    throw new Error(`Keycloak ${path}: ${response.status} ${await response.text()}`);
  }
  return response;
}

/** Fills in the page of the provider. When it only confirms, it knows the person already. */
export async function signInAtProvider(page: Page, { email, password }: Person): Promise<void> {
  await page.getByRole('button', { name: 'Sign In' }).waitFor();
  const username = page.locator('input#username');
  if (await username.isVisible()) {
    await username.fill(email);
  }
  await page.locator('input#password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => server.use(...background()));

describe('resetting the own password', () => {
  it('emails a link after a confirmation, and changes nothing yet', async () => {
    const bodies: JsonBodyType[] = [];
    server.use(
      get('/auth/options', { emailEnabled: true }),
      http.post(api('/auth/forgot-password'), async ({ request }) => {
        bodies.push((await request.json()) as JsonBodyType);
        return bodies.length === 1
          ? problem(429, 'RATE_LIMITED')
          : new HttpResponse(null, { status: 202 });
      }),
    );
    const router = openPage('/account');
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/You stay signed in until/);
    expect(bodies).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Send email' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Detail of rate limited');
    await userEvent.click(screen.getByRole('button', { name: 'Send email' }));
    expect(
      await screen.findByText(/We sent a link and a code to editor@example.test/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(bodies.at(-1)).toEqual({ email: 'editor@example.test' });
    expect(router.state.location.pathname).toBe('/account');
  });

  it('is not offered when the server sends no emails', async () => {
    openPage('/account');
    expect(await screen.findByRole('button', { name: 'Change password' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset password' })).not.toBeInTheDocument();
  });
});

it('shows the address without a way to change it, and says who can', async () => {
  openPage('/account');
  expect(
    await screen.findByText('An administrator can change your name, email address and role.'),
  ).toBeInTheDocument();
  expect(within(screen.getByRole('main')).getByText('editor@example.test')).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

describe('with single sign-on', () => {
  const provider = (rolesManaged: boolean) =>
    get('/auth/options', { emailEnabled: true, ssoName: 'Okta', rolesManaged });

  it('says where the password is, and who decides what', async () => {
    server.use(provider(true), get('/auth/me', user({ linked: true })));
    openPage('/account');
    expect(await screen.findByText(/Change your password in Okta/)).toBeInTheDocument();
    expect(screen.getByText(/Your email address and your role come from Okta/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
  });

  it('keeps the password of an emergency account', async () => {
    server.use(provider(false), get('/auth/me', user({ role: 'ADMIN', emergency: true })));
    openPage('/account');
    expect(await screen.findByLabelText('Current password')).toBeInTheDocument();
  });
});

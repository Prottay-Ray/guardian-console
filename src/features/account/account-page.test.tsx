import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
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
    expect(await screen.findByRole('alert')).toHaveTextContent('Detail of RATE_LIMITED');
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

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { api, problem, startMockServer } from '@/test/server';
import { useTypedEmail } from './password-email';

const server = startMockServer();
const SENT =
  'If an account exists for this address, we sent a link and a code. They work for 30 minutes.';
const PASSWORD = 'correct horse battery';

beforeEach(() => {
  useTypedEmail.setState({ email: '' });
  server.use(...background());
});

const turnEmailOn = () => server.use(get('/auth/options', { emailEnabled: true }));

/** Collects what is sent to this address. */
function record(path: string, respond: (count: number) => Response) {
  const bodies: JsonBodyType[] = [];
  server.use(
    http.post(api(path), async ({ request }) => {
      bodies.push((await request.json()) as JsonBodyType);
      return respond(bodies.length);
    }),
  );
  return bodies;
}

const accepted = () => new HttpResponse(null, { status: 202 });
const done = () => new HttpResponse(null, { status: 204 });

describe('signing in', () => {
  it('leads to a new password when the server sends emails', async () => {
    turnEmailOn();
    const router = openPage('/sign-in');
    await userEvent.type(await screen.findByLabelText('Email'), 'eli@example.test');
    await userEvent.click(await screen.findByRole('link', { name: 'Forgot password?' }));
    expect(await screen.findByRole('button', { name: 'Send link' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('eli@example.test');
    expect(router.state.location.href).toBe('/forgot-password');
    expect(JSON.stringify(window.history.state)).not.toContain('eli@');
  });

  it('names an administrator when the server sends no emails', async () => {
    openPage('/sign-in');
    expect(await screen.findByText(/Ask a Guardian administrator for a link/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Forgot password?' })).not.toBeInTheDocument();
  });

  it('works as without email when the server does not say', async () => {
    server.use(http.get(api('/auth/options'), () => problem(503, 'DEPENDENCY_UNAVAILABLE')));
    openPage('/sign-in');
    expect(await screen.findByText(/Ask a Guardian administrator for a link/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('does not wait for the answer about emails', async () => {
    server.use(http.get(api('/auth/options'), () => new Promise<never>(() => undefined)));
    openPage('/sign-in');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(screen.queryByText(/administrator/)).not.toBeInTheDocument();
  });
});

describe('forgotten password', () => {
  it('says the same for every address, and can send again', async () => {
    turnEmailOn();
    const bodies = record('/auth/forgot-password', accepted);
    openPage('/forgot-password');
    await userEvent.type(await screen.findByLabelText('Email'), 'nobody@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText(SENT)).toBeInTheDocument();
    expect(screen.getByText(/spam folder/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send again' }));
    expect(await screen.findByText('Sent again, if the account exists.')).toBeInTheDocument();
    expect(bodies).toEqual([{ email: 'nobody@example.test' }, { email: 'nobody@example.test' }]);

    await userEvent.click(screen.getByRole('button', { name: 'Use another address' }));
    expect(screen.getByLabelText('Email')).toHaveValue('nobody@example.test');
    await userEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('asks for a valid address before it sends anything', async () => {
    turnEmailOn();
    const bodies = record('/auth/forgot-password', accepted);
    openPage('/forgot-password');
    await userEvent.type(await screen.findByLabelText('Email'), 'eli');
    await userEvent.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
  });

  it('says when there were too many requests', async () => {
    turnEmailOn();
    record('/auth/forgot-password', () => problem(429, 'RATE_LIMITED'));
    openPage('/forgot-password');
    await userEvent.type(await screen.findByLabelText('Email'), 'eli@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Detail of rate limited');
    expect(screen.queryByText(SENT)).not.toBeInTheDocument();
  });

  it('names an administrator when the server sends no emails', async () => {
    openPage('/forgot-password');
    expect(await screen.findByText(/Ask a Guardian administrator/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });
});

describe('setting a password', () => {
  const openLink = (check: { usable: boolean; codeRequired: boolean }) => {
    server.use(http.post(api('/auth/set-password/check'), () => HttpResponse.json(check)));
    return openPage('/set-password#user=5&token=secret-token');
  };
  const typePasswords = async () => {
    await userEvent.type(await screen.findByLabelText('New password'), PASSWORD);
    await userEvent.type(screen.getByLabelText('Repeat password'), PASSWORD);
  };
  const submit = () => userEvent.click(screen.getByRole('button', { name: 'Set password' }));

  it('asks for no code when an administrator passed on the link', async () => {
    const bodies = record('/auth/set-password', done);
    const router = openLink({ usable: true, codeRequired: false });
    await typePasswords();
    expect(screen.queryByLabelText('One-time code')).not.toBeInTheDocument();
    await submit();
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(bodies).toEqual([{ userId: 5, token: 'secret-token', password: PASSWORD }]);
  });

  it('sends the code of an emailed link as text, without spaces', async () => {
    const bodies = record('/auth/set-password', done);
    const router = openLink({ usable: true, codeRequired: true });
    const code = await screen.findByLabelText('One-time code');
    expect(code).toHaveAttribute('inputmode', 'numeric');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await userEvent.click(code);
    await userEvent.paste(' 012 345 ');
    expect(code).toHaveValue('012345');
    await typePasswords();
    await submit();
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(bodies).toEqual([
      { userId: 5, token: 'secret-token', code: '012345', password: PASSWORD },
    ]);
  });

  it('asks for all digits before it uses up an attempt', async () => {
    const bodies = record('/auth/set-password', done);
    openLink({ usable: true, codeRequired: true });
    await userEvent.type(await screen.findByLabelText('One-time code'), '123');
    await typePasswords();
    await submit();
    expect(await screen.findByText('Enter the 6 digits from the email')).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
  });

  it('keeps the passwords after a wrong code, until the link is cancelled', async () => {
    turnEmailOn();
    record('/auth/set-password', (count) =>
      problem(400, count === 1 ? 'INVALID_PASSWORD_CODE' : 'INVALID_PASSWORD_TOKEN'),
    );
    openLink({ usable: true, codeRequired: true });
    const code = await screen.findByLabelText('One-time code');
    await userEvent.type(code, '111111');
    await typePasswords();
    await submit();
    await waitFor(() =>
      expect(code).toHaveAccessibleDescription(/Detail of invalid password code/),
    );
    expect(code).toHaveFocus();
    expect(screen.getByLabelText('New password')).toHaveValue(PASSWORD);
    expect(screen.getByLabelText('Repeat password')).toHaveValue(PASSWORD);

    await submit();
    expect(await screen.findByText(/invalid, has expired or was already used/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('link', { name: 'Request a new link' }));
    expect(await screen.findByRole('button', { name: 'Send link' })).toBeInTheDocument();
  });

  it('asks for the code later when the link could not be checked', async () => {
    server.use(http.post(api('/auth/set-password/check'), () => problem(500, 'UNKNOWN')));
    record('/auth/set-password', () => problem(400, 'INVALID_PASSWORD_CODE'));
    openPage('/set-password#user=5&token=secret-token');
    await typePasswords();
    expect(screen.queryByLabelText('One-time code')).not.toBeInTheDocument();
    await submit();
    expect(await screen.findByLabelText('One-time code')).toHaveFocus();
    expect(screen.getByLabelText('New password')).toHaveValue(PASSWORD);
  });

  it('names an administrator for an unusable link when the server sends no emails', async () => {
    openLink({ usable: false, codeRequired: false });
    expect(await screen.findByText(/Ask a Guardian administrator for a new one/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Request a new link' })).not.toBeInTheDocument();
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureClient } from '@/api/client';
import { usersApi } from '@/api/endpoints';
import { ActionCancelledError } from '@/api/errors';
import { askToConfirm, useSession } from '@/features/auth';
import { background, get, openPage } from '@/test/app';
import { user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const linked = user({ linked: true });
const close = vi.fn();
const open = vi.fn<typeof window.open>();

beforeEach(() => {
  server.use(...background());
  server.use(
    get('/auth/options', { emailEnabled: false, ssoName: 'Okta', rolesManaged: false }),
    get('/auth/me', linked),
  );
  vi.spyOn(window, 'close').mockImplementation(close);
  vi.spyOn(window, 'open').mockImplementation(open);
  open.mockReturnValue({ opener: window } as Window);
  configureClient({
    onAnswer: vi.fn(),
    onUnauthenticated: vi.fn(),
    onNetworkNotAllowed: vi.fn(),
    confirmIdentity: askToConfirm,
  });
});
afterEach(() => useSession.setState({ expired: false }));

const signOut = () => server.use(http.get(api('/auth/me'), () => problem(401, 'UNAUTHENTICATED')));
const button = (name: string) => screen.findByRole('button', { name });

/** What the second tab says when it is done. */
function answerFromTab(error: string | null) {
  const channel = new BroadcastChannel('guardian-provider');
  channel.postMessage({ error });
  channel.close();
}

/** What a tab says to the others. */
function listen() {
  const channel = new BroadcastChannel('guardian-provider');
  return new Promise((resolve) => {
    channel.onmessage = ({ data }) => {
      channel.close();
      resolve(data);
    };
  });
}

describe('the sign-in page', () => {
  it('leads to the provider, and back to where someone wanted to go', async () => {
    signOut();
    openPage('/flows/3?view=history#top');
    const link = await screen.findByRole('link', { name: 'Sign in with Okta' });
    expect(link).toHaveAttribute('href', '/api/v1/auth/sso?returnTo=%2Fflows%2F3%3Fview%3Dhistory');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('keeps the form for the emergency account within reach', async () => {
    signOut();
    openPage('/sign-in');
    await userEvent.click(await button('Sign in with a password instead'));
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByText(/such as the emergency account/)).toBeInTheDocument();
    await userEvent.click(await button('Sign in with Okta instead'));
    expect(screen.getByRole('link', { name: 'Sign in with Okta' })).toHaveFocus();
  });

  it('says what to do after an error', async () => {
    signOut();
    openPage('/sign-in?error=ACCOUNT_UNKNOWN&to=/services');
    expect(await screen.findByRole('alert')).toHaveTextContent(/administrator to add you/);
    expect(screen.getByRole('link', { name: 'Sign in with Okta' })).toHaveAttribute(
      'href',
      expect.stringContaining('returnTo=%2Fservices'),
    );
  });

  it('asks for the password at once when the account needs it', async () => {
    signOut();
    openPage('/sign-in?error=EMERGENCY_ACCOUNT');
    expect(await screen.findByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/only works with its password/);
  });

  it('has a text for an error that only a newer server knows', async () => {
    signOut();
    openPage('/sign-in?error=SOMETHING_NEW');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Signing in with Okta did not work. Try again.',
    );
  });

  it('leads back when someone is still signed in', async () => {
    openPage('/sign-in?error=PROVIDER_REFUSED&to=/account');
    expect(await screen.findByText(/You are still signed in as Eli Editor/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Guardian' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(screen.queryByRole('link', { name: /^Sign in/ })).not.toBeInTheDocument();
  });
});

describe('signing in while a part of Guardian is down', () => {
  const OUTAGE = '/sign-in?error=DEPENDENCY_UNAVAILABLE';
  beforeEach(() => {
    server.use(http.get(api('/auth/me'), () => problem(503, 'DEPENDENCY_UNAVAILABLE')));
  });

  it('says so, and lets people try again to get where they wanted', async () => {
    openPage(`${OUTAGE}&to=%2Fflows%2F3`);
    const title = await screen.findByRole('heading', { name: 'Guardian does not answer' });
    expect(title).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/api/v1/auth/sso?returnTo=%2Fflows%2F3',
    );
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  });

  it('tells the tab with the work when the provider sends people back into it', async () => {
    const heard = listen();
    openPage(`${OUTAGE}&to=`);
    expect(await heard).toEqual({ error: 'DEPENDENCY_UNAVAILABLE' });
    expect(close).toHaveBeenCalled();
    expect(await screen.findByText(/Is your work open in another tab/)).toBeInTheDocument();
  });

  it('never leads to another site', async () => {
    openPage(`${OUTAGE}&to=https%3A%2F%2Fevil.example`);
    expect(await screen.findByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/api/v1/auth/sso?returnTo=%2F',
    );
  });
});

describe('the end of the second tab', () => {
  it('tells the other tab, and closes', async () => {
    const heard = listen();
    openPage('/sign-in/done');
    expect(await heard).toEqual({ error: null });
    expect(close).toHaveBeenCalled();
    expect(await screen.findByText(/Close this tab/)).toBeInTheDocument();
  });

  it('passes on what went wrong', async () => {
    const heard = listen();
    openPage('/sign-in?error=OTHER_PERSON&to=/sign-in/done');
    expect(await heard).toEqual({ error: 'OTHER_PERSON' });
    // Until the name of the provider has come, the text does without it.
    expect(await screen.findByText(/Somebody else is signed in to Okta/)).toBeVisible();
  });
});

describe('confirming before a sensitive change', () => {
  let isConfirmed: boolean;
  let changes: number;

  beforeEach(() => {
    isConfirmed = false;
    changes = 0;
    server.use(
      http.patch(api('/users/4'), () => {
        if (!isConfirmed) {
          return problem(403, 'REAUTHENTICATION_REQUIRED');
        }
        changes += 1;
        return HttpResponse.json(user({ id: 4 }));
      }),
    );
  });

  async function change() {
    openPage('/account');
    await screen.findByRole('heading', { name: 'Your account' });
    return usersApi.update(4, { role: 'ADMIN' });
  }

  it('waits for the second tab, and then for the person', async () => {
    const changing = change();
    await userEvent.click(await button('Confirm with Okta'));
    expect(open).toHaveBeenCalledWith(
      '/api/v1/auth/sso?confirm=true&returnTo=%2Fsign-in%2Fdone',
      '_blank',
    );
    expect(await screen.findByText(/Sign in to Okta in the new tab/)).toBeInTheDocument();
    isConfirmed = true;
    answerFromTab(null);
    const dialog = within(await screen.findByRole('dialog', { name: 'Confirmed' }));
    expect(changes).toBe(0);
    expect(dialog.getByRole('button', { name: 'Continue' })).toHaveFocus();
    await userEvent.click(dialog.getByRole('button', { name: 'Continue' }));
    await changing;
    expect(changes).toBe(1);
  });

  it('says what went wrong, and lets people try again', async () => {
    const changing = change().catch((error: unknown) => error);
    await userEvent.click(await button('Confirm with Okta'));
    answerFromTab('NOT_CONFIRMED');
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be sure that it is you/);
    expect(await button('Confirm with Okta')).toBeEnabled();
    await userEvent.click(await button('Cancel'));
    expect(await changing).toBeInstanceOf(ActionCancelledError);
    expect(changes).toBe(0);
  });

  it('says so when the browser opens no tab', async () => {
    open.mockReturnValue(null);
    void change().catch(() => undefined);
    await userEvent.click(await button('Confirm with Okta'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Allow pop-ups for Guardian/);
    await userEvent.click(await button('Cancel'));
  });

  it('changes to the provider when the account may not use its password any more', async () => {
    server.use(
      get('/auth/me', user()),
      http.post(api('/auth/reauthenticate'), () => problem(409, 'SSO_ENABLED')),
    );
    void change().catch(() => undefined);
    await userEvent.type(await screen.findByLabelText('Password'), 'old password');
    await userEvent.click(await button('Confirm'));
    expect(await button('Confirm with Okta')).toBeInTheDocument();
    await userEvent.click(await button('Cancel'));
  });
});

describe('a session that ends while someone works', () => {
  it('goes on after signing in with the provider in a second tab', async () => {
    openPage('/account');
    await screen.findByRole('heading', { name: 'Your account' });
    useSession.getState().markExpired();
    const dialog = within(await screen.findByRole('dialog', { name: 'Sign in again' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Sign in with Okta' }));
    answerFromTab(null);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Your account' })).toBeInTheDocument();
  });
});

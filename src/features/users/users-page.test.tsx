import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PasswordLink, User } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { user } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();
const URL_TO_PASS_ON = 'http://localhost/set-password#user=9&token=secret-token';
const admin = user({ id: 2, displayName: 'Ada Admin', email: 'ada@example.test', role: 'ADMIN' });
const nia = user({
  id: 9,
  displayName: 'Nia New',
  email: 'nia@example.test',
  status: 'INVITED',
  lastLoginAt: null,
});

const linkBy = (delivery: PasswordLink['delivery']): PasswordLink => ({
  delivery,
  url: delivery === 'EMAILED' ? null : URL_TO_PASS_ON,
  expiresAt: '2030-01-01T00:00:00Z',
});

beforeEach(() => {
  server.use(...background());
  server.use(get('/auth/me', admin), get('/users', page([admin, nia])));
});

const turnEmailOn = () => server.use(get('/auth/options', { emailEnabled: true }));

/** What creating a link answers. */
function answerWith(delivery: PasswordLink['delivery']) {
  server.use(http.post(api('/users/9/password-link'), () => HttpResponse.json(linkBy(delivery))));
}

async function passOnLink() {
  const dialog = await screen.findByRole('dialog', { name: 'Pass on the setup link' });
  expect(within(dialog).getByLabelText('Setup link')).toHaveValue(URL_TO_PASS_ON);
  return dialog;
}

it('shows a role and a status that only a newer server knows', async () => {
  const other = user({ id: 4, role: 'AUDITOR' as never, status: 'LOCKED' as never });
  server.use(get('/users', page([admin, other])));
  openPage('/users');
  expect(await screen.findByText('AUDITOR')).toBeInTheDocument();
  expect(screen.getByText('LOCKED')).toBeInTheDocument();
});

describe('adding a user', () => {
  async function addNia(passwordLink: PasswordLink | null) {
    server.use(
      http.post(api('/users'), () => HttpResponse.json({ ...nia, passwordLink }, { status: 201 })),
    );
    openPage('/users');
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }));
    const form = screen.getByRole('dialog');
    await userEvent.type(within(form).getByLabelText('Name'), 'Nia New');
    await userEvent.type(within(form).getByLabelText('Email'), 'nia@example.test');
    expect(within(form).getByLabelText('Email')).toHaveAccessibleDescription(/change .* later/);
    await userEvent.click(within(form).getByRole('button', { name: 'Add user' }));
  }

  it('offers to create the link when the server sends no emails', async () => {
    answerWith('EMAIL_DISABLED');
    await addNia(null);
    expect(await screen.findByText(/Guardian does not send emails/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create setup link' }));
    expect(await passOnLink()).not.toHaveTextContent(/could not be sent/);
  });

  it('says that the link was emailed', async () => {
    turnEmailOn();
    await addNia(linkBy('EMAILED'));
    expect(
      await screen.findByText(/We emailed a link and a code to nia@example.test/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/does not send emails/)).not.toBeInTheDocument();
    expect(screen.queryByText(/passed on the link/)).not.toBeInTheDocument();
  });

  it('shows the link to pass on when the email failed', async () => {
    turnEmailOn();
    await addNia(linkBy('EMAIL_FAILED'));
    const dialog = await passOnLink();
    expect(dialog).toHaveTextContent(/Nia New was added, but the email could not be sent/);
    expect(dialog).toHaveTextContent(/log of the server/);
    await userEvent.click(within(dialog).getByLabelText('I have copied the link'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByDisplayValue(URL_TO_PASS_ON)).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Email setup link' })).toBeInTheDocument();
  });
});

describe('the drawer of a user', () => {
  async function openDrawer(shown: User = nia) {
    openPage('/users');
    await userEvent.click(await screen.findByRole('button', { name: shown.displayName }));
    return screen.findByRole('dialog', { name: shown.displayName });
  }

  it('shows the email, but does not let anyone change it', async () => {
    const changes: JsonBodyType[] = [];
    server.use(
      http.patch(api('/users/9'), async ({ request }) => {
        changes.push((await request.json()) as JsonBodyType);
        return HttpResponse.json(nia);
      }),
    );
    const drawer = await openDrawer();
    expect(within(drawer).getByText('nia@example.test')).toBeInTheDocument();
    expect(within(drawer).getAllByRole('textbox')).toHaveLength(1);
    await userEvent.type(within(drawer).getByLabelText('Name'), 'er');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(changes).toEqual([{ displayName: 'Nia Newer' }]));
  });

  it('creates a link to pass on when the server sends no emails', async () => {
    answerWith('EMAIL_DISABLED');
    const drawer = await openDrawer();
    expect(await within(drawer).findByText(/Guardian does not send emails/)).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Create setup link' }));
    await passOnLink();
  });

  it('emails the link when the server can', async () => {
    turnEmailOn();
    answerWith('EMAILED');
    const drawer = await openDrawer();
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Email setup link' }));
    expect(
      await within(drawer).findByText(/We emailed a link and a code to nia@example.test/),
    ).toBeInTheDocument();
    expect(within(drawer).queryByText(/does not send emails/)).not.toBeInTheDocument();
  });

  it('emails a reset link to someone who has a password', async () => {
    turnEmailOn();
    const vera = user({ id: 4, displayName: 'Vera Viewer', email: 'vera@example.test' });
    server.use(get('/users', page([admin, vera])));
    const drawer = await openDrawer(vera);
    expect(
      await within(drawer).findByRole('button', { name: 'Email reset link' }),
    ).toBeInTheDocument();
  });

  it('shows the link to pass on when the email failed', async () => {
    turnEmailOn();
    answerWith('EMAIL_FAILED');
    const drawer = await openDrawer();
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Email setup link' }));
    const dialog = await passOnLink();
    expect(dialog).toHaveTextContent(/The email could not be sent/);
    expect(dialog).not.toHaveTextContent(/was added/);
  });
});

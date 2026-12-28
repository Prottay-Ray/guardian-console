import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PasswordLink, User } from '@/api/types';
import { background, get, openPage, page } from '@/test/app';
import { user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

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
  expect(await screen.findByText('Auditor')).toBeInTheDocument();
  expect(screen.getByText('Locked')).toBeInTheDocument();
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

  // Collects what is sent. The list then has what the server stored.
  function saveChanges(shown: User) {
    const changes: JsonBodyType[] = [];
    server.use(
      http.patch(api(`/users/${shown.id}`), async ({ request }) => {
        const change = (await request.json()) as Partial<User>;
        changes.push(change);
        const saved = { ...shown, ...change };
        server.use(get('/users', page([admin, saved])));
        return HttpResponse.json(saved);
      }),
    );
    return changes;
  }

  async function changeEmail(drawer: HTMLElement, email: string) {
    const field = within(drawer).getByLabelText('Email');
    await userEvent.clear(field);
    await userEvent.type(field, email);
  }
  const save = (drawer: HTMLElement) =>
    userEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }));

  it('sends only what changed', async () => {
    const changes = saveChanges(nia);
    const drawer = await openDrawer();
    await userEvent.type(within(drawer).getByLabelText('Name'), 'er');
    await save(drawer);
    await waitFor(() => expect(changes).toEqual([{ displayName: 'Nia Newer' }]));
    expect(screen.queryByText(/needs a new link/)).not.toBeInTheDocument();
  });

  it('offers a new link after the address of someone invited has changed', async () => {
    const changes = saveChanges(nia);
    answerWith('EMAIL_DISABLED');
    const drawer = await openDrawer();
    await changeEmail(drawer, 'nia.new@example.test');
    expect(within(drawer).getByText(/The link that Nia New has stops working/)).toBeInTheDocument();
    await save(drawer);
    const dialog = await screen.findByRole('dialog', { name: 'Nia New needs a new link' });
    expect(changes).toEqual([{ email: 'nia.new@example.test' }]);
    expect(dialog).toHaveTextContent('The address is now nia.new@example.test');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create setup link' }));
    await passOnLink();
  });

  it('says what a new address ends for someone who has a password', async () => {
    const vera = user({ id: 4, displayName: 'Vera Viewer', email: 'vera@example.test' });
    server.use(get('/users', page([admin, vera])));
    const changes = saveChanges(vera);
    const drawer = await openDrawer(vera);
    await changeEmail(drawer, 'vera');
    await save(drawer);
    expect(within(drawer).getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address',
    );
    expect(changes).toEqual([]);
    await changeEmail(drawer, 'v.viewer@example.test');
    expect(
      within(drawer).getByText(
        'This signs Vera Viewer out everywhere. Their agent tokens end, and open password links stop working. The password stays the same.',
      ),
    ).toBeInTheDocument();
    await save(drawer);
    await waitFor(() => expect(changes).toEqual([{ email: 'v.viewer@example.test' }]));
    // The list has the new address, so nothing is left to save.
    await waitFor(() =>
      expect(within(drawer).getByRole('button', { name: 'Save changes' })).toBeDisabled(),
    );
    expect(screen.queryByText(/needs a new link/)).not.toBeInTheDocument();
  });

  it('forgets that a link was emailed when the address changes', async () => {
    turnEmailOn();
    answerWith('EMAILED');
    const vera = user({ id: 9, displayName: 'Vera Viewer', email: 'vera@example.test' });
    server.use(get('/users', page([admin, vera])));
    saveChanges(vera);
    const drawer = await openDrawer(vera);
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Email reset link' }));
    expect(await within(drawer).findByText(/We emailed a link/)).toBeInTheDocument();
    await changeEmail(drawer, 'v.viewer@example.test');
    await save(drawer);
    await waitFor(() =>
      expect(within(drawer).queryByText(/We emailed a link/)).not.toBeInTheDocument(),
    );
  });

  it('warns administrators about their own address, and signs them out', async () => {
    const changes = saveChanges(admin);
    const router = openPage('/users');
    await userEvent.click(await screen.findByRole('button', { name: 'Ada Admin' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ada Admin' });
    await changeEmail(drawer, 'a.admin@example.test');
    expect(
      within(drawer).getByText(
        /This signs you out everywhere.* with the new address and the same password\./,
      ),
    ).toBeInTheDocument();
    server.use(http.get(api('/auth/me'), () => problem(401, 'UNAUTHENTICATED')));
    await save(drawer);
    expect(await screen.findByText(/Your account was changed/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sign-in');
    expect(changes).toEqual([{ email: 'a.admin@example.test' }]);
  });

  it('keeps an address that only the server accepts out of the way', async () => {
    const local = { ...nia, email: 'nia@intranet' };
    server.use(get('/users', page([admin, local])));
    const changes = saveChanges(local);
    const drawer = await openDrawer(local);
    await userEvent.type(within(drawer).getByLabelText('Name'), 'er');
    await save(drawer);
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

describe('with single sign-on', () => {
  const useProvider = (rolesManaged = false) =>
    server.use(get('/auth/options', { emailEnabled: true, ssoName: 'Okta', rolesManaged }));
  const vera = user({ id: 4, displayName: 'Vera Viewer', linked: true });
  const spare = user({ id: 5, displayName: 'Spare Admin', role: 'ADMIN', emergency: true });

  /** Collects what is sent, and answers with this problem or the user. */
  function record(refusal?: string) {
    const bodies: JsonBodyType[] = [];
    const answer = async ({ request }: { request: Request }) => {
      bodies.push((await request.json()) as JsonBodyType);
      return refusal
        ? problem(409, refusal)
        : HttpResponse.json({ ...nia, passwordLink: null }, { status: 200 });
    };
    server.use(http.post(api('/users'), answer), http.patch(api('/users/:id'), answer));
    return bodies;
  }
  async function openDrawer(name: string) {
    openPage('/users');
    await userEvent.click(await screen.findByRole('button', { name }));
    return within(await screen.findByRole('dialog', { name }));
  }

  it('says how everybody signs in, and asks for an emergency account', async () => {
    useProvider();
    server.use(get('/users', page([admin, nia, vera])));
    openPage('/users');
    expect(await screen.findByText(/There is no emergency account/)).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Nia New/ })).toHaveTextContent(/OktaNot used yet/);
    expect(screen.getByRole('row', { name: /Vera/ })).not.toHaveTextContent(/Not used yet/);
  });

  it('does not ask when there is a usable one', async () => {
    useProvider();
    server.use(get('/users', page([admin, spare])));
    openPage('/users');
    expect(await screen.findByRole('row', { name: /Spare/ })).toHaveTextContent(
      /A passwordEmergency account/,
    );
    expect(screen.queryByText(/There is no emergency account/)).not.toBeInTheDocument();
  });

  it('says what to pass on to someone new, because Guardian sends nothing', async () => {
    useProvider();
    const bodies = record();
    openPage('/users');
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }));
    const form = within(screen.getByRole('dialog'));
    await userEvent.type(form.getByLabelText('Name'), 'Nia New');
    await userEvent.type(form.getByLabelText('Email'), 'nia@example.test');
    expect(form.queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(form.getByRole('button', { name: 'Add user' }));
    expect(await screen.findByLabelText('Address to pass on')).toHaveValue(window.location.origin);
    expect(screen.queryByRole('button', { name: /link/ })).not.toBeInTheDocument();
    expect(bodies).toEqual([
      { displayName: 'Nia New', email: 'nia@example.test', role: 'MEMBER', emergency: false },
    ]);
  });

  it('only adds emergency accounts as administrators when the provider decides about them', async () => {
    useProvider(true);
    const bodies = record();
    openPage('/users');
    await userEvent.click(await screen.findByRole('button', { name: 'Add user' }));
    const form = within(screen.getByRole('dialog'));
    expect(form.queryByRole('radio')).not.toBeInTheDocument();
    expect(form.getByText(/A group in Okta decides/)).toBeInTheDocument();
    await userEvent.type(form.getByLabelText('Name'), 'Spare');
    await userEvent.type(form.getByLabelText('Email'), 'spare@example.test');
    await userEvent.click(form.getByRole('checkbox', { name: /Emergency account/ }));
    await userEvent.click(form.getByRole('button', { name: 'Add user' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ role: 'ADMIN', emergency: true });
  });

  it('has no password and no emergency for a linked account', async () => {
    useProvider();
    server.use(get('/users', page([admin, { ...vera, role: 'ADMIN' }])));
    const drawer = await openDrawer('Vera Viewer');
    expect(drawer.getByText(/The password is there, and Guardian has none/)).toBeInTheDocument();
    expect(drawer.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(drawer.queryByRole('button', { name: /link/ })).not.toBeInTheDocument();
    expect(drawer.queryByLabelText('Email')).not.toBeInTheDocument();
    expect(drawer.getByText(/linked to Okta, so change the address there/)).toBeInTheDocument();
  });

  it('takes the field away when the account was linked in the meantime', async () => {
    useProvider();
    record('CONFLICT');
    const drawer = await openDrawer('Nia New');
    await userEvent.type(drawer.getByLabelText('Email'), '.org');
    server.use(get('/users', page([admin, { ...nia, status: 'ACTIVE', linked: true }])));
    await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
    expect(await drawer.findByText(/linked to Okta/)).toBeInTheDocument();
    expect(drawer.getByRole('alert')).toHaveTextContent('Detail of conflict');
    expect(drawer.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('needs no link after the address of someone changed who has not signed in yet', async () => {
    useProvider();
    const bodies = record();
    const drawer = await openDrawer('Nia New');
    expect(drawer.getByLabelText('Email')).toHaveAccessibleDescription('The same as in Okta.');
    await userEvent.type(drawer.getByLabelText('Email'), '.org');
    expect(drawer.getByText('Nia New then signs in with the new address.')).toBeInTheDocument();
    await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(bodies).toEqual([{ email: 'nia@example.test.org' }]));
    await waitFor(() =>
      expect(drawer.getByRole('button', { name: 'Save changes' })).not.toHaveAttribute('aria-busy'),
    );
    expect(screen.queryByText(/needs a new link/)).not.toBeInTheDocument();
  });

  it('marks an emergency account without a warning, and takes it back with the role', async () => {
    useProvider();
    const other = { ...admin, id: 6, displayName: 'Otto Admin' };
    server.use(get('/users', page([admin, other, spare])));
    const bodies = record();
    let drawer = await openDrawer('Otto Admin');
    await userEvent.click(drawer.getByRole('checkbox', { name: /Emergency account/ }));
    expect(drawer.queryByText(/out everywhere\.$/)).toBeNull();
    await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(bodies).toEqual([{ emergency: true }]));
    await userEvent.click(drawer.getByRole('button', { name: 'Close' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Spare Admin' }));
    drawer = within(await screen.findByRole('dialog', { name: 'Spare Admin' }));
    await userEvent.click(drawer.getByRole('radio', { name: /Member/ }));
    expect(drawer.getByText(/This signs Spare Admin out everywhere/)).toBeInTheDocument();
    await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(bodies.at(-1)).toEqual({ role: 'MEMBER', emergency: false }));
  });

  it('says why the last emergency account has to stay', async () => {
    useProvider();
    server.use(get('/users', page([admin, spare])));
    record('LAST_EMERGENCY_ACCOUNT');
    const drawer = await openDrawer('Spare Admin');
    await userEvent.click(drawer.getByRole('checkbox', { name: /Emergency account/ }));
    await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
    expect(await drawer.findByRole('alert')).toHaveTextContent('Detail of last emergency account');
  });

  it('shows a role that the provider decides, without a choice', async () => {
    useProvider(true);
    server.use(get('/users', page([admin, vera])));
    const drawer = await openDrawer('Vera Viewer');
    expect(drawer.getByText('Member')).toBeInTheDocument();
    expect(drawer.queryByRole('radio')).not.toBeInTheDocument();
  });
});

import { expect, test, type Page } from '@playwright/test';
import { unique } from './support/api';

/*
 * The other tests need a server without email, because they pass on the links themselves. This one
 * needs a server that sends its emails to Mailpit, so it runs alone.
 */
const MAILPIT_URL = process.env.E2E_MAILPIT_URL;
const SIGNED_OUT = { cookies: [], origins: [] };

interface PasswordEmail {
  link: string;
  code: string;
}

test('a new member gets in with an emailed code, and resets the password later', async ({
  page,
  browser,
}) => {
  test.skip(!MAILPIT_URL, 'E2E_MAILPIT_URL says where the server sends its emails');
  const id = unique('member');
  const email = `${id}@example.test`;
  const passwords = [`${unique('first')}-password`, `${unique('second')}-password`] as const;

  await test.step('the administrator adds the user', async () => {
    await page.goto('/users');
    await page.getByRole('button', { name: 'Add user' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill(id);
    await dialog.getByLabel('Email').fill(email);
    await dialog.getByRole('button', { name: 'Add user' }).click();
    await expect(dialog.getByText(`We emailed a link and a code to ${email}`)).toBeVisible();
  });

  const context = await browser.newContext({ storageState: SIGNED_OUT });
  const guest = await context.newPage();
  const invitation = await emailTo(email, 1);

  await test.step('a wrong code keeps the passwords', async () => {
    await guest.goto(invitation.link);
    const wrong = invitation.code === '000000' ? '000001' : '000000';
    await guest.getByLabel('One-time code').fill(wrong);
    await choosePassword(guest, passwords[0]);
    await expect(guest.getByLabel('One-time code')).toHaveAttribute('aria-invalid', 'true');
    await expect(guest.getByLabel('New password')).toHaveValue(passwords[0]);
  });

  await test.step('the right one sets the password', async () => {
    const { code } = invitation;
    await guest.getByLabel('One-time code').fill(`${code.slice(0, 3)} ${code.slice(3)}`);
    const traces = await guest.evaluate(() =>
      [location.href, JSON.stringify([localStorage, sessionStorage])].join(),
    );
    expect(traces).not.toContain(code);
    await guest.getByRole('button', { name: 'Set password' }).click();
    await signIn(guest, email, passwords[0]);
  });

  await test.step('asking for a reset does not sign out, but using it does', async () => {
    await guest.goto('/account');
    await guest.getByRole('button', { name: 'Reset password' }).click();
    await guest.getByRole('button', { name: 'Send email' }).click();
    await expect(guest.getByText(/We sent a link and a code/)).toBeVisible();
    const reset = await emailTo(email, 2);
    await guest.goto('/account');
    await expect(guest.getByRole('heading', { name: 'Your account' })).toBeVisible();

    const other = await context.newPage();
    await other.goto(reset.link);
    await other.getByLabel('One-time code').fill(reset.code);
    await choosePassword(other, passwords[1]);
    await expect(other.getByText('Your password is set. Sign in with it now.')).toBeVisible();
    await other.close();
    await guest.goto('/account');
    await signIn(guest, email, passwords[1], 'Your account');
  });

  await test.step('a used link leads to a new one', async () => {
    await guest.goto('/sign-in');
    await guest.goto(invitation.link);
    await guest.getByRole('link', { name: 'Request a new link' }).click();
    for (const address of [`${unique('nobody')}@example.test`, email]) {
      await guest.getByLabel('Email').fill(address);
      await guest.getByRole('button', { name: 'Send link' }).click();
      await expect(
        guest.getByText('If an account exists for this address, we sent a link and a code.'),
      ).toBeVisible();
      await guest.getByRole('button', { name: 'Use another address' }).click();
    }
    await emailTo(email, 3);
  });
  await context.close();
});

/** Waits until this many emails have arrived, and reads the newest. */
async function emailTo(address: string, count: number): Promise<PasswordEmail> {
  const search = `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`;
  let newest = '';
  await expect(async () => {
    const { messages } = (await (await fetch(search)).json()) as { messages: { ID: string }[] };
    expect(messages).toHaveLength(count);
    newest = messages[0]?.ID ?? '';
  }).toPass({ timeout: 10_000 });
  const message = await fetch(`${MAILPIT_URL}/api/v1/message/${newest}`);
  const { Text } = (await message.json()) as { Text: string };
  const link = /https?:\S+\/set-password#\S+/.exec(Text)?.[0];
  const code = /code: (\d{6})/.exec(Text)?.[1];
  if (!link || !code) {
    throw new Error('The email has no link or no code');
  }
  return { link, code };
}

async function choosePassword(page: Page, password: string): Promise<void> {
  await page.getByLabel('New password').fill(password);
  await page.getByLabel('Repeat password').fill(password);
  await page.getByRole('button', { name: 'Set password' }).click();
}

async function signIn(page: Page, email: string, password: string, heading = 'Projects') {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
}

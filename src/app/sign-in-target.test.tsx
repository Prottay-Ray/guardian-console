import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { background, get, openPage, page } from '@/test/app';
import { user } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();

/** Signs in with a password on a link that says where to go afterwards. */
async function signInOn(to: string) {
  let isSignedIn = false;
  server.use(...background());
  server.use(
    get('/flows', page([])),
    http.get(api('/auth/me'), () =>
      isSignedIn ? HttpResponse.json(user()) : problem(401, 'UNAUTHENTICATED'),
    ),
    http.post(api('/auth/login'), () => {
      isSignedIn = true;
      return HttpResponse.json(user());
    }),
  );
  const router = openPage(`/sign-in?to=${encodeURIComponent(to)}`);
  const { navigate } = router;
  const targets: unknown[] = [];
  router.navigate = ((options: Parameters<typeof navigate>[0]) => {
    targets.push(options.to);
    return navigate(options);
  }) as typeof navigate;
  await userEvent.type(await screen.findByLabelText('Email'), 'editor@example.test');
  await userEvent.type(screen.getByLabelText('Password'), 'a long password');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(targets).not.toHaveLength(0));
  return targets[0];
}

it('leads to where someone wanted to go', async () => {
  expect(await signInOn('/services')).toBe('/services');
});

it.each(['https://evil.example/x', '//evil.example/x', 'javascript:alert(1)'])(
  'never leads to another site, such as %s',
  async (to) => {
    expect(await signInOn(to)).toBe('/');
  },
);

it('leads back into Guardian for someone who is still signed in', async () => {
  server.use(...background());
  openPage('/sign-in?error=PROVIDER_REFUSED&to=https%3A%2F%2Fevil.example');
  expect(await screen.findByRole('link', { name: 'Back to Guardian' })).toHaveAttribute(
    'href',
    '/',
  );
});

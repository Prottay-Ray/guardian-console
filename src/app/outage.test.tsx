import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { expect, it } from 'vitest';
import { background, openPage } from '@/test/app';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();

it('does not ask people to sign in when only the database of the server is gone', async () => {
  server.use(http.get(api('/auth/me'), () => problem(503, 'DEPENDENCY_UNAVAILABLE')));
  const router = openPage('/projects');
  expect(await screen.findByText('Detail of DEPENDENCY_UNAVAILABLE')).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/projects');
  server.use(...background());
  await userEvent.click(screen.getByRole('button', { name: /again/i }));
  expect(await screen.findByRole('link', { name: 'Main' })).toBeInTheDocument();
});

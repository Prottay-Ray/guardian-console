import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useTheme } from '@/lib/theme';
import { get, openPage, page } from '@/test/app';
import { user } from '@/test/records';
import { api, csrfTokens, startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => {
  server.use(
    csrfTokens(),
    get('/auth/me', user({ role: 'EDITOR' })),
    get('/flows', page([])),
    get('/services', page([])),
    http.get(api('/editor-sessions'), () => HttpResponse.json({ items: [] })),
  );
});

afterEach(() => useTheme.getState().choose('light'));

async function openMenu() {
  await userEvent.click(await screen.findByRole('button', { name: /Eli Editor/ }));
}

describe('account menu', () => {
  it('changes the theme and stays open, so that people see what it does', async () => {
    useTheme.getState().choose('light');
    openPage('/services');
    await openMenu();
    expect(screen.getByRole('menuitemradio', { name: 'Light' })).toBeChecked();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('leads to the account', async () => {
    openPage('/services');
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Your account' }));
    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument();
  });
});

describe('the name of the product', () => {
  it('leads to the first page after signing in', async () => {
    const router = openPage('/services');
    await userEvent.click(await screen.findByRole('link', { name: 'Guardian' }));
    expect(await screen.findByRole('heading', { name: 'Flows' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/flows');
  });
});

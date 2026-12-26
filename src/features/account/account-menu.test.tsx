import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useTheme } from '@/lib/theme';
import { background, get, openPage, page } from '@/test/app';
import { startMockServer } from '@/test/server';

const server = startMockServer();

beforeEach(() => {
  server.use(...background(), get('/flows', page([])));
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

  it('leads to the tokens for coding agents, which the navigation leaves out', async () => {
    server.use(
      get('/agent-tokens/options', { enabled: true, url: 'http://localhost/mcp' }),
      get('/agent-tokens', page([])),
    );
    openPage('/services');
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Agent tokens' }));
    expect(await screen.findByText('No agent tokens yet')).toBeInTheDocument();
  });
});

it.each([true, false])(
  'the account page offers agents only when they are on: %s',
  async (enabled) => {
    server.use(
      get('/agent-tokens/options', { enabled, url: 'http://localhost/mcp' }),
      get('/auth/options', { emailEnabled: false }),
    );
    openPage('/account');
    expect(await screen.findByRole('heading', { name: 'Change password' })).toBeVisible();
    if (enabled) {
      expect(await screen.findByRole('link', { name: 'Your agent tokens' })).toBeVisible();
    } else {
      expect(screen.queryByRole('heading', { name: 'Coding agents' })).not.toBeInTheDocument();
    }
  },
);

describe('the navigation', () => {
  it('starts with projects', async () => {
    openPage('/services');
    const main = await screen.findByRole('navigation', { name: 'Main' });
    const names = within(main)
      .getAllByRole('link')
      .map((link) => link.textContent.trim());
    expect(names).toEqual(['Projects', 'Flows', 'Services']);
  });
});

describe('the name of the product', () => {
  it('leads to the first page after signing in', async () => {
    const router = openPage('/services');
    await userEvent.click(await screen.findByRole('link', { name: 'Guardian' }));
    expect(await screen.findByRole('heading', { name: 'Projects' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects');
  });
});
